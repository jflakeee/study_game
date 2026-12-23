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
const guide = document.querySelector("#lesson-guide");
const practiceLink = document.querySelector("#lesson-prerequisite");
const practiceReview = document.querySelector("#lesson-prerequisite-review");
const reviewDate = document.querySelector("#lesson-review-date");
const time = document.querySelector("#lesson-time");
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
const hint = document.querySelector("#lesson-hint");
const read = document.querySelector("#lesson-read");
const replay = document.querySelector("#lesson-replay");
const motionNote = document.querySelector("#lesson-motion-note");
const repeatNote = document.querySelector("#lesson-repeat-note");
const solved = document.querySelector("#lesson-solved");
const reveal = document.querySelector("#lesson-reveal");
const skip = document.querySelector("#lesson-skip");
const feedback = document.querySelector("#lesson-feedback");
const exampleScene = document.querySelector('[data-paper-scene="lesson"]');
const finish = document.querySelector("#lesson-finish");
const round = document.querySelector("#lesson-round");
const automaticAdvance = createQuestionAdvance();
const showLessonEntry = createPaperSceneEntry();
const showSentenceChoices = [];

let database;
let catalog;
let clock;
let record = { history: [] };
let guideRecords;
const prerequisiteLessons = [];
for (let required = activity?.gate; required; required = studyActivities[`lesson-${required}`]?.gate) {
  prerequisiteLessons.push(`lesson-${required}`);
}
let allowed = false;
let opened = false;
let queuedQuestion = null;
let busy = false;
let awarded = false;
let renderedItem;
let renderedPhase;
let clockNote = "";
let questionNote = "";

function questionFor(attempt) {
  return catalog.questions.find(question => question.id === attempt?.id && question.version === attempt.version &&
    (question.status === "published" || question.status === "reviewed"));
}

function currentAttempt() {
  return record.current?.reviewDay !== undefined && record.current.reviewDay !== studyDay(Date.now())
    ? record.previous : record.current;
}

function makeAttempt(question, reviewDay, repeated, progress) {
  return {
    id: question.id, version: question.version, instance: crypto.randomUUID(),
    phase: question.format === "correction" ? "find" : "answer",
    order: orderedChoices(question.choices.map(option => option.id), question.answer,
      progress?.concepts?.[conceptId]?.answerSlots), mistakes: 0, hints: 0, reviewDay, repeated,
  };
}

function publishedQuestions(conceptKey, progress) {
  return catalog.questions.filter(question => question.status === "published" && question.concept === conceptKey &&
    (question.format !== "four-choice" || progress?.concepts?.[conceptKey]?.introducedDay !== undefined ||
      progress?.legacyEarned?.some(item => canonicalAward(item) === question.reward)));
}

function chooseQuestion(current, review, progress, finishedId) {
  const available = publishedQuestions(conceptId, progress).filter(question => question.id !== finishedId);
  const history = current.history ?? [];
  const prior = progress?.concepts?.[conceptId];
  if (review) return available.find(question => question.group !== prior?.lastGroup && question.id !== prior?.lastItem)
    ?? available.find(question => question.id !== prior?.lastItem) ?? available[0];
  return available.find(question => !history.includes(question.id));
}

function showRoundEnd(progress, finishedId) {
  opened = false;
  round.hidden = false;
  clock.setActive(false);
  const follow = {
    "count-small": "lesson-quantity", quantity: "lesson-count-nine", "count-nine": "festival",
    "add-small": "lesson-subtract-small", "subtract-small": "lesson-tens",
    "letter-open": "lesson-letter-final", "letter-final": "lesson-letter-correction",
    "letter-correction": "lesson-sentence",
  }[conceptId];
  const next = document.querySelector("#round-next");
  const locked = follow && studyGate(follow, progress);
  next.hidden = Boolean(locked);
  if (!locked) {
    const url = new URL(studyActivities[follow]?.href ?? "index.html?view=activities", location.href);
    if (follow === "festival" && progress.career) url.searchParams.set("role", progress.career);
    if (follow && follow !== "festival" && params.get("from") === "festival") url.searchParams.set("from", "festival");
    next.href = url.href;
    next.textContent = follow ? "다음 장 · " + studyActivities[follow].title : "다른 활동 고르기";
  }
  const prior = progress.concepts?.[conceptId];
  const available = publishedQuestions(conceptId, progress);
  const candidates = available.filter(q => q.id !== finishedId);
  const practice = candidates.find(q => !prior?.first?.[q.reward]?.correct) ?? candidates[0] ?? available[0];
  const url = new URL(activity.href, location.href);
  if (params.has("from")) url.searchParams.set("from", params.get("from"));
  url.searchParams.set("item", practice.id);
  document.querySelector("#round-practice").href = url.href;
  document.querySelector("#round-note").textContent = locked
    ? "조금 더 연습하거나 동화책에서 복습할 날에 다시 만나요."
    : "새로 풀 문제를 모두 살펴봤어요. 어디로 갈까요?";
  document.querySelector("#round-title").focus();
}

