"use strict";

const params = new URLSearchParams(location.search);
const conceptId = params.get("concept");
const concept = Object.hasOwn(learningConcepts, conceptId) ? learningConcepts[conceptId] : null;
const lessonKey = `lesson-${conceptId}`;
const activity = Object.hasOwn(studyActivities, lessonKey) ? studyActivities[lessonKey] : null;
const reviewRequested = params.get("review") === "1";
const reviewKey = "math-review";
const title = document.querySelector("#lesson-title");
const note = document.querySelector("#lesson-note");
const time = document.querySelector("#lesson-time");
const pause = document.querySelector("#lesson-pause");
const end = document.querySelector("#lesson-end");
const card = document.querySelector("#lesson-card");
const prompt = document.querySelector("#lesson-prompt");
const scene = document.querySelector("#lesson-scene");
const illustration = document.querySelector("#lesson-illustration");
const instructions = document.querySelector("#lesson-instruction");
const notice = document.querySelector("#lesson-notice");
const noticeWords = document.querySelector("#lesson-notice-words");
const answerArea = document.querySelector("#lesson-answer-area");
const choices = document.querySelector("#lesson-choices");
const confirm = document.querySelector("#lesson-confirm");
const hint = document.querySelector("#lesson-hint");
const read = document.querySelector("#lesson-read");
const reveal = document.querySelector("#lesson-reveal");
const skip = document.querySelector("#lesson-skip");
const feedback = document.querySelector("#lesson-feedback");
const next = document.querySelector("#lesson-next");
const finish = document.querySelector("#lesson-finish");

let database;
let catalog;
let clock;
let record = { history: [] };
let allowed = false;
let opened = false;
let queuedQuestion = null;
let paused = false;
let busy = false;
let awarded = false;
let renderedItem;
let renderedPhase;
let clockNote = "";
let questionNote = "";
let blocked = false;

function questionFor(attempt) {
  return catalog.questions.find(question => question.id === attempt?.id && question.version === attempt.version &&
    (question.status === "published" || question.status === "reviewed"));
}

function currentAttempt() {
  return record.current?.reviewDay !== undefined && record.current.reviewDay !== studyDay(Date.now())
    ? record.previous : record.current;
}

function makeAttempt(question, reviewDay) {
  return {
    id: question.id, version: question.version, instance: crypto.randomUUID(),
    phase: question.format === "correction" ? "find" : "answer",
    order: question.choices.map(option => option.id), mistakes: 0, hints: 0, reviewDay,
  };
}

function chooseQuestion(current, review = false, progress) {
  const available = catalog.questions.filter(question => question.status === "published" && question.concept === conceptId &&
    (question.format !== "four-choice" || progress?.concepts?.[conceptId]?.introducedDay !== undefined ||
      progress?.legacyEarned?.some(item => canonicalAward(item) === question.reward)));
  const history = current.history ?? [];
  const previous = progress?.concepts?.[conceptId]?.lastItem;
  if (review) return available.find(question => question.id !== previous) ?? available[0];
  const requested = available.find(question => question.id === params.get("item") && !history.includes(question.id));
  return requested ?? available.find(question => !history.includes(question.id))
    ?? available.reduce((oldest, item) => history.indexOf(item.id) < history.indexOf(oldest.id) ? item : oldest, available[0]);
}

function setFeedback(text) {
  if (feedback.textContent !== text) feedback.textContent = text;
}

function renderIllustration(question) {
  illustration.replaceChildren();
  if (question.choiceArt) return;
  if (question.operation) {
    const marks = document.createElement("div");
    const festival = question.scene === "festival" && question.operation === "subtract" && question.object === "종이등";
    marks.className = festival ? "paper-lantern-trays" : "marks";
    const addMarks = (count, removed = false) => {
      const group = document.createElement("span");
      if (festival) {
        const label = document.createElement("span");
        label.textContent = removed ? "길에 단 종이등" : "남은 종이등";
        group.className = "paper-lantern-tray";
        group.setAttribute("role", "img");
        group.setAttribute("aria-label", `${label.textContent} ${count}개`);
        group.append(label);
      } else {
        group.setAttribute("aria-label", `${removed ? "옮긴" : "놓인"} ${question.object} ${count}개`);
      }
      for (let index = 0; index < count; index++) {
        const marker = document.createElement("span");
        marker.className = festival ? "paper-lantern" : removed ? "fold removed" : "fold";
        marker.setAttribute("aria-hidden", "true");
        group.append(marker);
      }
      return group;
    };
    if (question.operation === "count") marks.append(addMarks(question.amount));
    if (question.operation === "add") marks.append(addMarks(question.left), " + ", addMarks(question.right));
    if (question.operation === "compare") marks.append(addMarks(question.left), " │ ", addMarks(question.right));
    if (question.operation === "subtract") {
      marks.append(addMarks(question.amount - question.moved));
      if (!festival) marks.append(" │ ");
      marks.append(addMarks(question.moved, true));
    }
    if (question.operation === "tens") marks.append("열 개 묶음 + ", addMarks(question.units));
    illustration.append(marks);
  } else {
    if (question.icon && !(question.format === "correction" && question.scene === "stage")) {
      const picture = document.createElement("span");
      picture.className = "pictured";
      picture.setAttribute("aria-hidden", "true");
      picture.textContent = question.icon;
      illustration.append(picture);
    }
    if (question.clue) illustration.append(` ${question.clue}`);
  }
}

