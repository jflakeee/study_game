import { test, expect } from "@playwright/test";

const clockDate = new Date("2026-12-12T01:00:00Z");

async function score(page) {
  return page.evaluate(async () => {
    const database = await openPracticeStore();
    const records = await readPracticeRecords(database, [studyProgressKey]);
    database.close();
    return Object.keys(records.get(studyProgressKey)?.awards ?? {}).length * 10;
  });
}

async function seedVocabulary(page, exhausted) {
  await page.goto("index.html");
  await expect(page.locator("#study-home")).toBeVisible();
  await page.evaluate(async exhausted => {
    const database = await openPracticeStore();
    const day = studyDay(Date.now());
    const seeded = (lesson, correct, groups) => Object.fromEntries(correct.map((value, index) => [
      `${lesson}-${index + 1}`, { correct: value, group: groups[index % groups.length], at: Date.now() - 60_000 + index },
    ]));
    const answers = exhausted ? [false, false, false, true, true, true, false, false, false]
      : [false, false, false, true, true, true];
    const first = seeded("letter-final", answers, ["school", "gate", "post"]);
    await changePracticeState(database, studyProgressKey, () => ({
      concepts: {
        "letter-open": { introducedDay: day - 2, practiced: true,
          first: seeded("letter-open", [true, true, true, true, true], ["school", "stage"]) },
        "letter-final": { introducedDay: day - 1, practiced: true, first, dueDay: exhausted ? day : day + 1 },
      },
    }));
    await changePracticeState(database, "lesson-letter-final", () => ({
      history: Object.keys(first),
      current: { id: "letter-final-1", version: 1, instance: "old-repeat", phase: "answer",
        order: ["c1", "c2", "c3"], mistakes: 0, hints: 0, repeated: true },
    }));
    database.close();
  }, exhausted);
}

test.beforeEach(async ({ context }) => {
  await context.addInitScript(offset => {
    const now = Date.now;
    Date.now = () => now() + offset;
  }, clockDate.getTime() - Date.now());
});

test("the post office exposes the same objects while its canvas moves", async ({ page }) => {
  await page.addInitScript(() => {
    const frames = new Set();
    window.paperFrames = frames;
    setInterval(() => {
      const canvas = document.querySelector("#scene");
      if (canvas && !canvas.hidden && canvas.closest("[data-paper-post]") && frames.size < 80) {
        frames.add(canvas.toDataURL());
      }
    }, 65);
  });
  await page.goto("index.html?subject=math");
  await page.getByRole("link", { name: "개수 세기 입문" }).click();
  const ready = page.getByRole("group", { name: "보낼 초대장", exact: true });
  const sent = page.getByRole("group", { name: "보낸 초대장", exact: true });
  await expect(ready.getByRole("img", { name: "초대장" })).toHaveCount(4);
  await expect(sent.getByText("비어 있어요")).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.paperFrames.size)).toBeGreaterThan(6);
  await expect(page.locator("#scene")).toBeVisible();

  const staticView = page.getByLabel("정적 장면 보기");
  await staticView.focus();
  await page.keyboard.press("Space");
  await expect(page.locator("#scene")).toBeHidden();
  await expect(ready.getByRole("img", { name: "초대장" })).toHaveCount(4);
  await page.keyboard.press("Space");
  await expect(page.locator("#scene")).toBeVisible();
  await expect(ready.getByRole("img", { name: "초대장" })).toHaveCount(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.reload();
  await expect(page.locator(".book")).not.toHaveAttribute("inert", "");
  await expect(page.getByRole("button", { name: "장면 다시 보기" })).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.paperFrames.size)).toBeGreaterThan(6);
});

test("opening the app while hidden plays the home scene when it becomes visible", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    const original = Element.prototype.animate;
    window.careerFolds = 0;
    Element.prototype.animate = function (...args) {
      if (this.closest("#study-careers")) window.careerFolds++;
      return original.apply(this, args);
    };
  });
  await page.goto("index.html");
  await expect(page.locator("#study-careers")).toBeVisible();
  await page.waitForTimeout(450);
  expect(await page.evaluate(() => window.careerFolds)).toBe(0);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => page.evaluate(() => window.careerFolds)).toBe(3);
});

