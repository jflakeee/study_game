import { randomUUID } from "node:crypto";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { kstDay } from "./study.js";

const region = "asia-northeast3";
const claimDuration = 120_000;
const deadTokenCodes = new Set(["messaging/registration-token-not-registered", "messaging/invalid-registration-token"]);

export const deliverApprovalNotification = onDocumentCreated({
  region, document: "approvalNotifications/{requestId}", retry: true,
}, async event => {
  const ref = event.data?.ref;
  if (!ref) return;
  const db = getFirestore();
  const claim = randomUUID();

  const job = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const job = snap.data();
    if (!job || ["delivered", "closed", "checked-in-emulator"].includes(job.status)) return null;
    if (job.leaseUntil > Date.now()) throw new Error("The previous delivery attempt is still running.");
    const profile = db.collection("profiles").doc(job.profileId);
    const [owner, request] = await tx.getAll(profile, profile.collection("extensionRequests").doc(ref.id));
    if (!owner.exists || request.get("day") !== kstDay(Date.now()) || request.get("status") !== "pending") {
      tx.update(ref, { status: "closed", leaseUntil: 0 });
      return null;
    }
    const uid = owner.get("guardianUid");
    const devices = await tx.get(db.collection("guardians").doc(uid).collection("pushDevices"));
    tx.update(ref, { status: "sending", claim, leaseUntil: Date.now() + claimDuration, attempts: (job.attempts ?? 0) + 1 });
    return devices.docs.filter(device => device.get("enabled"));
  });
  if (!job) return;

  const finish = status => db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (snap.get("claim") === claim) tx.update(ref, { status, leaseUntil: 0 });
  });

  if (process.env.FUNCTIONS_EMULATOR === "true") {
    await finish("checked-in-emulator");
    return;
  }

  try {
    let retry = false;
    for (let offset = 0; offset < job.length; offset += 500) {
      const devices = job.slice(offset, offset + 500);
      const result = await getMessaging().sendEach(devices.map(device => ({
        token: device.get("token"),
        data: { kind: "study-approval", tag: ref.id },
        webpush: { headers: { TTL: "300" } },
      })));
      for (const [index, delivery] of result.responses.entries()) {
        if (delivery.success) continue;
        if (!deadTokenCodes.has(delivery.error?.code)) {
          retry = true;
          continue;
        }
        const device = devices[index];
        await db.runTransaction(async tx => {
          const current = await tx.get(device.ref);
          if (current.get("token") === device.get("token")) tx.update(device.ref, { enabled: false });
        });
      }
    }
    if (retry) throw new Error("One or more notifications need to be retried.");
    await finish("delivered");
  } catch (error) {
    await finish("waiting");
    throw error;
  }
});