function nextLessonLink(progress) {
  const keys = Object.keys(studyActivities).filter(key => key.startsWith("lesson-") && studyActivities[key].subject === concept.subject);
  const index = keys.indexOf(lessonKey);
  const next = [...keys.slice(index + 1), ...keys.slice(0, index)].find(key =>
    !studyGate(key, progress) && publishedQuestions(studyActivities[key].concept, progress).length);
  const url = new URL(studyActivities[next]?.href ?? "index.html?view=activities", location.href);
  if (next && params.has("from")) url.searchParams.set("from", params.get("from"));
  return url.href;
}

function clearLessonItem() {
  if (!params.has("item")) return;
  params.delete("item");
  const url = new URL(location.href);
  url.searchParams.delete("item");
  history.replaceState(history.state, "", url);
}

function renderPracticeGuide(details) {
  if (!details.gate || reviewRequested || details.wrongSubject || details.wrongDate || details.blocked ||
      details.dayEnded || details.remaining === 0) {
    guide.hidden = true;
    return;
  }
  const progress = guideRecords.get(studyProgressKey);
  const key = prerequisiteLessons.find(id => !studyGate(id, progress, guideRecords.get(id)));
  if (!key) {
    guide.hidden = true;
    return;
  }
  const prerequisite = studyActivities[key];
  const history = guideRecords.get(key)?.history ?? [];
  const untried = publishedQuestions(prerequisite.concept, progress).some(question => !history.includes(question.id));
  const url = new URL(prerequisite.href, location.href);
  if (params.get("from") === "festival") url.searchParams.set("from", "festival");
  const reviewUrl = new URL(url);
  reviewUrl.searchParams.set("review", "1");
  if (untried) url.searchParams.set("new", "1");
  practiceLink.href = url.href;
  practiceLink.textContent = `${prerequisite.title} · ${untried ? "아직 안 푼 문제 풀기" : "다시 연습하기"}`;
  const now = Date.now();
  const day = studyDay(now);
  const due = reviewDueDay(progress?.concepts?.[prerequisite.concept]);
  const canReview = Number.isInteger(due) && due <= day &&
    !reviewGate(guideRecords, key, { day, used: festivalDailyLimit - details.remaining, active: null }, now);
  practiceReview.hidden = !canReview;
  practiceReview.href = reviewUrl.href;
  reviewDate.hidden = !Number.isInteger(due);
  if (Number.isInteger(due)) {
    const date = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" })
      .format(endOfStudyDay(due) - 1);
    reviewDate.textContent = due > day ? `다음 복습은 ${date}에 할 수 있어요.`
      : canReview ? "오늘 이 범위를 복습할 수 있어요."
        : "다음 학습일에 복습해요.";
  }
  guide.hidden = false;
}

function setFeedback(text) {
  if (feedback.textContent !== text) feedback.textContent = text;
}

