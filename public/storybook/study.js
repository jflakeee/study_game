"use strict";

const params = new URLSearchParams(location.search);
const view = params.get("view");
const selectedSubject = params.get("subject");
const initialDay = studyDay(Date.now());
const requestedDay = params.get("day");
const summaryDay = requestedDay && /^\d{1,6}$/.test(requestedDay) ? Number(requestedDay) : initialDay;
const subjects = { math: "수학", korean: "국어" };
const careerText = {
  doctor: "의사는 축제에 가기 전에 진료실을 안내해요.",
  teacher: "교사는 친구들이 걸어갈 길에 종이등을 달아요.",
  friend: "종이 마을 친구는 축제에 필요한 물건을 모아요.",
};
const home = document.querySelector("#study-home");
const library = document.querySelector("#study-library");
const summary = document.querySelector("#study-summary");
const note = document.querySelector("#study-note");
const navigation = document.querySelector("#study-next");
const reviewLink = document.querySelector("#study-review");
const showCareerScene = createPaperSceneEntry();
const cover = document.querySelector("#study-cover");
cover.hidden = view === "activities" || view === "summary";
const activityArt = {
  state: "letter", festival: "lantern", ball: "ball-fold", paper: "pencil",
  "lantern-matching": "link-fold", "lantern-order": "steps", "lantern-placement": "filled-slot",
  "paper-route": "sign-right", "festival-differences": "lens", "festival-collect": "diamond-flag",
  "festival-rhythm": "drum", "festival-timing": "flag", "decorate-house": "house-lit",
  "decorate-clothes": "shirt", "decorate-makeup": "face-decorated",
  "lesson-count-small": "boat", "lesson-quantity": "lantern", "lesson-zero": "letter-box",
  "lesson-count-nine": "dots-fold", "lesson-add-small": "plus-fold", "lesson-subtract-small": "letter-box",
  "lesson-tens": "filled-slot", "lesson-letter-open": "tree", "lesson-letter-final": "book",
  "lesson-letter-correction": "pencil", "lesson-sentence": "door",
};

function studyIcon(kind) {
  const piece = makePaperPiece(kind);
  piece.classList.add("paper-guide-icon");
  return piece;
}

for (const [id, kind] of [["study-math", "lantern"], ["study-korean", "book"]]) {
  document.getElementById(id).prepend(studyIcon(kind));
}

let database;
let records;
let notice = "";

function actLink(id, origin, extra) {
  const activity = studyActivities[id];
  if (!activity) return "";
  const url = new URL(activity.href, location.href);
  if ((origin === "festival" && id !== "festival") || origin === "library") url.searchParams.set("from", origin);
  if (extra === "review") url.searchParams.set("review", "1");
  const career = records.get(studyProgressKey)?.career;
  if (id === "festival" && Object.hasOwn(careerText, career)) url.searchParams.set("role", career);
  return url.href;
}

function availability(id, progress, day, now) {
  const activity = studyActivities[id];
  if (day.day > studyDay(now)) return "기기의 날짜를 확인해 주세요.";
  if (day.subject && day.subject !== activity.subject) return `오늘은 ${subjects[day.subject]} 공부를 시작했어요.`;
  if (studyRemaining(day, now) === 0) return "오늘 학습 시간이 끝났어요.";
  return studyGate(id, progress, records.get(id));
}

function bookmarkFor(progress, subject) {
  const bookmarks = progress.bookmarks?.[subject];
  return bookmarks?.optional ?? bookmarks?.main;
}

function nextActivity(progress, subject) {
  const ordered = subject === "math"
    ? ["state", "lantern-matching", "lesson-count-nine", "festival", "lesson-add-small", "lesson-subtract-small", "lesson-tens"]
    : ["lesson-letter-open", "lesson-letter-final", "lesson-letter-correction", "lesson-sentence", "paper"];
  for (const id of ordered) {
    const activity = studyActivities[id];
    if (!studyGate(id, progress, records.get(id))) {
      if (id === "festival") {
        if (!progress.festivalCompleted && !records.get(id)?.chapter?.ended) return id;
        continue;
      }
      if (!hasStudyPractice(progress, activity.concept)) return id;
      continue;
    }
    const prerequisite = `lesson-${activity.gate}`;
    if (studyActivities[prerequisite] && !studyGate(prerequisite, progress, records.get(prerequisite))) return prerequisite;
  }
  return subject === "math" ? "festival" : "lesson-letter-correction";
}