test("a scene below the fold waits for the player to scroll to it", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 260 });
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fill;
    window.openFlaps = 0;
    CanvasRenderingContext2D.prototype.fill = function (...args) {
      if (this.canvas.id === "scene" && this.fillStyle === "#f6dca8") window.openFlaps++;
      return original.apply(this, args);
    };
  });
  await page.goto("practice.html?mode=practice");
  await expect(page.locator(".book")).not.toHaveAttribute("inert", "");
  await page.waitForTimeout(550);
  expect(await page.evaluate(() => window.openFlaps)).toBe(0);
  await page.locator(".scene-frame").scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => window.openFlaps)).toBeGreaterThan(8);
});

test("reduced motion leaves the post office objects still and explorable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("practice.html?mode=practice");
  const objects = page.getByRole("group", { name: "보낼 초대장", exact: true }).getByRole("img");
  await expect(objects).toHaveCount(4);
  await expect(page.locator(".book")).not.toHaveAttribute("inert", "");
  await expect(page.getByRole("button", { name: "장면 다시 보기" })).toBeHidden();
  await expect(page.getByText("기기의 동작 줄이기가 켜져 있어요.")).toBeVisible();
  const frame = () => page.locator("#scene").evaluate(canvas => canvas.toDataURL());
  const first = await frame();
  await page.waitForTimeout(500);
  expect(await frame()).toBe(first);
});

