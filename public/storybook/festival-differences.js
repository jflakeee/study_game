"use strict";

const collecting = new URLSearchParams(location.search).get("mode") === "collect";
const gameKey = collecting ? "festival-collect" : "festival-differences";
const taskId = `${gameKey}-01`;
const samplePicture = { art: "diamond", label: "마름모" };
const comparisonTiles = [
  { id: "lanterns", position: "윗줄 왼쪽", art: "lantern lantern", label: "종이등 두 개", other: ["lantern lantern lantern", "종이등 세 개"] },
  { id: "flag", position: "윗줄 오른쪽", art: "flag", label: "세모 깃발", other: ["flag-square", "네모 깃발"] },
  { id: "sign", position: "가운데 왼쪽", art: "sign-right", label: "오른쪽으로 향한 안내판", other: ["sign-left", "왼쪽으로 향한 안내판"] },
  { id: "tree", position: "가운데 오른쪽", art: "tree", label: "종이 나무" },
  { id: "flower", position: "아랫줄 왼쪽", art: "flower", label: "종이 꽃" },
  { id: "star", position: "아랫줄 오른쪽", art: "star", label: "종이 별" },
];
const collectionTiles = [
  { id: "star-a", position: "윗줄 왼쪽", art: "star", label: "별" },
  { id: "diamond-a", position: "윗줄 오른쪽", ...samplePicture },
  { id: "diamond-b", position: "가운데 왼쪽", ...samplePicture },
  { id: "triangle", position: "가운데 오른쪽", art: "triangle", label: "세모" },
  { id: "square", position: "아랫줄 왼쪽", art: "square", label: "네모" },
  { id: "diamond-c", position: "아랫줄 오른쪽", ...samplePicture },
];
const tiles = collecting ? collectionTiles : comparisonTiles;
const isTarget = tile => collecting ? tile.art === samplePicture.art : Boolean(tile.other);
const total = tiles.filter(isTarget).length;
const initial = { found: [], earned: [] };
const reference = document.querySelector("#reference-tiles");
const comparison = document.querySelector("#comparison-tiles");
const progress = document.querySelector("#difference-progress");
const flag = document.querySelector("#collection-flag");
let displayedPieces = -1;
const feedback = document.querySelector("#difference-feedback");
const time = document.querySelector("#difference-time");
const note = document.querySelector("#difference-note");
const finish = document.querySelector("#difference-finish");

let state = initial;
let database;
let clock;
let canStudy = false;
let busy = false;

function makeArt(text) {
  const art = document.createElement("span");
  art.className = "art";
  art.setAttribute("aria-hidden", "true");
  art.append(...text.split(" ").map(makePaperPiece));
  return art;
}

if (collecting) {
  flag.hidden = false;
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
  comparison.inert = !canStudy || complete();
  for (const button of comparison.children) {
    const found = state.found.includes(button.dataset.tile);
    button.disabled = found;
    button.classList.toggle("found", found);
    button.querySelector(".mark").hidden = !found;
  }
  progress.textContent = `${collecting ? "모은 그림" : "찾은 곳"} ${state.found.length} / ${total}`;
  finish.hidden = !complete();
  if (collecting && displayedPieces !== state.found.length) {
    displayedPieces = state.found.length;
    flag.replaceChildren(...state.found.map(() => makePaperPiece(samplePicture.art)));
  }
}

function showTime({ wrongDate, gate, activityKind, dayEnded, remaining, blocked, wrongSubject, persistenceFailed, canStudy: allowed }) {
  canStudy = allowed;
  time.textContent = wrongSubject ? "오늘의 과목 · 국어" : `오늘 수학 · 약 ${Math.ceil(remaining / 60000)}분 남았어요`;
  const status = clockMessage({ remaining, wrongSubject, blocked, wrongDate, gate, activityKind, persistenceFailed, dayEnded }, "math");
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
    const picked = comparison.querySelector(`[data-tile="${tile.id}"]`);
    const origin = picked.querySelector(".paper-object").getBoundingClientRect();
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
    if (collecting) playPaperArrival(flag.lastElementChild, origin);
    else playPaperMotion(picked.querySelector(".mark"), [
      { transform: "translateY(-7px) scale(.84)", opacity: .6 },
      { transform: "translateY(0) scale(1)", opacity: 1 },
    ], 320);
    const completedMessage = collecting ? "같은 모양 세 개를 모두 모았어요!" : "달라진 세 곳을 모두 찾았어요!";
    feedback.textContent = complete() ? `${completedMessage} 10 XP를 받았어요.`
      : collecting ? `견본과 같은 ${tile.label} 조각을 모았어요.`
        : `${tile.position}이 달라요. ${tile.label} → ${tile.other[1]}.`;
    if (complete()) finish.focus();
    else focusNext();
  } finally {
    busy = false;
  }
}


async function initialize() {
  try {
    database = await openPracticeStore();
    state = await changePracticeState(database, gameKey, stored => stored ?? initial);
  } catch {
    database = undefined;
  }
  clock = createFestivalClock(database, showTime, { activity: gameKey });
  bindStudySummary(clock, document.querySelector("#difference-note").parentElement);
  clock.setActive(!complete());
  await clock.checkpoint();
}

void initialize();

connectStudyLinks(gameKey, "nav a, #difference-finish");
