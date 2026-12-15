"use strict";

if (practiceMode) {
  const question = document.querySelector("#practice-prompt");
  const feedback = document.querySelector("#selection");
  const actions = document.querySelector("#practice-actions");
  const easierButton = document.querySelector("#practice-help");
  const skipReview = document.querySelector("#review-skip");
  const modeLink = document.querySelector("#mode-link");
  const xp = document.querySelector("#practice-xp");
  const storageNote = document.querySelector("#practice-storage");
  const answerChoices = document.querySelector(".numerals");
  const repeatNote = document.querySelector("#practice-repeat-note");
  const solved = document.querySelector("#practice-solved");
  const requestedItem = new URLSearchParams(location.search).get("item");
  const automaticAdvance = createQuestionAdvance();
  const [startButton, moveButton, resultButton] = phases;
  const exercises = {
    "teacher-main": { start: 9, moved: 3, answer: 6, options: [5, 6, 7] },
    "teacher-followup": { start: 7, moved: 2, answer: 5, options: [4, 5, 6] },
    "teacher-small": { start: 4, moved: 1, answer: 3, options: [4, 3, 2] },
    "doctor-small": { start: 3, moved: 1, answer: 2, options: [3, 1, 2] },
    "friend-small": { start: 2, moved: 1, answer: 1, options: [3, 1, 2] },
    opening: { start: 5, answer: 4, options: [3, 4, 5] },
    followup: { start: 3, answer: 2, options: [1, 2, 3] },
    "doctor-main": { start: 8, moved: 2, answer: 6, options: [5, 6, 7] },
    "doctor-followup": { start: 5, moved: 1, answer: 4, options: [4, 5, 3] },
  };
  exercises["learn-count"] = { start: 4, answer: 4, options: [3, 4, 5], counting: true };
  exercises["count-five"] = { start: 5, answer: 5, options: [4, 5, 6], review: true };
  exercises["count-seven"] = { start: 7, answer: 7, options: [6, 7, 8], review: true };
  const amounts = [1, 2, 3, 4];
  for (const moved of amounts) {
    const answer = 9 - moved;
    exercises[`ball-${moved}`] = { start: 9, moved, answer, options: [answer - 1, answer, answer + 1] };
  }
  const storeKey = doctorReview ? "doctor-review" : festivalMode ? "festival" : ballMode ? "ball" : "state";
  const firstItem = doctorReview ? "doctor-main" : ballMode ? "ball-setup" : "learn-count";
  const followUpItem = doctorReview ? "doctor-followup" : "followup";
  const ballPanel = document.querySelector("#ball-panel");
  const postScene = mode === "practice";
  const postReplay = document.querySelector("#post-replay-animation");
  const postMotionNote = document.querySelector("#post-motion-note");
  const showPostEntry = postScene ? createPaperSceneEntry() : null;
  const face = document.querySelector("#ball-face");
  const spinButton = document.querySelector("#ball-spin");
  const cardsMode = document.querySelector("#ball-cards-mode");
  const cards = document.querySelector("#ball-cards");
  const confirm = document.querySelector("#ball-confirm");
  const resultNotice = document.querySelector("#ball-confirmed");
  const numberButtons = Array.from(document.querySelectorAll("[data-ball-number]"));
  const story = document.querySelector("#festival-story");
  const narration = document.querySelector("#festival-narration");
  const storyTitle = document.querySelector("#festival-title");
  const roles = document.querySelector("#festival-roles");
  const keepRole = document.querySelector("#festival-keep-role");
  const lights = document.querySelector("#festival-lights");
  const finishStory = document.querySelector("#festival-finish");
  const nextChapter = document.querySelector("#festival-next-chapter");
  const reopenStory = document.querySelector("#festival-reopen");
  const book = document.querySelector(".book");
  const doctorEnding = document.querySelector("#doctor-ending");
  const doctorFinish = document.querySelector("#doctor-finish");
  const timerPanel = document.querySelector("#festival-time");
  const storyPractice = document.querySelector("#festival-practice");
  const nextLesson = document.querySelector("#festival-next-lesson");
  const readOnly = new URLSearchParams(location.search).has("read");
  let studyProgress;
  const timeLeft = document.querySelector("#festival-time-left");
  const timeMessage = document.querySelector("#festival-time-message");
  let clock;
  let timerWrongSubject = false;
  let timerExpired = false;
  const ledger = document.querySelector("#festival-ledger");
  const ledgerGrid = document.querySelector("#ledger-grid");
  const ledgerDescription = document.querySelector("#ledger-description");
  const ledgerButton = document.querySelector("#view-ledger");
  const roleText = {
    doctor: "대기실의 친구들이 진료를 기다려요. 다음 차례를 안내해 볼까요?",
    friend: "종이 마을 친구가 축제 깃발에 종이 조각을 붙여요. 상자에 몇 개가 남았을까요?",
    teacher: "교실 친구들이 초대장을 들고 광장 입구에 모였어요. 교사는 모두 함께 들어갈 수 있게 안내판 길을 밝혀요.",
  };
  const rewardsPerItem = 10;
  let earnedAcrossScenes = new Set();
  const chapterItems = {
    doctor: ["doctor-main", "doctor-followup"],
    teacher: ["teacher-main", "teacher-followup"],
    friend: ["opening", "followup"],
  };
  const secondChapterText = {
    doctor: "축제에 가기 전, 진료를 기다리는 친구들을 한 번 더 안내해요.",
    teacher: "친구들이 광장 입구에 도착했어요. 교사가 종이등을 더 달아 문까지 이어지는 길을 밝혀요.",
    friend: "광장 입구에 깃발이 하나 더 필요해요. 종이 조각을 옮겨 마지막 깃발을 꾸며요.",
  };

  const endings = {
    doctor: "차례를 안내했어요. 진료를 마친 친구들과 광장으로 가요.",
    teacher: "안내판 길에 불이 켜졌어요. 친구들이 광장에 도착했어요.",
    friend: "광장 입구에서 종이 마을 친구를 만났어요.",
  };

  const smallerChapterItems = {
    doctor: ["doctor-followup", "doctor-small"],
    teacher: ["teacher-followup", "teacher-small"],
    friend: ["followup", "friend-small"],
  };

  function chapterHistory(current) {
    if (current.chapterHistory) return current.chapterHistory;
    const previous = current.review?.returnAttempt?.item ?? current.attempt.item;
    const chapterIds = Object.values(chapterItems).flat();
    return [...new Set([...current.earned, previous])].filter(item => chapterIds.includes(item));
  }

  function chooseChapterItem(chapter, history) {
    const items = chapterItems[chapter.role];
    const preferred = chapter.number === 2 ? [...items].reverse() : items;
    return preferred.reduce((best, item) => (
      history.indexOf(item) < history.indexOf(best) ? item : best
    ));
  }

  function setChapterAttempt(current, chapter, item) {
    return {
      ...current, chapter, revision: current.revision + 1,
      attempt: blankAttempt(item),
      chapterHistory: [...chapterHistory(current).filter(previous => previous !== item), item],
    };
  }

  function easierChapterItem(current) {
    const candidates = smallerChapterItems[current.chapter?.role] ?? [];
    const size = exercises[current.attempt.item]?.start;
    const eligible = candidates.filter(item => exercises[item].start < size);
    const history = chapterHistory(current);
    return eligible.find(item => !history.includes(item)) ?? eligible[0];
  }

  async function refreshRewards() {
    if (!database) return;
    try {
      earnedAcrossScenes = await readPracticeRewards(database);
    } catch {
      // Keep showing rewards already loaded in this scene.
    }
  }

  function showRewards() {
    const earned = earnedAcrossScenes;
    xp.textContent = `연습 경험치 ${earned.size * rewardsPerItem} XP`;
    xp.hidden = false;
  }
  let spinTimer;
  let shownNumber = 0;
  let selectedNumber = 0;
  let database;
  let state;
  let busy = true;

  modeLink.href = "practice.html";
  modeLink.textContent = "장면 점검 모드";
  const heading = document.querySelector("h1");
  const setting = document.querySelector("#practice-setting");
  heading.textContent = festivalMode ? "종이 마을의 저녁 축제" : ballMode ? "숫자 종이공" : "초대장을 준비해요";
  document.querySelector("#practice-library").hidden = false;
  document.querySelector("#practice-shortcuts").open = doctorReview;
  setting.hidden = !doctorReview && !postScene;
  if (postScene) {
    document.body.classList.add("paper-post-practice");
    document.title = "초대장을 준비해요 · 꿈을 접는 동화책";
    setting.textContent = "종이 우체국";
    document.querySelector("#practice-intro").hidden = false;
    const sceneControls = document.createElement("div");
    sceneControls.className = "post-scene-controls";
    const staticLabel = displayMode.closest("label");
    staticLabel.before(sceneControls);
    sceneControls.append(staticLabel, postReplay, postMotionNote);
    const sessionDetails = document.createElement("div");
    sessionDetails.className = "post-session-details";
    sessionDetails.append(xp);
    actions.after(sessionDetails);
  }
  document.querySelector("#festival-link").hidden = festivalMode;
  document.querySelector("#doctor-link").hidden = doctorReview;
  if (doctorReview) {
    setting.textContent = "비공개 문항 검토용 · 1장";
    heading.textContent = "진료실로 안내해요";
    document.querySelector("#doctor-intro").hidden = false;
  }
  if (festivalMode) {
    story.hidden = false;
    roles.hidden = true;
    book.hidden = true;
    book.inert = true;
  }
  document.querySelector("#ball-link").hidden = ballMode;
  if (ballMode) {
    modeLink.href = "?mode=practice";
    modeLink.textContent = "기본 문제 풀이";
    cardsMode.checked = reducedMotion.matches;
  }
  answerChoices.setAttribute("aria-label", "정답 선택");
  startButton.hidden = true;
  resultButton.hidden = true;
  moveButton.disabled = true;
  for (const button of numerals) button.disabled = true;

  function blankAttempt(item) {
    return { id: crypto.randomUUID(), item, moved: false, answers: [] };
  }

  function sendsInvitations(item) {
    return postScene && (item === "opening" || item === "followup");
  }

  function startingState() {
    return { revision: 0, attempt: blankAttempt(firstItem), earned: [] };
  }

  let activeReviewDay;
  let offerAtEntry = false;
  let postEntryPending = postScene;
  let advanceOnEntry = false;

  function restoreMain(current, day) {
    const review = current.review;
    if (review?.returnAttempt && review.day !== day) {
      return { ...current, revision: current.revision + 1, attempt: review.returnAttempt, review: null };
    }
    if (review?.date && exercises[current.attempt.item]?.review &&
        studyDay(Date.parse(review.date)) !== day) {
      return { ...current, revision: current.revision + 1, attempt: blankAttempt(firstItem), review: null };
    }
    return current;
  }

  const storyKeys = [storeKey, "math-review", "ball", "festival", studyClockKey, studyProgressKey];

  function changeStory(records, put, dayClock, now, update, offer) {
    const saved = records.get(storeKey) ?? startingState();
    const planned = changeCountingReview(saved, records.get("math-review"), dayClock,
      [records.get("ball"), records.get("festival")], {
        now, mode: storeKey, offer, update, resume: restoreMain,
        largerCounts: hasStudyPractice(records.get(studyProgressKey), "count-nine"),
      },
    );
    const before = saved.attempt;
    let current = planned.state;
    let next = current.attempt;
    const newAttempt = before.id !== next.id || before.item !== next.item;
    if (newAttempt && !next.repeated && (saved.completedItems?.includes(next.item) || saved.earned.includes(next.item))) {
      next = { ...next, repeated: true };
      current = { ...current, attempt: next };
    }
    if (current !== saved || !records.get(storeKey)) put(storeKey, current);
    if (planned.review !== records.get("math-review")) put("math-review", planned.review);
    const answered = before.item === next.item && next.answers.length > before.answers.length;
    const exercise = exercises[next.item];
    const concept = exercise?.counting || exercise?.review ? "count-small" : "subtract-small";
    const answerResult = answered ? outcome(next) : "";
    return {
      value: current,
      bookmark: exercise?.counting ? "개수 세기" : exercise?.review ? "이전에 배운 개수 세기" : "옮긴 뒤 남은 수 구하기",
      completed: festivalMode ? planned.state.chapter?.ended === true && !saved.chapter?.ended : Boolean(answerResult),
      story: festivalMode && planned.state.chapter?.ended && !saved.chapter?.ended ? endings[planned.state.chapter.role] : undefined,
      award: planned.state.earned.find(id => !saved.earned.includes(id)),
      evidence: answered && !next.repeated ? {
        concept, item: next.item, group: exercise?.counting ? "tokens" : doctorReview || next.item.startsWith("doctor-")
          ? "clinic" : next.item.startsWith("ball-") ? "ball" : "festival",
        independent: before.answers.length === 0 ? next.answers[0] === exercise.answer : undefined,
        solved: answerResult.endsWith("_correct"), revealed: answerResult === "answer_revealed", review: Boolean(exercise?.review),
      } : undefined,
    };
  }

  async function saveWithReview(update, offer = false, requiresStudy = false, submissionId) {
    const change = (records, put, dayClock, now) => changeStory(records, put, dayClock, now, update, offer);
    if (!database) return false;
    try {
      if (requiresStudy) {
        const result = await clock.commit(storyKeys, change, { submissionId });
        if (!result.ok) return false;
        if (!result.repeated) state = result.value;
      } else {
        state = await practiceTransaction(database, storyKeys, (records, put) =>
          change(records, put, records.get(studyClockKey), Date.now()).value);
      }
      return true;
    } catch {
      markUnsaved();
      return false;
    }
  }

  function resumeStory(current, outcome) {
    return {
      ...current, revision: current.revision + 1,
      attempt: current.review?.returnAttempt ?? blankAttempt(firstItem),
      review: current.review && { ...current.review, returnAttempt: null, outcome },
    };
  }

  function outcome(attempt) {
    if (!attempt.answers.length) return "";
    const answer = exercises[attempt.item].answer;
    if (attempt.answers.at(-1) === answer) {
      return ["independent_correct", "hinted_correct", "demonstrated_then_correct"][Math.min(2, attempt.answers.length - 1)];
    }
    if (attempt.graded) return exercises[attempt.item].review ? "review_incorrect" : "answer_incorrect";
    if (attempt.keepTrying) return "";
    if (exercises[attempt.item].review || exercises[attempt.item].counting) return "review_incorrect";
    if (attempt.answers.length === 3) return "answer_revealed";
    return "";
  }

  function solvedItems(current) {
    const answered = outcome(current.attempt) ? [current.attempt.item] : [];
    return [...new Set([...(current.completedItems ?? []), ...current.earned, ...answered])]
      .filter(item => Object.hasOwn(exercises, item));
  }

  function restorePractice(current) {
    const { repeatReturn, ...rest } = current;
    return { ...rest, ...repeatReturn, revision: current.revision + 1 };
  }

  function hasFinishedStory(current) {
    return Boolean(current.chapter?.ended || current.doctorEnded);
  }

  function clearPracticeItem() {
    const url = new URL(location.href);
    if (!url.searchParams.has("item")) return;
    url.searchParams.delete("item");
    history.replaceState(history.state, "", url);
  }

  function repeatQuestion(current, requested) {
    const completedItems = solvedItems(current);
    const explicit = completedItems.includes(requested);
    const { attempt, chapter, doctorEnded, review } = current;
    if (!explicit && !outcome(attempt)) return current;
    const item = explicit ? requested : attempt.item;
    if (item === attempt.item && !outcome(attempt)) return current;
    const role = festivalMode && (Object.keys(chapterItems).find(name =>
      chapterItems[name].includes(item) || smallerChapterItems[name].includes(item)) ?? chapter?.role);
    return {
      ...current, revision: current.revision + 1,
      completedItems,
      ...(festivalMode && role && { chapter: { ...chapter, role, ended: false } }),
      ...(doctorReview && { doctorEnded: false }),
      ...(explicit && {
        review: null,
        repeatReturn: current.repeatReturn ?? { attempt, chapter, doctorEnded, review },
      }),
      attempt: { ...blankAttempt(item), moved: ballMode && item.startsWith("ball-"), repeated: true },
    };
  }

  function solvedPrompt(item) {
    const exercise = exercises[item];
    if (exercise.counting || exercise.review) return `${exercise.start}${postScene ? "장" : "개"} 세기`;
    const unit = postScene ? "장" : item.startsWith("doctor-") ? "명" : "개";
    return `${exercise.start}${unit} 중 ${exercise.moved ?? 1}${unit} 옮기기 · 남은 수`;
  }

  function renderLedger(attempt, reviewing) {
    if (!festivalMode) return;
    const showing = !reviewing && attempt.ledger === true;
    ledgerButton.hidden = reviewing;
    ledgerButton.setAttribute("aria-pressed", showing);
    ledgerButton.textContent = showing ? "물체 장면 보기" : "그림 보관표 보기";
    ledger.hidden = !showing;
    book.classList.toggle("show-ledger", showing);
    if (!showing) return;
    ledgerDescription.textContent = attempt.moved
      ? "길에 건 종이등의 자리는 비었어요. 채워진 칸을 살펴보세요."
      : "종이등 하나가 한 칸에 들어 있어요.";
    const scene = fixture[attempt.moved ? 2 : 0];
    ledgerGrid.replaceChildren(...scene.entities.map(({ id, zone }, position) => {
      const cell = document.createElement("li");
      const filled = zone === "stage";
      cell.dataset.token = id;
      cell.classList.toggle("empty", !filled);
      const status = document.createElement("span");
      status.className = "sr-only";
      status.textContent = `${position + 1}번 칸 · ${filled ? "종이등 있음" : "빈칸"}`;
      cell.append(status);
      if (filled) {
        const icon = document.createElement("span");
        icon.className = "ledger-lamp";
        icon.setAttribute("aria-hidden", "true");
        cell.append(icon);
      }
      return cell;
    }));
  }

  function updatePostReplay() {
    postReplay.hidden = !postScene || !renderer || displayMode.checked || canvas.hidden || reducedMotion.matches;
    postMotionNote.hidden = !postScene || !reducedMotion.matches;
  }

  function playPostScene() {
    if (state.attempt.moved) renderer?.replayFrom(fixture[0]);
    else renderer?.countInvitations();
  }

  function queuePostEntry() {
    const attempt = state.attempt;
    showPostEntry(canvas.parentElement, () => {
      if (state.attempt.id === attempt.id && !book.inert && !outcome(state.attempt)) renderer?.countInvitations();
    });
  }

  if (postScene) {
    postReplay.addEventListener("click", playPostScene);
    displayMode.addEventListener("change", updatePostReplay);
    reducedMotion.addEventListener("change", updatePostReplay);
  }

  function render(lastState, replay = false) {
    const { attempt } = state;
    if (!readOnly) updateSolvedQuestions(solved, solvedItems(state).map(id => ({ id, prompt: solvedPrompt(id) })));
    const exercise = exercises[attempt.item];
    const role = state.chapter?.role;
    const doctorScene = !exercise?.review && (doctorReview || (festivalMode && role === "doctor" && attempt.item.startsWith("doctor-")));
    const lanternScene = festivalMode && !doctorScene && role !== "friend" && role !== "doctor";
    const friendScene = festivalMode && role === "friend";
    const secondChapter = state.chapter?.number === 2;
    const reviewing = Boolean(exercise?.review);
    const counting = reviewing || Boolean(exercise?.counting);
    const choosingNumber = attempt.item === "ball-setup";
    const result = outcome(attempt);
    const finished = Boolean(result);
    const pending = attempt.pendingAnswer !== undefined;
    const firstAnswer = attempt.answers[0];
    const ending = festivalMode ? state.chapter?.ended === true : state.doctorEnded === true;
    clock.setActive(!readOnly && !ending && (!festivalMode || Boolean(state.chapter?.role)));
    updateTimerVisibility();
    if (doctorReview) {
      doctorEnding.hidden = !state.doctorEnded;
      doctorFinish.hidden = result !== "answer_revealed";
      book.hidden = Boolean(state.doctorEnded);
      if (book.hidden) {
        renderer?.dispose();
        renderer = undefined;
        return;
      }
    }
    if (festivalMode) {
      roles.hidden = Boolean(role);
      const preferredRole = state.chapter?.previousRole ?? new URLSearchParams(location.search).get("role");
      keepRole.hidden = !preferredRole || !Object.hasOwn(chapterItems, preferredRole);
      keepRole.dataset.role = preferredRole ?? "";
      keepRole.textContent = state.chapter?.previousRole ? "같은 캐릭터로 계속"
        : `${{ doctor: "의사", teacher: "교사", friend: "종이 마을 친구" }[preferredRole] ?? ""}로 이어서 시작`;
      book.hidden = !role || ending;
      lights.hidden = !ending;
      storyPractice.hidden = !ending || readOnly || Boolean(studyGate("lantern-matching", studyProgress));
      nextLesson.hidden = !ending || readOnly;
      reopenStory.hidden = readOnly || !ending;
      nextChapter.hidden = readOnly || !ending || state.chapter?.number === 2;
      storyTitle.textContent = state.chapter?.number === 2 ? "2장 · 광장으로 가는 길" : "1장 · 광장에 켜진 종이등";
      finishStory.hidden = result !== "answer_revealed";
      narration.textContent = ending
        ? endings[role]
        : (secondChapter ? secondChapterText : roleText)[role] ?? "해가 저물었어요. 종이 마을의 안내판 길을 밝혀 줄까요?";
      if (book.hidden) {
        renderer?.dispose();
        renderer = undefined;
        return;
      }
    }
    if (!renderer || !lastState || lastState.attempt.item !== attempt.item || !attempt.moved && lastState.attempt.moved) {
      if (!doctorScene) document.querySelector('#doctor-explore').hidden = true;
      sceneTheme = doctorScene ? "doctor" : lanternScene ? "lantern" : postScene ? "post"
        : friendScene ? "friend" : ballMode ? "ball" : "token";
      canvas.parentElement.toggleAttribute("data-paper-second-chapter", secondChapter);
      const { labels } = sceneDescriptions[sceneTheme];
      document.querySelectorAll(".zones span").forEach((label, index) => { label.textContent = labels[index]; });
      fixture = createFixture(exercise?.start ?? 9, exercise?.moved ?? 1);
      renderer?.dispose();
      renderer = undefined;
      showPhase(1);
    }
    if (replay) showPhase(1);
    if (attempt.moved) {
      const animateChange = replay || lastState?.attempt.moved === false;
      showPhase(finished ? 3 : 2, animateChange);
    }
    updatePostReplay();
    renderLedger(attempt, reviewing || !lanternScene);
    ledgerButton.hidden = !lanternScene || reviewing;
    showRewards();
    question.hidden = !attempt.moved && !counting;
    repeatNote.hidden = !attempt.repeated;
    if (doctorReview) document.querySelector("#doctor-intro").hidden = attempt.moved;
    question.textContent = exercise?.counting ? "처음 배우는 개수 세기 · 하나씩 세어 보세요. 토큰은 몇 개 있나요?"
      : reviewing
      ? `예전에 배운 것 · ${sceneDescriptions[sceneTheme].object}은 몇 개 있나요?`
      : doctorScene
        ? `${exercise.start}명 중 ${exercise.moved}명이 진료실에 들어갔어요. 대기실에 몇 명이 남았나요?`
        : lanternScene ? `종이등 ${exercise?.start ?? 9}개 중 ${exercise?.moved ?? 1}개를 길에 달았어요. 상자에 몇 개 남았나요?`
          : ballMode ? `종이등 9개 중 ${exercise?.moved ?? 0}개를 옮겼어요. 상자에 몇 개 남았나요?`
          : friendScene ? `종이 조각 ${exercise.start}개 중 ${exercise.moved ?? 1}개를 깃발에 붙였어요. 상자에 몇 개 남았나요?`
          : "놓인 곳에 토큰이 몇 개 남았나요?";
    moveButton.textContent = attempt.moved ? "옮기기 다시 보기"
      : doctorScene ? "진료실로 안내하기" : lanternScene ? "길에 종이등 달기"
      : friendScene ? "깃발에 종이 조각 붙이기" : "토큰 하나 옮기기";
    if (postScene) {
      question.textContent = counting ? "보낼 초대장을 하나씩 세어 보세요. 모두 몇 장인가요?"
        : `초대장 ${exercise.start}장 중 ${exercise.moved ?? 1}장을 보냈어요. 몇 장이 남았나요?`;
    }
    moveButton.disabled = pending || finished || choosingNumber;
    moveButton.hidden = postScene || choosingNumber || counting || (festivalMode && attempt.ledger);
    answerChoices.hidden = choosingNumber || (postScene && finished);
    ballPanel.hidden = !ballMode || reviewing || (!choosingNumber && !attempt.item.startsWith("ball-"));
    if (ballMode) {
      face.textContent = exercise?.moved ?? "–";
      resultNotice.textContent = exercise?.moved ? `${exercise.moved}개를 옮겨요.` : "";
      spinButton.hidden = !choosingNumber || cardsMode.checked;
      spinButton.textContent = "공 돌리기";
      cardsMode.closest("label").hidden = !choosingNumber;
      cards.hidden = !choosingNumber || !cardsMode.checked;
    }
    for (const [i, button] of numerals.entries()) {
      button.textContent = exercise?.options[i] ?? "";
      button.disabled = pending || (!attempt.moved && !counting) || finished;
      button.setAttribute("aria-pressed", String(pending && exercise.options[i] === attempt.pendingAnswer));
    }
    const easier = festivalMode ? easierChapterItem(state) : attempt.item !== followUpItem;
    easierButton.hidden = attempt.graded || (result !== "review_incorrect" && (postScene || result !== "answer_revealed" || !easier));
    easierButton.textContent = reviewing ? "이야기 이어 하기" : postScene ? "같은 문제 다시 풀기" : "쉬운 문제로";
    skipReview.hidden = !reviewing || finished;
    skipReview.disabled = pending;
    ledgerButton.disabled = pending || finished;
    actions.hidden = [skipReview, easierButton, doctorFinish, finishStory].every(button => button.hidden);
    if (firstAnswer === undefined) delete feedback.dataset.firstAnswer;
    else feedback.dataset.firstAnswer = firstAnswer === exercise.answer ? "correct" : "incorrect";
    if (result) feedback.dataset.outcome = result;
    else delete feedback.dataset.outcome;
    const explanation = exercise && (postScene
      ? `${exercise.start}장에서 ${exercise.moved ?? 1}장을 보내면 ${exercise.answer}장이 남아요.`
      : doctorScene
      ? `${exercise.start}명 중 ${exercise.moved}명이 진료실에 들어가서 대기실에 ${exercise.answer}명이 남았어요.`
      : `${exercise.start}개에서 ${exercise.moved ?? 1}개를 옮기면 ${exercise.answer}개가 남아요.`);
    const correct = result.endsWith("_correct");
    if (pending) feedback.textContent = "3초 뒤 결과를 보여 줘요.";
    else if (counting && result) {
      const { object } = sceneDescriptions[sceneTheme];
      const count = `${object}이 ${exercise.answer}${postScene ? "장" : "개"} 있어요.`;
      feedback.textContent = `${correct ? "정답이에요." : "오답이에요."} ${count}`;
    }
    else if (result === "answer_revealed") feedback.textContent = `함께 확인해요. ${explanation}`;
    else if (result) feedback.textContent = `${correct ? "정답이에요." : "오답이에요."} ${explanation}`;
    else if (postScene && attempt.answers.length >= 3) {
      feedback.textContent = counting
        ? `함께 세어 봐요. 초대장이 ${exercise.answer}장 있어요. 답을 골라 보세요.`
        : `함께 확인해요. ${explanation} 답을 골라 보세요.`;
    } else feedback.textContent = [
      "",
      postScene ? "‘보낼 초대장’에 남아 있는 것만 살펴보세요."
        : doctorScene ? "대기실에 남아 있는 사람을 살펴보세요." : lanternScene || ballMode ? "상자에 남아 있는 종이등을 살펴보세요."
        : friendScene ? "상자에 남아 있는 종이 조각을 살펴보세요." : "‘놓인 곳’에 남아 있는 토큰만 다시 살펴보세요.",
      postScene ? "오른쪽은 이미 보낸 초대장이에요. 왼쪽만 한 장씩 세어 보세요."
        : doctorScene ? "진료실로 들어간 사람은 오른쪽에 있어요. 대기실에 남은 사람만 한 명씩 세어 보세요."
        : lanternScene || ballMode ? "길에 걸린 등은 오른쪽에 있어요. 상자에 있는 등만 하나씩 세어 보세요."
        : friendScene ? "깃발에 붙인 조각은 오른쪽에 있어요. 상자의 조각만 하나씩 세어 보세요."
        : "옮긴 토큰은 오른쪽에 있어요. 왼쪽의 토큰만 하나씩 세어 보세요.",
    ][Math.min(2, attempt.answers.length)];
  }

  function markUnsaved() {
    database?.close();
    database = undefined;
    storageNote.textContent = "학습 기록을 열 수 없어요. 다른 학습 탭을 닫고 새로고침해 주세요.";
    book.inert = true;
    storageNote.hidden = false;
  }

  async function apply(update, replay = false, requiresStudy = true, offer = false, submissionId) {
    if (busy || readOnly) return false;
    busy = true;
    const before = state;
    const change = (saved) => {
      const current = saved ?? startingState();
      return current.revision === before.revision ? update(current) : current;
    };
    try {
      if (!await saveWithReview(change, offer, requiresStudy, submissionId)) return false;
      await refreshRewards();
      await refreshProgress();
      render(before, replay && state.revision === before.revision + 1);
    } finally {
      busy = false;
    }
    return true;
  }

  moveButton.addEventListener("click", () => {
    if (busy || outcome(state.attempt)) return;
    if (state.attempt.moved) {
      render(state, true);
      return;
    }
    void apply((current) => ({
      ...current, revision: current.revision + 1, attempt: { ...current.attempt, moved: true },
    })).then(() => {
      if (doctorReview && state.attempt.moved && !outcome(state.attempt)) question.focus();
    });
  });

  for (const button of numerals) button.addEventListener("click", () => {
    const { attempt } = state;
    const exercise = exercises[attempt.item];
    if (busy || attempt.pendingAnswer !== undefined || outcome(attempt) ||
        (!attempt.moved && !exercise?.review && !exercise?.counting)) return;
    const choice = Number(button.textContent);
    void apply(current => ({
      ...current, revision: current.revision + 1, attempt: { ...current.attempt, pendingAnswer: choice },
    })).then(saved => {
      if (saved && state.attempt.pendingAnswer !== undefined) {
        feedback.focus({ preventScroll: true });
        resumePendingAnswer();
      }
    });
  });

  function resumePendingAnswer() {
    const { attempt } = state;
    if (attempt.pendingAnswer !== undefined) automaticAdvance.schedule(() => gradeAnswer(attempt));
  }

  function gradeAnswer(previous) {
    const { attempt: current } = state;
    if (current.id !== previous.id || current.item !== previous.item || current.pendingAnswer !== previous.pendingAnswer) return;
    const choice = previous.pendingAnswer;
    void apply((current) => {
      const { attempt, earned } = current;
      const exercise = exercises[attempt.item];
      const correct = choice === exercise.answer;
      const updatedAttempt = {
        ...attempt, answers: [...attempt.answers, choice], pendingAnswer: undefined, graded: true,
      };
      const result = outcome(updatedAttempt);
      const completedItems = current.completedItems ?? [];
      return {
        ...current,
        revision: current.revision + 1,
        attempt: updatedAttempt,
        ...(ballMode && attempt.item.startsWith("ball-") && { lastBallItem: attempt.item }),
        ...(result && !completedItems.includes(attempt.item) && { completedItems: [...completedItems, attempt.item] }),
        ...(exercise.review && { review: { ...current.review, outcome: result, answer: choice } }),
        earned: correct && !attempt.repeated && !earned.includes(attempt.item) ? [...earned, attempt.item] : earned,
      };
    }, false, true, false, `${storeKey}:${previous.id ?? state.revision}:${previous.answers.length}`).then(saved => {
      const attempt = state.attempt;
      if (!saved || attempt.id !== previous.id || attempt.item !== previous.item ||
          !attempt.graded || attempt.answers.length !== previous.answers.length + 1) return;
      clearPracticeItem();
      feedback.append(" 3초 뒤 자동으로 넘어가요.");
      feedback.focus({ preventScroll: true });
      automaticAdvance.schedule(() => advanceQuestion(attempt));
    });
  }

  function startItem(item) {
    const moved = sendsInvitations(item);
    return apply((current) => ({
      ...current, revision: current.revision + 1, attempt: { ...blankAttempt(item), moved },
      ...(item === "ball-setup" && { lastBallItem: current.attempt.item }),
    }), moved);
  }

  async function advanceQuestion(previous) {
    if (!await clock.checkpoint() || busy) return;
    const { attempt } = state;
    if (attempt.id !== previous.id || attempt.item !== previous.item || !outcome(attempt) || hasFinishedStory(state)) return;
    const exercise = exercises[attempt.item];
    if (state.repeatReturn) {
      if (await apply(restorePractice)) {
        clearPracticeItem();
        if (outcome(state.attempt) && !hasFinishedStory(state)) await advanceQuestion(state.attempt);
      }
    } else if (exercise.review) {
      if (await apply(current => resumeStory(current, current.review?.outcome))) {
        if (outcome(state.attempt) && !hasFinishedStory(state)) await advanceQuestion(state.attempt);
        else (question.hidden ? spinButton : question).focus();
      }
    } else if (postScene && exercise.counting) {
      if (await startItem("opening")) question.focus({ preventScroll: true });
    } else if (postScene) {
      const activity = hasStudyPractice(studyProgress, "count-small") ? "lantern-matching" : "lesson-count-small";
      const url = new URL(studyActivities[activity].href, location.href);
      if (paramsFromStory()) url.searchParams.set("from", "festival");
      busy = true;
      await clock.leave();
      busy = false;
      location.assign(url);
    } else if (festivalMode) await finishFestival();
    else if (doctorReview && attempt.item === firstItem) {
      if (await startItem(followUpItem)) moveButton.focus();
    } else if (doctorReview) await finishDoctor();
    else if (ballMode && await startItem("ball-setup")) {
      setCard(0);
      (cardsMode.checked ? numberButtons[0] : spinButton).focus();
    }
  }

  easierButton.addEventListener("click", () => {
    if (busy) return;
    const exercise = exercises[state.attempt.item];
    if (exercise?.review) void apply(current => resumeStory(current, current.review?.outcome));
    else if (postScene) void apply(current => repeatQuestion(current));
    else if (festivalMode) {
      void apply(current => {
        const item = easierChapterItem(current);
        return item ? setChapterAttempt(current, current.chapter, item) : current;
      }).then(() => moveButton.focus());
    } else void startItem(followUpItem);
  });
  skipReview.addEventListener("click", () => {
    void apply(current => resumeStory(current, "skipped"));
  });
  function stopSpin() {
    face.classList.remove("is-spinning");
    clearInterval(spinTimer);
    spinTimer = undefined;
  }

  function setCard(number) {
    selectedNumber = number;
    confirm.disabled = !number;
    for (const button of numberButtons) {
      const value = Number(button.dataset.ballNumber);
      button.disabled = !ballAmounts().includes(value);
      button.setAttribute("aria-pressed", value === number);
    }
  }

  function ballAmounts() {
    return amounts.filter(number => `ball-${number}` !== state.lastBallItem);
  }

  function chooseNumber(number) {
    if (busy || state.attempt.item !== "ball-setup" || !ballAmounts().includes(number)) return;
    stopSpin();
    void apply((current) => ({
      ...current,
      revision: current.revision + 1,
      attempt: { ...blankAttempt(`ball-${number}`), moved: true, ledger: current.attempt.ledger },
    })).then(() => question.focus());
  }

  spinButton.addEventListener("click", () => {
    if (busy) return;
    if (spinTimer !== undefined) {
      chooseNumber(shownNumber);
      return;
    }
    face.classList.add("is-spinning");
    const values = ballAmounts();
    shownNumber = values[0];
    face.textContent = shownNumber;
    spinButton.textContent = "공 멈추기";
    spinTimer = setInterval(() => {
      shownNumber = values[(values.indexOf(shownNumber) + 1) % values.length];
      face.textContent = shownNumber;
    }, 800);
  });
  cardsMode.addEventListener("change", () => {
    stopSpin();
    setCard(0);
    if (state) render(state);
  });
  for (const button of numberButtons) {
    button.addEventListener("click", () => setCard(Number(button.dataset.ballNumber)));
  }
  confirm.addEventListener("click", () => chooseNumber(selectedNumber));

  if (festivalMode) {
    ledgerButton.addEventListener("click", () => {
      void apply((current) => ({
        ...current, revision: current.revision + 1,
        attempt: { ...current.attempt, ledger: !current.attempt.ledger },
      }));
    });
    for (const button of roles.querySelectorAll("[data-role]")) {
      button.addEventListener("click", async () => {
        if (readOnly || busy || button.disabled || !Object.hasOwn(chapterItems, button.dataset.role)) return;
        busy = true;
        clock.setActive(true);
        const active = await clock.checkpoint();
        busy = false;
        if (!active) {
          clock.setActive(false);
          return;
        }
        const opened = await apply(current => {
          const chapter = { role: button.dataset.role, number: current.chapter?.number ?? 1, ended: false };
          const history = chapterHistory(current);
          return setChapterAttempt({ ...current, chapterHistory: history }, chapter, chooseChapterItem(chapter, history));
        }, false, true, true);
        if (opened) {
          await clock.checkpoint();
          (question.hidden ? moveButton : question).focus();
        } else clock.setActive(false);
      });
    }
    finishStory.addEventListener("click", () => void finishFestival());
    nextChapter.addEventListener("click", () => {
      void apply(current => ({
        ...current, revision: current.revision + 1, chapterHistory: chapterHistory(current),
        chapter: { role: null, previousRole: current.chapter.role, number: 2, ended: false },
      }), false, false).then(() => keepRole.focus());
    });
    reopenStory.addEventListener("click", () => {
      stopSpin();
      setCard(0);
      void apply((current) => ({
        ...current, revision: current.revision + 1, chapterHistory: chapterHistory(current),
        chapter: null, attempt: blankAttempt(firstItem),
      }), false, false).then(() => roles.querySelector("button").focus());
    });
  }

  if (doctorReview) {
    doctorFinish.addEventListener("click", () => void finishDoctor());
    document.querySelector("#doctor-restart").addEventListener("click", async () => {
      const reset = await apply((current) => ({
        ...current, revision: current.revision + 1, doctorEnded: false, attempt: blankAttempt(firstItem),
      }), false, false);
      if (reset && await clock.checkpoint()) moveButton.focus();
    });
  }

  async function finishFestival() {
    if (await apply(current => ({
      ...current, revision: current.revision + 1, chapter: { ...current.chapter, ended: true },
    }))) storyTitle.focus();
  }

  async function finishDoctor() {
    if (await apply(current => ({ ...current, revision: current.revision + 1, doctorEnded: true }))) {
      document.querySelector("#doctor-ending-title").focus();
    }
  }

  function updateTimerVisibility() {
    timerPanel.hidden = readOnly || (festivalMode
      ? ((!state.chapter?.role && roles.hidden && !timerWrongSubject && !timerExpired) || state.chapter?.ended === true)
      : state.doctorEnded === true);
  }

  function showTime(details) {
    const { remaining, wrongSubject, canStudy, gate } = details;
    if (postScene && document.hidden && !canStudy) postEntryPending = true;
    automaticAdvance.setActive(canStudy);
    const now = Date.now();
    const day = studyDay(now);
    if (activeReviewDay !== undefined && day !== activeReviewDay && !busy) {
      activeReviewDay = day;
      void apply(current => current, false, false);
    }
    const minutes = Math.ceil(remaining / 60000);
    timerWrongSubject = wrongSubject;
    timerExpired = remaining === 0;
    updateTimerVisibility();
    const message = clockMessage(details, "math");
    const unavailable = Boolean(message) || readOnly;
    for (const button of roles.querySelectorAll("[data-role]")) button.disabled = unavailable;
    timeLeft.textContent = wrongSubject ? "오늘의 과목 · 국어" : `오늘 수학 · 약 ${minutes}분 남았어요`;
    showStudyEndLink(timeMessage.parentElement, remaining === 0 && !wrongSubject && !readOnly, book);
    book.inert = !canStudy || readOnly;
    if (timeMessage.textContent !== message) timeMessage.textContent = message;
    const requirement = document.querySelector("#festival-requirement");
    requirement.hidden = !gate || !festivalMode || readOnly;
    if (!requirement.hidden) {
      const intro = !hasStudyPractice(studyProgress, "count-small") ? "state"
        : !hasStudyPractice(studyProgress, "quantity") ? "lantern-matching"
          : studyGate("lesson-count-nine", studyProgress) ? "lesson-quantity" : "lesson-count-nine";
      const url = new URL(studyActivities[intro].href, location.href);
      url.searchParams.set("from", "festival");
      requirement.href = url.href;
      requirement.textContent = `${studyActivities[intro].title}부터 하기`;
    }
    if (postEntryPending && canStudy && !busy) {
      postEntryPending = false;
      queuePostEntry();
    }
    if (advanceOnEntry && canStudy && !busy) {
      advanceOnEntry = false;
      void advanceQuestion(state.attempt);
    }
    if (offerAtEntry && canStudy && !busy) {
      offerAtEntry = false;
      if (state.revision === 0) void apply(current => current, false, true, true);
    }
    if (canStudy && !busy && !readOnly && sendsInvitations(state.attempt.item) && !state.attempt.moved) {
      void apply(current => ({
        ...current, revision: current.revision + 1, attempt: { ...current.attempt, moved: true },
      }));
    }
    if (!canStudy && spinTimer !== undefined) {
      stopSpin();
      if (state) render(state);
    }
  }

  async function refreshProgress() {
    if (!database) return;
    try {
      studyProgress = (await readPracticeRecords(database, [studyProgressKey])).get(studyProgressKey);
    } catch {
      markUnsaved();
    }
  }

  async function initPractice() {
    try {
      database = await openPracticeStore();
      if (!await saveWithReview(current => {
        if (readOnly) return current;
        if (current.repeatReturn && !requestedItem) return restorePractice(current);
        return solvedItems(current).includes(requestedItem) ? repeatQuestion(current, requestedItem) : current;
      })) state = startingState();
    } catch {
      markUnsaved();
      state = startingState();
    }
    await refreshRewards();
    await refreshProgress();
    clock = createFestivalClock(database, showTime, { activity: storeKey });
    book.inert = true;
    render();
    if (ballMode && state.attempt.item === "ball-setup") setCard(0);
    if (paramsFromStory()) {
      document.querySelector("#festival-return").hidden = false;
      document.querySelector("#festival-link").hidden = true;
    }
    bindStudySummary(clock, timerPanel);
    activeReviewDay = studyDay(Date.now());
    offerAtEntry = state.revision === 0 && (doctorReview || ballMode);
    advanceOnEntry = !readOnly && !hasFinishedStory(state) && Boolean(outcome(state.attempt));
    busy = false;
    resumePendingAnswer();
    await clock.checkpoint();
  }

  function paramsFromStory() {
    return !festivalMode && new URLSearchParams(location.search).get("from") === "festival";
  }

  window.addEventListener("focus", () => {
    if (state) void refreshRewards().then(showRewards);
  });
  window.addEventListener("pageshow", refreshRestoredStudyPage);
  void initPractice();
}
