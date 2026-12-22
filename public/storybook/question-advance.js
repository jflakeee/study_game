"use strict";

function createQuestionAdvance(nextButton) {
  let active = false;
  let action;
  let timer;
  let startedAt;
  let remaining;

  // The button and the reading timer consume the same transition exactly once.
  function advanceNow() {
    if (!action || !active || document.hidden) return;
    clearTimeout(timer);
    timer = undefined;
    const advance = action;
    action = undefined;
    nextButton.hidden = true;
    void advance();
  }

  function sync() {
    nextButton.hidden = !action || !active || document.hidden;
    if (action && active && !document.hidden) {
      if (timer !== undefined) return;
      startedAt = performance.now();
      timer = setTimeout(() => {
        timer = undefined;
        if (!active || document.hidden) {
          remaining = 0;
          return;
        }
        advanceNow();
      }, remaining);
    } else if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      remaining = Math.max(0, remaining - (performance.now() - startedAt));
    }
  }

  nextButton.addEventListener("click", advanceNow);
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
    schedule(advance, label = "바로 다음으로") {
      action = undefined;
      sync();
      nextButton.textContent = label;
      remaining = 3000;
      action = advance;
      sync();
    },
  };
}