function renderIllustration(question) {
  illustration.replaceChildren();
  if (question.format === "correction") {
    if (question.clue) illustration.textContent = question.clue;
    return;
  }

  const picture = document.createElement("div");
  picture.className = "paper-place paper-picture";
  picture.dataset.paperPlace = question.scene;
  picture.dataset.layout = question.operation ? "groups" : "single";
  illustration.append(picture);
  if (!question.operation) {
    if (!question.choiceArt && question.clue) {
      picture.append(makePaperPiece(paperPictureKinds[question.icon] ?? "desk"));
      const clue = document.createElement("p");
      clue.className = "paper-clue";
      clue.textContent = question.clue;
      illustration.append(clue);
    }
    return;
  }

  const object = paperMathObjects[question.object] ?? "fold";
  const group = (label, amount, { removed = false, bundled = false } = {}) => {
    const tray = document.createElement("div");
    const title = document.createElement("span");
    title.className = "paper-group-label";
    title.textContent = label;
    tray.className = removed ? "paper-group paper-group-removed" : "paper-group";
    const countable = question.operation === "count" || question.operation === "subtract";
    tray.setAttribute("role", countable ? "group" : "img");
    const accessibleLabel = label.endsWith(question.object) ? label : `${label}, ${question.object}`;
    tray.setAttribute("aria-label", countable ? label : `${accessibleLabel} ${amount}개`);
    title.setAttribute("aria-hidden", "true");
    tray.append(title);
    const contents = bundled ? document.createElement("span") : tray;
    if (bundled) {
      contents.className = "paper-ten";
      tray.append(contents);
    }
    for (let i = 0; i < amount; i++) {
      const piece = makePaperPiece(object);
      if (countable) {
        piece.removeAttribute("aria-hidden");
        piece.setAttribute("role", "img");
        piece.setAttribute("aria-label", question.object);
      }
      contents.append(piece);
    }
    if (!amount) {
      const empty = document.createElement("span");
      empty.textContent = "비었어요";
      tray.append(makePaperPiece("box"), empty);
    }
    return tray;
  };
  const symbol = text => {
    const badge = document.createElement("span");
    badge.className = "paper-symbol";
    badge.textContent = text;
    return badge;
  };
  switch (question.operation) {
    case "count":
      picture.append(group(question.amount ? question.object : "종이 상자", question.amount));
      break;
    case "add":
      picture.append(group("첫 번째 묶음", question.left), symbol("+"), group("두 번째 묶음", question.right));
      break;
    case "compare":
      picture.append(group("왼쪽 묶음", question.left), group("오른쪽 묶음", question.right));
      break;
    case "subtract": {
      const lantern = question.object === "종이등";
      picture.append(
        group(lantern ? "남은 종이등" : "남은 곳", question.amount - question.moved),
        group(lantern ? "길에 단 종이등" : "옮긴 곳", question.moved, { removed: true }),
      );
      break;
    }
    case "tens":
      picture.append(group("열 개 묶음", 10, { bundled: true }), symbol("+"), group("낱개", question.units));
      break;
  }
}

function sequenceArt(answer) {
  const actions = answer.split(" → ").map(text => paperActionKinds[text]);
  if (actions.length !== 2 || !actions.every(Boolean)) return null;
  const visual = document.createElement("span");
  visual.className = "paper-choice-art";
  visual.setAttribute("aria-hidden", "true");
  visual.append(makePaperPiece(actions[0]), "→", makePaperPiece(actions[1]));
  return visual;
}

function completePaperPicture(question) {
  const picture = illustration.querySelector(".paper-picture");
  if (!picture) return;
  if (question.concept === "sentence") {
    const option = question.choices.find(value => value.id === question.answer);
    const kind = paperPictureKinds[question.choiceArt?.[question.choices.indexOf(option)]];
    const scene = kind ? makePaperPiece(kind) : sequenceArt(option.value);
    if (scene && !picture.childElementCount) picture.append(scene);
  }
}

function highlightPieces(pieces, interval = 125) {
  for (const [index, piece] of [...pieces].entries()) {
    playPaperMotion(piece, [
      { transform: "translateY(0) scale(1)" },
      { transform: "translateY(-7px) scale(1.13)", filter: "drop-shadow(0 0 4px #bb691e)" },
      { transform: "translateY(0) scale(1)" },
    ], { duration: 300, delay: interval * index, easing: "ease-out" });
  }
}

