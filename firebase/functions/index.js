import { generateKeyPairSync, randomUUID } from "node:crypto";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { ballQuestion, checkLease, currentLease, identifier, kstDay, newDay, remaining, requireCondition, safeState } from "./study.js";
export { deliverApprovalNotification } from "./notification.js";

const projectId = process.env.GCLOUD_PROJECT;
const isolatedEmulator = process.env.FUNCTIONS_EMULATOR === "true" && projectId?.startsWith("demo-")
  && process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST;
if (isolatedEmulator) {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" } });
  initializeApp({ credential: cert({ projectId, clientEmail: `emulator@example.invalid`, privateKey }) });
} else {
  initializeApp();
}
const db = getFirestore();
const region = "asia-northeast3";
const callable = handler => onCall({ region }, handler);
const refs = {
  profile: id => db.collection("profiles").doc(id),
  link: uid => db.collection("childLinks").doc(uid),
  push: (uid, id) => db.collection("guardians").doc(uid).collection("pushDevices").doc(id),
};

function guardian(request) {
  const auth = request.auth;
  requireCondition(auth && auth.token.firebase?.sign_in_provider === "password"
    && auth.token.email_verified === true,
    "permission-denied", "이메일 인증을 마친 보호자 계정으로 로그인해 주세요.");
  return auth;
}

async function ownProfile(tx, id, uid) {
  const profile = refs.profile(identifier(id));
  const snap = await tx.get(profile);
  requireCondition(snap.exists && snap.get("guardianUid") === uid,
    "permission-denied", "이 아동 프로필을 열 수 없어요.");
  return profile;
}

async function connectedChild(tx, request) {
  const auth = request.auth;
  requireCondition(auth && auth.token.firebase?.sign_in_provider === "custom" && auth.token.studyChild === true,
    "permission-denied", "연결된 아동 기기에서 실행해 주세요.");
  const link = await tx.get(refs.link(auth.uid));
  requireCondition(link.exists && link.get("revokedAt") === null,
    "permission-denied", "기기 연결이 끝났어요. 보호자에게 다시 연결을 부탁해 주세요.");
  return refs.profile(link.get("profileId"));
}

const dayRef = (profile, dayId) => profile.collection("studyDays").doc(dayId);
const bookmarkRef = profile => profile.collection("bookmarks").doc("math");
const requests = profile => profile.collection("extensionRequests");
const record = (snap, fallback) => snap.exists ? snap.data() : fallback;

export const createProfile = callable(async request => {
  const { uid } = guardian(request);
  const label = typeof request.data?.label === "string" ? request.data.label.trim() : "";
  requireCondition(label.length >= 1 && label.length <= 32, "invalid-argument", "프로필 이름을 1~32자로 정해 주세요.");
  const ref = refs.profile(identifier(request.data.id));
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    requireCondition(!snap.exists || snap.get("guardianUid") === uid, "permission-denied", "프로필을 만들 수 없어요.");
    if (!snap.exists) tx.create(ref, { guardianUid: uid, label, createdAt: Date.now() });
    return { id: ref.id, label: snap.get("label") ?? label };
  });
});

export const guardianProfiles = callable(async request => {
  const { uid } = guardian(request);
  const found = await db.collection("profiles").where("guardianUid", "==", uid).limit(100).get();
  return found.docs.map(profile => ({ id: profile.id, label: profile.get("label") }));
});

export const linkChildDevice = callable(async request => {
  const auth = guardian(request);
  const childUid = randomUUID();
  const now = Date.now();
  const age = now - auth.token.auth_time * 1000;
  requireCondition(age >= 0 && age < 5 * 60_000,
    "failed-precondition", "아동 기기를 연결하려면 보호자가 다시 로그인해 주세요.");
  const profileId = identifier(request.data?.profileId);
  await db.runTransaction(tx => ownProfile(tx, profileId, auth.uid));
  const token = await getAuth().createCustomToken(childUid, { studyChild: true });
  await db.runTransaction(async tx => {
    await ownProfile(tx, profileId, auth.uid);
    tx.create(refs.link(childUid), { profileId, linkedAt: now, revokedAt: null });
  });
  return { token, childUid };
});

export const linkedDevices = callable(async request => {
  const { uid } = guardian(request);
  const profileId = identifier(request.data?.profileId);
  return db.runTransaction(async tx => {
    await ownProfile(tx, profileId, uid);
    const links = await tx.get(db.collection("childLinks").where("profileId", "==", profileId));
    return links.docs.filter(link => link.get("revokedAt") === null)
      .map(link => ({ id: link.id, linkedAt: link.get("linkedAt") }));
  });
});

