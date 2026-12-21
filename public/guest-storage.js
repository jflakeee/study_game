"use strict";

// Scope cleanup to one guest game. Never clear a site's entire storage.
function guestStorage(key) {
  const lifetime = 7 * 86400000;
  let timer, previous, expired = false;

  function check() {
    if (expired) return false;
    const raw = localStorage.getItem(key);
    let value;
    try { value = JSON.parse(raw); } catch { value = null; }
    clearTimeout(timer);
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const now = Date.now();
      const lastAnswer = Date.parse(value.attempts?.at?.(-1)?.at);
      let last = Number.isFinite(lastAnswer) ? lastAnswer : value.lastStudyAt;
      if (!Number.isFinite(last)) {
        // Legacy picture math has only a session timestamp or a daily total.
        const lastSession = Date.parse(value.lastSession?.at);
        const daily = Date.parse(value.daily?.date + "T23:59:59");
        last = Number.isFinite(daily) && value.daily.stars > 0 && !(lastSession >= daily - 86400000)
          ? daily : lastSession;
        value.lastStudyAt = last = Number.isFinite(last) ? Math.min(now, last) : now;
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
    try { check(); } catch { /* Browser storage may be disabled. */ }
  }
  window.addEventListener("pageshow", recheck);
  document.addEventListener("visibilitychange", recheck);
  window.addEventListener("storage", event => {
    if (event.key === key && event.newValue === null && previous) {
      expired = true;
      location.reload();
    } else if (event.key === key || event.key === null) recheck();
  });
  document.addEventListener("click", event => {
    recheck();
    if (expired) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  return {
    getItem() {
      return check() ? localStorage.getItem(key) : null;
    },
    setItem(name, raw) {
      if (name !== key || !check()) throw new Error("Guest storage unavailable");
      const value = JSON.parse(raw);
      const last = Date.parse(value.attempts?.at?.(-1)?.at);
      value.lastStudyAt = Number.isFinite(last) ? last : value.lastStudyAt ?? Date.now();
      localStorage.setItem(key, JSON.stringify(value));
      recheck();
    },
  };
}