test("the post office grades immediately and advances as the result animation finishes", async ({ page }) => {
  await page.goto("practice.html?mode=practice");
  await expect(page.locator("#practice-prompt")).toContainText("모두 몇 장");
  await page.evaluate(() => {
    const feedback = document.querySelector("#selection");
    const prompt = document.querySelector("#practice-prompt");
    window.studyTimeline = {};
    document.querySelector(".numerals").addEventListener("click", () => {
      window.studyTimeline.selected = performance.now();
    }, { capture: true, once: true });
    new MutationObserver(() => {
      const times = window.studyTimeline;
      const card = document.querySelector(".study-result[data-result=correct]");
      if (card && feedback.textContent.includes("정답이에요") && !times.graded) {
        times.graded = performance.now();
        card.getAnimations()[0].finished.then(() => { times.finished = performance.now(); });
      }
      if (prompt.textContent.includes("5장 중 1장")) times.advanced ??= performance.now();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole("button", { name: "4", exact: true }).click();
  await expect(page.locator("#selection")).toContainText("정답이에요", { timeout: 2000 });
  await expect(page.locator("#practice-next")).toHaveCount(0);
  await expect(page.locator(".study-result")).toContainText("정답이에요");
  expect(await score(page)).toBe(10);
  await expect(page.locator("#practice-prompt")).toContainText("5장 중 1장");
  const timing = await page.evaluate(() => window.studyTimeline);
  expect(timing.graded - timing.selected).toBeLessThan(2000);
  expect(timing.finished).toBeGreaterThan(timing.graded);
  expect(timing.advanced - timing.finished).toBeGreaterThanOrEqual(0);
  expect(timing.advanced - timing.finished).toBeLessThan(900);
  await expect(page.locator(".study-result")).toHaveCount(0);
  expect(await score(page)).toBe(10);
  await expect(page.getByRole("group", { name: "보낼 초대장", exact: true }).getByRole("img")).toHaveCount(4);
  await expect(page.getByRole("group", { name: "보낸 초대장", exact: true }).getByRole("img")).toHaveCount(1);
});

test("an incorrect answer waits for the animation itself, with no independent timer", async ({ page }) => {
  await page.goto("practice.html?mode=practice");
  await page.getByRole("button", { name: "3", exact: true }).click();
  await expect(page.locator("#selection")).toContainText("오답이에요", { timeout: 2000 });
  const card = page.locator(".study-result[data-result=incorrect]");
  await card.evaluate(element => element.getAnimations()[0].pause());
  await expect(card).toContainText("오답이에요");
  await expect(card).toContainText("초대장이 4장");
  await page.waitForTimeout(3100);
  await expect(page.locator("#practice-prompt")).toContainText("모두 몇 장");
  await expect(page.locator("#practice-next")).toHaveCount(0);
  await card.evaluate(element => element.getAnimations()[0].finish());
  await expect(page.locator("#practice-prompt")).toContainText("5장 중 1장", { timeout: 1200 });
  expect(await score(page)).toBe(0);
});

test("a double tap in reduced motion grades only once and advances after a stationary card", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("lesson.html?concept=letter-open&item=letter-open-1");
  const answer = page.getByRole("button", { name: "나무", exact: true });
  await expect(answer).toBeEnabled();
  await answer.evaluate(button => { button.click(); button.click(); });
  await expect(page.locator("#lesson-feedback")).toContainText("10 XP", { timeout: 2000 });
  await expect(page.locator("#lesson-next")).toHaveCount(0);
  const transforms = await page.locator(".study-result").evaluate(card =>
    card.getAnimations({ subtree: true }).flatMap(animation => animation.effect.getKeyframes().map(frame => frame.transform)));
  expect(transforms.length).toBeGreaterThan(0);
  expect(transforms.every(value => !value)).toBe(true);
  const second = page.getByRole("button", { name: "모자", exact: true });
  await expect(second).toBeEnabled();
  await expect(page.locator(".study-result")).toHaveCount(0);
  expect(await page.evaluate(() => currentAttempt().id)).toBe("letter-open-2");
  expect(await score(page)).toBe(10);
});

test("a pending selection saved by the previous build is graded once when study resumes", async ({ page }) => {
  await page.goto("index.html");
  await expect(page.locator("#study-home")).toBeVisible();
  await page.evaluate(async () => {
    const db = await openPracticeStore();
    await changePracticeState(db, "state", () => ({
      revision: 1, earned: [],
      attempt: { id: "prior", item: "learn-count", pendingAnswer: 4, moved: false, answers: [], order: [3, 5, 4] },
    }));
    db.close();
  });
  await page.goto("practice.html?mode=practice");
  await expect(page.locator("#selection")).toContainText("정답이에요", { timeout: 2000 });
  await page.reload();
  await expect(page.locator("#practice-prompt")).toContainText("5장 중 1장");
  expect(await score(page)).toBe(10);
});

test("an unused vocabulary variant unlocks correction without rewriting earlier evidence", async ({ page }) => {
  await seedVocabulary(page, false);
  await page.goto("lesson.html?concept=letter-correction");
  await expect(page.locator("#lesson-note")).toContainText("받침 있는 낱말");
  await expect(page.locator("#lesson-review-date")).toHaveText("다음 복습은 12월 13일에 할 수 있어요.");
  await page.getByRole("link", { name: "받침 있는 낱말 · 아직 안 푼 문제 풀기" }).click();
  await expect(page.locator("#lesson-prompt")).toContainText("우체국 책상");
  await expect(page.locator("#lesson-repeat-note")).toBeHidden();
  await page.getByRole("button", { name: "연필", exact: true }).click();
  await expect(page.locator("#lesson-feedback")).toContainText("정답이에요");
  expect(await score(page)).toBe(10);
  const firstResults = await page.evaluate(async () => {
    const database = await openPracticeStore();
    const records = await readPracticeRecords(database, [studyProgressKey]);
    database.close();
    return Object.values(records.get(studyProgressKey).concepts["letter-final"].first).map(item => item.correct);
  });
  expect(firstResults).toEqual([false, false, false, true, true, true, true]);
  await page.goto("lesson.html?concept=letter-correction");
  await expect(page.getByRole("button", { name: /번째 글자/ }).first()).toBeEnabled();
});

test("the locked lesson links to a scheduled review when no unseen questions remain", async ({ page }) => {
  await seedVocabulary(page, true);
  await page.goto("lesson.html?concept=letter-correction");
  await expect(page.getByRole("link", { name: "받침 있는 낱말 · 다시 연습하기" })).toBeVisible();
  await expect(page.locator("#lesson-review-date")).toHaveText("오늘 이 범위를 복습할 수 있어요.");
  await page.getByRole("link", { name: "오늘 복습하기" }).click();
  await expect(page.getByRole("heading", { name: "받침 있는 낱말 다시 만나기" })).toBeVisible();
  await expect(page.getByRole("button", { name: "오늘 복습 건너뛰기" })).toBeEnabled();
});

test("visible tabs share a single 30-minute and single-subject allowance", async ({ page, context }) => {
  await context.addInitScript(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  });
  await page.goto("practice.html?mode=practice");
  await expect(page.getByRole("button", { name: "4", exact: true })).toBeEnabled();
  const second = await context.newPage();
  await second.goto("festival-timing.html");
  await expect(second.locator("#timing-note")).toContainText("다른 탭에서 학습 중");
  await second.goto("lesson.html?concept=letter-open");
  await expect(second.locator("#lesson-note")).toContainText("오늘은 수학");

  await page.evaluate(async () => {
    const database = await openPracticeStore();
    await changePracticeState(database, studyClockKey, current => ({ ...current, used: festivalDailyLimit, active: null }));
    database.close();
  });
  await expect(page.locator("#festival-time-message")).toContainText("오늘 학습은 여기까지");
  await expect(page.locator(".book")).toHaveAttribute("inert", "");
  expect(await score(page)).toBe(0);
});

test("a finished lesson opens unanswered from its solved list while an untried question stays distinct", async ({ page }) => {
  await page.goto("lesson.html?concept=letter-open&item=letter-open-1");
  const choices = page.locator("#lesson-choices button");
  const note = page.locator("#lesson-repeat-note");
  const prompt = page.locator("#lesson-prompt");
  const answer = page.getByRole("button", { name: "나무", exact: true });
  await expect(answer).toBeEnabled();
  const originalPrompt = await prompt.innerText();
  await expect(note).toBeHidden();
  await answer.click();
  await expect(page.locator("#lesson-feedback")).toContainText("10 XP");
  await expect(page.getByRole("button", { name: "모자", exact: true })).toBeEnabled();
  await expect(note).toBeHidden();

  await page.locator("#lesson-solved summary").click();
  await page.locator("#lesson-solved ul a").first().click();
  await expect(note).toBeVisible();
  await expect(prompt).toHaveText(originalPrompt);
  await expect(choices.first()).toBeEnabled();
  await expect(page.locator('#lesson-choices [aria-pressed="true"]')).toHaveCount(0);
  await expect(page.locator("#lesson-feedback")).toBeEmpty();
  await answer.click();
  await expect(page.locator("#lesson-feedback")).toContainText("정답이에요");
  expect(await score(page)).toBe(10);
});

test("a saved post office answer can be opened from the solved list and leaves the next question intact", async ({ page }) => {
  await page.goto("practice.html?mode=practice");
  const answer = page.getByRole("button", { name: "4", exact: true });
  await answer.click();
  await expect(page.locator("#selection")).toContainText("정답이에요");
  await expect(page.locator("#practice-prompt")).toContainText("5장 중 1장");
  await page.locator("#practice-solved summary").click();
  await page.getByRole("link", { name: "4장 세기", exact: true }).click();
  await expect(page.locator("#practice-repeat-note")).toBeVisible();
  await expect(answer).toBeEnabled();
  await expect(page.locator("#selection")).toBeEmpty();
  await expect(page.locator('.numerals [aria-pressed="true"]')).toHaveCount(0);
  await answer.click();
  await expect(page.locator("#selection")).toContainText("정답이에요");
  await expect(page.locator("#practice-prompt")).toContainText("5장 중 1장");
  await expect(page.locator("#practice-repeat-note")).toBeHidden();
  expect(await score(page)).toBe(10);
});

test("a finished story keeps its ending and can be deliberately replayed with its original career", async ({ page }) => {
  await page.goto("index.html");
  await expect(page.locator("#study-home")).toBeVisible();
  await page.evaluate(async () => {
    const db = await openPracticeStore();
    await changePracticeState(db, "festival", () => ({
      revision: 5, chapter: { role: "teacher", number: 2, ended: true },
      attempt: { id: "old", item: "teacher-followup", moved: true, answers: [5], graded: true },
      earned: ["teacher-followup"],
    }));
    db.close();
  });
  await page.goto("practice.html?mode=festival");
  await expect(page.locator("#festival-title")).toContainText("2장");
  await expect(page.locator("#festival-lights")).toBeVisible();
  await expect(page.locator(".book")).toBeHidden();
  await page.locator("#practice-solved summary").click();
  await page.locator("#practice-solved ul a").first().click();
  await expect(page.locator("#practice-repeat-note")).toBeVisible();
  await page.getByRole("button", { name: "길에 종이등 달기" }).click();
  await expect(page.locator("#practice-prompt")).toContainText("종이등 7개 중 2개");
  await expect(page.getByRole("button", { name: "5", exact: true })).toBeEnabled();
  await expect(page.locator("#selection")).toBeEmpty();
});

test("a completed route starts fresh when reopened and replaying it awards no additional XP", async ({ page }) => {
  await page.goto("paper-route.html");
  const finish = page.locator("#route-finish");
  const repeat = page.locator("[data-study-repeat]");
  for (let run = 0; run < 2; run++) {
    await expect(page.locator("#route-location")).toContainText("3줄 1칸");
    await expect(finish).toBeHidden();
    if (run === 0) await expect(repeat).toBeHidden();
    else await expect(repeat).toBeVisible();
    for (const [step, turn] of [0, -1, 1, -1].entries()) {
      await page.locator(`#route-actions [data-turn="${turn}"]`).click();
      await expect.poll(() => page.evaluate(() => state.step)).toBe(step + 1);
    }
    await expect(finish).toBeVisible();
    expect(await score(page)).toBe(10);
    if (run === 0) {
      await expect(page.locator("#route-feedback")).toContainText("10 XP");
      await page.reload();
    } else {
      await expect(page.locator("#route-feedback")).toHaveText("안내판에 도착했어요!");
    }
  }
});

test("festival decorating moves to the next step after each result animation", async ({ page }) => {
  await page.goto("index.html");
  await expect(page.locator("#study-home")).toBeVisible();
  await page.evaluate(async () => {
    const database = await openPracticeStore();
    await changePracticeState(database, studyProgressKey, () => ({
      concepts: { "count-small": { practiced: true } },
    }));
    database.close();
  });

  await page.goto("decorate.html?mode=house&from=festival");
  const next = page.getByRole("link", { name: "다음 문제", exact: true });
  const check = page.getByRole("button", { name: "확인하기", exact: true });
  const places = page.locator("#decor-slots button");
  const pieces = page.locator("#decor-pieces button");
  const count = page.locator("#decor-count");

  await check.click();
  await expect(page.locator("#decor-feedback")).toContainText("빈자리");
  await expect(next).toBeHidden();

  for (const [mode, title, slots] of [
    ["house", "축제 안내소 꾸미기", 4],
    ["clothes", "공연 옷입히기", 3],
    ["makeup", "종이 인형 무대 화장", 2],
  ]) {
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`mode=${mode}&from=festival`));
    await expect(count).toContainText(`0 / ${slots}`);
    for (let i = 0; i < slots; i++) {
      await pieces.nth(i).click();
      await places.nth(i).click();
      await expect(count).toContainText(`${i + 1} / ${slots}`);
    }
    await check.click();
    await expect(page.locator("#decor-feedback")).toContainText("모두 알맞게 놓았어요!");
    await expect(next).toHaveCount(0);
    await expect(page.locator(".study-result[data-result=correct]")).toBeVisible();
    if (mode === "makeup") {
      await expect(page.locator("#decor-finish")).toHaveAttribute("href", /practice\.html\?mode=festival$/);
      await expect(page.locator("#decor-finish")).toBeFocused();
    }
  }
  expect(await score(page)).toBe(30);
});

