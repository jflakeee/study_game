"use strict";

const learningConcepts = {
  "count-small": { name: "1~5개 세기", subject: "math" },
  "quantity": { name: "수량과 숫자 연결", subject: "math", requires: "count-small" },
  "zero": { name: "아무것도 없을 때 0", subject: "math", requires: "count-small" },
  "count-nine": { name: "9까지의 수", subject: "math", requires: "quantity", level: "provisional" },
  "add-small": { name: "모아 세기", subject: "math", requires: "count-nine", level: "provisional" },
  "subtract-small": { name: "옮긴 뒤 남은 수", subject: "math", requires: "count-nine", level: "provisional" },
  "tens": { name: "열 개 묶음과 낱개", subject: "math", requires: "count-nine", level: "provisional" },
  "position": { name: "위치와 방향", subject: "math" },
  "shape": { name: "같은 모양 찾기", subject: "math" },
  "rhythm": { name: "반복되는 순서", subject: "math" },
  "letter-open": { name: "받침 없는 낱말", subject: "korean" },
  "letter-final": { name: "받침 있는 낱말", subject: "korean", requires: "letter-open", level: "provisional" },
  "letter-correction": { name: "틀린 글자 찾고 고치기", subject: "korean", requires: "letter-final", level: "provisional" },
  "sentence": { name: "문장과 그림 연결", subject: "korean", requires: "letter-final", level: "provisional" },
};

const studyActivities = {
  state: { title: "개수 세기 입문", href: "practice.html?mode=practice", subject: "math", concept: "count-small", main: true },
  festival: { title: "광장 이야기", href: "practice.html?mode=festival", subject: "math", concept: "subtract-small", gate: "count-nine", gateLevel: "provisional", main: true },
  ball: { title: "숫자 종이공", href: "practice.html?mode=ball", subject: "math", concept: "subtract-small", gate: "subtract-small" },
  "lantern-matching": { title: "종이등 짝짓기", href: "lantern-matching.html", subject: "math", concept: "quantity", gate: "count-small" },
  "lantern-order": { title: "종이등 순서 맞추기", href: "lantern-matching.html?mode=order", subject: "math", concept: "quantity", gate: "quantity" },
  "lantern-placement": { title: "종이등 자리 맞추기", href: "lantern-matching.html?mode=placement", subject: "math", concept: "position", gate: "quantity" },
  "paper-route": { title: "종이 마을 길 찾기", href: "paper-route.html", subject: "math", concept: "position" },
  "festival-differences": { title: "틀린 그림 찾기", href: "festival-differences.html", subject: "math", concept: "shape" },
  "festival-collect": { title: "같은 그림 세 개 모으기", href: "festival-differences.html?mode=collect", subject: "math", concept: "shape" },
  "festival-rhythm": { title: "축제 북 박자 맞추기", href: "festival-rhythm.html", subject: "math", concept: "rhythm" },
  "festival-timing": { title: "종이등 신호 맞추기", href: "festival-timing.html", subject: "math" },
  "decorate-house": { title: "축제 안내소 꾸미기", href: "decorate.html?mode=house", subject: "math", concept: "count-small", gate: "count-small" },
  "decorate-clothes": { title: "공연 옷입히기", href: "decorate.html?mode=clothes", subject: "math", concept: "shape" },
  "decorate-makeup": { title: "종이 인형 무대 화장", href: "decorate.html?mode=makeup", subject: "math", concept: "position" },
  paper: { title: "종이에 쓰는 국어", href: "korean.html", subject: "korean" },
};

for (const [id, concept] of Object.entries(learningConcepts)) {
  if (["position", "shape", "rhythm"].includes(id)) continue;
  studyActivities[`lesson-${id}`] = {
    title: concept.name, href: `lesson.html?concept=${id}`, subject: concept.subject, concept: id,
    gate: concept.requires, gateLevel: concept.level, main: true,
  };
}

function canonicalAward(id) {
  return id === "ball-3" || id === "lantern-subtract-four" ? "teacher-main" : id;
}

// Balance answer positions across attempts. Keep the resulting order on the attempt.
function orderedChoices(values, answer, recent = []) {
  const counts = values.map((_, index) => recent.filter(slot => slot === index).length);
  const slots = values.map((_, index) => index).filter(index => counts[index] === Math.min(...counts));
  const order = values.filter(value => value !== answer);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.splice(slots[Math.floor(Math.random() * slots.length)], 0, answer);
  return order;
}

function passesFive(answers) {
  const correct = answers.filter(answer => answer.correct);
  return answers.length === 5 && correct.length >= 4 && new Set(correct.map(answer => answer.group)).size >= 2;
}

function studyMastery(concept) {
  const recent = Object.values(concept?.first ?? {}).sort((a, b) => b.at - a.at).slice(0, 5);
  const recollections = (concept?.recalls ?? []).filter(answer => answer.correct);
  if (new Set(recollections.map(answer => answer.day)).size >= 2 &&
      recollections.some(answer => answer.transfer)) return "secure";
  return passesFive(recent) ? "provisional" : concept?.introducedDay !== undefined ? "learning" : "not_introduced";
}

