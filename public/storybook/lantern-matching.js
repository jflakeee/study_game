"use strict";

const mode = new URLSearchParams(location.search).get("mode");
const ordering = mode === "order";
const placement = mode === "placement";
const paperMatching = !ordering && !placement;
const variants = {
  order: { taskKey: "lantern-order", quantities: [2, 4, 5], bundles: [4, 5, 2] },
  placement: { taskKey: "lantern-placement", quantities: [4, 2, 5], bundles: [2, 5, 4] },
  matching: { taskKey: "lantern-matching", quantities: [2, 3, 5], bundles: [5, 2, 3] },
};
const { taskKey, quantities, bundles } = variants[ordering || placement ? mode : "matching"];
const taskId = `${taskKey}-01`;
const positions = ["왼쪽", "가운데", "오른쪽"];
const numberCards = document.querySelector("#match-numbers");
const bundleCards = document.querySelector("#match-bundles");
const board = document.querySelector("#match-board");
const orderSlots = document.querySelector("#order-slots");
const start = document.querySelector("#match-start");
const pause = document.querySelector("#match-pause");
const time = document.querySelector("#match-time");
const timeNote = document.querySelector("#match-time-note");
const progress = document.querySelector("#match-progress");
const feedback = document.querySelector("#match-feedback");
const finish = document.querySelector("#match-finish");
const initial = { paired: [], mistakes: 0, earned: [] };
const paperBundles = new Map();
let saved = initial;
let database;
let chosen = null;
let busy = false;
let started = false;
let allowed = false;
let paused = false;
let clock;

if (paperMatching) {
  document.body.classList.add("paper-matching");
  document.querySelector("#paper-match-banner").hidden = false;
}

if (ordering) {
  document.title = "종이등 순서 맞추기 · 꿈을 접는 동화책";
  document.querySelector("h1").textContent = "종이등 순서 맞추기";
  document.querySelector("#match-instructions").textContent =
    "적게 든 묶음부터 길에 놓아요. 남은 묶음 중 종이등이 가장 적은 묶음을 누르세요.";
  document.querySelector("#match-number-title").textContent = "등을 놓을 순서";
  board.setAttribute("aria-label", "종이등 순서 맞추기 카드");
  numberCards.hidden = true;
  orderSlots.hidden = false;
  for (const _ of quantities) orderSlots.append(document.createElement("li"));
}

if (placement) {
  document.title = "종이등 자리 맞추기 · 꿈을 접는 동화책";
  document.querySelector("h1").textContent = "종이등 자리 맞추기";
  document.querySelector("#match-instructions").textContent =
    "안내판의 빈자리를 골라요. 자리에 적힌 수만큼 담긴 종이등 묶음을 눌러 놓으세요.";
  document.querySelector("#match-number-title").textContent = "안내판 자리표";
  board.setAttribute("aria-label", "종이등 자리 맞추기 카드");
  board.classList.add("placement");
}

function completed() {
  return saved.paired.length === quantities.length;
}

function render() {
  board.inert = !allowed || !started || completed();
  for (const card of numberCards.children) {
    const value = Number(card.dataset.value);
    const matched = saved.paired.includes(value);
    card.disabled = matched;
    card.setAttribute("aria-pressed", String(chosen === value));
    card.querySelector(".mark").textContent = matched ? (placement ? "놓았어요" : "✓") : "";
    if (paperMatching) card.toggleAttribute("data-matched", matched);
    if (placement) {
      const position = positions[quantities.indexOf(value)];
      const label = matched ? `${position} 자리, 종이등 ${value}개 놓았어요` : `${position} 자리, 종이등 ${value}개 필요`;
      card.setAttribute("aria-label", label);
    }
  }
  for (const card of bundleCards.children) {
    const value = Number(card.dataset.value);
    const matched = saved.paired.includes(value);
    card.disabled = matched || (!ordering && chosen === null);
    card.querySelector(".mark").textContent = matched ? "✓" : "";
    if (paperMatching) {
      card.toggleAttribute("data-matched", matched);
      const bundle = paperBundles.get(value);
      const destination = matched ? numberCards.querySelector(`[data-value="${value}"]`) : card;
      if (bundle.parentElement !== destination) destination.insertBefore(bundle, destination.querySelector(".mark"));
    }
  }
  if (ordering) {
    for (const [index, slot] of Array.from(orderSlots.children).entries()) {
      const count = saved.paired[index];
      const label = count === undefined ? "빈자리" : `종이등 ${count}개`;
      if (slot.textContent !== label) slot.textContent = label;
    }
  }
  progress.textContent = `${ordering || placement ? "채운 자리" : "맞춘 짝"} ${saved.paired.length} / ${quantities.length}`;
  finish.hidden = !completed();
  pause.hidden = !started || completed();
  start.hidden = started || completed();
  start.textContent = saved.paired.length ? "이어서 하기" : "시작하기";
}

function showTime({ wrongDate, gate, activityKind, remaining, paused: currentPause, blocked, wrongSubject, canStudy, persistenceFailed }) {
  paused = currentPause;
  allowed = canStudy;
  time.textContent = wrongSubject ? "오늘의 과목 · 국어" : `오늘 수학 · 약 ${Math.ceil(remaining / 60000)}분 남았어요`;
  start.disabled = wrongSubject || blocked || wrongDate || persistenceFailed || Boolean(gate) || remaining === 0;
  pause.disabled = start.disabled;
  pause.textContent = paused ? "이어서 하기" : "잠깐 쉬기";
  const status = clockMessage({ remaining, wrongSubject, blocked, wrongDate, gate, activityKind, persistenceFailed }, "math")
    || (paused && started ? "쉬는 동안에는 시간이 줄지 않아요." : "");
  if (timeNote.textContent !== status) timeNote.textContent = status;
  showStudyEndLink(timeNote.parentElement, remaining === 0 && !wrongSubject, board);
  render();
}

