"use strict";

const paperReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const paperMotions = new WeakMap();

function createPaperSceneEntry(threshold = .35) {
  let target;
  let play;
  let inView = false;
  let pending = false;
  let timer;

  function refresh() {
    if (!pending || !inView || document.hidden || paperReducedMotion.matches) {
      clearTimeout(timer);
      timer = undefined;
      return;
    }
    if (timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (document.hidden || paperReducedMotion.matches || !inView) return;
      pending = false;
      play();
    }, 260);
  }

  const observer = typeof IntersectionObserver === "function" && new IntersectionObserver(entries => {
    const entry = entries.findLast(candidate => candidate.target === target);
    if (!entry) return;
    inView = entry.intersectionRatio >= threshold;
    refresh();
  }, { threshold });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && play) pending = true;
    refresh();
  });
  paperReducedMotion.addEventListener("change", refresh);

  return (element, action) => {
    if (observer) observer.disconnect();
    target = element;
    play = action;
    inView = !observer;
    pending = true;
    refresh();
    if (observer) observer.observe(element);
  };
}

function stopPaperMotion(piece) {
  paperMotions.get(piece)?.cancel();
}

function playPaperMotion(piece, keyframes, options) {
  if (!piece?.animate || paperReducedMotion.matches || document.hidden) return;
  stopPaperMotion(piece);

  const motion = piece.animate(keyframes, options);
  paperMotions.set(piece, motion);
  const stop = () => motion.cancel();
  const stopWhenHidden = () => { if (document.hidden) stop(); };
  paperReducedMotion.addEventListener("change", stop);
  document.addEventListener("visibilitychange", stopWhenHidden);
  motion.finished.catch(() => {}).finally(() => {
    if (paperMotions.get(piece) === motion) paperMotions.delete(piece);
    paperReducedMotion.removeEventListener("change", stop);
    document.removeEventListener("visibilitychange", stopWhenHidden);
  });
}

function playPaperFold(piece, delay = 0) {
  playPaperMotion(piece, [
    { transform: "perspective(260px) rotateX(-72deg)", transformOrigin: "center bottom" },
    { transform: "perspective(260px) rotateX(8deg)", transformOrigin: "center bottom", offset: .63 },
    { transform: "perspective(260px) rotateX(-3deg)", transformOrigin: "center bottom", offset: .82 },
    { transform: "perspective(260px) rotateX(0deg)", transformOrigin: "center bottom" },
  ], { duration: 1000, delay, fill: "backwards", easing: "ease-out" });
}

function playPaperArrival(piece, previousBounds) {
  if (!piece) return;
  stopPaperMotion(piece);
  const next = piece.getBoundingClientRect();
  const x = previousBounds ? previousBounds.left - next.left : 0;
  const y = previousBounds ? previousBounds.top - next.top : 0;
  playPaperMotion(piece, [
    { transform: `translate(${x}px, ${y}px) rotateX(-38deg)` },
    { transform: `translate(${x * .13}px, ${y * .13}px) rotateX(7deg)`, offset: .78 },
    { transform: "translate(0, 0) rotateX(0deg)" },
  ], { duration: 320, easing: "cubic-bezier(.2,.7,.25,1)" });
}