function hasUnlockedConcept(concept) {
  if (!concept) return false;
  if (concept.unlocked || ["provisional", "secure"].includes(studyMastery(concept))) return true;
  // Old saves have no milestone. Recover eligibility even if the last two answers were wrong.
  if (concept.unlocked !== undefined) return false;
  const answers = Object.values(concept.first ?? {}).sort((a, b) => a.at - b.at);
  return answers.some((_, i) => i >= 4 && passesFive(answers.slice(i - 4, i + 1)));
}

function reviewDueDay(concept) {
  // Older versions put every miss/reveal in history but scheduled only correct answers.
  const last = concept?.recalls?.at(-1)?.day ?? concept?.introducedDay;
  if (!Number.isInteger(last)) return concept?.dueDay ?? Infinity;
  return Math.min(concept?.dueDay ?? last + 1, last + 6);
}

function hasStudyPractice(progress, concept) {
  return Boolean(progress?.concepts?.[concept]?.practiced ||
    (concept === "count-small" && progress?.legacyEarned?.includes("learn-count")));
}

function studyGate(activityId, progress, existing) {
  const activity = studyActivities[activityId];
  if (!activity?.gate) return "";
  // A pre-upgrade bookmark keeps the lesson that had already been opened.
  if (existing?.chapter?.role || existing?.attempt?.moved ||
      existing?.attempt?.answers?.length || existing?.review?.returnAttempt ||
      existing?.paired?.length || existing?.earned?.length || existing?.repeated) return "";

  const required = activity.gate;
  if (activityId === "ball" && !hasUnlockedConcept(progress?.concepts?.["count-nine"])) {
    return "‘9까지의 수’부터 연습해요.";
  }
  const open = activity.gateLevel === "provisional"
    ? hasUnlockedConcept(progress?.concepts?.[required])
    : hasStudyPractice(progress, required);
  return open ? "" : `‘${learningConcepts[required].name}’부터 연습해요.`;
}

function recordStudyProgress(saved, subject, activityId, clock, now, metadata, change, type) {
  const activity = studyActivities[activityId];
  const progress = saved ?? {};
  if (!activity || activity.reviewOnly) return progress;
  const day = clock.day;
  const entry = progress.days?.[day] ?? { subject, concepts: {}, completed: {} };
  const daily = { ...entry, used: clock.used };
  if (type === "pulse") {
    return entry.used === daily.used ? progress : { ...progress, days: { ...progress.days, [day]: daily } };
  }
  const bookmarks = { ...progress.bookmarks };
  const subjectMarks = { ...bookmarks[subject] };
  const slot = activity.main ? "main" : "optional";
  const existingMark = subjectMarks[slot];
  if (type === "start" || change?.bookmark) {
    subjectMarks[slot] = {
      activity: activityId, detail: change?.bookmark ?? (existingMark?.activity === activityId ? existingMark.detail : ""),
      origin: (existingMark?.activity === activityId ? existingMark.origin : null) ?? metadata.origin ?? null,
      at: now,
    };
  }
  if (change?.completed) {
    daily.completed = { ...daily.completed, [activityId]: true };
    if (subjectMarks[slot]?.activity === activityId) delete subjectMarks[slot];
  }
  if (change?.story) daily.story = change.story;
  bookmarks[subject] = subjectMarks;

  const concepts = { ...progress.concepts };
  const evidence = change?.evidence;
  if (evidence && learningConcepts[evidence.concept]) {
    const prior = concepts[evidence.concept] ?? {};
    const next = {
      ...prior, introducedDay: prior.introducedDay ?? day,
      practiced: prior.practiced || Boolean(evidence.solved),
      lastGroup: evidence.group ?? prior.lastGroup,
    };
    const assessment = canonicalAward(evidence.assessmentKey ?? evidence.item);
    if (Number.isInteger(evidence.answerSlot) && !evidence.repeated && !evidence.review) {
      next.answerSlots = [...(prior.answerSlots ?? []), evidence.answerSlot].slice(-4);
    }
    if (!evidence.repeated && typeof evidence.independent === "boolean" && assessment && !prior.first?.[assessment]) {
      next.first = { ...prior.first, [assessment]: { correct: evidence.independent, at: now, group: evidence.group } };
    }
    if (evidence.review) {
      next.recalls = [...(prior.recalls ?? []), {
        day, correct: evidence.independent === true, transfer: Boolean(prior.lastGroup && prior.lastGroup !== evidence.group),
      }].slice(-14);
      // A guest who returns on the due date must be inside the 7-day retention window.
      const intervals = [1, 3, 6];
      next.interval = evidence.independent === true ? Math.min((prior.interval ?? 0) + 1, intervals.length - 1) : 0;
      next.dueDay = day + intervals[next.interval];
    } else if (next.dueDay === undefined || (!evidence.solved && !evidence.repeated)) {
      next.dueDay = Math.min(reviewDueDay(prior), day + 1);
    }
    next.unlocked = hasUnlockedConcept(prior) || ["provisional", "secure"].includes(studyMastery(next));
    if (evidence.item) next.lastItem = evidence.item;
    concepts[evidence.concept] = next;
    daily.concepts = { ...daily.concepts, [evidence.concept]: evidence.revealed ? "shown" : "practiced" };
  } else if (change?.completed && activity.concept) {
    daily.concepts = { ...daily.concepts, [activity.concept]: "practiced" };
  }

  const awards = { ...progress.awards };
  const award = change?.award && canonicalAward(change.award);
  const alreadyEarned = award && (awards[award] || progress.legacyEarned?.some(key => canonicalAward(key) === award));
  if (award && !alreadyEarned) awards[award] = { subject, day, activity: activityId };
  const receipts = { ...progress.receipts };
  if (metadata.submissionId && change?.receipt !== false) receipts[metadata.submissionId] = { accepted: true, award: Boolean(award && !alreadyEarned) };

  return { ...progress, concepts, awards, bookmarks, receipts, days: { ...progress.days, [day]: daily },
    festivalCompleted: progress.festivalCompleted || Boolean(change?.story) };
}

