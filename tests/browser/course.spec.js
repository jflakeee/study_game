import { test, expect } from "@playwright/test";
import {
  catalog,
  choice,
  other,
  split,
  sort,
  partner,
} from "../course-fixture.js";
const key = "study-game-state-v1";
const action = (page, name) => page.locator('[data-act="' + name + '"]');
const snapshot = (page) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const click = (page, name) => action(page, name).click();
async function setup(page, list) {
  await page.route("**/course/catalog.json", (r) =>
    r.fulfill({ json: catalog(list) }),
  );
  await page.goto("../");
  await page.locator("#course").click();
}
async function start(page, list) {
  await setup(page, list);
  await click(page, "start");
}
async function finish(page) {
  const card = page.locator(".study-result");
  await card.evaluate((el) => el.getAnimations()[0].finish());
  await expect(card).toHaveCount(0);
}
test("T01 normal build has no draft switch, malformed and stale lists fail closed", async ({
  page,
}) => {
  for (const value of [
    { enabled: false, cards: [] },
    {},
    catalog([{ ...choice, status: "draft" }]),
    catalog([{ ...choice, version: 4 }]),
    { ...catalog(), enabled: false },
  ]) {
    await page.unroute("**/course/catalog.json");
    await page.route("**/course/catalog.json", (r) =>
      r.fulfill({ json: value }),
    );
    await page.goto("../?preview=1&course=1");
    await expect(page.locator(".choice").first()).toBeEnabled();
    await expect(page.locator("#course")).toBeHidden();
  }
});
test("published curriculum loads its real catalog and all six grade-term menus", async ({ page }) => {
  const response = await page.request.get("/study_game/course/catalog.json");
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  if (!data.enabled) {
    await page.goto("../");
    await expect(page.locator("#course")).toBeHidden();
    return;
  }
  expect(data.cards.length).toBeGreaterThan(0);
  await page.goto("../");
  await page.locator("#course").click();
  for (const grade of [1, 2, 3]) {
    await page.selectOption("#grade", String(grade));
    for (const term of [1, 2]) {
      const key = `${grade}-${term}`;
      if (!data.cards.some(c => c.term === key)) continue;
      await page.selectOption("#term", key);
      await expect(page.locator(".c-banner h1")).toHaveText("교육과정 연습");
      await expect(page.locator('[data-act="start"]')).toBeVisible();
      await expect(page.locator("[data-partner]").first()).toBeVisible();
    }
  }
});
test("T02 T03 a paused result keeps its question and rapid taps commit and advance only once", async ({
  page,
}) => {
  await start(page, [choice, split]);
  await page.locator('[data-pick="three"]').evaluate((el) => {
    el.click();
    el.click();
  });
  const card = page.locator(".study-result");
  await card.evaluate((el) => el.getAnimations()[0].pause());
  await expect(page.locator(".quiz-card h1")).toHaveText(choice.prompt);
  await expect(
    page.getByRole("button", { name: "다음", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator("[data-pick]:enabled")).toHaveCount(0);
  await page.waitForTimeout(2350);
  await expect(card).toBeVisible();
  await finish(page);
  await expect(page.locator(".quiz-card h1")).toHaveText(split.prompt, {
    timeout: 550,
  });
  await expect(page.locator(".quiz-card h1")).toBeFocused();
  await click(page, "show");
  await finish(page);
  await expect(page.locator(".finish h1")).toBeFocused();
  const state = await snapshot(page);
  expect(state.stars).toBe(1);
  expect(state.course.events.map((e) => e.outcome)).toEqual([
    "independent",
    "shown",
  ]);
  expect(state.course.events[1].response).toBeNull();
  await click(page, "history");
  await page.locator("details summary").last().click();
  expect(await snapshot(page)).toEqual(state);
});
test("T04 grade switch cancels a result and hidden tabs cannot advance in the background", async ({
  page,
}) => {
  await start(page, [choice, split]);
  await page.locator('[data-pick="one"]').click();
  await page.locator(".study-result").evaluate((el) => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    el.getAnimations()[0].finish();
  });
  await expect(page.locator(".study-result")).toBeHidden();
  await expect(page.locator(".quiz-card h1")).toHaveText(choice.prompt);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.locator(".quiz-card h1")).toHaveText(split.prompt);
  await click(page, "show");
  await expect(page.locator(".study-result")).toBeVisible();
  await page.selectOption("#grade", "2");
  await expect(page.locator(".study-result")).toHaveCount(0);
  await expect(page.locator(".intro")).toContainText("준비된");
  expect((await snapshot(page)).course.events).toHaveLength(2);
});
test("T05 T09 keyboard-only sorting has a reversible ungraded first pass, one final submission", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page, [sort]);
  const move = async (a, b) => {
    await page.locator('[data-item="' + a + '"]').press("Enter");
    await page.locator('[data-bin="' + b + '"]').press("Space");
  };
  await move("a", "blue");
  await click(page, "undo");
  for (const [id, k] of Object.entries(sort.passes[0].expected))
    await move(id, k);
  await click(page, "submit");
  expect(await snapshot(page)).toBeNull();
  await expect(page.locator(".unplaced button")).toHaveCount(3);
  await expect(page.locator(".triangle")).toHaveCount(2);
  await expect(page.locator(".lines")).toHaveCount(2);
  for (const [id, k] of Object.entries(sort.passes[1].expected))
    await move(id, k);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await click(page, "submit");
  await expect(page.locator('.study-result[aria-hidden="true"]')).toBeVisible();
  expect(
    await page.locator(".study-result").evaluate((el) =>
      el
        .getAnimations()[0]
        .effect.getKeyframes()
        .every((k) => k.opacity === "1"),
    ),
  ).toBe(true);
  await finish(page);
  expect((await snapshot(page)).stars).toBe(1);
  expect((await snapshot(page)).course.events).toHaveLength(1);
});
test("T06 broken due date is eligible and invalid answer date cannot create a reward", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, [choice, other]);
  await page.evaluate(
    ({ key, skill }) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          grade: 1,
          stars: 0,
          attempts: [],
          reviews: {
            [skill]: {
              skillId: skill,
              repetitions: 1,
              intervalDays: 1,
              dueAt: "broken",
              lastRating: "good",
            },
          },
          lastStudyAt: Date.now(),
        }),
      );
      const RealDate = Date;
      window.Date = class extends RealDate {
        constructor(...args) {
          super(...(args.length ? args : [NaN]));
        }
      };
    },
    { key, skill: choice.skillId },
  );
  await click(page, "start");
  await page.locator('[data-pick="three"]').click();
  await expect(page.locator(".save-error")).toBeVisible();
  expect((await snapshot(page)).stars).toBe(0);
  expect(errors).toEqual([]);
});
test("T07 quota failure retries exactly the same answer and reload never pays twice", async ({
  page,
}) => {
  await start(page, [choice]);
  await click(page, "hint");
  await page.evaluate((k) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === k) {
        Storage.prototype.setItem = write;
        throw new Error("quota");
      }
      return write.call(this, name, value);
    };
  }, key);
  await page.locator('[data-pick="three"]').click();
  await expect(action(page, "retry")).toBeVisible();
  expect(await snapshot(page)).toBeNull();
  await expect(page.locator(".stars")).toContainText("0개");
  await action(page, "retry").evaluate((b) => {
    b.click();
    b.click();
  });
  await expect(page.locator(".study-result")).toBeVisible();
  await page.reload();
  await expect(page.locator(".study-result")).toHaveCount(0);
  const s = await snapshot(page);
  expect(s.stars).toBe(1);
  expect(s.course.events).toHaveLength(1);
  expect(s.course.events[0].outcome).toBe("assisted");
  expect(s.reviews[choice.skillId].lastRating).toBe("hard");
  await page.locator("#course").click();
  await expect(page.locator(".intro")).toContainText("다음 복습");
});
test("T08 later course timestamp controls the exact seven-day boundary, a stale tab cannot revive it", async ({
  page,
}) => {
  await start(page, [choice]);
  await page.locator('[data-pick="three"]').click();
  await finish(page);
  const s = await snapshot(page);
  const at = Date.parse(s.course.events[0].at);
  await page.evaluate(
    ({ s, key, at }) => {
      localStorage.setItem("other-game", "safe");
      s.attempts.push({
        questionId: "x",
        skillId: "math",
        usedHint: false,
        correct: true,
        at: new Date(at - 10000).toISOString(),
      });
      s.lastStudyAt = at - 10000;
      localStorage.setItem(key, JSON.stringify(s));
      Date.now = () => at + 7 * 86400000 - 1;
    },
    { s, key, at },
  );
  await click(page, "history");
  expect((await snapshot(page)).stars).toBe(1);
  await page.evaluate(
    ({ key, at }) => {
      const stale = guestStorage(key);
      const old = stale.getItem(key);
      Date.now = () => at + 7 * 86400000;
      try {
        stale.setItem(key, old);
      } catch {}
    },
    { key, at },
  );
  await page.waitForLoadState("domcontentloaded");
  await expect.poll(() => snapshot(page).catch(() => false)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("other-game"))).toBe(
    "safe",
  );
});
test("T09 animation fallback moves to the summary with focus", async ({
  page,
}) => {
  await start(page, [choice]);
  await page.evaluate(() => {
    Element.prototype.animate = undefined;
  });
  await page.locator('[data-pick="two"]').click();
  await expect(page.locator(".finish h1")).toBeFocused({ timeout: 1400 });
  expect((await snapshot(page)).stars).toBe(0);
});
test("partner screen protects adult instructions and records no raw voice or review", async ({
  page,
}) => {
  await setup(page, [partner]);
  await page.locator("[data-partner]").click();
  await expect(page.locator("#app")).not.toContainText("어른 전용 문장");
  await click(page, "skip");
  expect(await snapshot(page)).toBeNull();
  await page.locator("[data-partner]").click();
  await click(page, "adult");
  await expect(page.locator(".rubric")).toContainText("어른 전용 문장");
  await click(page, "help");
  await finish(page);
  await expect(page.locator(".intro")).toBeVisible();
  const s = await snapshot(page);
  expect(s.reviews).toEqual({});
  expect(s.stars).toBe(0);
  expect(s.course.events[0]).toMatchObject({
    response: "help",
    correct: null,
    outcome: "observed",
  });
});
test("concurrent grade quiz and course writes merge in one device", async ({
  page,
  context,
}) => {
  await start(page, [choice]);
  const second = await context.newPage();
  await second.goto("../");
  await second.locator("#grade").selectOption("1");
  const { questionsFor } = await import("../../src/learning.ts");
  const prompt = await second.locator(".quiz h2").innerText();
  const answer = questionsFor(1).find((q) => q.prompt === prompt).answer;
  await Promise.all([
    second.getByRole("button", { name: answer, exact: true }).click(),
    page.locator('[data-pick="three"]').click(),
  ]);
  await expect.poll(async () => (await snapshot(page))?.stars).toBe(2);
  const s = await snapshot(page);
  expect(s.attempts).toHaveLength(1);
  expect(s.course.events).toHaveLength(1);
  await second.close();
});
test("asset failure removes only the dependent activity", async ({ page }) => {
  await page.route("**/course/art/past.svg", (r) => r.abort());
  await setup(page, [
    choice,
    {
      ...partner,
      scene: { ...partner.scene, needs: ["twoStreetIllustrations"] },
    },
  ]);
  await expect(page.locator("[data-partner]")).toHaveCount(0);
  await expect(action(page, "start")).toBeEnabled();
  expect(await snapshot(page)).toBeNull();
});

