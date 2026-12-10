"use strict";

const rhythmKey = "festival-rhythm";
const pattern = [true, false, true, false];
const initial = { beats: pattern.map(() => null), earned: [] };
const activity = document.querySelector("#rhythm-activity");
const sample = document.querySelector("#rhythm-sample");
const editor = document.querySelector("#rhythm-edit");
const play = document.querySelector("#rhythm-play");
const sound = document.querySelector("#rhythm-sound");
const check = document.querySelector("#rhythm-check");
const start = document.querySelector("#rhythm-start");
const pause = document.querySelector("#rhythm-pause");
const time = document.querySelector("#rhythm-time");
const note = document.querySelector("#rhythm-note");
const feedback = document.querySelector("#rhythm-feedback");
const finish = document.querySelector("#rhythm-finish");

let state = initial;
let database;
let clock;
let started = false;
let allowed = false;
let paused = false;
let busy = false;
let timer;
let playIndex = -1;
let audio;

function label(beat) {
  return beat === null ? "빈칸" : beat ? "둥" : "쉼";
}

for (const [index, beat] of pattern.entries()) {
  const item = document.createElement("li");
  item.textContent = label(beat);
  sample.append(item);
  const button = document.createElement("button");
  button.type = "button";
  button.addEventListener("click", () => void edit(index));
  editor.append(button);
}

function render() {
  const done = state.earned.length > 0;
  activity.inert = !started && !done;
  for (const [index, button] of Array.from(editor.children).entries()) {
    const name = label(state.beats[index]);
    button.textContent = name;
    button.setAttribute("aria-label", `${index + 1}번째 박자, ${name}`);
    button.disabled = !allowed || done;
  }
  play.disabled = !allowed || timer !== undefined;
  sound.disabled = !allowed;
  check.disabled = !allowed || done;
  start.hidden = started || done;
  start.textContent = state.beats.some(beat => beat !== null) ? "이어서 하기" : "시작하기";
  pause.hidden = !started || done;
  finish.hidden = !done;
}

function showTime({ wrongDate, gate, activityKind, remaining, paused: currentPause, blocked, wrongSubject, canStudy, persistenceFailed }) {
  allowed = canStudy;
  paused = currentPause;
  if (!allowed) stopPlayback();
  time.textContent = wrongSubject ? "오늘의 과목 · 국어" : `오늘 수학 · 약 ${Math.ceil(remaining / 60000)}분 남았어요`;
  start.disabled = wrongSubject || blocked || wrongDate || persistenceFailed || Boolean(gate) || remaining === 0;
  pause.disabled = start.disabled;
  pause.textContent = paused ? "이어서 하기" : "잠깐 쉬기";
  const status = clockMessage({ remaining, wrongSubject, blocked, wrongDate, gate, activityKind, persistenceFailed }, "math")
    || (paused && started ? "쉬는 동안에는 시간이 줄지 않아요." : "");
  if (note.textContent !== status) note.textContent = status;
  showStudyEndLink(note.parentElement, remaining === 0 && !wrongSubject, activity);
  render();
}

function stopPlayback() {
  clearTimeout(timer);
  timer = undefined;
  playIndex = -1;
  for (const beat of sample.children) beat.removeAttribute("data-current");
}

function playBeat() {
  if (playIndex >= 0) sample.children[playIndex].removeAttribute("data-current");
  playIndex++;
  if (!allowed || playIndex >= pattern.length) {
    stopPlayback();
    render();
    return;
  }
  sample.children[playIndex].setAttribute("data-current", "");
  if (pattern[playIndex] && sound.checked && audio?.state === "running") {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = 130;
    gain.gain.setValueAtTime(0.16, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.15);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.15);
  }
  timer = setTimeout(playBeat, 625);
  render();
}

play.addEventListener("click", async () => {
  if (!allowed || timer !== undefined) return;
  if (sound.checked && typeof AudioContext === "function") {
    try {
      audio ??= new AudioContext();
      await audio.resume();
    } catch {
      feedback.textContent = "북소리를 재생할 수 없어요. 불이 켜지는 칸을 보세요.";
    }
  }
  if (allowed && timer === undefined) playBeat();
});

async function act(update) {
  if (!allowed || busy || state.earned.length) return false;
  busy = true;
  try {
    const result = await saveStudyTask(clock, rhythmKey, initial, update, value => ({
      bookmark: `네 박자 중 ${value.beats.filter(beat => beat !== null).length}칸을 채웠어요.`, evidence: taskEvidence(rhythmKey, Boolean(value.earned.length)),
    }));
    if (!result.ok) return false;
    state = result.value;
    render();
    return true;
  } finally {
    busy = false;
  }
}

async function edit(index) {
  await act(current => {
    if (current.earned.length) return current;
    const beats = current.beats.slice();
    beats[index] = beats[index] !== true;
    return { ...current, beats };
  });
}

check.addEventListener("click", async () => {
  if (!await act(current => pattern.every((beat, index) => beat === current.beats[index])
    ? { ...current, earned: ["festival-rhythm-01"] } : current)) return;
  if (state.earned.length) {
    clock.setActive(false);
    feedback.textContent = "견본과 같은 박자를 만들었어요! 10 XP를 받았어요.";
    finish.focus();
  } else {
    const empty = state.beats.includes(null);
    feedback.textContent = empty ? "빈칸도 ‘둥’ 또는 ‘쉼’으로 골라 보세요."
      : "견본의 ‘둥’과 ‘쉼’이 내 박자와 같은 자리에 있는지 살펴보세요.";
  }
});

start.addEventListener("click", async () => {
  if (started || start.disabled) return;
  started = true;
  clock.setActive(true);
  if (await clock.checkpoint(false)) play.focus(); else {
    started = false;
    clock.setActive(false);
    render();
  }
});
pause.addEventListener("click", () => void clock.checkpoint(!paused));

async function initialize() {
  try {
    database = await openPracticeStore();
    state = await changePracticeState(database, rhythmKey, saved => saved ?? initial);
  } catch {
    database = undefined;
  }
  if (state.earned.length) feedback.textContent = "견본과 같은 박자를 만들었어요!";
  clock = createFestivalClock(database, showTime, { activity: rhythmKey });
  bindStudySummary(clock, document.querySelector("#rhythm-note").parentElement);
  await clock.checkpoint();
}

void initialize();

connectStudyLinks(rhythmKey, "nav a, #rhythm-finish");
