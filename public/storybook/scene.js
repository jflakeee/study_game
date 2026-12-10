"use strict";

function createFixture(tokenCount, movedCount = 1) {
  return [1, 2, 3].map((revision) => Object.freeze({
    revision,
    phase: ["setup", "change", "result"][revision - 1],
    entities: Object.freeze(Array.from({ length: tokenCount }, (_, i) => Object.freeze({
      id: `token-0${i + 1}`,
      zone: revision > 1 && i < movedCount ? "removed" : "stage",
    }))),
  }));
}

function mountScene(canvas, fallback, summary, reducedMotion, reviewMode, theme) {
  const doctorScene = theme === "doctor";
  const lanternScene = theme === "lantern";
  canvas.parentElement.toggleAttribute("data-paper-festival", lanternScene);
  const context = canvas.getContext("2d");
  let snapshot;
  let frame = 0;
  const explorer = doctorScene ? document.querySelector("#doctor-explore") : null;
  const people = doctorScene ? document.querySelector("#doctor-people") : null;
  let describedSnapshot;
  let describedTarget;
  let staticMode = !context;
  const positions = (state) => Object.fromEntries(state.entities.map(({ id, zone }, index) => [
    id, lanternScene
      ? zone === "removed"
        ? [.73 + index % 2 * .15, .41 + Math.floor(index / 2) * .27]
        : [.15 + index % 3 * .17, .27 + Math.floor(index / 3) * .245]
      : state.entities.length > 5
      ? zone === "removed"
        ? [0.75 + index % 2 * 0.16, 0.32 + Math.floor(index / 2) * 0.36]
        : [0.13 + index % 3 * 0.205, 0.18 + Math.floor(index / 3) * 0.32]
      : zone === "removed" ? [0.815, 0.50] : [0.13 + index % 3 * 0.205, 0.31 + Math.floor(index / 3) * 0.39],
  ]));

  function drawLantern(size, lit) {
    const w = size * .75;
    const top = -size;
    const bottom = size;
    context.fillStyle = "#6c3c2740";
    context.beginPath();
    context.ellipse(0, bottom + size * .14, w * 1.12, size * .23, 0, 0, 2 * Math.PI);
    context.fill();

    context.beginPath();
    context.moveTo(-w * .7, top);
    context.lineTo(w * .7, top);
    context.lineTo(w, top + size * .36);
    context.lineTo(w, bottom - size * .28);
    context.lineTo(w * .65, bottom);
    context.lineTo(-w * .65, bottom);
    context.lineTo(-w, bottom - size * .28);
    context.lineTo(-w, top + size * .36);
    context.closePath();
    context.fillStyle = "#a64432";
    context.fill();
    context.strokeStyle = "#71351f";
    context.lineWidth = Math.max(1, size * .085);
    context.stroke();

    const panel = context.createLinearGradient(-w * .65, 0, w * .65, 0);
    panel.addColorStop(0, "#dfa06a");
    panel.addColorStop(.28, lit ? "#ffe3a2" : "#f6bd83");
    panel.addColorStop(.58, lit ? "#fff1c3" : "#ffdaa0");
    panel.addColorStop(1, "#d4814d");
    context.fillStyle = panel;
    context.fillRect(-w * .62, top + size * .24, w * 1.24, size * 1.5);
    context.strokeStyle = "#8342294c";
    for (const edge of [-.35, .35]) {
      context.beginPath();
      context.moveTo(w * edge, top + size * .29);
      context.lineTo(w * edge, bottom - size * .3);
      context.stroke();
    }
    context.fillStyle = "#753b2e";
    context.fillRect(-w * .59, top - size * .08, w * 1.18, size * .16);
    context.fillRect(-w * .59, bottom - size * .05, w * 1.18, size * .16);
  }

  function draw(layout) {
    const width = canvas.width;
    const height = canvas.height;
    context.clearRect(0, 0, width, height);
    if (lanternScene) {
      for (const [x, w, fill] of [[.045, .55, "#fff0d8e8"], [.625, .325, "#f1ecd8df"]]) {
        context.beginPath();
        context.roundRect(x * width, height * .08, w * width, height * .84, Math.min(width, height) * .045);
        context.fillStyle = fill;
        context.fill();
        context.strokeStyle = "#866144";
        context.lineWidth = Math.max(1, width / 450);
        context.stroke();
      }
    } else {
      context.fillStyle = "#dedac7";
      context.fillRect(0, 0, width * .66, height);
      context.fillStyle = "#e9ddc1";
      context.fillRect(width * .67, 0, width * .33, height);
    }
    for (const [id, [x, y]] of Object.entries(layout)) {
      const size = lanternScene ? Math.min(height * .085, width * .051)
        : height * (snapshot.entities.length > 5 ? .093 : .115);
      context.save();
      context.translate(x * width, y * height);
      if (lanternScene) {
        const moved = snapshot.entities.find(item => item.id === id)?.zone === "removed";
        drawLantern(size, moved && x >= .62);
        context.restore();
        continue;
      }
      if (doctorScene) {
        context.fillStyle = "#f3d8b5";
        context.strokeStyle = "#3d4744";
        context.lineWidth = Math.max(1, width / 450);
        context.beginPath();
        context.arc(0, -size * .5, size * .42, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.fillStyle = "#93afa2";
        context.fillRect(-size * .65, 0, size * 1.3, size * .9);
        context.strokeRect(-size * .65, 0, size * 1.3, size * .9);
        context.restore();
        continue;
      }
      context.fillStyle = "#8da875";
      context.fillRect(-size, -size, 2 * size, 2 * size);
      context.fillStyle = "#d2e3ad";
      context.beginPath();
      context.moveTo(-size, -size);
      context.lineTo(size, -size);
      context.lineTo(-size, size);
      context.fill();
      context.strokeStyle = "#384d30";
      context.lineWidth = Math.max(1, width / 450);
      context.strokeRect(-size, -size, 2 * size, 2 * size);
      context.restore();
    }
  }

  function showStatic(target) {
    if (reviewMode) {
      const list = document.createElement("ul");
      for (const [zone, label] of [["stage", "놓인 곳"], ["removed", "옮긴 곳"]]) {
        const entry = document.createElement("li");
        const count = snapshot.entities.filter((entity) => entity.zone === zone).length;
        entry.textContent = `${label} · 토큰 ${count}개`;
        list.append(entry);
      }
      target.replaceChildren(list);
      return;
    }
    const zones = document.createDocumentFragment();
    const labels = doctorScene ? ["대기실", "진료실"] : lanternScene ? ["종이등 상자", "안내판 길"] : ["놓인 곳", "옮긴 곳"];
    for (const [zone, label] of [["stage", labels[0]], ["removed", labels[1]]]) {
      const group = document.createElement("div");
      const tokens = document.createElement("div");
      tokens.className = "fallback-items";
      group.textContent = label;
      if (doctorScene) {
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", label);
      }
      for (const entity of snapshot.entities.filter((item) => item.zone === zone)) {
        const token = document.createElement("span");
        token.textContent = doctorScene ? "사람" : lanternScene ? "종이등" : "토큰";
        if (lanternScene) {
          token.className = "paper-lantern";
          token.setAttribute("role", "img");
          token.setAttribute("aria-label", "종이등");
        }
        if (doctorScene) {
          token.dataset.entity = entity.id;
          token.setAttribute("role", "img");
          token.setAttribute("aria-label", `${label}에 있는 사람`);
          token.tabIndex = 0;
        }
        tokens.append(token);
      }
      if (!tokens.childElementCount) tokens.textContent = "비어 있어요";
      group.append(tokens);
      zones.append(group);
    }
    target.replaceChildren(zones);
  }

  function render(previous) {
    cancelAnimationFrame(frame);
    canvas.hidden = staticMode;
    fallback.hidden = !staticMode;
    if (explorer) explorer.hidden = staticMode;
    const target = staticMode ? fallback : people;
    if (target && (describedSnapshot !== snapshot || describedTarget !== target)) {
      showStatic(target);
      describedSnapshot = snapshot;
      describedTarget = target;
    }
    if (staticMode) return;
    const next = positions(snapshot);
    if (!previous || reducedMotion.matches || document.hidden) {
      draw(next);
      return;
    }
    const start = performance.now();
    function animate(now) {
      const progress = Math.min(1, (now - start) / (lanternScene ? 350 : 430));
      const ease = lanternScene ? 1 - (1 - progress) ** 3 : progress;
      const layout = Object.fromEntries(Object.entries(next).map(([id, target]) => {
        const from = previous[id];
        const moved = lanternScene && from[0] !== target[0];
        return [id, [
          from[0] + ease * (target[0] - from[0]),
          from[1] + ease * (target[1] - from[1]) - (moved ? Math.sin(progress * Math.PI) * .1 : 0),
        ]];
      }));
      draw(layout);
      if (progress < 1) frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  }

  function resize() {
    if (staticMode || !snapshot) return;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    render();
  }

  function update(next, animateChange) {
    if (!["setup", "change", "result"].includes(next.phase)
      || new Set(next.entities.map(({ id }) => id)).size !== next.entities.length
      || next.entities.some(({ zone }) => zone !== "stage" && zone !== "removed")) {
      throw new Error("Invalid synthetic scene snapshot");
    }
    if (snapshot && snapshot.revision >= next.revision) return;
    const previous = next.phase === "change" && animateChange && snapshot ? positions(snapshot) : undefined;
    snapshot = next;
    const stageCount = next.entities.filter(({ zone }) => zone === "stage").length;
    summary.textContent = reviewMode
      ? `놓인 곳에 토큰 ${stageCount}개, 옮긴 곳에 ${next.entities.length - stageCount}개가 있어요.`
      : doctorScene
        ? { setup: "대기실에 진료를 기다리는 사람이 있어요.", change: "일부가 진료실로 들어갔어요.", result: "대기실에 남은 사람을 살펴보세요." }[next.phase]
        : lanternScene
        ? { setup: "상자에 종이등이 있어요.", change: "종이등을 안내판 길로 옮겼어요.", result: "상자에 남은 종이등을 살펴보세요." }[next.phase]
        : { setup: "토큰이 놓여 있어요.", change: "토큰이 옮겨졌어요.", result: "놓인 곳에 남은 토큰을 살펴보세요." }[next.phase];
    render(previous);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const redraw = () => snapshot && render();
  document.addEventListener("visibilitychange", redraw);
  reducedMotion.addEventListener("change", redraw);

  return {
    update,
    showStatic(enabled) {
      staticMode = enabled || !context;
      redraw();
      if (!staticMode) resize();
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", redraw);
      reducedMotion.removeEventListener("change", redraw);
    },
  };
}

const canvas = document.querySelector("#scene");
const fallback = document.querySelector("#fallback");
const summary = document.querySelector("#summary");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const mode = new URLSearchParams(location.search).get("mode");
const festivalMode = mode === "festival";
const doctorReview = mode === "doctor-review";
const ballMode = mode === "ball" || festivalMode;
const practiceMode = mode === "practice" || ballMode || doctorReview;
let fixture = createFixture(5);
let sceneTheme = doctorReview ? "doctor" : festivalMode ? "lantern" : "token";
const phases = Array.from(document.querySelectorAll("[data-phase]"));
const displayMode = document.querySelector("#static-view");
let renderer;
let phase = 0;

function showPhase(revision, animateChange = true) {
  if (!renderer || revision === 1 && phase !== 1) {
    renderer?.dispose();
    renderer = mountScene(canvas, fallback, summary, reducedMotion, !practiceMode, sceneTheme);
    renderer.showStatic(displayMode.checked);
    phase = 0;
  }
  if (revision < phase) return;
  renderer.update(fixture[revision - 1], animateChange);
  phase = revision;
  for (const button of phases) button.setAttribute("aria-pressed", Number(button.dataset.phase) === phase);
}

if (!practiceMode) {
  for (const button of phases) button.addEventListener("click", () => showPhase(Number(button.dataset.phase)));
}
displayMode.addEventListener("change", () => renderer.showStatic(displayMode.checked));
const numerals = Array.from(document.querySelectorAll(".numerals button"));
if (!practiceMode) {
  for (const button of numerals) button.addEventListener("click", () => {
    for (const entry of numerals) entry.setAttribute("aria-pressed", entry === button);
    document.querySelector("#selection").textContent = `${button.textContent} 버튼을 선택했어요.`;
  });
  showPhase(1);
}
