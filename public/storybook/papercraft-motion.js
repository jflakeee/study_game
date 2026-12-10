"use strict";

const paperReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function playPaperArrival(piece, previousBounds) {
  if (!piece?.animate || paperReducedMotion.matches || document.hidden) return;
  const next = piece.getBoundingClientRect();
  const x = previousBounds ? previousBounds.left - next.left : 0;
  const y = previousBounds ? previousBounds.top - next.top : 0;
  const motion = piece.animate([
    { transform: `translate(${x}px, ${y}px) rotateX(-38deg)` },
    { transform: `translate(${x * .13}px, ${y * .13}px) rotateX(7deg)`, offset: .78 },
    { transform: "translate(0, 0) rotateX(0deg)" },
  ], { duration: 320, easing: "cubic-bezier(.2,.7,.25,1)" });
  const stop = () => motion.cancel();
  const stopWhenHidden = () => { if (document.hidden) stop(); };
  paperReducedMotion.addEventListener("change", stop);
  document.addEventListener("visibilitychange", stopWhenHidden);
  motion.finished.catch(() => {}).finally(() => {
    paperReducedMotion.removeEventListener("change", stop);
    document.removeEventListener("visibilitychange", stopWhenHidden);
  });
}