export const revokeChildDevice = callable(async request => {
  const { uid } = guardian(request);
  const device = refs.link(identifier(request.data?.deviceUid));
  return db.runTransaction(async tx => {
    const link = await tx.get(device);
    requireCondition(link.exists, "permission-denied", "기기 연결을 찾을 수 없어요.");
    const profile = await ownProfile(tx, link.get("profileId"), uid);
    if (link.get("revokedAt") !== null) return { revoked: true };
    const now = Date.now();
    const today = dayRef(profile, kstDay(now));
    const day = record(await tx.get(today), newDay());
    if (day.active?.uid === device.id) {
      const active = currentLease(day, now);
      tx.set(today, active ? checkLease(day, device.id, active.id, now, true) : { ...day, active: null });
    }
    tx.update(device, { revokedAt: now });
    return { revoked: true };
  });
});

export const studyToday = callable(async request => db.runTransaction(async tx => {
  const profile = await connectedChild(tx, request);
  const now = Date.now();
  const dayId = kstDay(now);
  const day = record(await tx.get(dayRef(profile, dayId)), newDay());
  const last = day.lastRequestId ? await tx.get(requests(profile).doc(day.lastRequestId)) : null;
  const question = record(await tx.get(bookmarkRef(profile)), null);
  return { ...safeState(day, dayId, request.auth.uid), active: currentLease(day, now)?.uid === request.auth.uid,
    request: last && last.exists ? { id: last.id, status: last.get("status"), minutes: last.get("minutes") } : null, question };
}));

export const startStudy = callable(async request => {
  const operationId = identifier(request.data?.operationId);
  const sessionId = randomUUID();
  const instance = randomUUID();
  return db.runTransaction(async tx => {
    const profile = await connectedChild(tx, request);
    const uid = request.auth.uid;
    const now = Date.now();
    const dayId = kstDay(now);
    const today = dayRef(profile, dayId);
    const bookmark = bookmarkRef(profile);
    const receipt = today.collection("starts").doc(operationId);
    const [clock, previous, state] = await tx.getAll(today, receipt, bookmark);
    const day = record(clock, newDay());
    const active = currentLease(day, now);
    const oldQuestion = record(state, null);
    const question = oldQuestion?.solved ? ballQuestion(instance) : oldQuestion ?? ballQuestion(instance);
    if (previous.exists) {
      requireCondition(active && active.uid === uid && active.id === previous.get("id"),
        "failed-precondition", "이전에 요청한 학습이 끝났어요. 다시 열어 주세요.");
      return { ...safeState(day, dayId, uid), sessionId: active.id, question: oldQuestion };
    }
    requireCondition(!active, "failed-precondition", "다른 화면에서 학습 중이에요.");
    requireCondition((!day.subject || day.subject === "math") && remaining(day) > 0,
      "failed-precondition", "오늘 학습 시간이 끝났어요.");
    const next = { ...day, subject: "math", active: { uid, id: sessionId, checkedAt: now } };
    tx.set(today, next);
    if (oldQuestion !== question) tx.set(bookmark, question);
    tx.create(receipt, { id: sessionId });
    return { ...safeState(next, dayId, uid), sessionId, question };
  });
});

export const checkpointStudy = callable(async request => db.runTransaction(async tx => {
  const sessionId = identifier(request.data?.sessionId);
  const profile = await connectedChild(tx, request);
  const now = Date.now();
  const dayId = kstDay(now);
  const today = dayRef(profile, dayId);
  const day = record(await tx.get(today), newDay());
  const next = checkLease(day, request.auth.uid, sessionId, now, request.data?.release === true);
  tx.set(today, next);
  return safeState(next, dayId, request.auth.uid);
}));

export const setBallNumber = callable(async request => {
  const { version, number } = request.data ?? {};
  const id = identifier(request.data?.sessionId);
  requireCondition(Number.isInteger(number) && number >= 1 && number <= 4, "invalid-argument", "1~4 중에서 골라 주세요.");
  return db.runTransaction(async tx => {
    const profile = await connectedChild(tx, request);
    const now = Date.now();
    const today = dayRef(profile, kstDay(now));
    const bookmark = bookmarkRef(profile);
    const [clock, state] = await tx.getAll(today, bookmark);
    const next = checkLease(record(clock, newDay()), request.auth.uid, id, now);
    if (!remaining(next)) {
      tx.set(today, next);
      return { ...safeState(next, today.id, request.auth.uid), question: state.data(), expired: true };
    }
    const current = state.data();
    if (current && !current.solved && current.instance === request.data.instance
      && current.version === version + 1 && current.moved === number) {
      tx.set(today, next);
      return { ...safeState(next, today.id, request.auth.uid), question: current };
    }
    requireCondition(current && !current.solved && current.moved === null && current.version === version
      && current.instance === request.data.instance, "failed-precondition", "문제가 바뀌었어요. 다시 열어 주세요.");
    const question = ballQuestion(current.instance, number, version + 1);
    tx.set(today, next);
    tx.set(bookmark, question);
    return { ...safeState(next, today.id, request.auth.uid), question };
  });
});

