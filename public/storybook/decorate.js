"use strict";

const modes = {
  house: {
    next: "clothes",
    request: "축제 안내소가 어두워요. 창 네 곳에 종이등을 하나씩 놓아 주세요.",
    slots: [
      { label: "왼쪽 위 창", kind: "light" }, { label: "오른쪽 위 창", kind: "light" },
      { label: "왼쪽 아래 창", kind: "light" }, { label: "오른쪽 아래 창", kind: "light" },
    ],
    pieces: [1, 2, 3, 4].map(number => ({ id: `light-${number}`, label: `종이등 ${number}`, kind: "light" })),
  },
  clothes: {
    next: "makeup",
    request: "공연을 준비해요. 모자, 상의, 신발을 모양이 맞는 자리에 하나씩 놓아 주세요.",
    slots: [
      { label: "머리 · 모자 자리", kind: "hat" }, { label: "몸 · 상의 자리", kind: "shirt" },
      { label: "발 · 신발 자리", kind: "shoes" },
    ],
    pieces: [
      { id: "hat", label: "모자", kind: "hat" },
      { id: "shirt", label: "상의", kind: "shirt" },
      { id: "shoes", label: "신발", kind: "shoes" },
    ],
  },
  makeup: {
    request: "종이 인형이 공연을 앞뒀어요. 자리표를 보고 왼쪽 볼에는 별, 오른쪽 볼에는 동그라미를 붙여 주세요.",
    slots: [{ label: "왼쪽 볼 · 별", kind: "star" }, { label: "오른쪽 볼 · 동그라미", kind: "circle" }],
    pieces: [{ id: "star", label: "별", kind: "star" }, { id: "circle", label: "동그라미", kind: "circle" }],
  },
};

const requestedMode = new URLSearchParams(location.search).get("mode");
const mode = Object.hasOwn(modes, requestedMode) ? requestedMode : "house";
const task = modes[mode];
const taskKey = `decorate-${mode}`;
const colors = { amber: "#e8b772", green: "#9bb784", pink: "#eca9a4" };
const initial = { placements: {}, color: "amber", earned: [], checked: false, done: false };
const slotList = document.querySelector("#decor-slots");
const pieceList = document.querySelector("#decor-pieces");
const model = document.querySelector("#decor-model");
const preview = document.querySelector("#decor-preview");
const color = document.querySelector("#decor-color");
const card = document.querySelector("#decor-card");
const end = document.querySelector("#decor-end");
const check = document.querySelector("#decor-check");
const example = document.querySelector("#decor-example");
const skip = document.querySelector("#decor-skip");
const completion = document.querySelector("#decor-completion");
const next = document.querySelector("#decor-next");
const finish = document.querySelector("#decor-finish");
const completionLink = task.next ? next : finish;
const time = document.querySelector("#decor-time");
const note = document.querySelector("#decor-note");
const count = document.querySelector("#decor-count");
const feedback = document.querySelector("#decor-feedback");
let state = initial;
let database;
let clock;
let chosen;
let allowed = false;
let pending = Promise.resolve();

document.querySelector("#decor-title").textContent = studyActivities[taskKey].title;
document.querySelector("#decor-description").textContent = task.request;
model.dataset.mode = mode;
preview.dataset.paperPlace = mode === "house" ? "square" : "stage";
const paperFigure = document.createElement("div");
paperFigure.className = "decoration-figure";
if (mode !== "house") paperFigure.append(makePaperPiece("friend"));
preview.append(paperFigure);
const pictureSlots = task.slots.map(() => {
  const window = document.createElement("span");
  window.className = "decoration-window";
  paperFigure.append(window);
  return window;
});
const pictureKind = kind => kind === "light" ? "lantern" : kind;
finish.href = storyReturnLink(taskKey);
if (task.next) {
  const url = new URL(studyActivities[`decorate-${task.next}`].href, location.href);
  const from = new URLSearchParams(location.search).get("from");
  if (from) url.searchParams.set("from", from);
  next.href = url.href;
  next.hidden = false;
  next.addEventListener("click", async event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    await clock.leave();
    location.assign(next.href);
  });
}

function pieceFor(id) {
  return task.pieces.find(piece => piece.id === id);
}

for (const [index, slot] of task.slots.entries()) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = slot.label;
  button.append(document.createElement("small"));
  button.addEventListener("click", () => void place(index));
  slotList.append(button);
}
for (const piece of task.pieces) {
  const button = document.createElement("button");
  button.type = "button";
  button.append(makePaperPiece(pictureKind(piece.kind)), piece.label);
  button.addEventListener("click", () => {
    chosen = chosen === piece.id ? undefined : piece.id;
    feedback.textContent = chosen ? `${piece.label}을 골랐어요. 놓을 자리를 누르세요.` : "조각 선택을 취소했어요.";
    render();
  });
  pieceList.append(button);
}