function storyReturnLink(activityId) {
  const current = new URLSearchParams(location.search).get("from");
  if (current === "festival" && activityId !== "festival" && studyActivities[activityId]?.subject === "math") {
    return studyActivities.festival.href;
  }
  return "index.html?view=activities";
}

function connectStudyLinks(activityId, selector) {
  const params = new URLSearchParams(location.search);
  for (const link of document.querySelectorAll(selector)) {
    if (params.has("from")) link.href = storyReturnLink(activityId);
  }
  const nav = document.querySelector("main > nav");
  if (nav && !nav.querySelector("[data-study-home]")) {
    const home = document.createElement("a");
    home.dataset.studyHome = "";
    home.href = "index.html";
    home.textContent = "동화책";
    nav.append(" · ", home);
  }
}

function showStudyEndLink(container, visible, area) {
  let link = container.querySelector("[data-study-summary]");
  if (!link && visible) {
    link = document.createElement("a");
    link.dataset.studySummary = "";
    link.href = "index.html?view=summary";
    link.textContent = "오늘 학습 보기";
    container.append(link);
  }
  if (link) link.hidden = !visible;
  if (visible && area?.contains(document.activeElement)) link?.focus();
}

function saveStudyTask(clock, key, initial, update, describe) {
  return clock.commit([key], (records, put) => {
    const current = records.get(key) ?? initial;
    const next = update(current);
    const value = current.repeated && !next.repeated ? { ...next, repeated: true } : next;
    put(key, value);
    const completed = value.earned?.length > 0 && !current.earned?.length;
    const description = describe(value, current);
    return { value, completed, ...description, award: completed && !value.repeated ? value.earned.at(-1) : null };
  });
}

function refreshRestoredStudyPage(event) {
  if (event.persisted) location.reload();
}

async function openStudyTask(database, key, initial) {
  const state = await changePracticeState(database, key, saved => saved?.earned?.length || saved?.done
    ? { ...initial, repeated: true } : saved ?? initial);
  document.querySelector("[data-study-repeat]").hidden = !state.repeated;
  window.addEventListener("pageshow", refreshRestoredStudyPage);
  return state;
}

function studyTaskFeedback(message, awarded) {
  return awarded ? `${message} 10 XP를 받았어요.` : message;
}

function updateSolvedQuestions(details, questions) {
  const ids = JSON.stringify(questions.map(question => question.id));
  if (details.dataset.items === ids) return;
  details.dataset.items = ids;
  details.hidden = !questions.length;
  details.querySelector("ul").replaceChildren(...questions.map(question => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    const url = new URL(location.href);
    url.searchParams.delete("new");
    url.searchParams.delete("review");
    url.searchParams.set("item", question.id);
    link.href = url.href;
    link.textContent = question.prompt;
    item.append(link);
    return item;
  }));
}

function taskEvidence(key, complete) {
  const concept = studyActivities[key]?.concept;
  return complete && concept ? { concept, item: key, group: key, solved: true } : undefined;
}

function bindStudySummary(clock, container, close = () => clock.leave()) {
  const link = document.createElement("a");
  link.href = "index.html?view=summary";
  link.textContent = "오늘은 여기까지";
  link.addEventListener("click", async event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    await close();
    location.assign(link.href);
  });
  container.append(" ", link);
}

function reviewGate(records, activityId, dayClock, now) {
  const activity = studyActivities[activityId];
  const saved = records.get(activityId);
  if (saved?.current?.reviewDay === dayClock.day && saved.current.phase !== "completed") return "";
  const progress = records.get(studyProgressKey);
  const concept = progress?.concepts?.[activity?.concept];
  const usedSlot = records.get("math-review")?.slot?.day === dayClock.day;
  if (usedSlot) return "오늘 복습은 한 문제만 해요.";
  if (reviewDueDay(concept) > dayClock.day ||
      (concept?.introducedDay ?? dayClock.day) >= dayClock.day) return "이 개념은 복습할 날에 다시 만나요.";
  return studyRemaining(dayClock, now) < 60_000 ? "다음 학습일에 복습해요." : "";
}