function renderHome(progress, day, remaining, now) {
  const subject = day.subject ?? (Object.hasOwn(subjects, selectedSubject) ? selectedSubject : null);
  const opening = home.hidden;
  home.hidden = false;
  if (opening) {
    const careers = home.querySelector("#study-careers");
    showCareerScene(careers, () => {
      careers.querySelectorAll(".paper-object").forEach((piece, index) => playPaperFold(piece, 135 * index));
    });
  }
  document.querySelector("#study-time").textContent = day.subject
    ? `오늘 ${subjects[day.subject]} · 약 ${Math.ceil(remaining / 60_000)}분 남았어요.`
    : "오늘 할 과목을 살펴봐요. 문제를 시작하면 오늘의 과목이 정해져요.";
  const career = Object.hasOwn(careerText, progress.career) ? progress.career : "friend";
  const hero = cover.querySelector("[data-cover-character] .paper-object");
  if (hero && hero.dataset.piece !== career) {
    hero.dataset.piece = career;
    playPaperFold(hero);
  }
  document.querySelector("#study-story").textContent = careerText[career];
  for (const button of document.querySelectorAll("[data-career]")) {
    button.setAttribute("aria-pressed", String(button.dataset.career === career));
  }

  const bookmark = subject && (bookmarkFor(progress, subject) ??
    (subject === "math" && records.get("festival")?.chapter?.role && !records.get("festival").chapter.ended
      ? { activity: "festival", detail: "풀던 광장 이야기" } : null));
  const id = bookmark?.activity ?? (subject && nextActivity(progress, subject));
  const active = id && studyActivities[id];
  const locked = active && availability(id, progress, day, now);
  const recommended = active && locked && remaining > 0 ? nextActivity(progress, subject) : null;
  const available = recommended || id;
  navigation.hidden = !active || Boolean(availabilityIfNeeded(available, progress, day, now));
  const notice = document.querySelector("#study-bookmark");
  notice.textContent = bookmark?.detail ?? locked ?? "";
  if (!navigation.hidden) {
    navigation.textContent = studyActivities[available].title;
    navigation.href = actLink(available, bookmark?.origin ?? (recommended && id === "festival" ? "festival" : null));
  }
  reviewLink.hidden = true;
  if (subject && remaining >= 60_000 && records.get("math-review")?.slot?.day !== studyDay(now)) {
    const due = Object.entries(progress.concepts ?? {}).filter(([concept, state]) =>
      learningConcepts[concept]?.subject === subject && studyActivities[`lesson-${concept}`] &&
      state.introducedDay < day.day && reviewDueDay(state) <= day.day &&
      !availability(`lesson-${concept}`, progress, day, now))
      .sort((first, second) => reviewDueDay(first[1]) - reviewDueDay(second[1]))[0];
    if (due) {
      reviewLink.hidden = false;
      reviewLink.href = actLink(`lesson-${due[0]}`, bookmark?.origin, "review");
    }
  }
}

function availabilityIfNeeded(id, progress, day, now) {
  return Object.hasOwn(studyActivities, id) ? availability(id, progress, day, now) : "";
}

function renderLibrary(progress, day, now) {
  library.hidden = false;
  const list = document.querySelector("#study-activities");
  list.replaceChildren();
  for (const [subject, name] of Object.entries(subjects)) {
    const heading = document.createElement("h3");
    heading.textContent = name;
    const activities = document.createElement("ul");
    activities.className = "activity-list";
    for (const [id, activity] of Object.entries(studyActivities)) {
      if (activity.subject !== subject || activity.reviewOnly) continue;
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = actLink(id, "library");
      link.append(studyIcon(activityArt[id] ?? "book"), activity.title);
      item.append(link);
      const status = availability(id, progress, day, now);
      if (status) item.append(studyIcon("lock-fold"), status);
      activities.append(item);
    }
    list.append(heading, activities);
  }
}

function dayLabel(day) {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "long" })
    .format(endOfStudyDay(day) - 1);
}

function paragraph(text) {
  const item = document.createElement("p");
  item.textContent = text;
  return item;
}