function playSubtraction(picture) {
  const source = picture.querySelector(".paper-group:not(.paper-group-removed)");
  const origin = source.getBoundingClientRect();
  const pieces = picture.querySelectorAll(".paper-group-removed .paper-object");
  for (const [index, piece] of [...pieces].entries()) {
    stopPaperMotion(piece);
    const end = piece.getBoundingClientRect();
    const x = origin.right - end.left - end.width;
    const y = origin.top + origin.height * .52 - end.top - end.height / 2;
    playPaperMotion(piece, [
      { transform: `translate(${x}px, ${y}px) rotate(-10deg)` },
      { transform: `translate(${x * .42}px, ${y * .42 - 13}px) rotate(5deg)`, offset: .58 },
      { transform: "translate(0,0) rotate(0)" },
    ], { duration: 740, delay: 125 * index, fill: "backwards", easing: "ease-in-out" });
  }
}

function playAddition(picture) {
  const pieces = picture.querySelectorAll(".paper-group:last-child .paper-object");
  for (const [index, piece] of [...pieces].entries()) {
    playPaperMotion(piece, [
      { transform: "translate(0,0)" },
      { transform: "perspective(170px) translate(-24px,-12px) rotateX(-38deg) rotate(-8deg)", filter: "drop-shadow(0 0 4px #bb691e)" },
      { transform: "translate(0,0)" },
    ], { duration: 590, delay: 110 * index, easing: "ease-in-out" });
  }
}

function playLessonScene(question, completed = false) {
  if (!question || paperReducedMotion.matches || document.hidden) return;
  if (question.format === "correction") {
    if (completed) playPaperFold(noticeWords.querySelector("[data-corrected]"));
    else notice.querySelectorAll(".paper-letter").forEach((piece, index) => playPaperFold(piece, 100 * index));
    return;
  }
  const picture = illustration.querySelector(".paper-picture");
  if (!picture) return;
  if (question.operation === "subtract") {
    playSubtraction(picture);
    return;
  }
  if (question.operation === "add") {
    playAddition(picture);
    return;
  }
  if (question.operation === "tens") {
    picture.querySelectorAll(".paper-ten, .paper-group:last-child .paper-object")
      .forEach((piece, index) => playPaperFold(piece, 120 * index));
    return;
  }
  if (question.concept === "sentence") {
    const pieces = picture.querySelectorAll(".paper-object");
    pieces.forEach((piece, index) => {
      const delay = index * 420;
      if (piece.dataset.piece === "door") {
        playPaperMotion(piece, [
          { transform: "perspective(150px) rotateY(-68deg)", transformOrigin: "left center" },
          { transform: "perspective(150px) rotateY(0deg)", transformOrigin: "left center" },
        ], { duration: 690, delay, easing: "ease-out", fill: "backwards" });
      } else playPaperFold(piece, delay);
    });
    return;
  }
  picture.querySelectorAll(".paper-object").forEach((piece, index) => playPaperFold(piece, 100 * index));
}

function queueLessonEntry() {
  const attempt = currentAttempt();
  const question = questionFor(attempt);
  if (!question) return;
  const isCurrent = () => {
    const current = currentAttempt();
    return current?.instance === attempt.instance && allowed && current.phase !== "completed" && current.phase !== "found";
  };
  if (question.concept === "sentence") {
    choices.querySelectorAll(".paper-choice-art").forEach((piece, index) => {
      showSentenceChoices[index] ??= createPaperSceneEntry(.75);
      showSentenceChoices[index](piece.closest("button"), () => { if (isCurrent()) playPaperFold(piece, index * 85); });
    });
    return;
  }
  showLessonEntry(question.format === "correction" ? notice : illustration, () => {
    if (isCurrent()) playLessonScene(question);
  });
}

