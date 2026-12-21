"use strict";

const practiceDatabaseName = "storybook-synthetic-practice";
const practiceDatabaseVersion = 2;
const studyClockKey = "festival-clock";
const studyProgressKey = "study-progress";
const guestKey = "guest-session";
const guestLifetime = 7 * 86400000;
const sessions = new WeakMap();
const practiceRewardKeys = [
  "festival", "ball", "state", "lantern-matching", "lantern-order",
  "paper-route", "festival-differences", "lantern-placement", "festival-collect",
  "festival-rhythm", "festival-timing",
];

function openPracticeStore() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(practiceDatabaseName, practiceDatabaseVersion);
    let blocked = false;
    request.onupgradeneeded = event => {
      const store = event.oldVersion === 0
        ? request.result.createObjectStore("practice")
        : request.transaction.objectStore("practice");
      const legacyEarned = new Set();
      const cursorRequest = store.openCursor();
      const now = Date.now();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (!cursor) {
          const existing = store.get(studyProgressKey);
          existing.onsuccess = () => {
            if (!existing.result) store.put({ legacyEarned: [...legacyEarned] }, studyProgressKey);
          };
          return;
        }
        if (cursor.key === studyClockKey) cursor.update(migrateStudyClock(cursor.value, now));
        if (practiceRewardKeys.includes(cursor.key)) {
          for (const key of cursor.value.earned ?? []) legacyEarned.add(key);
        }
        cursor.continue();
      };
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      if (blocked) return database.close();
      const check = () => practiceTransaction(database, [studyClockKey, studyProgressKey], () => {});
      const session = { check };
      sessions.set(database, session);
      check().then(() => {
        const recheck = () => {
          if (!document.hidden) check().catch(() => {});
        };
        document.addEventListener("visibilitychange", recheck);
        window.addEventListener("pageshow", recheck);
        resolve(database);
      }, reject);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Study storage upgrade is blocked"));
    };
  });
}

// Old versions stored some study times precisely and others only by Seoul calendar day.
function previousStudyTime(records, now) {
  const clock = records.get(studyClockKey);
  const progress = records.get(studyProgressKey);
  const dates = [clock?.active?.checkedAt, clock?.active?.startedAt];
  for (const subject of Object.values(progress?.bookmarks ?? {})) {
    for (const mark of Object.values(subject)) dates.push(mark.at);
  }
  for (const concept of Object.values(progress?.concepts ?? {})) {
    for (const answer of Object.values(concept.first ?? {})) dates.push(answer.at);
  }
  const exact = Math.max(...dates.filter(Number.isFinite));
  const day = Math.max(clock?.day ?? -Infinity, ...Object.keys(progress?.days ?? {}).map(Number));
  if (Number.isFinite(day) && (!Number.isFinite(exact) || studyDay(exact) < day)) {
    return Math.min(now, endOfStudyDay(day) - 1);
  }
  // An undated legacy record gets one migration window, never extended by reading.
  return Number.isFinite(exact) ? Math.min(now, exact) : now;
}

// Apply a synchronous change only after every record has been read under the same lock.
function practiceTransaction(database, keys, apply, mode = "readwrite") {
  return new Promise((resolve, reject) => {
    // Reads may need to clear an expired guest before returning any values.
    const transaction = database.transaction("practice", "readwrite");
    const store = transaction.objectStore("practice");
    const records = new Map();
    const uniqueKeys = [...new Set([...keys, guestKey])];
    const session = sessions.get(database);
    let guest;
    let stale = false;
    let result;
    let failure;
    for (const key of uniqueKeys) {
      const request = store.get(key);
      request.onsuccess = () => {
        records.set(key, request.result);
        if (records.size !== uniqueKeys.length) return;
        try {
          const now = Date.now();
          guest = records.get(guestKey);
          if (!guest || !Number.isFinite(guest.lastStudyAt)) {
            guest = { id: crypto.randomUUID(), lastStudyAt: previousStudyTime(records, now) };
            store.put(guest, guestKey);
          }
          if (now >= guest.lastStudyAt + guestLifetime) {
            store.clear();
            records.clear();
            guest = { id: crypto.randomUUID(), lastStudyAt: now };
            store.put(guest, guestKey);
          }
          // A stale tab must never write its in-memory answers back after expiry.
          if (session?.id && session.id !== guest.id) {
            stale = true;
            return;
          }
          records.delete(guestKey);
          result = apply(records, (key, value) => {
            if (mode === "readonly" || value === records.get(key)) return;
            if (key === studyClockKey && (value?.active || value?.used > (records.get(key)?.used ?? 0))) {
              guest = { ...guest, lastStudyAt: now };
              store.put(guest, guestKey);
            }
            store.put(value, key);
          });
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    }
    transaction.oncomplete = () => {
      if (stale) {
        location.reload();
        reject(new Error("Guest record expired"));
        return;
      }
      if (session) {
        session.id = guest.id;
        clearTimeout(session.timer);
        session.timer = setTimeout(() => session.check().catch(() => {}),
          Math.max(0, Math.min(guestLifetime, guest.lastStudyAt + guestLifetime - Date.now())));
      }
      resolve(result);
    };
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("Study save aborted"));
  });
}

function readPracticeRecords(database, keys) {
  return practiceTransaction(database, keys, records => records, "readonly");
}

function changePracticeState(database, key, update) {
  return practiceTransaction(database, [key], (records, put) => {
    const next = update(records.get(key));
    put(key, next);
    return next;
  });
}

function readPracticeRewards(database) {
  return readPracticeRecords(database, [studyProgressKey]).then(records => {
    const progress = records.get(studyProgressKey);
    return new Set([...(progress?.legacyEarned ?? []), ...Object.keys(progress?.awards ?? {})]);
  });
}