function renderSummary(progress, current, now) {
  summary.hidden = false;
  const date = summaryDay;
  const entry = progress.days?.[date];
  const currentDate = current.day === date;
  const subject = entry?.subject ?? (currentDate ? current.subject : null);
  const stored = records.get(studyClockKey);
  const snapshot = currentDate ? current : stored?.day === date ? expireActivity(stored, now) : null;
  const used = snapshot ? festivalDailyLimit - studyRemaining(snapshot, now) : entry?.used ?? 0;
  document.querySelector("#study-summary-heading").textContent = date === initialDay ? "오늘 학습" : "지난 학습";
  document.querySelector("#summary-time").textContent = `${dayLabel(date)}${subject ? ` · ${subjects[subject]} ${Math.floor(used / 60_000)}분` : ""}`;
  const details = document.querySelector("#summary-details");
  details.replaceChildren();
  const concepts = Object.entries(entry?.concepts ?? {}).filter(([id]) => learningConcepts[id]).slice(-2);
  for (const [id, result] of concepts) {
    details.append(paragraph(`${learningConcepts[id].name} · ${result === "shown" ? "함께 확인했어요." : "연습했어요."}`));
  }
  const completed = Object.keys(entry?.completed ?? {}).filter(id => studyActivities[id]);
  if (completed.length) {
    details.append(paragraph(`마친 활동 · ${completed.slice(-2).map(id => studyActivities[id].title).join(", ")}`));
  }
  const earned = Object.values(progress.awards ?? {}).filter(award => award.day === date && award.subject === subject);
  if (earned.length) details.append(paragraph(`이날 얻은 경험치 ${earned.length * 10} XP`));
  if (entry?.story) {
    const reread = document.createElement("details");
    const caption = document.createElement("summary");
    caption.textContent = "완성한 동화 다시 읽기";
    reread.append(caption, paragraph(entry.story));
    details.append(reread);
  }

  const bookmark = subject && bookmarkFor(progress, subject);
  if (bookmark && studyActivities[bookmark.activity]) {
    details.append(paragraph(`다음에 이어 할 곳 · ${studyActivities[bookmark.activity].title}${bookmark.detail ? ` · ${bookmark.detail}` : ""}`));
  }
  if (!details.childElementCount) details.append(paragraph("이날 기록한 정규 학습이 없어요."));

  const dates = document.querySelector("#summary-days");
  dates.replaceChildren();
  for (const oldDay of Object.keys(progress.days ?? {}).map(Number).filter(value => value !== date).sort((a, b) => b - a).slice(0, 7)) {
    const link = document.createElement("a");
    link.href = `index.html?view=summary&day=${oldDay}`;
    link.textContent = dayLabel(oldDay);
    dates.append(link);
  }
}

async function refresh() {
  try {
    records = await readPracticeRecords(database, [studyClockKey, studyProgressKey, "math-review", ...Object.keys(studyActivities)]);
    const progress = records.get(studyProgressKey) ?? {};
    const now = Date.now();
    const day = studyDayState(records.get(studyClockKey), now);
    note.textContent = notice;
    if (view === "activities") renderLibrary(progress, day, now);
    else if (view === "summary") renderSummary(progress, day, now);
    else renderHome(progress, day, studyRemaining(day, now), now);
  } catch {
    note.textContent = "학습 기록을 열 수 없어요. 학습 탭을 닫고 새로고침해 주세요.";
  }
}

for (const button of document.querySelectorAll("[data-career]")) {
  button.addEventListener("click", async () => {
    if (!database) return;
    try {
      await changePracticeState(database, studyProgressKey, saved => ({ ...saved, career: button.dataset.career }));
      notice = "다음 장을 시작할 때 고른 캐릭터로 이어 갈 수 있어요.";
      await refresh();
      playPaperFold(button.querySelector(".paper-object"));
    } catch {
      note.textContent = "캐릭터 선택을 저장할 수 없어요.";
    }
  });
}

async function initialize() {
  try {
    database = await openPracticeStore();
    await refresh();
    window.addEventListener("focus", () => void refresh());
  } catch {
    note.textContent = "학습 기록을 열 수 없어요. 브라우저를 새로고침해 주세요.";
  }
}

void initialize();