function updateSceneMotion() {
  replay.hidden = paperReducedMotion.matches;
  motionNote.hidden = !paperReducedMotion.matches;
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
  notice.dataset.paperPlace = question.scene;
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
  const history = record.history ?? [];
  updateSolvedQuestions(solved, history.map(id => catalog.questions.find(question => question.id === id &&
    question.concept === conceptId && question.status === "published")).filter(Boolean));
  const attempt = currentAttempt();
  const question = questionFor(attempt);
  const done = attempt?.phase === "completed";
  title.textContent = reviewRequested ? `${concept.name} 다시 만나기` : concept.name;
  end.hidden = !opened || done;
  card.hidden = !round.hidden || !question || (!opened && !done);
  if (!question) return;

  const findingComplete = attempt.phase === "found";
  const editing = allowed && !automaticAdvance.playing && !done && !findingComplete && attempt.pendingAnswer === undefined;
  scene.textContent = catalog.scenes[question.scene];
  repeatNote.hidden = !attempt.repeated;
  prompt.textContent = done ? question.explanation : question.prompt;
  instructions.textContent = attempt.phase === "find" ? "잘못 적힌 글자 칸을 누르세요."
    : question.format === "correction" && attempt.phase === "answer" ? `${attempt.position + 1}번째 글자 대신 넣을 글자를 고르세요.`
    : question.choiceArt && !done ? "문장과 어울리는 그림을 고르세요." : "";
  hint.hidden = done || findingComplete;
  hint.disabled = !editing;
  read.hidden = concept.subject !== "korean" || !("speechSynthesis" in window);
  updateSceneMotion();
  reveal.hidden = done || findingComplete || !attempt.hints;
  reveal.disabled = !editing;
  skip.hidden = done || attempt.reviewDay === undefined;
  skip.disabled = !editing;
  finish.hidden = !done || reviewRequested;
  finish.href = params.has("from") ? storyReturnLink(lessonKey) : "index.html";
  finish.textContent = params.get("from") === "festival" ? "광장 이야기로 돌아가기" : "동화책으로 돌아가기";

  if (renderedItem !== attempt.instance) {
    document.querySelector("#lesson-example").open = false;
    renderIllustration(question);
    const examples = { count: question.amount ? "counting" : "zero", compare: "comparison",
      subtract: "subtraction", add: "addition", tens: "tens" };
    mountPaperScene(exampleScene, examples[question.operation] ?? "lesson");
  }
  if (done) completePaperPicture(question);
  if (renderedItem !== attempt.instance || renderedPhase !== attempt.phase) {
    renderPaperNotice(attempt, question);
    choices.replaceChildren();
    const options = attempt.phase === "find"
      ? [...question.word].map((value, index) => ({ id: String(index), value, accessible: `${index + 1}번째 글자, ${value}` }))
      : attempt.order.map(id => question.choices.find(option => option.id === id));
    for (const option of options) {
      if (done || findingComplete) break;
      const button = document.createElement("button");
      button.type = "button";
      if (attempt.phase === "find") button.className = "paper-letter";
      button.dataset.choice = option.id;
      const art = question.choiceArt?.[question.choices.indexOf(option)];
      if (art && paperPictureKinds[art]) {
        const visual = document.createElement("span");
        visual.className = "paper-choice-art";
        visual.append(makePaperPiece(paperPictureKinds[art]));
        button.append(visual);
      } else {
        const sequence = question.concept === "sentence" ? sequenceArt(option.value) : null;
        if (sequence) {
          button.classList.add("paper-sequence");
          button.append(sequence);
        }
        button.append(String(option.value));
      }
      if (art || option.accessible) button.setAttribute("aria-label", option.accessible ?? option.value);
      button.addEventListener("click", () => void select(option.id));
      choices.append(button);
    }
    renderedItem = attempt.instance;
    renderedPhase = attempt.phase;
  }
  for (const button of choices.children) {
    button.disabled = !editing;
    button.setAttribute("aria-pressed", String(button.dataset.choice === (attempt.pendingAnswer ?? attempt.selected)));
  }
}