function render() {
  card.hidden = !allowed && !state.done;
  end.hidden = !allowed || state.done;
  color.disabled = !allowed || state.done;
  color.value = state.color;
  model.style.setProperty("--decoration", colors[state.color]);
  for (const [index, button] of Array.from(slotList.children).entries()) {
    const piece = pieceFor(state.placements[index]);
    const matches = piece?.kind === task.slots[index].kind;
    button.disabled = !allowed || state.done;
    button.toggleAttribute("data-full", Boolean(piece));
    button.toggleAttribute("data-incorrect", state.checked && Boolean(piece) && !matches);
    button.querySelector("small").textContent = piece ? `${piece.label} 놓음` : "빈자리";
    const pictureSlot = pictureSlots[index];
    const pieceId = piece?.id ?? "";
    if (pictureSlot.dataset.placed !== pieceId) {
      pictureSlot.dataset.placed = pieceId;
      pictureSlot.replaceChildren(...(piece ? [makePaperPiece(pictureKind(piece.kind))] : []));
    }
  }
  for (const [index, button] of Array.from(pieceList.children).entries()) {
    const { id } = task.pieces[index];
    button.disabled = !allowed || state.done || Object.values(state.placements).includes(id);
    button.setAttribute("aria-pressed", String(chosen === id));
  }
  const filled = Object.keys(state.placements).length;
  count.textContent = `채운 자리 ${filled} / ${task.slots.length}`;
  check.hidden = state.done;
  check.disabled = !allowed;
  example.hidden = !state.checked || state.done;
  example.disabled = !allowed;
  skip.hidden = state.done || mode !== "makeup";
  skip.disabled = !allowed;
  completion.hidden = !state.done;
}

function showTime(details) {
  allowed = details.canStudy;
  const message = clockMessage(details, "math");
  time.textContent = details.wrongSubject ? "오늘의 과목 · 국어" : `오늘 수학 · 약 ${Math.ceil(details.remaining / 60_000)}분 남았어요`;
  if (note.textContent !== message) note.textContent = message;
  showStudyEndLink(note.parentElement, details.remaining === 0 && !details.wrongSubject, card);
  render();
}

function save(update) {
  const write = pending.then(async () => {
    if (!allowed || state.done) return false;
    const result = await saveStudyTask(clock, taskKey, initial, current => current.done ? current : update(current),
      (value, before) => ({
        completed: value.done && !before.done,
        bookmark: `${Object.keys(value.placements).length} / ${task.slots.length}자리를 채웠어요.`,
        evidence: taskEvidence(taskKey, value.earned.length > 0 && !before.earned.length),
      }));
    if (!result.ok) return false;
    state = result.value;
    if (state.done) clock.setActive(false);
    render();
    return result;
  });
  pending = write.catch(() => {});
  return write;
}

async function place(index) {
  const selected = chosen;
  const pieceIndex = task.pieces.findIndex(piece => piece.id === selected);
  const origin = pieceList.children[pieceIndex]?.querySelector(".paper-object")?.getBoundingClientRect();
  if (await save(current => {
    const placements = { ...current.placements };
    if (selected) {
      if (Object.values(placements).includes(selected)) return current;
      placements[index] = selected;
    } else delete placements[index];
    return { ...current, placements };
  })) {
    if (chosen === selected) chosen = undefined;
    if (selected && state.placements[index] === selected) playPaperArrival(pictureSlots[index].firstElementChild, origin);
    feedback.textContent = selected ? "종이 조각을 놓았어요. 다시 누르면 뗄 수 있어요." : "자리를 비웠어요.";
    render();
  }
}

color.addEventListener("change", () => {
  const selected = color.value;
  if (Object.hasOwn(colors, selected)) void save(current => ({ ...current, color: selected }));
});

check.addEventListener("click", async () => {
  const result = await save(current => {
    const matches = task.slots.every((slot, index) => pieceFor(current.placements[index])?.kind === slot.kind);
    return { ...current, checked: true, done: matches, earned: matches ? [`${taskKey}-01`] : current.earned };
  });
  if (!result) return;
  if (state.done) {
    feedback.textContent = studyTaskFeedback("모두 알맞게 놓았어요!", result.awarded);
    completionLink.focus();
  } else {
    const empty = task.slots.filter((slot, index) => !state.placements[index]).map(slot => slot.label);
    feedback.textContent = empty.length ? `빈자리를 살펴봐요. ${empty.join(", ")}`
      : "점선 자리를 살펴보고 알맞은 종류로 바꿔 보세요.";
  }
});

example.addEventListener("click", async () => {
  if (!await save(current => {
    const used = new Set();
    const placements = Object.fromEntries(task.slots.map((slot, index) => {
      const piece = task.pieces.find(candidate => candidate.kind === slot.kind && !used.has(candidate.id));
      used.add(piece.id);
      return [index, piece.id];
    }));
    return { ...current, placements, done: true };
  })) return;
  feedback.textContent = "예시 배치를 함께 봤어요.";
  completionLink.focus();
});

skip.addEventListener("click", async () => {
  await clock.leave();
  location.assign(finish.href);
});
end.addEventListener("click", async () => {
  await clock.leave();
  location.assign("index.html?view=summary");
});

async function initialize() {
  try {
    database = await openPracticeStore();
    state = await openStudyTask(database, taskKey, initial);
  } catch {
    database = undefined;
  }
  clock = createFestivalClock(database, showTime, { activity: taskKey });
  clock.setActive(!state.done);
  await clock.checkpoint();
}

void initialize();
