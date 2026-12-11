"use strict";

function createQuestionAdvance() {
  let active = false;
  let action;
  let timer;
  let startedAt;
  let remaining;

  function sync() {
    if (action && active && !document.hidden) {
      if (timer !== undefined) return;
      startedAt = performance.now();
      timer = setTimeout(() => {
        timer = undefined;
        if (!active || document.hidden) {
          remaining = 0;
          return;
        }
        const advance = action;
        action = undefined;
        void advance();
      }, remaining);
    } else if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      remaining = Math.max(0, remaining - (performance.now() - startedAt));
    }
  }

  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => {
    action = undefined;
    sync();
  });

  return {
    setActive(value) {
      active = value;
      sync();
    },
    schedule(advance) {
      action = undefined;
      sync();
      remaining = 3000;
      action = advance;
      sync();
    },
  };
}