test("the original quiz remains playable when saving is blocked, with no phantom stars", async ({
  page,
}) => {
  await page.goto("../");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw Error("Storage unavailable");
    };
  });
  const { questionsFor } = await import("../../src/learning.ts");
  const prompt = await page.locator(".quiz h2").innerText();
  const answer = questionsFor(1).find((q) => q.prompt === prompt).answer;
  await page.getByRole("button", { name: answer, exact: true }).click();
  await expect(page.locator(".study-result")).toContainText(
    "저장하지 못했어요",
  );
  await expect(page.locator(".study-result")).not.toContainText("별 1개");
  await finish(page);
  await expect(page.locator(".quiz h2")).not.toHaveText(prompt);
  expect(await snapshot(page)).toBeNull();
  await expect(page.locator(".stars")).toContainText("0개");
});
test("disabling the mode preserves both kinds of evidence across a regular answer", async ({
  page,
}) => {
  await start(page, [choice]);
  await page.locator('[data-pick="three"]').click();
  await finish(page);
  const original = await snapshot(page);
  await page.unrouteAll();
  await page.route("**/course/catalog.json", (r) =>
    r.fulfill({ json: { enabled: false, cards: [] } }),
  );
  await page.reload();
  await expect(page.locator("#course")).toBeHidden();
  await page.locator(".choice").first().click();
  await finish(page);
  const updated = await snapshot(page);
  expect(updated.course).toEqual(original.course);
  expect(updated.reviews[choice.skillId]).toEqual(
    original.reviews[choice.skillId],
  );
  expect(updated.attempts).toHaveLength(1);
});

