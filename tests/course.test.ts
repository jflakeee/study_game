import test from "node:test";
import assert from "node:assert/strict";
import { createState, recordAttempt, questions } from "../src/learning.ts";
import { scheduleReview } from "../src/review.ts";
import { parseState, stateStore } from "../src/storage.ts";
import { needsPlacement, selectPublished } from "../src/course/catalog.ts";
import { evaluate } from "../src/course/evaluate.ts";
import { recordCourse, summary, transfers } from "../src/course/record.ts";
import { plan } from "../src/course/session.ts";
import {
  cards,
  rule,
  choice,
  other,
  split,
  sort,
  partner,
} from "./course-fixture.js";
import { runtimeCatalog } from "../tools/course-catalog.ts";
import { scene, solutionScene } from "../src/course/scenes.ts";
const none = new Set<string>();
const date = new Date("2026-12-23T05:00:00.000Z");
const submit = {
  submissionId: "s1",
  card: choice,
  input: "three",
  support: [],
  at: date,
};
const filter = { grade: 1, term: "", subject: "" };
test("T01 only structurally valid and currently approved activities enter either route", () => {
  const gate = (c = choice, r = rule) =>
    selectPublished([c], [r], none).excluded[0]?.reason;
  assert.deepEqual(selectPublished(cards, [rule], none).accepted, cards);
  assert.equal(gate({ ...choice, version: 2 }), "approval");
  assert.equal(gate({ ...choice, status: "draft" }), "approval");
  assert.equal(gate(choice, { ...rule, scope: "band" }), "band");
  assert.equal(gate(choice, { ...rule, termExamples: ["1-2"] }), "term");
  assert.equal(
    gate({ ...choice, placementCheck: false }, { ...rule, supplement: true }),
    "placement",
  );
  assert.equal(
    gate(
      { ...partner, placementApprovedVersion: 1 },
      { ...rule, scope: "integrated" },
    ),
    undefined,
  );
  assert.equal(
    gate(partner, { ...rule, scope: "school", schoolExamples: ["1-1"] }),
    "placement",
  );
  assert.equal(
    gate(choice, { ...rule, scope: "school", schoolExamples: ["1-1"] }),
    "term",
  );
  assert.equal(
    gate({
      ...partner,
      scene: { ...partner.scene, needs: ["twoStreetIllustrations"] },
    }),
    "asset",
  );
  assert.equal(gate({ ...choice, answer: "other" }), "schema");
  assert.equal(gate({ ...sort, passes: [] }), "schema");
  assert.equal(gate({ ...partner, rubric: "" }), "schema");
  assert.throws(() => gate({ ...choice, term: "3-1" }));
  assert.throws(() => gate({ ...choice, subject: "social" }));
  assert.throws(() =>
    selectPublished([choice, { ...choice, version: 2 }], [rule], none),
  );
  assert.throws(() => selectPublished([choice], [rule, rule], none));
  assert(!needsPlacement(rule));
});
test("export strips research-only fields and unused standards", () => {
  const value = runtimeCatalog(
    [
      {
        ...choice,
        sourcePage: 2,
        claim: "private",
        scene: { ...choice.scene, artBrief: "private" },
      },
    ],
    [
      { ...rule, focus: "private" },
      { ...rule, code: "unused" },
    ],
  );
  assert.deepEqual(value, { enabled: true, cards: [choice], rules: [rule] });
  assert.deepEqual(runtimeCatalog([], [rule]), { enabled: false, cards: [] });
});
test("choice IDs, observations, support, reveal and skipped answers stay distinct", () => {
  assert.equal(
    evaluate({ ...choice, options: [...choice.options].reverse() }, "three")
      .outcome,
    "independent",
  );
  for (const aid of ["hint", "readAloud"])
    assert.equal(evaluate(choice, "three", [aid]).outcome, "assisted");
  assert.equal(evaluate(choice, "two", ["hint"]).outcome, "wrong");
  for (const input of ["3개", "", -1, null, { action: "show", extra: 1 }])
    assert.equal(evaluate(choice, input).outcome, "blocked");
  assert.equal(evaluate(partner, "alone").outcome, "observed");
  assert.equal(evaluate(partner, "skip").outcome, "skipped");
  const initial = createState();
  assert.equal(recordCourse(initial, { ...submit, input: "other" }), initial);
  assert.equal(
    recordCourse(initial, { ...submit, card: partner, input: "skip" }),
    initial,
  );
  const seen = recordCourse(initial, {
    ...submit,
    card: partner,
    input: "help",
  });
  assert.deepEqual(seen.reviews, {});
  assert.equal(seen.course.events[0].correct, null);
  const shown = recordCourse(seen, {
    ...submit,
    submissionId: "s2",
    input: { action: "show" },
  });
  assert.equal(shown.course.events[1].response, null);
  assert.equal(shown.reviews[choice.skillId].lastRating, "again");
  assert.equal(shown.stars, 0);
  assert.equal(summary(shown.course.events).graded, 0);
});
test("T05 incomplete and duplicate positions block submission, incorrect assignments are graded", () => {
  for (const value of [
    null,
    [],
    {},
    { A: ["a"], B: ["b", "b"] },
    { A: [], B: ["a", "b", "c"] },
    { A: ["a"], B: ["b", "d"] },
    { A: ["a"], B: ["b", "c"], C: [] },
  ])
    assert.equal(evaluate(split, value).outcome, "blocked");
  assert.equal(evaluate(split, { A: ["b", "c"], B: ["a"] }).outcome, "wrong");
  assert.equal(
    evaluate(split, { A: ["a", "c"], B: ["b"] }).outcome,
    "independent",
  );
  const [first, second] = sort.passes.map((p) => p.expected);
  for (const value of [
    [first],
    [first, null],
    [{}, second],
    [first, { ...second, d: "circle" }],
  ])
    assert.equal(evaluate(sort, value).outcome, "blocked");
  assert.equal(
    evaluate(sort, [first, { ...second, a: "circle", b: "triangle" }]).outcome,
    "wrong",
  );
  assert.equal(evaluate(sort, [first, second]).outcome, "independent");
});
test("T02 a saved submission cannot pay again or change the review date", () => {
  const prior = recordAttempt(createState(), questions[0], "7", false, date);
  const saved = recordCourse(prior, submit);
  assert.equal(saved.stars, 2);
  assert.equal(saved.attempts.length, 1);
  assert.equal(saved.course.events.length, 1);
  assert.equal(
    recordCourse(saved, { ...submit, input: "one", at: new Date(0) }),
    saved,
  );
  assert.deepEqual(parseState(JSON.stringify(saved)), saved);
  assert.equal(
    parseState(JSON.stringify({ ...saved, course: { schema: 2, events: [] } })),
    null,
  );
  assert.equal(
    parseState(
      JSON.stringify({ ...saved, course: { schema: 1, events: [{}] } }),
    ),
    null,
  );
});
test("range, due-first, transfer, cap and future dates are deterministic", () => {
  const initial = createState();
  const next = (state, at, changes = {}) =>
    plan(cards, { ...filter, ...changes }, state, at).practice.map((c) => c.id);
  assert.deepEqual(next(initial, date), [choice.id, split.id, sort.id]);
  assert.deepEqual(next(initial, date, { term: "1-2" }), []);
  assert.deepEqual(next(initial, date, { grade: 3 }), []);
  const missed = recordCourse(initial, { ...submit, input: "one" });
  const due = new Date(+date + 86400000);
  assert.deepEqual(next(missed, new Date(+due - 1)), [split.id, sort.id]);
  assert.deepEqual(next(missed, due), [other.id, split.id, sort.id]);
  const solved = recordCourse(missed, {
    ...submit,
    submissionId: "s2",
    card: other,
    at: due,
  });
  assert.equal(solved.reviews[choice.skillId].intervalDays, 2);
  assert.deepEqual([...transfers(solved.course.events)], ["s2"]);
  assert.equal(summary(solved.course.events).graded, 2);
  assert.equal(summary(solved.course.events).independent, 1);
  assert.equal(solved.stars, 1);
  assert.equal(next(solved, new Date(+due + 2 * 86400000))[0], choice.id);
});
test("T06 bad dates never reach toISOString or disable review", () => {
  const state = recordCourse(createState(), submit);
  state.reviews[choice.skillId].dueAt = "broken";
  assert.equal(plan(cards, filter, state, date).practice[0].id, other.id);
  assert.throws(
    () => recordCourse(createState(), { ...submit, at: new Date(NaN) }),
    /Invalid submission/,
  );
  assert.throws(
    () => scheduleReview(undefined, "a", "good", new Date(8640000000000000)),
    /Invalid next review/,
  );
});
test("T07 incompatible versions and unlocked concurrent edits are not overwritten", async () => {
  let value = JSON.stringify({ ...createState(), version: 8 }),
    writes = 0;
  const io = {
    getItem: () => value,
    setItem: (_, s) => {
      writes++;
      value = s;
    },
  };
  const store = stateStore(io, null);
  store.read();
  await assert.rejects(store.update((s) => recordCourse(s, submit)));
  assert.equal(writes, 0);
  value = JSON.stringify({ ...createState(), stars: 5 });
  await assert.rejects(store.update((s) => recordCourse(s, submit)));
  assert.equal(writes, 0);
  await store.update((s) => recordCourse(s, submit));
  await store.update((s) => recordCourse(s, submit));
  assert.equal(writes, 1);
  assert.equal(JSON.parse(value).stars, 6);
});