function makeCard(container, value, label, visibleText) {
  const card = document.createElement("button");
  card.type = "button";
  card.dataset.value = value;
  card.setAttribute("aria-label", label);
  card.textContent = visibleText;
  const mark = document.createElement("span");
  mark.className = "mark";
  mark.setAttribute("aria-hidden", "true");
  card.append(mark);
  container.append(card);
  return card;
}

for (const [index, value] of (ordering ? [] : quantities).entries()) {
  const text = placement ? `${positions[index]} · ${value}개` : value;
  const card = makeCard(numberCards, value, `숫자 ${value}`, text);
  if (paperMatching) {
    const label = document.createElement("span");
    label.className = "paper-match-value";
    label.textContent = value;
    card.firstChild.replaceWith(label);
  }
  card.addEventListener("click", () => {
    if (!allowed || busy || saved.paired.includes(value)) return;
    chosen = value;
    feedback.textContent = placement
      ? `${positions[index]} 자리에는 종이등 ${value}개가 필요해요.`
      : `숫자 ${value}를 골랐어요. 종이등 묶음을 눌러 보세요.`;
    render();
  });
}

for (const [index, value] of bundles.entries()) {
  const description = Array(value).fill("종이등").join(", ");
  const card = makeCard(bundleCards, value, `묶음 ${index + 1}, ${description}`, "");
  const bundle = paperMatching ? document.createElement("span") : card;
  if (paperMatching) {
    bundle.className = "paper-bundle";
    bundle.setAttribute("aria-hidden", "true");
    card.prepend(bundle);
    paperBundles.set(value, bundle);
  }
  for (let i = 0; i < value; i++) {
    const lantern = document.createElement("span");
    lantern.className = paperMatching ? "paper-lantern" : "lantern";
    lantern.setAttribute("aria-hidden", "true");
    bundle.prepend(lantern);
  }
  card.addEventListener("click", () => void pair(value));
}

async function pair(value) {
  if (busy || (!ordering && chosen === null) || !allowed || completed()) return;
  busy = true;
  const number = ordering ? quantities[saved.paired.length] : chosen;
  try {
    const correct = number === value;
    const piece = correct && !saved.paired.includes(value) ? paperBundles.get(value) : undefined;
    const previousBounds = piece?.getBoundingClientRect();
    const update = stored => {
      const current = stored ?? initial;
      if (current.paired.includes(number) || current.paired.includes(value) ||
          (ordering && number !== quantities[current.paired.length])) return current;
      if (!correct) return { ...current, mistakes: current.mistakes + 1 };

      const paired = [...current.paired, value];
      const earned = paired.length === quantities.length ? [taskId] : current.earned;
      return { ...current, paired, earned };
    };
    const result = await saveStudyTask(clock, taskKey, initial, update, value => ({
      bookmark: `${value.paired.length} / ${quantities.length} 채웠어요.`, evidence: taskEvidence(taskKey, Boolean(value.earned.length)),
    }));
    if (!result.ok) return;
    saved = result.value;

    if (correct) chosen = null;
    feedback.textContent = completed() ? `${completionMessage()} 10 XP를 받았어요.`
      : ordering
        ? (correct ? `${value}개 묶음을 놓았어요. 다음 묶음을 골라 보세요.`
          : "남은 묶음의 종이등 수를 비교해 보세요.")
        : placement
          ? (correct ? "알맞은 자리에 놓았어요. 다른 빈자리를 골라 보세요."
            : "자리에 적힌 수와 묶음의 종이등 수를 비교해 보세요.")
          : (correct ? "짝을 찾았어요. 다음 숫자를 골라 보세요."
            : "종이등을 하나씩 세어 보고 다시 골라 보세요.");
    if (completed()) clock.setActive(false);
    render();
    if (saved.paired.includes(value)) playPaperArrival(piece, previousBounds);
    if (completed()) finish.focus();
    else if (correct) focusFirstCard();
  } finally {
    busy = false;
  }
}

function focusFirstCard() {
  const cards = ordering ? bundleCards : numberCards;
  cards.querySelector("button:not(:disabled)")?.focus();
}

function completionMessage() {
  if (placement) return "종이등을 세 자리에 모두 놓았어요!";
  return ordering ? "종이등을 적은 것부터 차례대로 놓았어요!" : "세 묶음의 짝을 모두 찾았어요!";
}

start.addEventListener("click", async () => {
  if (busy || started || start.disabled) return;
  started = true;
  clock.setActive(true);
  if (await clock.checkpoint(false)) focusFirstCard(); else {
    started = false;
    clock.setActive(false);
    render();
  }
});

pause.addEventListener("click", () => void clock.checkpoint(!paused));

async function initialize() {
  try {
    database = await openPracticeStore();
    saved = await changePracticeState(database, taskKey, stored => stored ?? initial);
  } catch {
    database = undefined;
  }
  if (completed()) feedback.textContent = completionMessage();
  clock = createFestivalClock(database, showTime, { activity: taskKey });
  bindStudySummary(clock, document.querySelector("#match-time-note").parentElement);
  await clock.checkpoint();
}

void initialize();

connectStudyLinks(taskKey, "nav a, #match-finish");