function renderPaperNotice(attempt, question) {
  const correction = question.format === "correction";
  const finding = correction && attempt.phase === "find";
  const container = finding ? notice : answerArea;
  if (choices.parentElement !== container) container.append(choices);
  notice.hidden = !correction;
  noticeWords.hidden = !correction || finding;
  noticeWords.replaceChildren();
  if (!correction) return;
  notice.dataset.setting = question.scene;
  if (finding) return;
  const done = attempt.phase === "completed";
  const word = done ? question.correctWord : question.word;
  for (const [index, value] of [...word].entries()) {
    const letter = document.createElement("span");
    letter.className = "paper-letter";
    letter.textContent = value;
    if (done && index === question.position) letter.dataset.corrected = "";
    if (!done && index === attempt.position) letter.dataset.found = "";
    noticeWords.append(letter);
  }
}

function render() {
  if (!catalog) return;
  const attempt = currentAttempt();
  const question = questionFor(attempt);
  const done = attempt?.phase === "completed";
  title.textContent = reviewRequested ? `${concept.name} 다시 만나기` : concept.name;
  pause.hidden = !opened || done || !(allowed || paused);
  pause.textContent = paused ? "이어서 하기" : "잠깐 쉬기";
  pause.disabled = blocked;
  end.hidden = !opened || done;
  card.hidden = !question || (!opened && !done);
  if (!question) return;

  const editing = allowed && !done;
  scene.textContent = catalog.scenes[question.scene];
  prompt.textContent = done ? question.explanation : question.prompt;
  instructions.textContent = attempt.phase === "find" ? "잘못 적힌 글자 칸을 누르세요."
    : question.format === "correction" && !done ? `${attempt.position + 1}번째 글자 대신 넣을 글자를 고르세요.`
    : question.choiceArt && !done ? "문장과 어울리는 그림을 고르세요." : "";
  confirm.hidden = done || attempt.phase === "find";
  confirm.disabled = !editing || !attempt.selected;
  hint.hidden = done;
  hint.disabled = !editing;
  read.hidden = concept.subject !== "korean" || !("speechSynthesis" in window);
  reveal.hidden = done || !attempt.hints;
  reveal.disabled = !editing;
  skip.hidden = done || attempt.reviewDay === undefined;
  skip.disabled = !editing;
  next.hidden = !done || attempt.reviewDay !== undefined;
  next.disabled = blocked || Boolean(queuedQuestion);
  finish.hidden = !done;
  finish.href = params.has("from") ? storyReturnLink(lessonKey) : "index.html";
  finish.textContent = params.get("from") === "festival" ? "광장 이야기로 돌아가기" : "동화책으로 돌아가기";

  if (renderedItem !== attempt.instance) renderIllustration(question);
  if (renderedItem !== attempt.instance || renderedPhase !== attempt.phase) {
    renderPaperNotice(attempt, question);
    choices.replaceChildren();
    const options = attempt.phase === "find"
      ? [...question.word].map((value, index) => ({ id: String(index), value, accessible: `${index + 1}번째 글자, ${value}` }))
      : attempt.order.map(id => question.choices.find(option => option.id === id));
    for (const option of options) {
      if (done) break;
      const button = document.createElement("button");
      button.type = "button";
      if (attempt.phase === "find") button.className = "paper-letter";
      button.dataset.choice = option.id;
      const art = question.choiceArt?.[question.choices.indexOf(option)];
      button.textContent = art ?? option.value;
      if (art || option.accessible) button.setAttribute("aria-label", option.accessible ?? option.value);
      button.addEventListener("click", () => void select(option.id));
      choices.append(button);
    }
    renderedItem = attempt.instance;
    renderedPhase = attempt.phase;
  }
  for (const button of choices.children) {
    button.disabled = !editing;
    if (attempt.phase === "answer") button.setAttribute("aria-pressed", String(button.dataset.choice === attempt.selected));
  }
}