test("school and integrated placements get an elective label, independent of input flags", () => {
  const card = { ...partner, placementApprovedVersion: 1, elective: true };
  for (const scope of ["unit", "integrated", "school"]) {
    const standard = {
      ...rule,
      scope,
      schoolExamples: ["1-1"],
      supplement: true,
    };
    const expected = scope === "unit" ? undefined : true;
    const fromFile = runtimeCatalog([card], [standard]).cards[0];
    assert.equal(fromFile.elective, expected);
    const edited = { ...card, elective: !expected };
    const { accepted } = selectPublished([edited], [standard], none);
    assert.equal(accepted[0].elective, expected);
    assert.equal(
      selectPublished([partner], [standard], none).excluded[0].reason,
      "placement",
    );
  }
});
test("a mixed split must allow a mixed pocket and a nonempty second pocket", () => {
  for (const objects of [
    split.scene.objects.slice(0, 2),
    split.scene.objects.map((item) => ({ ...item, color: "red" })),
  ]) {
    const task = { ...split, scene: { ...split.scene, objects } };
    assert.equal(
      selectPublished([task], [rule], none).excluded[0].reason,
      "schema",
    );
  }
});
test("clock, calendar, repeated motifs and collections must agree with their key", () => {
  const gate = (
    scene,
    answer,
    grade = 1,
    alternatives = ["오답 A", "오답 B"],
  ) => {
    const opts = [answer, ...alternatives].map((text, i) => ({
      id: "p" + i,
      text,
    }));
    const item = {
      ...choice,
      grade,
      term: grade + "-2",
      phase: "R4",
      answer: "p0",
      options: opts,
      scene: { ...scene, needs: [] },
    };
    const r = { ...rule, termExamples: [item.term] };
    const catalog = runtimeCatalog([item], [r]);
    return selectPublished(catalog.cards, catalog.rules, none).excluded[0]
      ?.reason;
  };
  const dial = { type: "clock", hour: 11, minute: 30 };
  assert.equal(gate(dial, "11시 30분"), undefined);
  assert.equal(gate(dial, "12시 30분"), "schema");
  assert.equal(gate({ ...dial, minute: 45 }, "11시 45분"), "schema");
  assert.equal(gate({ ...dial, minute: 45 }, "11시 45분", 2), undefined);
  assert.equal(gate({ ...dial, minute: 60 }, "11시 60분", 2), "schema");
  const feb = { type: "calendar", year: 2024, month: 2, day: 15, weeks: 2 };
  assert.equal(gate(feb, "29일", 2), undefined);
  assert.equal(gate({ ...feb, year: 2025 }, "29일", 2), "schema");
  assert.equal(gate({ ...feb, month: 13 }, "29일", 2), "schema");
  for (const [diagram, correct] of [
    [{ type: "array", motif: "boat", across: 5, down: 3 }, "15척"],
    [{ type: "trio", motif: "star", amounts: [1, 9, 4] }, "14개"],
  ]) {
    assert.equal(gate(diagram, correct), undefined);
    assert.equal(gate(diagram, "99개"), "schema");
    assert.equal(gate({ ...diagram, motif: "other" }, correct), "schema");
  }
  const pattern = { type: "pattern", cycle: ["circle", "square"], shown: 5 };
  assert.equal(gate(pattern, "네모", 1, ["세모", "동그라미"]), undefined);
  assert.equal(gate(pattern, "세모", 1, ["네모", "동그라미"]), "schema");
  assert.equal(
    gate({ ...pattern, shown: 1 }, "네모", 1, ["세모", "동그라미"]),
    "schema",
  );
});
test("one-card selection offers only eligible skills and rotates contexts after the interval", () => {
  const first = { ...choice, term: "1-2", phase: "R4" };
  const later = { ...other, term: "1-2", phase: "R4" };
  const extra = Array.from({ length: 3 }, (_, i) => ({
    ...first,
    id: "extra-" + i,
    skillId: "course.x" + i,
  }));
  const list = [first, later, ...extra];
  const schedule = (state, at) =>
    plan(list, { ...filter, term: "1-2" }, state, at);
  const newGame = createState();
  const result = schedule(newGame, date);
  assert.equal(result.ready.length, 4);
  assert.equal(result.practice.length, 3);
  assert(!result.ready.includes(later));
  const solved = recordCourse(newGame, { ...submit, card: first });
  assert.equal(schedule(solved, date).ready.length, 3);
  assert.equal(
    schedule(solved, new Date(+date + 86400000 - 1)).ready.length,
    3,
  );
  assert.equal(
    schedule(solved, new Date(+date + 86400000)).ready[0].id,
    later.id,
  );
  assert.equal(
    plan(list, { ...filter, term: "1-1" }, solved, date).ready.length,
    0,
  );
});
test("passages render as text and only the solution highlights evidence", () => {
  const item = {
    ...choice,
    scene: {
      type: "passage",
      needs: [],
      heading: "<소개>",
      lines: ["<i>안녕</i>", "잘 가."],
      keyLine: 0,
    },
  };
  const plain = scene(item);
  assert(!plain.includes("<i>") && !plain.includes("<mark>"));
  assert(plain.includes("&lt;소개&gt;"));
  assert(solutionScene(item).includes("<mark>&lt;i&gt;안녕&lt;/i&gt;</mark>"));
  assert.equal(
    selectPublished(
      [{ ...item, scene: { ...item.scene, keyLine: 2 } }],
      [rule],
      none,
    ).excluded[0].reason,
    "schema",
  );
});
