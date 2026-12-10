"use strict";

const collecting = new URLSearchParams(location.search).get("mode") === "collect";
const gameKey = collecting ? "festival-collect" : "festival-differences";
const taskId = `${gameKey}-01`;
const samplePicture = { art: "◆", label: "마름모" };
const comparisonTiles = [
  { id: "lanterns", position: "윗줄 왼쪽", art: "▰ ▰", label: "종이등 두 개", other: ["▰ ▰ ▰", "종이등 세 개"] },
  { id: "flag", position: "윗줄 오른쪽", art: "▲", label: "세모 깃발", other: ["■", "네모 깃발"] },
  { id: "sign", position: "가운데 왼쪽", art: "→", label: "오른쪽으로 향한 안내판", other: ["←", "왼쪽으로 향한 안내판"] },
  { id: "tree", position: "가운데 오른쪽", art: "♠", label: "종이 나무" },
  { id: "flower", position: "아랫줄 왼쪽", art: "✿", label: "종이 꽃" },
  { id: "star", position: "아랫줄 오른쪽", art: "★", label: "종이 별" },
];
const collectionTiles = [
  { id: "star-a", position: "윗줄 왼쪽", art: "★", label: "별" },
  { id: "diamond-a", position: "윗줄 오른쪽", ...samplePicture },
  { id: "diamond-b", position: "가운데 왼쪽", ...samplePicture },
  { id: "triangle", position: "가운데 오른쪽", art: "▲", label: "세모" },
  { id: "square", position: "아랫줄 왼쪽", art: "■", label: "네모" },
  { id: "diamond-c", position: "아랫줄 오른쪽", ...samplePicture },
];
const tiles = collecting ? collectionTiles : comparisonTiles;
const isTarget = tile => collecting ? tile.art === samplePicture.art : Boolean(tile.other);
const total = tiles.filter(isTarget).length;
const initial = { found: [], earned: [] };
const reference = document.querySelector("#reference-tiles");
const comparison = document.querySelector("#comparison-tiles");
const start = document.querySelector("#difference-start");
const pause = document.querySelector("#difference-pause");
const progress = document.querySelector("#difference-progress");
const feedback = document.querySelector("#difference-feedback");
const time = document.querySelector("#difference-time");
const note = document.querySelector("#difference-note");
const finish = document.querySelector("#difference-finish");

let state = initial;
let database;
let clock;
let canStudy = false;
let paused = false;
let started = false;
let busy = false;

function makeArt(text) {
  const art = document.createElement("span");
  art.className = "art";
  art.setAttribute("aria-hidden", "true");
  art.textContent = text;
  return art;
}

if (collecting) {
  document.title = "같은 그림 3개 모으기 · 꿈을 접는 동화책";
  document.querySelector("h1").textContent = "같은 그림 3개 모으기";
  document.querySelector("#difference-instructions").textContent =
    "축제 깃발을 꾸며요. 견본과 모양이 같은 종이 조각을 세 개 골라 보세요.";
  document.querySelector("#reference-heading").textContent = "견본";
  document.querySelector("#comparison-heading").textContent = "종이 조각";
  const sample = document.createElement("div");
  sample.className = "tile";
  sample.setAttribute("role", "listitem");
  sample.setAttribute("aria-label", samplePicture.label);
  sample.append(makeArt(samplePicture.art));
  reference.append(sample);
}

for (const tile of collecting ? [] : tiles) {
  const sample = document.createElement("div");
  sample.className = "tile";
  sample.setAttribute("role", "listitem");
  sample.setAttribute("aria-label", `${tile.position}, ${tile.label}`);
  sample.append(makeArt(tile.art));
  reference.append(sample);
}

for (const tile of tiles) {
  const [art, label] = tile.other ?? [tile.art, tile.label];
  const button = document.createElement("button");
  button.className = "tile";
  button.type = "button";
  button.dataset.tile = tile.id;
  button.setAttribute("aria-label", `${tile.position}, ${label}`);
  const mark = document.createElement("span");
  mark.className = "mark";
  mark.hidden = true;
  mark.textContent = collecting ? "모았어요" : "찾았어요";
  button.append(makeArt(art), mark);
  button.addEventListener("click", () => void select(tile));
  comparison.append(button);
}