function showTime(details) {
  const { remaining, wrongSubject, canStudy } = details;
  const resumed = canStudy && !allowed;
  allowed = canStudy;
  automaticAdvance.setActive(canStudy);
  clockNote = clockMessage(details, concept.subject);
  const subject = concept.subject === "math" ? "수학" : "국어";
  time.textContent = wrongSubject ? `오늘의 과목 · ${subject === "국어" ? "수학" : "국어"}` : `${subject} · 약 ${Math.ceil(remaining / 60000)}분 남았어요`;
  const message = clockNote || questionNote;
  if (note.textContent !== message) note.textContent = message;
  renderPracticeGuide(details);
  showStudyEndLink(note.parentElement, remaining === 0 && !wrongSubject, card);
  render();
  if (allowed && queuedQuestion && !busy) {
    const advance = queuedQuestion === "advance";
    queuedQuestion = null;
    void openQuestion(advance);
  } else if (resumed && !busy) queueLessonEntry();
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
  let destination;
  let roundEnd;
  const committed = await commit((stored, records, dayClock, put) => {
    const progress = records.get(studyProgressKey);
    const today = dayClock.day;
    const latest = stored.current;
    const restoreDraft = latest?.reviewDay !== undefined && (latest.reviewDay !== today ||
      (!reviewRequested && latest.phase === "completed" && stored.previous && stored.previous.id !== latest.id));
    const old = restoreDraft ? stored.previous : latest;
    const oldQuestion = questionFor(old);
    const requested = !advance && !reviewRequested && publishedQuestions(conceptId, progress)
      .find(question => question.id === params.get("item"));
    const hasDraft = old?.pendingAnswer !== undefined || old?.selected !== undefined ||
      old?.position !== undefined || old?.hints > 0;
    const newPractice = !reviewRequested && params.get("new") === "1" &&
      (old?.phase === "completed" || (old?.repeated && !hasDraft)) &&
      publishedQuestions(conceptId, progress).some(question => !(stored.history ?? []).includes(question.id));
    if (!advance && !newPractice && oldQuestion && (!requested || requested.id === old.id) &&
        (old.phase !== "completed" || requested) &&
        (old.reviewDay !== undefined || !reviewRequested)) {
      if (old.phase === "completed") {
        const attempt = makeAttempt(requested, undefined, true, progress);
        const history = stored.history ?? [];
        return {
          value: { ...stored, current: attempt, history: history.includes(old.id) ? history : [...history, old.id] },
          bookmark: "이미 푼 문제 다시 연습",
        };
      }
      return { value: stored.current === old ? stored : { ...stored, current: old }, bookmark: "문항 이어서 풀기" };
    }
    if (reviewRequested) {
      const reviews = records.get(reviewKey) ?? {};
      const oldConcept = progress?.concepts?.[conceptId];
      if (reviews.slot?.day === today || reviewDueDay(oldConcept) > today ||
          (oldConcept?.introducedDay ?? today) >= today || studyRemaining(dayClock, Date.now()) < 60_000) {
        refused = "오늘은 이 복습을 열 수 없어요. 동화책에서 다른 활동을 골라 보세요.";
        return null;
      }
      put(reviewKey, { ...reviews, slot: { day: today, item: lessonKey, status: "offered" } });
    }
    const finishedId = !reviewRequested && old?.phase === "completed" ? old.id : undefined;
    const history = stored.history ?? [];
    const finishedHistory = finishedId && !history.includes(finishedId) ? [...history, finishedId] : history;
    const question = requested || chooseQuestion({ ...stored, history: finishedHistory }, reviewRequested, progress, finishedId);
    if (!question) {
      if (finishedId || (!reviewRequested && finishedHistory.length && publishedQuestions(conceptId, progress).length)) {
        if (publishedQuestions(conceptId, progress).length === 1) destination = nextLessonLink(progress);
        else roundEnd = { progress, finishedId };
        return { value: { ...stored, history: finishedHistory }, completed: true };
      }
      refused = "이 범위에 준비된 문제가 없어요.";
      return null;
    }
    const repeated = finishedHistory.includes(question.id);
    const drafts = { ...stored.drafts };
    if (requested && oldQuestion && old.phase !== "completed" && old.reviewDay === undefined) drafts[old.id] = old;
    const draft = !repeated && !reviewRequested && drafts[question.id];
    if (!reviewRequested) delete drafts[question.id];
    const attempt = draft && questionFor(draft) ? draft : makeAttempt(question, reviewRequested ? today : undefined, repeated, progress);
    return {
      value: { ...stored, current: attempt, history: finishedHistory, previous: reviewRequested ? old : null, drafts },
      bookmark: catalog.scenes[question.scene],
    };
  });
  if (roundEnd && committed) {
    showRoundEnd(roundEnd.progress, roundEnd.finishedId);
    render();
    return;
  }
  if (destination && committed) {
    await clock.leave();
    location.replace(destination);
    return;
  }
  if (refused) {
    setFeedback(refused);
    questionNote = refused;
    note.textContent = refused;
    clock.setActive(false);
    document.querySelector("[data-study-summary]")?.focus();
    return;
  }
  if (committed) {
    if (advance) clearLessonItem();
    opened = true;
    setFeedback("");
    render();
    if (advance) prompt.focus();
    queueLessonEntry();
    const attempt = currentAttempt();
    // An older version may have stored the choice just before a reload.
    if (attempt?.pendingAnswer !== undefined) await gradeAnswer(attempt, attempt.pendingAnswer);
    else if (attempt?.phase === "found") showFoundLetter(attempt);
  } else queuedQuestion = advance ? "advance" : "current";
}

