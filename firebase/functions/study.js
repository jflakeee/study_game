import { HttpsError } from "firebase-functions/v2/https";

export const BASE_TIME = 30 * 60_000;
const LEASE_TIME = 30_000;
const dateFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

export function kstDay(now) {
  return dateFormat.format(new Date(now));
}

export function requireCondition(condition, code, message) {
  if (!condition) throw new HttpsError(code, message);
}

export function identifier(value) {
  requireCondition(typeof value === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(value),
    "invalid-argument", "올바른 작업 번호를 사용해 주세요.");
  return value;
}

export function newDay() {
  return { subject: null, usedMs: 0, extraMs: 0, active: null, pendingId: null };
}

export function remaining(day) {
  return Math.max(0, BASE_TIME + day.extraMs - day.usedMs);
}

export function currentLease(day, now) {
  return day.active && now >= day.active.checkedAt && now - day.active.checkedAt < LEASE_TIME
    ? day.active : null;
}

export function checkLease(day, uid, sessionId, now, release = false) {
  const active = currentLease(day, now);
  requireCondition(active && active.uid === uid && active.id === sessionId,
    "failed-precondition", "학습 연결이 끝났어요. 다시 열어 주세요.");
  const usedMs = day.usedMs + Math.min(remaining(day), now - active.checkedAt);
  const next = { ...day, usedMs, active: { ...active, checkedAt: now } };
  if (release || !remaining(next)) next.active = null;
  return next;
}

export function safeState(day, dayId, uid) {
  return {
    day: dayId, subject: day.subject, remainingMs: remaining(day), usedMs: day.usedMs,
    active: day.active?.uid === uid,
  };
}

export function ballQuestion(instance, moved = null, version = 0, solved = false) {
  const answer = 9 - moved;
  return { instance, moved, version, solved,
    options: moved === null ? [] : [answer - 1, answer, answer + 1] };
}