function showTime(details) {
  const { remaining, wrongSubject, canStudy, paused: stopped } = details;
  allowed = canStudy;
  paused = stopped;
  clockNote = clockMessage(details, concept.subject);
  blocked = Boolean(clockNote);
  const subject = concept.subject === "math" ? "수학" : "국어";
  time.textContent = wrongSubject ? `오늘의 과목 · ${subject === "국어" ? "수학" : "국어"}` : `${subject} · 약 ${Math.ceil(remaining / 60000)}분 남았어요`;
  const message = clockNote || questionNote || (stopped && opened ? "쉬는 동안에는 시간이 줄지 않아요." : "");
  if (note.textContent !== message) note.textContent = message;
  showStudyEndLink(note.parentElement, remaining === 0 && !wrongSubject, card);
  render();
  if (allowed && queuedQuestion && !busy) {
    const advance = queuedQuestion === "advance";
    queuedQuestion = null;
    void openQuestion(advance);
  }
}

async function commit(update, submissionId) {
  if (!allowed || busy) return false;
  busy = true;
  try {
    const result = await clock.commit([lessonKey, reviewKey], (records, put, dayClock) => {
      const stored = records.get(lessonKey) ?? { history: [] };
      const change = update(stored, records, dayClock, put);
      if (!change) return { value: stored, receipt: false };
      put(lessonKey, change.value);
      if (change.completed && change.evidence?.review) {
        const reviews = records.get(reviewKey) ?? {};
        put(reviewKey, { ...reviews, slot: { ...reviews.slot, status: "completed" } });
      }
      return change;
    }, { submissionId });
    if (!result.ok || result.repeated) return false;
    record = result.value;
    awarded = result.awarded;
    render();
    return true;
  } finally {
    busy = false;
  }
}

async function openQuestion(advance = false) {
  let refused = "";
  const committed = await commit((stored, records, dayClock, put) => {
    const progress = records.get(studyProgressKey);
    const today = dayClock.day;
    const old = stored.current?.reviewDay !== undefined && stored.current.reviewDay !== today ? stored.previous : stored.current;
    if (!advance && old && (old.phase !== "completed" || !reviewRequested) &&
        (old.reviewDay !== undefined || !reviewRequested) && questionFor(old)) {
      return { value: stored.current === old ? stored : { ...stored, current: old }, bookmark: "문항 이어서 풀기" };
    }
    if (reviewRequested) {
      const reviews = records.get(reviewKey) ?? {};
      const oldConcept = progress?.concepts?.[conceptId];
      if (reviews.slot?.day === today || (oldConcept?.dueDay ?? Infinity) > today ||
          (oldConcept?.introducedDay ?? today) >= today || studyRemaining(dayClock, Date.now()) < 60_000) {
        refused = "오늘은 이 복습을 열 수 없어요. 동화책에서 다른 활동을 골라 보세요.";
        return null;
      }
      put(reviewKey, { ...reviews, slot: { day: today, item: lessonKey, status: "offered" } });
    }
    const question = chooseQuestion(stored, reviewRequested, progress);
    if (!question) {
      refused = "이 범위에 준비된 문제가 없어요.";
      return null;
    }
    return {
      value: { ...stored, current: makeAttempt(question, reviewRequested ? today : undefined),
        previous: reviewRequested ? old : null },
      bookmark: catalog.scenes[question.scene],
    };
  });
  if (refused) {
    setFeedback(refused);
    questionNote = refused;
    note.textContent = refused;
    clock.setActive(false);
    document.querySelector("[data-study-summary]")?.focus();
    return;
  }
  if (committed) {
    opened = true;
    setFeedback("");
    render();
    if (advance) prompt.focus();
  } else queuedQuestion = advance ? "advance" : "current";
}

function evidenceFor(attempt, question, independent, solved, revealed = false) {
  return {
    concept: conceptId, item: question.id, assessmentKey: question.reward, group: question.group, independent, solved, revealed,
    review: attempt.reviewDay !== undefined && (solved || revealed),
  };
}

function changeCurrent(stored, update) {
  const expected = currentAttempt();
  if (!expected || stored.current?.instance !== expected.instance || stored.current.phase !== expected.phase) return null;
  const outcome = update(stored.current, questionFor(stored.current));
  if (!outcome) return null;
  const { attempt, ...details } = outcome;
  const history = attempt.phase === "completed"
    ? [...(stored.history ?? []).filter(id => id !== attempt.id), attempt.id] : stored.history;
  return { value: { ...stored, current: attempt, history }, ...details };
}