function evidenceFor(attempt, question, independent, solved, revealed = false) {
  return {
    concept: conceptId, item: question.id, assessmentKey: question.reward, group: question.group, independent, solved, revealed,
    review: attempt.reviewDay !== undefined, repeated: attempt.repeated,
    answerSlot: attempt.order.indexOf(question.answer),
  };
}

function changeCurrent(stored, update) {
  const expected = currentAttempt();
  if (!expected || stored.current?.instance !== expected.instance || stored.current.phase !== expected.phase) return null;
  const outcome = update(stored.current, questionFor(stored.current));
  if (!outcome) return null;
  const { attempt, ...details } = outcome;
  const history = details.completed
    ? [...(stored.history ?? []).filter(id => id !== attempt.id), attempt.id] : stored.history;
  return { value: { ...stored, current: attempt, history }, ...details };
}

function select(id) {
  const attempt = currentAttempt();
  if (busy || automaticAdvance.playing || !attempt || !["find", "answer"].includes(attempt.phase) || attempt.pendingAnswer !== undefined) return;
  void gradeAnswer(attempt, id);
}

function showFoundLetter(attempt) {
  setFeedback("정답이에요. 이제 바른 글자를 골라요.");
  feedback.focus({ preventScroll: true });
  highlightPieces(noticeWords.querySelectorAll("[data-found]"));
  automaticAdvance.play(feedback, "correct", "잘 찾았어요!", "이제 바른 글자를 골라요.", async () => {
    if (currentAttempt()?.instance !== attempt.instance) return;
    if (await commit(stored => changeCurrent(stored, current => ({
      attempt: { ...current, phase: "answer" }, bookmark: "바른 글자 고르기",
    })))) {
      setFeedback("");
      choices.querySelector("button")?.focus();
    }
  });
}

async function advanceAfterResult(attempt) {
  if (currentAttempt()?.instance !== attempt.instance || !allowed) return;
  if (reviewRequested) {
    await clock.leave();
    location.assign(finish.href);
  } else await openQuestion(true);
}

