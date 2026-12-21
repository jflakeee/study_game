"use strict";

const countingReviewItems = ["count-five", "count-seven"];
const countingReviewSpacing = [1, 3, 6];
const countingReviewTime = 60_000;

function changeCountingReview(state, saved, clock, legacyStates, options) {
  const { now, mode, offer, update, resume, largerCounts } = options;
  const day = studyDay(now);
  let progress = saved ?? {};
  const legacy = legacyStates.map(entry => entry?.review)
    .find(review => review && studyDay(Date.parse(review.date)) === day);

  if (legacy && progress.slot?.day !== day) {
    progress = { ...progress, slot: { day, item: legacy.item, status: "legacy" } };
  }

  const before = resume(state, day);
  let current = update(before);
  if (before.attempt.item === "learn-count" && !before.attempt.answers.length &&
      current.attempt.answers.length) {
    if (progress.learnedDay === undefined) {
      progress = { ...progress, learnedDay: day, dueDay: day + 1, interval: 0 };
    }
  }

  if (before.review?.returnAttempt && progress.slot?.day === day &&
      progress.slot.instance === before.review.instance) {
    const outcome = current.review?.outcome;
    if (outcome && outcome !== "pending" && progress.slot.status === "offered") {
      const correct = outcome === "independent_correct";
      const interval = correct ? Math.min((progress.interval ?? 0) + 1, countingReviewSpacing.length - 1) : 0;
      progress = {
        ...progress, slot: { ...progress.slot, status: outcome },
        ...(outcome !== "skipped" && {
          interval, dueDay: day + countingReviewSpacing[interval],
          lastItem: before.attempt.item,
        }),
      };
    }
  }

  const dayClock = studyDayState(clock, now);
  if (!offer || current.review?.returnAttempt || progress.slot?.day === day ||
      progress.learnedDay === undefined || progress.learnedDay >= day || progress.dueDay > day ||
      dayClock.subject === "korean" || dayClock.paused || festivalDailyLimit - dayClock.used < countingReviewTime) {
    return { state: current, review: progress };
  }

  const item = largerCounts && progress.lastItem === countingReviewItems[0] ? countingReviewItems[1] : countingReviewItems[0];
  const instance = `${day}:${mode}:${item}`;
  return {
    state: {
      ...current, revision: current.revision + 1,
      attempt: { item, moved: false, answers: [] },
      review: { day, instance, item, outcome: "pending", returnAttempt: current.attempt },
    },
    review: { ...progress, slot: { day, instance, item, status: "offered" } },
  };
}
