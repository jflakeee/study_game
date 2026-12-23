"use strict";

// A single, visible animation owns each transition. Replacing it invalidates its callback.
function createQuestionAdvance() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let active = true;
  let current;

  function cancel() {
    const job = current;
    current = undefined;
    if (!job) return;
    for (const animation of job.animations) animation.cancel();
    job.card.remove();
    job.source.classList.remove("study-result-source");
  }

  function sync() {
    const job = current;
    if (!job) return;
    const paused = !active || document.hidden;
    if (!paused && job.finished) {
      cancel();
      void job.advance?.();
      return;
    }
    if (job.paused === paused) return;
    job.paused = paused;
    job.card.hidden = paused;
    job.source.classList.toggle("study-result-source", !paused);
    for (const animation of job.animations) {
      if (paused && animation.playState === "running") animation.pause();
      if (!paused && animation.playState === "paused") animation.play();
    }
  }

  function play(source, kind, title, detail, advance) {
    cancel();
    const card = document.createElement("div");
    card.className = "study-result";
    card.dataset.result = kind;
    // The original live region remains the single announcement for assistive technology.
    card.setAttribute("aria-hidden", "true");
    const badge = document.createElement("span");
    badge.className = "study-result-mark";
    const copy = document.createElement("div");
    const heading = document.createElement("strong");
    const description = document.createElement("span");
    heading.textContent = title;
    description.textContent = detail;
    copy.append(heading, description);
    card.append(badge, copy);
    document.body.append(card);

    const job = { source, card, advance, animations: [], finished: false };
    current = job;
    function complete() {
      if (current !== job) return;
      job.finished = true;
      sync();
    }

    if (!card.animate) {
      requestAnimationFrame(complete);
      return;
    }
    // A short, stationary version preserves reading time with reduced motion.
    const duration = Math.min(2250, (kind === "correct" ? 1120 : 1360) + detail.length * 17);
    const motion = card.animate(reduced.matches ? [{ opacity: 1 }, { opacity: 1 }] : [
      { opacity: 0, transform: "translateY(14px) scale(.94)" },
      { opacity: 1, transform: "translateY(-2px) scale(1.015)", offset: .13 },
      { opacity: 1, transform: "none", offset: .22 },
      { opacity: 1, transform: "none", offset: .86 },
      { opacity: 0, transform: "translateY(-8px) scale(.985)" },
    ], { id: "study-result", duration, easing: "linear", fill: "both" });
    job.animations.push(motion);
    if (!reduced.matches) {
      job.animations.push(badge.animate([
        { transform: "perspective(160px) rotateY(-78deg) rotate(-18deg) scale(.54)" },
        { transform: "perspective(160px) rotateY(9deg) rotate(6deg) scale(1.09)", offset: .66 },
        { transform: "none" },
      ], { duration: 430, easing: "ease-out" }));
    }
    // A cancelled effect must not strand a saved answer. A replaced job is ignored.
    motion.finished.then(complete, complete);
    sync();
  }

  reduced.addEventListener("change", () => {
    if (reduced.matches && current) {
      for (const animation of current.animations) animation.effect?.setKeyframes?.([{ opacity: 1 }, { opacity: 1 }]);
    }
  });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pageshow", sync);
  return {
    play, cancel,
    get playing() { return Boolean(current); },
    setActive(value) { active = value; sync(); },
  };
}
