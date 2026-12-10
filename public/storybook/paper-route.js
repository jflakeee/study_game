"use strict";

const routeKey = "paper-route";
const taskId = "paper-route-01";
const path = [6, 7, 4, 5, 2];
const headings = [
  { x: 0, y: -1, name: "위", arrow: "↑" },
  { x: 1, y: 0, name: "오른쪽", arrow: "→" },
  { x: 0, y: 1, name: "아래", arrow: "↓" },
  { x: -1, y: 0, name: "왼쪽", arrow: "←" },
];
const initial = { step: 0, heading: 1, earned: [] };
const map = document.querySelector("#route-map");
const actions = document.querySelector("#route-actions");
const locationText = document.querySelector("#route-location");
const feedback = document.querySelector("#route-feedback");
const time = document.querySelector("#route-time");
const note = document.querySelector("#route-note");
const finish = document.querySelector("#route-finish");

let state = initial;
let database;
let allowed = false;
let busy = false;
let clock;
let displayedStep = -1;
const walker = makePaperPiece("friend");
const arrow = document.createElement("span");
arrow.className = "paper-direction";

const cells = Array.from({ length: 9 }, () => {
  const cell = document.createElement("span");
  map.append(cell);
  return cell;
});

function complete() {
  return state.step === path.length - 1;
}

function coordinates(index) {
  return `${Math.floor(index / 3) + 1}줄 ${index % 3 + 1}칸`;
}

function render() {
  const position = path[state.step];
  const next = path[state.step + 1];
  const heading = headings[state.heading];
  for (const [index, cell] of cells.entries()) {
    cell.className = "cell";
    cell.classList.toggle("path", path.includes(index));
    cell.classList.toggle("next", index === next);
    cell.classList.toggle("walker", index === position);
    if (index !== position) cell.textContent = index === path.at(-1) ? "안내판" : "";
  }
  arrow.textContent = heading.arrow;
  if (displayedStep !== state.step) {
    const previous = displayedStep >= 0 ? cells[path[displayedStep]].getBoundingClientRect() : null;
    const current = cells[position].getBoundingClientRect();
    cells[position].replaceChildren(walker, arrow);
    if (previous && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      walker.animate([
        { transform: `translate(${previous.left - current.left}px, ${previous.top - current.top}px)` },
        { transform: "translate(0, 0)" },
      ], { duration: 320, easing: "ease-out" });
    }
    displayedStep = state.step;
  }
  locationText.textContent = complete() ? "축제 안내판에 도착했어요."
    : `지금은 ${coordinates(position)}에서 ${heading.name} 방향을 봐요. 다음은 ${coordinates(next)}이에요.`;
  actions.inert = !allowed || complete();
  finish.hidden = !complete();
}

function showTime({ wrongDate, gate, activityKind, dayEnded, remaining, blocked, wrongSubject, canStudy, persistenceFailed }) {
  allowed = canStudy;
  time.textContent = wrongSubject ? "오늘의 과목 · 국어" : `오늘 수학 · 약 ${Math.ceil(remaining / 60000)}분 남았어요`;
  const status = clockMessage({ remaining, wrongSubject, blocked, wrongDate, gate, activityKind, persistenceFailed, dayEnded }, "math");
  if (note.textContent !== status) note.textContent = status;
  showStudyEndLink(note.parentElement, remaining === 0 && !wrongSubject, actions);
  render();
}

async function move(turn) {
  if (!allowed || busy || complete()) return;
  busy = true;
  try {
    const before = state;
    const heading = (before.heading + turn + headings.length) % headings.length;
    const { x, y } = headings[heading];
    const position = path[before.step];
    const column = position % 3 + x;
    const row = Math.floor(position / 3) + y;
    if (column < 0 || column >= 3 || row < 0 || row >= 3 || row * 3 + column !== path[before.step + 1]) {
      feedback.textContent = "점선 칸을 찾아요. 화살표가 보는 쪽을 앞이라고 생각해 보세요.";
      return;
    }
    const update = stored => {
      const current = stored ?? initial;
      if (before.step !== current.step) return current;
      const step = current.step + 1;
      return { step, heading, earned: step === path.length - 1 ? [taskId] : current.earned };
    };
    const result = await saveStudyTask(clock, routeKey, initial, update, value => ({
      bookmark: `${value.step} / ${path.length - 1}칸 이동했어요.`, evidence: taskEvidence(routeKey, Boolean(value.earned.length)),
    }));
    if (!result.ok) return;
    state = result.value;

    if (complete()) clock.setActive(false);
    render();
    feedback.textContent = complete() ? "안내판에 도착했어요! 10 XP를 받았어요." : `한 칸 이동했어요. ${locationText.textContent}`;
    if (complete()) finish.focus();
  } finally {
    busy = false;
  }
}

for (const button of actions.querySelectorAll("[data-turn]")) {
  button.addEventListener("click", () => void move(Number(button.dataset.turn)));
}


async function initialize() {
  try {
    database = await openPracticeStore();
    state = await changePracticeState(database, routeKey, stored => stored ?? initial);
  } catch {
    database = undefined;
  }
  clock = createFestivalClock(database, showTime, { activity: routeKey });
  bindStudySummary(clock, document.querySelector("#route-note").parentElement);
  clock.setActive(!complete());
  await clock.checkpoint();
}

void initialize();

connectStudyLinks(routeKey, "nav a, #route-finish");
