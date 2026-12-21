import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = (path: string) => readFileSync(new URL("../public/" + path, import.meta.url), "utf8");
const items = JSON.parse(read("storybook/content/grade-1.json")).questions;
const { recordStudyProgress, studyGate, studyMastery, hasUnlockedConcept, reviewDueDay, orderedChoices } =
  runInNewContext(read("storybook/study-progress.js") +
    "\n({recordStudyProgress, studyGate, studyMastery, hasUnlockedConcept, reviewDueDay, orderedChoices})");
const questions = (concept: string) => items.filter(q => q.status === "published" && q.concept === concept);

function submit(progress, q, correct, time, changes = {}, day = 1) {
  const evidence = { concept: q.concept, item: q.id, group: q.group, assessmentKey: q.reward,
    independent: correct, solved: correct, ...changes };
  const subject = q.concept.startsWith("letter") ? "korean" : "math";
  return recordStudyProgress(progress, subject, "lesson-" + q.concept, { day, used: 1 }, time, {}, {
    evidence, completed: true, award: correct && !evidence.repeated ? q.reward : null,
  }, "submit");
}

test("no previously earned chapter relocks across all 1,280 first-pass combinations", () => {
  let combinations = 0, unlocked = 0;
  const follow = { quantity: "lesson-count-nine", "count-nine": "festival",
    "letter-open": "lesson-letter-final", "letter-final": "lesson-letter-correction" };
  for (const [concept, next] of Object.entries(follow)) {
    const batch = questions(concept);
    for (let mask = 0; mask < 2 ** batch.length; mask++) {
      let progress, open = false;
      for (const [index, q] of batch.entries()) {
        progress = submit(progress, q, Boolean(mask & (1 << index)), index);
        const state = progress.concepts[concept];
        open ||= studyMastery(state) === "provisional";
        assert.equal(studyGate(next, progress) === "", open, concept + " " + mask);
        assert.equal(reviewDueDay(state), 2);
      }
      const legacy = { ...progress.concepts[concept] };
      delete legacy.unlocked;
      assert.equal(hasUnlockedConcept(legacy), open);
      combinations++;
      if (open) unlocked++;
    }
  }
  assert.equal(combinations, 1280);
  assert.equal(unlocked, 480);
});

test("repeat practice preserves misses, schedules reviews, and allows transfer to unlock progression", () => {
  const batch = questions("letter-open");
  for (const reveal of [false, true]) {
    let progress;
    for (const [i, q] of batch.entries()) {
      progress = submit(progress, q, false, i, reveal ? { independent: undefined, revealed: true } : {});
    }
    const first = progress.concepts["letter-open"].first;
    assert.equal(reviewDueDay(progress.concepts["letter-open"]), 2);
    for (const [i, q] of batch.entries()) progress = submit(progress, q, true, i + 10, { repeated: true });
    const concept = progress.concepts["letter-open"];
    assert.deepEqual(concept.first, first);
    assert.equal(concept.practiced, true);
    assert.equal(Object.keys(progress.awards).length, 0);
    assert.ok(studyGate("lesson-letter-final", progress));
    const review = { review: true, repeated: true };
    progress = submit(progress, batch[0], true, 21, review, 2);
    assert.equal(reviewDueDay(progress.concepts["letter-open"]), 5);
    assert.ok(studyGate("lesson-letter-final", progress));
    progress = submit(progress, batch[1], true, 22, review, 5);
    assert.equal(reviewDueDay(progress.concepts["letter-open"]), 11);
    assert.equal(studyGate("lesson-letter-final", progress), "");
    assert.equal(Object.keys(progress.awards).length, 0);
  }
  assert.equal(reviewDueDay({ introducedDay: 10 }), 11);
  assert.equal(reviewDueDay({ introducedDay: 10, recalls: [{day: 14}], dueDay: 28 }), 20);
});

test("the same slot cannot solve four of five in any ordered lesson", () => {
  const corrections = questions("letter-correction");
  assert.deepEqual(new Set(corrections.map(q => q.position)), new Set([0, 1]));
  for (const concept of new Set(items.map(q => q.concept))) {
    const recent: number[] = [];
    for (const q of questions(concept)) {
      const values = q.choices.map(c => c.id);
      const order = orderedChoices(values, q.answer, recent.slice(-4));
      assert.deepEqual([...order].sort(), values.sort());
      recent.push(order.indexOf(q.answer));
      if (recent.length >= 5) for (const slot of [0, 1, 2, 3]) {
        assert.ok(recent.slice(-5).filter(i => i === slot).length < 4);
      }
    }
  }
});

test("counting and addition offer larger and smaller choices for all 112 combinations within bounds", () => {
  const html = read("visual-subtraction/index.html");
  const code = html.slice(html.indexOf("function roundAnswer("), html.indexOf("function currentTheme("));
  const ranges = html.slice(html.indexOf("const roundRanges ="), html.indexOf("function differentRound("));
  let checked = 0;
  for (const [index, cap] of [3,5,8].entries()) {
    const [min, max] = [[3, 5], [5, 9], [9, 14]][index];
    for (const currentMode of ["count", "addition"]) {
      const options = runInNewContext(ranges + code + "\nanswerOptions", { currentMode, profile: { level: index + 1 } });
      const count = currentMode === "count";
      for (let start = count ? min : 1; start <= (count ? max : cap); start++) {
        for (let second = count ? 0 : 1; second <= (count ? 0 : cap); second++) {
          const q = {start, second};
          const choices = options(q).map(row => row[0]);
          const answer = start + second;
          assert.equal(new Set(choices).size, 3);
          assert.ok(choices.includes(answer));
          if (answer < (count ? max : 2 * cap)) assert.ok(Math.max(...choices) > answer);
          if (answer > (count ? 1 : 2)) assert.ok(Math.min(...choices) < answer);
          assert.deepEqual(choices, options(q).map(row => row[0]));
          checked++;
        }
      }
    }
  }
  assert.equal(checked, 112);
});

test("connected ball choices stay stable within each question and vary across question IDs", () => {
  const client = read("storybook/connected/connected.js");
  const shuffled = runInNewContext(client.slice(client.indexOf("function connectedChoices("),
    client.indexOf("function render()")) + "\nconnectedChoices");
  const positions = new Set();
  for (let index = 0; index < 36; index++) {
    const answer = 9 - (index % 4 + 1);
    const question = { instance: "ball-" + index, version: 1, options: [answer - 1, answer, answer + 1] };
    const order = shuffled(question);
    positions.add(order.indexOf(answer));
    assert.deepEqual([...order].sort(), question.options);
    assert.deepEqual(shuffled({ ...question, version: 2 }), order);
  }
  assert.equal(positions.size, 3);
});

test("hints can complete a lesson without creating independent first answers or duplicate awards", () => {
  const q = questions("count-small")[0];
  let progress = submit(undefined, q, true, 1, { independent: undefined });
  progress = submit(progress, q, true, 2, { repeated: true });
  assert.equal(progress.concepts["count-small"].first, undefined);
  assert.equal(progress.concepts["count-small"].practiced, true);
  assert.equal(studyGate("lesson-quantity", progress), "");
  assert.deepEqual(Object.keys(progress.awards), [q.reward]);
});