export const submitAnswer = callable(async request => {
  const { value, instance, version } = request.data ?? {};
  const submissionId = identifier(request.data?.submissionId);
  const sessionId = identifier(request.data?.sessionId);
  return db.runTransaction(async tx => {
    const profile = await connectedChild(tx, request);
    const receipt = profile.collection("submissions").doc(submissionId);
    const previous = await tx.get(receipt);
    if (previous.exists) {
      requireCondition(previous.get("value") === value && previous.get("instance") === instance && previous.get("version") === version,
        "already-exists", "이 제출 번호에 다른 답이 저장되어 있어요.");
      return previous.get("response");
    }
    const now = Date.now();
    const today = dayRef(profile, kstDay(now));
    const bookmark = bookmarkRef(profile);
    const [clock, questionDoc] = await tx.getAll(today, bookmark);
    const current = questionDoc.data();
    const next = checkLease(record(clock, newDay()), request.auth.uid, sessionId, now);
    if (!remaining(next)) {
      tx.set(today, next);
      return { ...safeState(next, today.id, request.auth.uid), question: current, expired: true };
    }
    requireCondition(current && current.instance === instance && current.version === version && !current.solved
      && current.options.includes(value), "failed-precondition", "현재 문제의 답을 골라 주세요.");
    const correct = value === 9 - current.moved;
    const question = ballQuestion(instance, current.moved, version + 1, correct);
    const response = { ...safeState(next, today.id, request.auth.uid), question, correct };
    tx.create(receipt, { value, instance, version, response });
    tx.set(today, next);
    tx.set(bookmark, question);
    return response;
  });
});

export const requestExtension = callable(async request => {
  const id = randomUUID();
  return db.runTransaction(async tx => {
    const profile = await connectedChild(tx, request);
    const dayId = kstDay(Date.now());
    const today = dayRef(profile, dayId);
    const day = record(await tx.get(today), newDay());
    if (day.pendingId) return { id: day.pendingId, status: "pending" };
    if (day.lastRequestId) {
      const previous = await tx.get(requests(profile).doc(day.lastRequestId));
      requireCondition(previous.get("status") !== "declined", "failed-precondition", "오늘은 여기까지 학습해요.");
    }
    requireCondition(day.subject && remaining(day) === 0,
      "failed-precondition", "오늘 남은 학습 시간을 먼저 사용해 주세요.");
    const approval = requests(profile).doc(id);
    tx.set(today, { ...day, active: null, pendingId: id, lastRequestId: id });
    tx.create(approval, { day: dayId, subject: day.subject, usedMs: day.usedMs, status: "pending", requestedAt: Date.now(), minutes: 0 });
    tx.create(db.collection("approvalNotifications").doc(id), { profileId: profile.id, status: "waiting" });
    return { id, status: "pending" };
  });
});

export const guardianRequest = callable(async request => {
  const { uid } = guardian(request);
  return db.runTransaction(async tx => {
    const profile = await ownProfile(tx, request.data?.profileId, uid);
    const today = dayRef(profile, kstDay(Date.now()));
    const clock = await tx.get(today);
    const id = clock.get("lastRequestId");
    if (!id) return null;
    const approval = await tx.get(requests(profile).doc(id));
    if (!approval.exists) return null;
    const { day, subject, usedMs, status, minutes } = approval.data();
    return { id, day, subject, usedMs, status, minutes };
  });
});

export const decideExtension = callable(async request => {
  const { uid } = guardian(request);
  const { minutes, profileId } = request.data ?? {};
  requireCondition([0, 10, 15].includes(minutes), "invalid-argument", "10분, 15분 또는 거절을 골라 주세요.");
  const id = identifier(request.data?.requestId);
  return db.runTransaction(async tx => {
    const profile = await ownProfile(tx, profileId, uid);
    const now = Date.now();
    const dayId = kstDay(now);
    const today = dayRef(profile, dayId);
    const approval = requests(profile).doc(id);
    const [clock, pending] = await tx.getAll(today, approval);
    const status = pending.get("status");
    requireCondition(pending.exists && pending.get("day") === dayId, "failed-precondition", "오늘 요청만 처리할 수 있어요.");
    if (status !== "pending") return { status, minutes: pending.get("minutes") };
    const day = record(clock, newDay());
    requireCondition(day.pendingId === id, "failed-precondition", "현재 대기 중인 요청을 다시 열어 주세요.");
    const decision = minutes ? "approved" : "declined";
    tx.set(today, { ...day, extraMs: day.extraMs + minutes * 60_000, pendingId: null });
    tx.update(approval, { status: decision, minutes, decidedAt: now });
    return { status: decision, minutes };
  });
});

export const registerPushDevice = callable(async request => {
  const { uid } = guardian(request);
  const { installationId, token } = request.data ?? {};
  requireCondition(typeof token === "string" && token.length > 10 && token.length <= 4096,
    "invalid-argument", "이 브라우저의 알림 정보를 다시 등록해 주세요.");
  await refs.push(uid, identifier(installationId)).set({ token, enabled: true, updatedAt: Date.now() });
  return { enabled: true };
});

export const removePushDevice = callable(async request => {
  const { uid } = guardian(request);
  await refs.push(uid, identifier(request.data?.installationId)).delete();
  return { enabled: false };
});