test("review illustrates every sorting pass and one valid split without recording a new answer", async ({
  page,
}) => {
  await start(page, [split, sort]);
  for (let i = 0; i < 2; i++) {
    await expect(page.locator(".solution")).toHaveCount(0);
    await click(page, "show");
    await finish(page);
  }
  const before = await snapshot(page);
  await click(page, "history");
  const rows = page.locator(".history details");
  await rows.nth(0).locator("summary").click();
  await expect(rows.nth(0).locator(".solution")).toHaveCount(2);
  await expect(rows.nth(0).locator(".solution .token")).toHaveCount(6);
  await rows.nth(1).locator("summary").click();
  await expect(rows.nth(1)).toContainText("나누는 방법 한 가지");
  const pockets = rows.nth(1).locator(".solution-bin");
  await expect(pockets.first().locator(".dots")).toHaveCount(1);
  await expect(pockets.first().locator(".lines")).toHaveCount(1);
  await expect(pockets.last().locator(".token")).toHaveCount(1);
  await expect(rows.locator("button")).toHaveCount(0);
  expect(await snapshot(page)).toEqual(before);
});
test("elective activities show the label before and after opening them", async ({
  page,
}) => {
  const data = catalog([
    { ...partner, placementApprovedVersion: partner.version },
  ]);
  data.rules = [
    { ...data.rules[0], scope: "school", schoolExamples: [partner.term] },
  ];
  await page.route("**/course/catalog.json", (r) => r.fulfill({ json: data }));
  await page.goto("../");
  await page.locator("#course").click();
  await expect(page.locator(".partner .elective")).toHaveText("선택");
  await page.locator("[data-partner]").click();
  await expect(page.locator(".quiz-card .tag")).toContainText("선택 활동");
  await expect(page.locator("#app")).not.toContainText(partner.scene.adultOnly);
});
test("one-card practice opens a fourth skill without queuing the other three", async ({
  page,
}) => {
  const more = [0, 1, 2, 3].map((i) => ({
    ...choice,
    id: "item-" + i,
    term: "1-2",
    task: "종이 접기 " + i,
    skillId: "course.fold." + i,
  }));
  await setup(page, more);
  await page.locator("#term").selectOption("1-2");
  await expect(page.locator(".intro .tag")).toHaveText("3문제");
  await page.locator(".pick-one summary").press("Enter");
  await expect(page.locator("[data-single]")).toHaveCount(4);
  await page.locator('[data-single="item-3"]').click();
  await expect(page.locator(".track")).toHaveText("1 / 1");
  await page.locator('[data-pick="three"]').click();
  await finish(page);
  await click(page, "menu");
  await expect(page.locator('[data-single="item-3"]')).toHaveCount(0);
  await expect(page.locator("[data-single]")).toHaveCount(3);
  const s = await snapshot(page);
  expect(s.course.events.map((e) => e.id)).toEqual(["item-3"]);
  expect(s.stars).toBe(1);
});
test("clock hint highlights the minute arc and a single assisted attempt goes to history", async ({
  page,
}) => {
  const item = {
    ...choice,
    phase: "R4",
    term: "1-2",
    scene: { needs: [], type: "clock", hour: 7, minute: 30 },
    options: [
      { id: "one", text: "7시" },
      { id: "two", text: "8시 30분" },
      { id: "three", text: "7시 30분" },
    ],
  };
  await start(page, [item]);
  await expect(page.locator(".dial .hour")).toHaveAttribute(
    "transform",
    "rotate(225 110 110)",
  );
  await expect(page.locator(".dial .minute")).toHaveAttribute(
    "transform",
    "rotate(180 110 110)",
  );
  await expect(page.locator(".minute-arc")).toBeHidden();
  await click(page, "hint");
  await expect(page.locator(".minute-arc")).toBeVisible();
  await page.locator('[data-pick="three"]').click();
  await finish(page);
  const before = await snapshot(page);
  expect(before.course.events[0].outcome).toBe("assisted");
  await click(page, "history");
  await page.locator("summary").first().click();
  await expect(page.locator(".minute-arc")).toBeVisible();
  expect(await snapshot(page)).toEqual(before);
});
test("a stale single selection cannot bypass a newer tab's review date", async ({
  page,
}) => {
  await setup(page, [choice, split]);
  await page.locator(".pick-one summary").click();
  await page.evaluate(
    ({ key, id }) => {
      const now = Date.now();
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          grade: 1,
          attempts: [],
          stars: 1,
          lastStudyAt: now,
          reviews: {
            [id]: {
              skillId: id,
              repetitions: 1,
              intervalDays: 1,
              dueAt: new Date(now + 86400000).toISOString(),
              lastRating: "good",
            },
          },
        }),
      );
    },
    { key, id: choice.skillId },
  );
  await page.locator('[data-single="letters"]').click();
  await expect(page.locator(".notice")).toContainText("복습할 때");
  await expect(page.locator(".quiz-card")).toHaveCount(0);
  expect((await snapshot(page)).stars).toBe(1);
});
