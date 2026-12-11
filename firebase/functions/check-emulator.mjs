import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { BASE_TIME, kstDay } from "./study.js";

const project = "demo-storybook";
process.env.FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099";
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8180";
initializeApp({ projectId: project });
const db = getFirestore();
const base = `http://127.0.0.1:5001/${project}/asia-northeast3/`;
const authBase = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:";
const headers = token => ({ "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) });

async function auth(operation, data) {
  const response = await fetch(`${authBase}${operation}?key=demo-key`, {
    method: "POST", headers: headers(), body: JSON.stringify({ ...data, returnSecureToken: true }),
  });
  const content = await response.json();
  assert.equal(response.ok, true, JSON.stringify(content.error ?? {}));
  return content.idToken;
}

async function call(name, token, data = {}) {
  const response = await fetch(base + name, {
    method: "POST", headers: headers(token), body: JSON.stringify({ data }),
  });
  const content = await response.json();
  if (!response.ok) throw new Error(content.error?.status ?? response.status);
  return content.result;
}

async function guardian() {
  const email = `${randomUUID()}@example.invalid`;
  const password = randomUUID();
  await getAuth().createUser({ email, password, emailVerified: true });
  return auth("signInWithPassword", { email, password });
}

async function child(owner, profileId) {
  const link = await call("linkChildDevice", owner, { profileId });
  return { ...link, token: await auth("signInWithCustomToken", { token: link.token }) };
}

const owner = await guardian();
const outsider = await guardian();
const profileId = randomUUID();
await call("createProfile", owner, { id: profileId, label: "테스트 아동" });
const first = await child(owner, profileId);
const second = await child(owner, profileId);
await assert.rejects(call("guardianRequest", outsider, { profileId }), /PERMISSION_DENIED/);
await assert.rejects(call("guardianRequest", first.token, { profileId }), /PERMISSION_DENIED/);
assert.equal((await call("linkedDevices", owner, { profileId })).length, 2);
const operationId = randomUUID();
const start = await call("startStudy", first.token, { operationId });
assert.equal((await call("startStudy", first.token, { operationId })).sessionId, start.sessionId);
await assert.rejects(call("startStudy", second.token, { operationId: randomUUID() }), /FAILED_PRECONDITION/);
await assert.rejects(call("requestExtension", first.token), /FAILED_PRECONDITION/);
await assert.rejects(call("setBallNumber", first.token, { instance: start.question.instance, number: 5, version: 0, sessionId: start.sessionId }), /INVALID_ARGUMENT/);
const fixed = await call("setBallNumber", first.token, { instance: start.question.instance, number: 3, version: 0, sessionId: start.sessionId });
assert.deepEqual(fixed.question.options, [5, 6, 7]);
const fixedAgain = await call("setBallNumber", first.token, { instance: start.question.instance, number: 3, version: 0, sessionId: start.sessionId });
assert.deepEqual(fixed.question, fixedAgain.question);
const dayId = kstDay(Date.now());
const clock = db.doc(`profiles/${profileId}/studyDays/${dayId}`);
await clock.update({ usedMs: BASE_TIME, active: null });
const [extension, retryRequest] = await Promise.all([call("requestExtension", first.token), call("requestExtension", second.token)]);
assert.equal(extension.id, retryRequest.id);
await assert.rejects(call("decideExtension", first.token, { profileId, requestId: extension.id, minutes: 10 }), /PERMISSION_DENIED/);
await assert.rejects(call("decideExtension", outsider, { profileId, requestId: extension.id, minutes: 10 }), /PERMISSION_DENIED/);
const outbox = db.doc(`approvalNotifications/${extension.id}`);
for (let i = 0; i < 40 && (await outbox.get()).get("status") !== "checked-in-emulator"; i++) await setTimeout(250);
assert.equal((await outbox.get()).get("status"), "checked-in-emulator");
const approvals = await Promise.all([
  call("decideExtension", owner, { profileId, requestId: extension.id, minutes: 10 }),
  call("decideExtension", owner, { profileId, requestId: extension.id, minutes: 10 }),
]);
assert.deepEqual(approvals, [{ status: "approved", minutes: 10 }, { status: "approved", minutes: 10 }]);
assert.equal((await clock.get()).get("extraMs"), 600_000);
assert.equal((await clock.get()).get("active"), null);
const resumes = await Promise.allSettled([
  call("startStudy", first.token, { operationId: randomUUID() }),
  call("startStudy", second.token, { operationId: randomUUID() }),
]);
assert.equal(resumes.filter(r => r.status === "fulfilled").length, 1);
const [activeIdx, accepted] = [...resumes.entries()].find(([, r]) => r.status === "fulfilled");
const active = [first, second][activeIdx];
const { sessionId, question } = accepted.value;
assert.equal(question.moved, 3);
assert.equal(question.instance, fixed.question.instance);
const answer = { sessionId, instance: question.instance, value: 6, version: question.version, submissionId: randomUUID() };
const firstReceipt = await call("submitAnswer", active.token, answer);
assert.equal(firstReceipt.correct, true);
assert.deepEqual(await call("submitAnswer", active.token, answer), firstReceipt);
await assert.rejects(call("submitAnswer", active.token, { ...answer, value: 5 }), /ALREADY_EXISTS/);
await assert.rejects(call("revokeChildDevice", outsider, { deviceUid: active.childUid }), /PERMISSION_DENIED/);
await call("revokeChildDevice", owner, { deviceUid: active.childUid });
await assert.rejects(call("studyToday", active.token), /PERMISSION_DENIED/);
const recordUrl = `http://127.0.0.1:8180/v1/projects/${project}/databases/(default)/documents/${clock.path}`;
assert.equal((await fetch(recordUrl, { headers: headers(active.token) })).status, 403);
assert.equal((await fetch(recordUrl, {
  method: "PATCH", headers: headers([second, first][activeIdx].token), body: JSON.stringify({ fields: { extraMs: { integerValue: "99999" } } }),
})).status, 403);
const stillLinked = [second, first][activeIdx];
await clock.update({ usedMs: BASE_TIME + 600_000, active: null });
const last = await call("requestExtension", stillLinked.token);
assert.equal((await call("decideExtension", owner, { profileId, requestId: last.id, minutes: 0 })).status, "declined");
await assert.rejects(call("requestExtension", stillLinked.token), /FAILED_PRECONDITION/);
assert.equal(kstDay(Date.parse("2026-12-10T14:59:59Z")), "2026-12-10");
assert.equal(kstDay(Date.parse("2026-12-10T15:00:00Z")), "2026-12-11");
const yesterday = kstDay(Date.now() - 86_400_000);
await db.doc(`profiles/${profileId}/extensionRequests/yesterday`).set({ day: yesterday, status: "pending" });
await assert.rejects(call("decideExtension", owner, { profileId, requestId: "yesterday", minutes: 15 }), /FAILED_PRECONDITION/);
console.log("PASS: linking, separate roles, one session, book mark, one approval, outbox, answer receipt, KST, revocation and Rules");