function complete() {
  return state.found.length === total;
}

function render() {
  comparison.inert = !started || !canStudy || complete();
  for (const button of comparison.children) {
    const found = state.found.includes(button.dataset.tile);
    button.disabled = found;
    button.classList.toggle("found", found);
    button.querySelector(".mark").hidden = !found;
  }
  progress.textContent = `${collecting ? "모은 그림" : "찾은 곳"} ${state.found.length} / ${total}`;
  start.hidden = started || complete();
  start.textContent = state.found.length ? "이어서 하기" : "시작하기";
  pause.hidden = !started || complete();
  finish.hidden = !complete();
}

function showTime({ wrongDate, gate, activityKind, remaining, paused: currentPause, blocked, wrongSubject, persistenceFailed, canStudy: allowed }) {
  paused = currentPause;
  canStudy = allowed;
  time.textContent = wrongSubject ? "오늘의 과목 · 국어" : `오늘 수학 · 약 ${Math.ceil(remaining / 60000)}분 남았어요`;
  start.disabled = wrongSubject || blocked || wrongDate || persistenceFailed || Boolean(gate) || remaining === 0;
  pause.disabled = start.disabled;
  pause.textContent = paused ? "이어서 하기" : "잠깐 쉬기";
  const status = clockMessage({ remaining, wrongSubject, blocked, wrongDate, gate, activityKind, persistenceFailed }, "math")
    || (paused && started ? "쉬는 동안에는 시간이 줄지 않아요." : "");
  if (note.textContent !== status) note.textContent = status;
  showStudyEndLink(note.parentElement, remaining === 0 && !wrongSubject, comparison);
  render();
}

function focusNext() {
  comparison.querySelector("button:not(:disabled)")?.focus();
}

async function select(tile) {
  if (!canStudy || busy || complete() || state.found.includes(tile.id)) return;
  busy = true;
  try {
    if (!isTarget(tile)) {
      feedback.textContent = collecting ? "견본의 모양을 한 번 더 살펴보세요."
        : "두 그림의 같은 자리를 한 번 더 살펴보세요.";
      return;
    }
    const update = stored => {
      const current = stored ?? initial;
      if (current.found.includes(tile.id)) return current;
      const found = [...current.found, tile.id];
      return { found, earned: found.length === total ? [taskId] : current.earned };
    };
    const result = await saveStudyTask(clock, gameKey, initial, update, value => ({
      bookmark: `${value.found.length} / ${total}곳을 골랐어요.`, evidence: taskEvidence(gameKey, Boolean(value.earned.length)),
    }));
    if (!result.ok) return;
    state = result.value;

    if (complete()) clock.setActive(false);
    render();
    const completedMessage = collecting ? "같은 모양 세 개를 모두 모았어요!" : "달라진 세 곳을 모두 찾았어요!";
    feedback.textContent = complete() ? `${completedMessage} 10 XP를 받았어요.`
      : collecting ? `견본과 같은 ${tile.label} 조각을 모았어요.`
        : `${tile.position}이 달라요. ${tile.label}에서 ${tile.other[1]}으로 바뀌었어요.`;
    if (complete()) finish.focus();
    else focusNext();
  } finally {
    busy = false;
  }
}

start.addEventListener("click", async () => {
  if (started || start.disabled) return;
  started = true;
  clock.setActive(true);
  if (await clock.checkpoint(false)) focusNext(); else {
    started = false;
    clock.setActive(false);
    render();
  }
});

pause.addEventListener("click", () => void clock.checkpoint(!paused));

async function initialize() {
  try {
    database = await openPracticeStore();
    state = await changePracticeState(database, gameKey, stored => stored ?? initial);
  } catch {
    database = undefined;
  }
  clock = createFestivalClock(database, showTime, { activity: gameKey });
  bindStudySummary(clock, document.querySelector("#difference-note").parentElement);
  await clock.checkpoint();
}

void initialize();

connectStudyLinks(gameKey, "nav a, #difference-finish");
