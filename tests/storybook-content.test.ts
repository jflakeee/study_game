import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const catalog = JSON.parse(readFileSync(new URL("../public/storybook/content/grade-1.json", import.meta.url), "utf8"));
const hangul = (text: string) => text.normalize("NFC").match(/[가-힣]/gu) ?? [];

test("storybook question IDs, scene references and curricula are valid", () => {
  for (const [concept, subject] of Object.entries(catalog.subjects)) {
    assert.ok(["math", "korean"].includes(String(subject)), concept);
    const seen = new Set([concept]);
    for (let previous = catalog.requires[concept]; previous; previous = catalog.requires[previous]) {
      assert.equal(catalog.subjects[previous], subject, concept);
      assert.ok(!seen.has(previous), `circular prerequisite for ${concept}`);
      seen.add(previous);
    }
  }
  const ids = new Set();
  const published = new Set();
  const coveredConcepts = new Set();
  for (const item of catalog.questions) {
    const { id, version, choices } = item;
    const key = `${id}:${version}`;
    assert.match(id, /^[a-z][a-z0-9-]*$/);
    assert.ok(Number.isInteger(version) && version > 0, id);
    assert.ok(!ids.has(key), key);
    ids.add(key);
    assert.ok(catalog.scenes[item.scene] && catalog.subjects[item.concept], id);
    assert.ok(["choice", "four-choice", "correction"].includes(item.format), id);
    assert.ok(["draft", "reviewed", "published", "retired"].includes(item.status), id);
    assert.ok([item.group, item.prompt, item.hint, item.explanation, item.reward].every(text => text?.trim()), id);
    assert.equal(choices.length, item.format === "four-choice" ? 4 : 3, id);
    assert.equal(new Set(choices.map(choice => choice.id)).size, choices.length, id);
    assert.equal(new Set(choices.map(choice => typeof choice.value === "string"
      ? choice.value.normalize("NFC") : choice.value)).size, choices.length, id);
    assert.ok(choices.some(choice => choice.id === item.answer), id);
    if (item.status === "published") {
      assert.equal(item.review?.version, version, id);
      assert.ok(!published.has(id), `multiple published versions of ${id}`);
      published.add(id);
      coveredConcepts.add(item.concept);
    }
  }
  assert.deepEqual([...coveredConcepts].sort(), Object.keys(catalog.subjects).sort());
});

test("storybook math answers agree with pictured quantities and Korean choices stay in scope", () => {
  for (const item of catalog.questions) {
    const answer = item.choices.find(choice => choice.id === item.answer)?.value;
    if (catalog.subjects[item.concept] === "math") {
      const [min, max] = catalog.numbers[item.concept];
      let expected: number;
      let quantities: number[];
      switch (item.operation) {
        case "count":
          quantities = [item.amount];
          expected = item.amount;
          break;
        case "add":
          quantities = [item.left, item.right];
          expected = item.left + item.right;
          break;
        case "compare":
          quantities = [item.left, item.right];
          assert.notEqual(item.left, item.right, item.id);
          expected = Math.max(...quantities);
          break;
        case "subtract":
          quantities = [item.amount, item.moved];
          expected = item.amount - item.moved;
          break;
        case "tens":
          assert.ok(item.units > 0 && item.units <= 9 && Number.isInteger(item.units), item.id);
          expected = 10 + item.units;
          quantities = [expected];
          break;
        default:
          assert.fail(`unrecognized math operation in ${item.id}`);
      }
      assert.equal(answer, expected, item.id);
      for (const number of [...quantities, ...item.choices.map(choice => choice.value)]) {
        assert.ok(Number.isInteger(number) && min <= number && number <= max, item.id);
      }
    } else {
      const allowed = new Set(hangul(catalog.koreanScopes[item.concept]));
      for (const { value } of item.choices) {
        assert.ok(typeof value === "string" && value.trim() && hangul(value).every(letter => allowed.has(letter)), item.id);
      }
      if (item.format === "correction") {
        const letters = [...item.word.normalize("NFC")];
        const correct = item.correctWord.normalize("NFC");
        assert.ok(Number.isInteger(item.position) && item.position >= 0 && item.position < letters.length, item.id);
        assert.notEqual(answer, letters[item.position], item.id);
        assert.ok(item.choices.every(choice => hangul(choice.value).length === 1 && choice.value.normalize("NFC").length === 1), item.id);
        assert.ok(hangul(item.word + correct).every(letter => allowed.has(letter)), item.id);
        letters[item.position] = answer;
        assert.equal(letters.join(""), correct, item.id);
        assert.equal(item.prompt.replace(item.word, item.correctWord), item.explanation, item.id);
      }
    }
  }
});