test("a sentence picture that is below the screen folds when scrolled into view", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 675 });
  await page.addInitScript(() => {
    window.sentenceFolds = new Set();
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.matches("#lesson-choices .paper-choice-art")) {
        window.sentenceFolds.add(this.closest("button").dataset.choice);
      }
      return animate.apply(this, args);
    };
  });
  await page.goto("index.html");
  await expect(page.locator("#study-home")).toBeVisible();
  await page.evaluate(async () => {
    const database = await openPracticeStore();
    const day = studyDay(Date.now());
    const first = Object.fromEntries(Array.from({ length: 5 }, (_, index) => [
      `prior-${index}`, { at: Date.now() - index, correct: true, group: String(index % 2) },
    ]));
    await changePracticeState(database, studyProgressKey, () => ({
      concepts: { "letter-final": { introducedDay: day - 1, practiced: true, first } },
    }));
    database.close();
  });
  await page.goto("lesson.html?concept=sentence&item=sentence-4");
  const cards = page.locator("#lesson-choices .paper-choice-art");
  await expect(cards).toHaveCount(3);
  const last = cards.last();
  await expect(last).not.toBeInViewport({ ratio: .35 });
  const choice = await last.evaluate(piece => piece.closest("button").dataset.choice);
  await expect.poll(() => page.evaluate(() => window.sentenceFolds.size)).toBeGreaterThan(0);
  expect(await page.evaluate(id => window.sentenceFolds.has(id), choice)).toBe(false);
  await last.scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(id => window.sentenceFolds.has(id), choice)).toBe(true);
});

