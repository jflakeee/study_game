// Private source stays outside the worktree. Output contains counts and excluded IDs only.
import assert from "node:assert/strict";
import { questionsFor } from "../src/learning.ts";
import {
  selectPublished,
  unique,
  needsPlacement,
} from "../src/course/catalog.ts";
import { evaluate } from "../src/course/evaluate.ts";
import { read, assets } from "./course-catalog.ts";
const path = process.argv[2];
if (!path) throw Error("Provide a path to the private JSON");
const data = read(path);
const { cards, standards, examples, legacyLinks } = data;
const standardsByCode = unique(standards, (r) => r.code);
assert.equal(standardsByCode.size, 269);
const questionKeys = new Map();
for (const grade of [1, 2, 3] as const)
  for (const subject of ["korean", "math"] as const) {
    const qs = questionsFor(grade, subject);
    assert.equal(qs.length, 12);
    for (const q of qs)
      questionKeys.set("quiz/" + q.id + "/1", [q.grade, q.subject, "legacy"]);
  }
const book = read("public/storybook/content/grade-1.json").questions;
assert.equal(book.filter((q) => q.status === "published").length, 57);
for (const q of book)
  questionKeys.set("book/" + q.id + "/" + q.version, [
    1,
    q.operation ? "math" : "korean",
    q.status,
  ]);
const links = unique(legacyLinks, (l) => [l.source, l.id, l.version].join("/"));
assert.equal(links.size, 130);
assert.deepEqual([...links.keys()].sort(), [...questionKeys.keys()].sort());
for (const [key, l] of links) {
  assert.deepEqual(
    [l.grade, l.subject, l.sourceStatus],
    questionKeys.get(key),
    key,
  );
  if (l.decision === "hold") assert.equal(l.suggestedCode, null, key);
  else {
    assert.equal(l.decision, "candidate");
    const r = standardsByCode.get(l.suggestedCode);
    assert.equal(r?.subject, l.subject, key);
    assert(
      r.termExamples.some((term) => Number(term[0]) === l.grade),
      key,
    );
  }
}
assert.equal(legacyLinks.filter((l) => l.decision === "candidate").length, 80);
const idKey = (c) => c.id + "/" + c.version;
const byId = unique(cards, idKey);
const checked = unique(examples, (e) =>
  JSON.stringify([e.cardId, e.version, e.input, e.hintUsed]),
);
const extended = data.edition === "pilot-3";
assert.equal(checked.size, extended ? 198 : 90);
assert.equal(byId.size, extended ? 43 : 23);
const totals = {},
  phase = {},
  covered = new Set();
for (const example of examples) {
  const { cardId, version, input, hintUsed, expected } = example;
  const candidates = cards.filter((c) => c.id === cardId);
  assert(
    version !== undefined || candidates.length === 1,
    "Specify version for " + cardId,
  );
  const card =
    version === undefined ? candidates[0] : byId.get(cardId + "/" + version);
  assert(card, cardId);
  const v = evaluate(card, input, hintUsed ? ["hint"] : []);
  assert.equal(v.outcome, expected, idKey(card));
  covered.add(idKey(card));
  totals[expected] = (totals[expected] ?? 0) + 1;
  phase[card.phase] = (phase[card.phase] ?? 0) + 1;
}
assert.equal(covered.size, byId.size);
assert.deepEqual(
  totals,
  extended
    ? {
        independent: 28,
        assisted: 23,
        wrong: 51,
        shown: 27,
        observed: 32,
        skipped: 16,
        blocked: 21,
      }
    : {
        independent: 12,
        assisted: 7,
        wrong: 19,
        shown: 11,
        observed: 24,
        skipped: 12,
        blocked: 5,
      },
);
assert.deepEqual(phase, {
  R1: 30,
  R2: 26,
  R3: 34,
  ...(extended ? { R4: 108 } : {}),
});
if (extended) {
  for (const term of ["1-1", "1-2", "2-1", "2-2", "3-1", "3-2"]) {
    const group = cards.filter((c) => c.term === term);
    for (const route of ["practice", "partner"]) {
      assert(
        group.some((c) => c.route === route && c.usage === "start"),
        term + " missing " + route,
      );
    }
  }
  for (const c of cards.filter(
    (c) => c.phase === "R4" && c.route === "practice",
  )) {
    const pair = cards.filter((other) => other.skillId === c.skillId);
    assert.equal(pair.length, 2, c.id);
    assert(
      pair.some(
        (other) =>
          other.usage !== c.usage &&
          other.context !== c.context &&
          c.code === other.code &&
          c.term === other.term &&
          c.route === other.route,
      ),
      c.id,
    );
    const scenarios = examples
      .filter((e) => e.cardId === c.id)
      .map((e) => e.expected)
      .sort();
    assert.deepEqual(
      scenarios,
      ["assisted", "blocked", "independent", "shown", "wrong", "wrong"],
      c.id,
    );
  }
}
const available = assets("public");
const { accepted, excluded } = selectPublished(cards, standards, available);
for (const c of cards) {
  // Isolated validation of structure. Never persist or export these test-only values.
  const sample = {
    ...c,
    status: "published",
    approvedVersion: c.version,
    placementApprovedVersion: c.version,
  };
  assert.deepEqual(
    selectPublished([sample], standards, available).excluded,
    [],
  );
}
const beads = cards.find((c) => c.kind === "split"),
  counts = {};
for (let n = 0; n < 128; n++) {
  const input = { A: [], B: [] };
  beads.scene.objects.forEach((o, i) =>
    input[(n >> i) & 1 ? "A" : "B"].push(o.id),
  );
  const { outcome } = evaluate(beads, input);
  counts[outcome] = (counts[outcome] ?? 0) + 1;
}
assert.deepEqual(counts, { independent: 124, wrong: 2, blocked: 2 });
const sort = cards.find((c) => c.kind === "sort" && c.passes.length === 2);
let right = 0;
for (let n = 0; n < 4096; n++) {
  const input = sort.passes.map((p, k) =>
    Object.fromEntries(
      sort.scene.objects.map((o, j) => [o.id, p.bins[(n >> (6 * k + j)) & 1]]),
    ),
  );
  const { outcome } = evaluate(sort, input);
  assert(["wrong", "independent"].includes(outcome));
  right += Number(outcome === "independent");
}
assert.equal(right, 1);
console.log({
  standards: standardsByCode.size,
  keys: links.size,
  activities: covered.size,
  phase,
  totals,
  split128: counts,
  sort4096: right,
  placement: cards.filter((c) => needsPlacement(standardsByCode.get(c.code)))
    .length,
  eligible: accepted.length,
  excluded: excluded.map((e) => e.id + " " + e.reason),
});
