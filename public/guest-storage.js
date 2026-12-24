"use strict";

// Scope cleanup to one guest game. Never clear a site's entire storage.
function guestStorage(key) {
  const lifetime = 7 * 86400000;
  let timer,
    previous,
    expired = false;

  const quiz = key === "study-game-state-v1";
  function lastActivity(value) {
    if (!quiz) return Date.parse(value.attempts?.at?.(-1)?.at);
    let latest = -Infinity;
    for (const entries of [value.attempts, value.course?.events]) {
      if (!Array.isArray(entries)) continue;
      for (const event of entries) {
        const time = typeof event?.at === "string" ? Date.parse(event.at) : NaN;
        if (time > latest) latest = time;
      }
    }
    return latest;
  }
  function check() {
    if (expired) return false;
    const raw = localStorage.getItem(key);
    let value;
    try {
      value = JSON.parse(raw);
    } catch {
      value = null;
    }
    clearTimeout(timer);
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const now = Date.now();
      if (
        quiz &&
        (value.version !== 1 ||
          (value.course !== undefined && value.course?.schema !== 1))
      ) {
        previous = true;
        return true;
      }
      const lastAnswer = lastActivity(value);
      let last = Number.isFinite(lastAnswer) ? lastAnswer : value.lastStudyAt;
      if (!Number.isFinite(last)) {
        // Legacy picture math has only a session timestamp or a daily total.
        const lastSession = Date.parse(value.lastSession?.at);
        const daily = Date.parse(value.daily?.date + "T23:59:59");
        last =
          Number.isFinite(daily) &&
          value.daily.stars > 0 &&
          !(lastSession >= daily - 86400000)
            ? daily
            : lastSession;
        value.lastStudyAt = last = Number.isFinite(last)
          ? Math.min(now, last)
          : now;
        localStorage.setItem(key, JSON.stringify(value));
      }
      const remaining = last + lifetime - now;
      if (remaining <= 0) {
        localStorage.removeItem(key);
        value = null;
      } else {
        timer = setTimeout(recheck, Math.min(remaining, lifetime));
      }
    }
    if (previous && !value) {
      expired = true;
      location.reload();
      return false;
    }
    previous = Boolean(value);
    return true;
  }

  function recheck() {
    try {
      check();
    } catch {
      /* Browser storage may be disabled. */
    }
  }
  window.addEventListener("pageshow", recheck);
  document.addEventListener("visibilitychange", recheck);
  window.addEventListener("storage", (event) => {
    if (event.key === key && event.newValue === null && previous) {
      expired = true;
      location.reload();
    } else if (event.key === key || event.key === null) recheck();
  });
  document.addEventListener(
    "click",
    (event) => {
      recheck();
      if (expired) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
  return {
    getItem() {
      return check() ? localStorage.getItem(key) : null;
    },
    setItem(name, raw) {
      if (name !== key || !check())
        throw new Error("Guest storage unavailable");
      const value = JSON.parse(raw);
      const last = lastActivity(value);
      value.lastStudyAt = Number.isFinite(last)
        ? last
        : (value.lastStudyAt ?? Date.now());
      localStorage.setItem(key, JSON.stringify(value));
      recheck();
    },
  };
}