async function gradeAnswer(attempt, choice) {
  if (currentAttempt()?.instance !== attempt.instance || currentAttempt().pendingAnswer !== attempt.pendingAnswer) return;
  const question = questionFor(attempt);
  const finding = attempt.phase === "find";
  const correct = finding ? Number(choice) === question.position : choice === question.answer;
  const found = finding && correct;
  if (!correct && question.format === "correction" && !attempt.mistakes) {
    const retry = await commit(stored => changeCurrent(stored, current => ({
      attempt: { ...current, pendingAnswer: undefined, mistakes: 1, firstWrong: !current.hints },
      bookmark: finding ? "틀린 글자 다시 찾기" : "바른 글자 다시 고르기",
    })), `${attempt.instance}:${attempt.phase}:retry`);
    if (retry) {
      setFeedback(finding ? "낱말을 다시 읽고 틀린 글자를 찾아보세요." : "찾은 자리에 어울리는 다른 글자를 골라 보세요.");
      automaticAdvance.play(feedback, "guide", "한 번 더 해 볼까요?", feedback.textContent, () => {
        render();
        choices.querySelector("button")?.focus();
      });
      render();
    }
    return;
  }
  const saved = await commit(stored => changeCurrent(stored, current => ({
    attempt: {
      ...current, pendingAnswer: undefined, selected: undefined,
      phase: found ? "found" : "completed",
      position: found ? question.position : current.position,
    },
    completed: !found,
    award: correct && !finding && !current.repeated ? question.reward : null,
    evidence: found ? undefined : evidenceFor(current, question,
      current.firstWrong ? false : current.hints || current.mistakes ? undefined : correct, correct),
  })), `${attempt.instance}:${attempt.phase}:answer`);
  if (!saved) return;
  if (found) {
    showFoundLetter(currentAttempt());
    return;
  }
  clearLessonItem();
  playLessonScene(question, true);
  const result = correct ? (awarded ? "정답이에요! 10 XP를 받았어요." : "정답이에요.") : "오답이에요.";
  setFeedback(`${result} ${question.explanation}`);
  feedback.focus({ preventScroll: true });
  automaticAdvance.play(feedback, correct ? "correct" : "incorrect",
    correct ? (awarded ? "정답이에요! +10 XP" : "정답이에요!") : "오답이에요",
    question.explanation, () => advanceAfterResult(attempt));
}

async function revealAnswer() {
  const attempt = currentAttempt();
  if (!attempt || !["find", "answer"].includes(attempt.phase) || attempt.pendingAnswer !== undefined) return;
  const saved = await commit(stored => changeCurrent(stored, (current, question) => {
    return {
      attempt: { ...current, phase: "completed" },
      completed: true,
      evidence: evidenceFor(current, question, current.firstWrong ? false : undefined, false, true),
    };
  }), `${attempt.instance}:${attempt.phase}:reveal`);
  if (!saved) return;
  clearLessonItem();
  const question = questionFor(currentAttempt());
  playLessonScene(question, true);
  setFeedback(`풀이를 함께 확인했어요. ${question.explanation}`);
  feedback.focus({ preventScroll: true });
  automaticAdvance.play(feedback, "guide", "함께 확인해요", question.explanation,
    () => advanceAfterResult(attempt));
}

paperReducedMotion.addEventListener("change", updateSceneMotion);
replay.addEventListener("click", () => {
  const attempt = currentAttempt();
  const question = questionFor(attempt);
  if (question?.concept === "sentence" && attempt.phase !== "completed") queueLessonEntry();
  else playLessonScene(question, attempt?.phase === "completed");
});
reveal.addEventListener("click", () => void revealAnswer());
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

end.addEventListener("click", async () => {
  await clock.leave();
  location.assign("index.html?view=summary");
});
function queueOpening() {
  queuedQuestion = "current";
  clock.setActive(true);
}

window.addEventListener("pageshow", refreshRestoredStudyPage);

async function initialize() {
  if (!activity || !concept) {
    note.textContent = "동화책에서 활동을 골라 주세요.";
    return;
  }
  try {
    const response = await fetch("content/grade-1.json?v=guest-review");
    if (!response.ok) throw new Error("Content unavailable");
    catalog = await response.json();
    database = await openPracticeStore();
    guideRecords = await readPracticeRecords(database, [lessonKey, studyProgressKey, reviewKey, ...prerequisiteLessons]);
    record = guideRecords.get(lessonKey) ?? record;
  } catch {
    note.textContent = "학습 자료나 저장 기록을 열 수 없어요. 새로고침해 주세요.";
    return;
  }
  if (params.get("from") === "festival") {
    const back = document.querySelector("#lesson-return");
    back.href = studyActivities.festival.href;
    back.textContent = "광장 이야기로";
  }
  const attempt = currentAttempt();
  if (reviewRequested && attempt?.phase === "completed" && attempt.reviewDay !== undefined && questionFor(attempt)) {
    location.replace(params.has("from") ? storyReturnLink(lessonKey) : "index.html");
    return;
  }
  clock = createFestivalClock(database, showTime, { subject: concept.subject, activity: lessonKey, review: reviewRequested });
  queueOpening();
  await clock.checkpoint();
}

void initialize();
