"use strict";

const sceneDescriptions = {
  token: {
    object: "토큰",
    labels: ["놓인 곳", "옮긴 곳"],
    setup: "토큰이 놓여 있어요.",
    change: "토큰이 옮겨졌어요.",
    result: "놓인 곳에 남은 토큰을 살펴보세요.",
  },
  friend: {
    object: "종이 조각",
    labels: ["조각 상자", "축제 깃발"],
    setup: "깃발을 꾸밀 종이 조각이 상자에 있어요.",
    change: "종이 조각을 깃발로 옮겼어요.",
    result: "상자에 남은 종이 조각을 살펴보세요.",
  },
  ball: {
    object: "종이등",
    labels: ["종이등 상자", "축제 길"],
    setup: "등을 몇 개 옮길지 숫자 종이공으로 정해요.",
    change: "종이공에서 나온 수만큼 등을 옮겼어요.",
    result: "상자에 남은 종이등을 살펴보세요.",
  },
  doctor: {
    object: "사람",
    labels: ["대기실", "진료실"],
    setup: "대기실에 진료를 기다리는 사람이 있어요.",
    change: "일부가 진료실로 들어갔어요.",
    result: "대기실에 남은 사람을 살펴보세요.",
  },
  lantern: {
    object: "종이등",
    labels: ["종이등 상자", "안내판 길"],
    setup: "상자에 종이등이 있어요.",
    change: "종이등을 안내판 길로 옮겼어요.",
    result: "상자에 남은 종이등을 살펴보세요.",
  },
  post: {
    object: "초대장",
    labels: ["보낼 초대장", "보낸 초대장"],
    setup: "우체국 책상 위에 초대장이 있어요.",
    change: "부친 초대장이 오른쪽으로 옮겨졌어요.",
    result: "아직 보내지 않은 초대장을 살펴보세요.",
  },
};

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
  const lanternScene = theme === "lantern" || theme === "ball";
  const friendScene = theme === "friend";
  const postScene = theme === "post";
  const paperScene = postScene || lanternScene || doctorScene || friendScene;
  const description = sceneDescriptions[theme];
  canvas.parentElement.toggleAttribute("data-paper-festival", lanternScene);
  canvas.parentElement.toggleAttribute("data-paper-post", postScene);
  canvas.parentElement.toggleAttribute("data-paper-clinic", doctorScene);
  canvas.parentElement.toggleAttribute("data-paper-friend", friendScene);
  const context = canvas.getContext("2d");
  let snapshot;
  let frame = 0;
  const explorer = doctorScene ? document.querySelector("#doctor-explore") : null;
  const people = doctorScene ? document.querySelector("#doctor-people") : null;
  let describedSnapshot;
  let describedTarget;
  let staticMode = !context;
  function positions(state) {
    const columns = postScene && state.entities.length <= 4 ? 2 : 3;
    return Object.fromEntries(state.entities.map(({ id, zone }, index) => {
      if (postScene) {
        if (zone === "removed") return [id, [.73 + index % 2 * .15, .42 + Math.floor(index / 2) * .27]];
        const x = columns === 2 ? .19 + index % 2 * .25 : .15 + index % 3 * .17;
        const y = state.entities.length <= 6 ? .34 + Math.floor(index / columns) * .32 : .25 + Math.floor(index / columns) * .25;
        return [id, [x, y]];
      }
      if (lanternScene) return [id, zone === "removed"
        ? [.73 + index % 2 * .15, .41 + Math.floor(index / 2) * .27]
        : [.15 + index % 3 * .17, .27 + Math.floor(index / 3) * .245]];
      if (state.entities.length > 5) return [id, zone === "removed"
        ? [.75 + index % 2 * .16, .32 + Math.floor(index / 2) * .36]
        : [.13 + index % 3 * .205, .18 + Math.floor(index / 3) * .32]];
      return [id, zone === "removed" ? [.815, .50] : [.13 + index % 3 * .205, .31 + Math.floor(index / 3) * .39]];
    }));
  }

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

  function drawInvitation(size, opening) {
    const w = size * 1.18;
    const h = size * .78;
    context.fillStyle = "#76503744";
    context.beginPath();
    context.roundRect(-w + size * .08, -h + size * .17, w * 2, h * 2, size * .09);
    context.fill();

    context.fillStyle = "#efc27f";
    context.strokeStyle = "#88563c";
    context.lineWidth = Math.max(1, size * .064);
    context.beginPath();
    context.roundRect(-w, -h, w * 2, h * 2, size * .09);
    context.fill();
    context.stroke();

    context.fillStyle = "#f7d499";
    context.beginPath();
    context.moveTo(-w + size * .07, h - size * .05);
    context.lineTo(0, -h * .35);
    context.lineTo(w - size * .07, h - size * .05);
    context.closePath();
    context.fill();
    context.strokeStyle = "#b37b52";
    context.stroke();

    const hinge = -h + size * .05;
    const flap = Math.cos(opening * Math.PI * .90);
    context.fillStyle = flap < 0 ? "#f6dca8" : "#fff0c7";
    context.beginPath();
    context.moveTo(-w + size * .06, hinge);
    context.lineTo(0, hinge + (h * .35 - hinge) * flap);
    context.lineTo(w - size * .06, hinge);
    context.closePath();
    context.fill();
    context.stroke();

    if (flap > 0) {
      context.fillStyle = "#a74439";
      context.beginPath();
      context.ellipse(0, hinge + (h * .28 - hinge) * flap, size * .18,
        size * .18 * flap, 0, 0, 2 * Math.PI);
      context.fill();
    }
  }

  function draw(layout, highlighted, strength = 0) {
    const width = canvas.width;
    const height = canvas.height;
    context.clearRect(0, 0, width, height);
    if (paperScene) {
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
    for (const [id, [x, y, angle, opening]] of Object.entries(layout)) {
      const size = lanternScene ? Math.min(height * .085, width * .051)
        : height * (snapshot.entities.length > 5 ? .093 : .115);
      context.save();
      context.translate(x * width, y * height);
      if (postScene) {
        if (angle) context.rotate(angle);
        const limit = snapshot.entities.length <= 4 ? .07 : .053;
        const invitationSize = Math.min(height * .142, width * limit);
        if (id === highlighted) {
          context.globalAlpha = strength;
          context.beginPath();
          context.roundRect(-invitationSize * 1.37, -invitationSize * .99,
            invitationSize * 2.74, invitationSize * 1.98, invitationSize * .24);
          context.fillStyle = "#ffe6a0";
          context.strokeStyle = "#a34d2b";
          context.lineWidth = Math.max(2, invitationSize * .13);
          context.fill();
          context.stroke();
          context.globalAlpha = 1;
        }
        drawInvitation(invitationSize, opening ?? (id === highlighted ? strength : 0));
        context.restore();
        continue;
      }
      if (lanternScene) {
        const moved = snapshot.entities.find(item => item.id === id)?.zone === "removed";
        drawLantern(size, moved && x >= .62);
        context.restore();
        continue;
      }
      if (doctorScene) {
        const shape = (fill, points) => {
          context.fillStyle = fill;
          context.beginPath();
          for (const [index, [x, y]] of points.entries()) {
            if (index) context.lineTo(x * size, y * size);
            else context.moveTo(x * size, y * size);
          }
          context.closePath();
          context.fill();
        };
        shape("#5b7f77", [[-.38,-.05],[.38,-.05],[.72,.65],[.38,.67],[.3,1],[-.28,1],[-.35,.68],[-.73,.63]]);
        shape("#98b9ab", [[-.38,-.04],[.08,0],[.22,.98],[-.27,.98],[-.39,.64],[-.71,.63]]);
        shape("#edbb90", [[-.44,-.63],[-.18,-.98],[.32,-.94],[.48,-.64],[.34,-.18],[-.17,-.1],[-.42,-.25]]);
        shape("#724b36", [[-.45,-.65],[-.18,-.99],[.32,-.96],[.48,-.66],[.2,-.76],[-.12,-.53]]);
        context.fillStyle = "#442f28";
        context.fillRect(-size * .22, -size * .45, size * .08, size * .09);
        context.fillRect(size * .17, -size * .45, size * .08, size * .09);
        context.restore();
        continue;
      }
      if (friendScene) {
        context.rotate(.17);
        context.fillStyle = "#b97560";
        context.fillRect(-size * .57, -size * .6, size * 1.14, size * 1.2);
        context.fillStyle = "#f1b978";
        context.beginPath();
        context.moveTo(-size * .57, -size * .6);
        context.lineTo(size * .57, -size * .6);
        context.lineTo(-size * .57, size * .6);
        context.fill();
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
    const { labels, object } = description;
    for (const [zone, label] of [["stage", labels[0]], ["removed", labels[1]]]) {
      const group = document.createElement("div");
      const tokens = document.createElement("div");
      tokens.className = "fallback-items";
      group.textContent = label;
      if (doctorScene || paperScene) {
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", label);
      }
      for (const entity of snapshot.entities.filter((item) => item.zone === zone)) {
        const token = document.createElement("span");
        token.textContent = object;
        if (postScene || lanternScene || friendScene) {
          token.className = postScene ? "paper-invitation" : lanternScene ? "paper-lantern" : "paper-object paper-token";
          if (friendScene) token.dataset.piece = "diamond";
          token.setAttribute("role", "img");
          token.setAttribute("aria-label", object);
        }
        if (doctorScene) {
          token.className = "paper-object paper-token";
          token.dataset.piece = "person";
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
    frame = 0;
    canvas.hidden = staticMode;
    const accessibleGrid = !reviewMode && !doctorScene;
    fallback.hidden = !staticMode && !accessibleGrid;
    fallback.classList.toggle("sr-only", accessibleGrid && !staticMode);
    if (explorer) explorer.hidden = staticMode;
    const target = staticMode || accessibleGrid ? fallback : people;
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
      const progress = Math.min(1, (now - start) / (postScene ? 870 : paperScene ? 520 : 430));
      const ease = paperScene ? (1 - Math.cos(progress * Math.PI)) / 2 : progress;
      const layout = Object.fromEntries(Object.entries(next).map(([id, target]) => {
        const from = previous[id];
        const arc = paperScene && from[0] !== target[0] ? Math.sin(progress * Math.PI) : 0;
        return [id, [
          from[0] + ease * (target[0] - from[0]),
          from[1] + ease * (target[1] - from[1]) - arc * .1,
          postScene ? -.16 * arc : 0,
          postScene ? .86 * arc : 0,
        ]];
      }));
      draw(layout);
      if (progress < 1) frame = requestAnimationFrame(animate);
      else frame = 0;
    }
    frame = requestAnimationFrame(animate);
  }

  function countInvitations() {
    if (!postScene || !snapshot || staticMode || reducedMotion.matches || document.hidden) return;
    cancelAnimationFrame(frame);
    const layout = positions(snapshot);
    const ids = Object.keys(layout);
    const pace = 535;
    const start = performance.now();
    function pulse(now) {
      const elapsed = Math.max(0, now - start);
      const index = Math.floor(elapsed / pace);
      if (index >= ids.length) {
        draw(layout);
        frame = 0;
        return;
      }
      const strength = Math.sin(Math.PI * (elapsed % pace / pace));
      draw(layout, ids[index], strength);
      frame = requestAnimationFrame(pulse);
    }
    frame = requestAnimationFrame(pulse);
  }

  function resize() {
    if (staticMode || !snapshot) return;
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    // The next animation frame draws at the new size.
    if (!frame) render();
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
      : description[next.phase];
    render(previous);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const redraw = () => snapshot && render();
  document.addEventListener("visibilitychange", redraw);
  reducedMotion.addEventListener("change", redraw);

  return {
    update,
    countInvitations,
    replayFrom(setup) {
      if (snapshot) render(positions(setup));
    },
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
if (mode === "doctor-review") location.replace("index.html");
const ballMode = mode === "ball";
const practiceMode = mode === "practice" || festivalMode || ballMode;
let fixture = createFixture(5);
let sceneTheme = festivalMode ? "lantern" : "token";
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
  document.querySelector(".numerals").hidden = false;
  for (const button of numerals) button.addEventListener("click", () => {
    for (const entry of numerals) entry.setAttribute("aria-pressed", entry === button);
    document.querySelector("#selection").textContent = `${button.textContent} 버튼을 선택했어요.`;
  });
  showPhase(1);
  document.querySelector(".book").inert = false;
}