test("refreshing during the grading message opens a different lesson question", async ({ page }) => {
  await page.goto("lesson.html?concept=letter-open&item=letter-open-1");
  await page.getByRole("button", { name: "나무", exact: true }).click();
  await expect(page.locator("#lesson-feedback")).toContainText("정답이에요");
  await expect(page).not.toHaveURL(/item=letter-open-1/);
  await page.reload();
  await expect(page.getByRole("button", { name: "모자", exact: true })).toBeEnabled();
  expect(await page.evaluate(() => currentAttempt().id)).toBe("letter-open-2");
  expect(await score(page)).toBe(10);
});

test("the only question in a lesson advances to another available math lesson", async ({ page }) => {
  await page.goto("index.html");
  await expect(page.locator("#study-home")).toBeVisible();
  await page.evaluate(async () => {
    const database = await openPracticeStore();
    await changePracticeState(database, studyProgressKey, () => ({
      concepts: { "count-small": { practiced: true } },
    }));
    database.close();
  });
  await page.goto("lesson.html?concept=zero");
  await page.getByRole("button", { name: "0", exact: true }).click();
  await expect(page.locator("#lesson-feedback")).toContainText("정답이에요");
  await expect(page).toHaveURL(/lesson\.html\?concept=(?!zero)[a-z-]+/);
  await expect(page.locator("#lesson-choices button").first()).toBeEnabled();
  expect(await page.evaluate(() => currentAttempt().id)).not.toBe("zero-1");
  expect(await score(page)).toBe(10);
});