async function select(id) {
  const attempt = currentAttempt();
  if (!attempt) return;
  if (attempt.phase === "find") {
    let correct;
    await commit(stored => changeCurrent(stored, (current, question) => {
      correct = Number(id) === question.position;
      if (!correct) {
        return { attempt: { ...current, mistakes: current.mistakes + 1 },
          evidence: evidenceFor(current, question, current.hints ? undefined : false, false) };
      }
      return { attempt: { ...current, phase: "answer", position: Number(id) }, bookmark: "바른 글자 고르기" };
    }), `${attempt.instance}:find:${attempt.mistakes}`);
    if (correct) {
      setFeedback("틀린 글자를 찾았어요. 이제 바른 글자를 골라요.");
      choices.querySelector("button")?.focus();
    } else if (correct === false) setFeedback("다른 글자도 천천히 살펴보세요.");
  } else {
    await commit(stored => changeCurrent(stored, current => ({ attempt: { ...current, selected: id } })));
  }
}

async function submit(showAnswer = false) {
  const attempt = currentAttempt();
  if (!attempt || (!showAnswer && !attempt.selected)) return;
  let solved;
  const saved = await commit(stored => changeCurrent(stored, (current, question) => {
    solved = !showAnswer && current.selected === question.answer;
    const independent = current.hints || showAnswer || current.mistakes ? undefined : solved;
    const done = solved || showAnswer;
    return {
      attempt: { ...current, mistakes: current.mistakes + (done ? 0 : 1), phase: done ? "completed" : current.phase },
      completed: done, award: solved ? question.reward : null,
      evidence: evidenceFor(current, question, independent, solved, showAnswer),
    };
  }), `${attempt.instance}:${attempt.phase}:${attempt.mistakes}`);
  if (!saved) return;
  if (solved || showAnswer) {
    playPaperArrival(noticeWords.querySelector("[data-corrected]"));
    setFeedback(solved ? (awarded ? "맞았어요! 10 XP를 받았어요." : "맞았어요. 이야기를 이어 가요.") : "풀이를 함께 확인했어요.");
    clock.setActive(false);
    finish.focus();
  } else setFeedback("한 번 더 살펴보고 다시 골라 보세요.");
}

confirm.addEventListener("click", () => void submit());
reveal.addEventListener("click", () => void submit(true));
hint.addEventListener("click", async () => {
  if (await commit(stored => changeCurrent(stored, current => ({ attempt: { ...current, hints: current.hints + 1 } })))) {
    const attempt = currentAttempt();
    const question = questionFor(attempt);
    setFeedback(attempt.hints > 1 && attempt.phase === "find"
      ? `낱말의 ${question.position + 1}번째 글자를 살펴보세요.` : question.hint);
  }
});

read.addEventListener("click", () => {
  const question = questionFor(currentAttempt());
  if (!question) return;
  const text = currentAttempt().phase === "completed" ? question.explanation
    : question.format === "correction" ? question.prompt.replace(question.word, "이 낱말") : question.prompt;
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = "ko-KR";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(speech);
});

skip.addEventListener("click", async () => {
  if (await commit((stored, records, dayClock, put) => {
    const reviews = records.get(reviewKey) ?? {};
    put(reviewKey, { ...reviews, slot: { ...reviews.slot, status: "skipped" } });
    return { value: { ...stored, current: stored.previous, previous: null }, completed: true };
  })) {
    await clock.leave();
    location.assign("index.html");
  }
});

pause.addEventListener("click", () => void clock.checkpoint(!paused));
end.addEventListener("click", async () => {
  await clock.leave();
  location.assign("index.html?view=summary");
});
next.addEventListener("click", () => {
  if (busy || blocked || queuedQuestion) return;
  questionNote = "";
  queuedQuestion = "advance";
  clock.setActive(true);
  void clock.checkpoint(false);
});

async function initialize() {
  if (!activity || !concept) {
    note.textContent = "동화책에서 활동을 골라 주세요.";
    return;
  }
  try {
    const response = await fetch("content/grade-1.json");
    if (!response.ok) throw new Error("Content unavailable");
    catalog = await response.json();
    database = await openPracticeStore();
    record = (await readPracticeRecords(database, [lessonKey])).get(lessonKey) ?? record;
  } catch {
    note.textContent = "학습 자료나 저장 기록을 열 수 없어요. 새로고침해 주세요.";
    return;
  }
  if (params.get("from") === "festival") {
    const back = document.querySelector("#lesson-return");
    back.href = studyActivities.festival.href;
    back.textContent = "광장 이야기로";
  }
  clock = createFestivalClock(database, showTime, { subject: concept.subject, activity: lessonKey, review: reviewRequested });
  const attempt = currentAttempt();
  const completed = attempt?.phase === "completed" && questionFor(attempt) && (!reviewRequested || attempt.reviewDay !== undefined);
  if (!completed) {
    queuedQuestion = "current";
    clock.setActive(true);
  }
  await clock.checkpoint();
}

void initialize();
