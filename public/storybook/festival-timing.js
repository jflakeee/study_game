"use strict";

const timingKey = "festival-timing";
const timingScene = document.querySelector("#timing-scene");
const helper = makePaperPiece("friend");
const flag = makePaperPiece("flag");
const lamps = document.createElement("span");
lamps.className = "timing-lamps";
timingScene.append(helper, flag, lamps);
let displayedLamps = -1;
const delays = [1200, 1600, 1400];
const initial = { placed: 0, earned: [] };
const activity = document.querySelector("#timing-activity");
const signal = document.querySelector("#timing-signal");
const place = document.querySelector("#timing-place");
const time = document.querySelector("#timing-time");
const note = document.querySelector("#timing-note");
const progress = document.querySelector("#timing-progress");
const feedback = document.querySelector("#timing-feedback");
const finish = document.querySelector("#timing-finish");

let state = initial;
let database;
let clock;
let allowed = false;
let busy = false;
let ready = false;
let timer;

function complete() {
  return state.placed >= delays.length;
}

function render() {
  const message = complete() ? "신호에 맞춰 종이등을 모두 올렸어요."
    : ready ? "지금! 종이등을 올려요." : "신호를 기다려요.";
  if (signal.textContent !== message) signal.textContent = message;
  signal.toggleAttribute("data-ready", ready);
  timingScene.toggleAttribute("data-ready", ready);
  if (displayedLamps !== state.placed) {
    const previous = displayedLamps;
    displayedLamps = state.placed;
    lamps.replaceChildren(...Array.from({ length: state.placed }, () => makePaperPiece("lantern")));
    if (previous >= 0 && state.placed > previous) {
      playPaperMotion(lamps.lastElementChild, [
        { transform: "translateY(-16px) rotate(-10deg)", opacity: .62 },
        { transform: "translateY(0) rotate(0)", opacity: 1 },
      ], 370);
    }
  }
  activity.inert = !allowed || complete();
  progress.textContent = `올린 종이등 ${state.placed} / ${delays.length}`;
  finish.hidden = !complete();
}

function clearSignal() {
  clearTimeout(timer);
  timer = undefined;
  ready = false;
}

function queueSignal() {
  if (!allowed || busy || complete() || ready || timer !== undefined) return;
  timer = setTimeout(() => {
    timer = undefined;
    ready = allowed && !document.hidden;
    if (ready) feedback.textContent = "";
    render();
  }, delays[state.placed]);
}

function showTime({ wrongDate, gate, activityKind, dayEnded, remaining, blocked, wrongSubject, canStudy, persistenceFailed }) {
  allowed = canStudy;
  if (allowed) queueSignal();
  else clearSignal();
  time.textContent = wrongSubject ? "오늘의 과목 · 국어" : `오늘 수학 · 약 ${Math.ceil(remaining / 60000)}분 남았어요`;
  const status = clockMessage({ remaining, wrongSubject, blocked, wrongDate, gate, activityKind, persistenceFailed, dayEnded }, "math");
  if (note.textContent !== status) note.textContent = status;
  showStudyEndLink(note.parentElement, remaining === 0 && !wrongSubject, activity);
  render();
}

place.addEventListener("click", async () => {
  if (!allowed || busy || complete() || document.hidden) return;
  if (!ready) {
    feedback.textContent = "아직 신호를 기다리는 중이에요. ‘지금!’이 보이면 눌러요.";
    return;
  }
  busy = true;
  try {
    clearSignal();
    const before = state.placed;
    const update = saved => {
      const current = saved ?? initial;
      if (current.placed !== before) return current;
      const placed = before + 1;
      return { placed, earned: placed === delays.length ? ["festival-timing-01"] : current.earned };
    };
    const result = await saveStudyTask(clock, timingKey, initial, update, value => ({
      bookmark: `종이등 ${value.placed} / ${delays.length}개를 올렸어요.`, evidence: taskEvidence(timingKey, Boolean(value.earned.length)),
    }));
    if (!result.ok) return;
    state = result.value;

    if (complete()) {
      feedback.textContent = "길을 모두 밝혔어요! 10 XP를 받았어요.";
      clock.setActive(false);
    } else {
      feedback.textContent = "등을 올렸어요. 다음 신호를 기다려요.";
    }
    render();
    if (complete()) finish.focus();
  } finally {
    busy = false;
    queueSignal();
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearSignal();
});

async function initialize() {
  try {
    database = await openPracticeStore();
    state = await changePracticeState(database, timingKey, saved => saved ?? initial);
  } catch {
    database = undefined;
  }
  clock = createFestivalClock(database, showTime, { activity: timingKey });
  bindStudySummary(clock, document.querySelector("#timing-note").parentElement);
  clock.setActive(!complete());
  await clock.checkpoint();
}

void initialize();

connectStudyLinks(timingKey, "nav a, #timing-finish");