test("refreshing a graded invitation count continues to subtraction", async ({ page }) => {
  await page.goto("practice.html?mode=practice");
  await page.getByRole("button", { name: "4", exact: true }).click();
  await expect(page.locator("#selection")).toContainText("정답이에요");
  await page.reload();
  await expect(page.locator("#practice-prompt")).toContainText("5장 중 1장");
  await expect(page.locator("#practice-repeat-note")).toBeHidden();
  await expect(page.getByRole("button", { name: "4", exact: true })).toBeEnabled();
  expect(await score(page)).toBe(10);
});

test("a connected child starts one new round when the solved result finishes", async ({ page }) => {
  await page.route("**/connected-client.js*", route => route.fulfill({
    contentType: "application/javascript",
    body: `
      export const studyBackendReady = async () => true, linkQuery = "", displayError = error => error.message;
      export async function connectStudy() {
        window.starts = 0;
        const base = { remainingMs: 600000, subject: "math" };
        const first = { instance: "q1", version: 1, options: [6, 7, 8], moved: 2, solved: false };
        return {
          ready: async () => {}, auth: { currentUser: {} },
          async call(name, payload) {
            if (name === "startStudy") {
              window.starts++;
              const question = window.starts === 1 ? first : { ...first, instance: "q2", moved: null };
              return { ...base, question, sessionId: "session" + window.starts };
            }
            if (name === "submitAnswer") {
              const correct = payload.value === 7;
              return { ...base, correct, question: { ...first, version: 2, solved: correct } };
            }
            return base;
          },
        };
      }
    `,
  }));
  await page.goto("connected/index.html");
  await page.getByRole("button", { name: "보기 7" }).click();
  await expect(page.locator("#next")).toHaveCount(0);
  await expect(page.locator(".study-result[data-result=correct]")).toBeVisible();
  expect(await page.evaluate(() => window.starts)).toBe(1);
  await expect(page.getByRole("button", { name: "숫자 카드 1" })).toBeEnabled();
  expect(await page.evaluate(() => window.starts)).toBe(2);
});
