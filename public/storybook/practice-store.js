"use strict";

const practiceDatabaseName = "storybook-synthetic-practice";
const practiceDatabaseVersion = 2;
const studyClockKey = "festival-clock";
const studyProgressKey = "study-progress";
const practiceRewardKeys = [
  "festival", "doctor-review", "ball", "state", "lantern-matching", "lantern-order",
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
      if (blocked) database.close();
      else resolve(database);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Study storage upgrade is blocked"));
    };
  });
}

// Apply a synchronous change only after every record has been read under the same lock.
function practiceTransaction(database, keys, apply, mode = "readwrite") {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("practice", mode);
    const store = transaction.objectStore("practice");
    const records = new Map();
    const uniqueKeys = [...new Set(keys)];
    let result;
    let failure;
    for (const key of uniqueKeys) {
      const request = store.get(key);
      request.onsuccess = () => {
        records.set(key, request.result);
        if (records.size !== uniqueKeys.length) return;
        try {
          result = apply(records, (key, value) => {
            if (value !== records.get(key)) store.put(value, key);
          });
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    }
    transaction.oncomplete = () => resolve(result);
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
