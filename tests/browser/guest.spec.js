import { test, expect } from "@playwright/test";

async function home(page) {
  await page.goto("index.html");
  await expect(page.locator("#study-home")).toBeVisible();
}

test("all count and subtraction pictures let children explore each object without its answer", async ({ page }) => {
  await page.goto("lesson.html?concept=count-small");
  await expect(page.locator("#lesson-choices button").first()).toBeEnabled();
  const audit = await page.evaluate(() => {
    const checked = [], failed = [];
    for (const item of catalog.questions.filter(q => q.status === "published" &&
        ["count", "subtract"].includes(q.operation))) {
      renderIllustration(item);
      const tray = document.querySelector("#lesson-illustration .paper-group");
      const pieces = [...tray.querySelectorAll('[role="img"]')];
      const expected = item.amount - (item.moved ?? 0);
      if (tray.role !== "group" || /[0-9]/.test(tray.ariaLabel) || pieces.length !== expected ||
          pieces.some(piece => piece.ariaLabel !== item.object || piece.closest('[aria-hidden="true"]'))) {
        failed.push(item.id);
      }
      checked.push(item.id);
    }
    return { checked, failed };
  });
  expect(audit.failed).toEqual([]);
  expect(audit.checked).toHaveLength(24);
});

test("finishing with misses offers practice and preserves the first answer and XP", async ({ page }) => {
  await home(page);
  await page.evaluate(async () => {
    const db = await openPracticeStore();
    const first = Object.fromEntries([1, 2].map(i => ["count-small-" + i, { correct: false, at: i, group: "post" }]));
    await changePracticeState(db, studyProgressKey, () => ({
      concepts: { "count-small": { first, introducedDay: studyDay(Date.now()), practiced: false } },
    }));
    await changePracticeState(db, "lesson-count-small", () => ({ history: Object.keys(first) }));
    db.close();
  });
  await page.goto("lesson.html?concept=count-small");
  const choices = page.locator("#lesson-choices button");
  await expect(choices.first()).toBeEnabled();
  const correct = await page.evaluate(() => questionFor(currentAttempt()).answer);
  await page.locator('#lesson-choices button:not([data-choice="' + correct + '"])').first().click();
  await expect(page.locator("#lesson-round")).toBeVisible({ timeout: 12000 });
  await expect(page.locator("#round-next")).toBeHidden();
  await page.locator("#round-practice").click();
  await expect(page.locator("#lesson-repeat-note")).toBeVisible();
  const retry = await page.evaluate(() => questionFor(currentAttempt()).answer);
  await page.locator('#lesson-choices [data-choice="' + retry + '"]').click();
  await expect(page.locator("#round-next")).toHaveAttribute("href", /concept=quantity/, { timeout: 12000 });
  const result = await page.evaluate(async () => {
    const db = await openPracticeStore();
    const progress = (await readPracticeRecords(db, [studyProgressKey])).get(studyProgressKey);
    db.close();
    return { concept: progress.concepts["count-small"], awards: Object.keys(progress.awards) };
  });
  expect(result.awards).toEqual([]);
  expect(Object.values(result.concept.first).map(answer => answer.correct)).toEqual([false, false, false]);
  expect(result.concept.practiced).toBe(true);
  expect(result.concept.dueDay).toBe(result.concept.introducedDay + 1);
});

test("Korean correction lets a child retry without losing the chosen letter or inflating mastery", async ({ page }) => {
  await home(page);
  await page.evaluate(async () => {
    const db = await openPracticeStore();
    await changePracticeState(db, studyProgressKey, () => ({ concepts: { "letter-final": { unlocked: true } } }));
    db.close();
  });
  await page.goto("lesson.html?concept=letter-correction&item=letter-correction-flag");
  await page.getByRole("button", { name: /2번째 글자/ }).click();
  await expect(page.locator("#lesson-feedback")).toContainText("다시 읽고", { timeout: 2000 });
  await page.getByRole("button", { name: /1번째 글자/ }).click();
  await expect(page.locator("#lesson-next")).toHaveCount(0);
  await expect(page.locator(".study-result[data-result=correct]")).toBeVisible();
  const right = page.getByRole("button", { name: "깃", exact: true });
  await expect(right).toBeEnabled();
  const order = await page.locator("#lesson-choices button").allTextContents();
  await page.reload();
  await expect(right).toBeEnabled();
  expect(await page.locator("#lesson-choices button").allTextContents()).toEqual(order);
  await right.click();
  await expect(page.locator("#lesson-feedback")).toContainText("정답이에요");
  const first = await page.evaluate(async () => {
    const db = await openPracticeStore();
    const saved = (await readPracticeRecords(db, [studyProgressKey])).get(studyProgressKey);
    db.close();
    return saved.concepts["letter-correction"];
  });
  expect(first.first["letter-correction-flag"].correct).toBe(false);
  expect(first.practiced).toBe(true);
});

test("the post office cannot open the ball early or skip the first career story", async ({ page }) => {
  await home(page);
  await page.evaluate(async () => {
    const db = await openPracticeStore();
    await changePracticeState(db, studyProgressKey, () => ({
      career: "doctor", concepts: {
        "count-small": { practiced: true }, quantity: { practiced: true, unlocked: true },
        "subtract-small": { practiced: true },
      },
    }));
    db.close();
  });
  await page.goto("practice.html?mode=ball");
  await expect(page.locator("#festival-time-message")).toContainText("9까지의 수");
  await page.evaluate(async () => {
    const db = await openPracticeStore();
    await changePracticeState(db, studyProgressKey, progress => ({
      ...progress, concepts: { ...progress.concepts, "count-nine": { practiced: true, unlocked: true } },
    }));
    db.close();
  });
  await page.goto("index.html?subject=math");
  await expect(page.locator("#study-next")).toHaveAttribute("href", /mode=festival&role=doctor/);
});

test("the retired doctor preview does not start the daily clock", async ({ page }) => {
  await page.goto("practice.html?mode=doctor-review");
  await expect(page.locator("#study-home")).toBeVisible();
  expect(await page.evaluate(async () =>
    (await readPracticeRecords(database, [studyClockKey])).get(studyClockKey) ?? null)).toBeNull();
});

test("opening the cover never extends guest retention, and expired progress is cleared before display", async ({ page }) => {
  await home(page);
  await page.evaluate(async () => {
    localStorage.setItem("unrelated", "keep");
    await changePracticeState(database, studyProgressKey, () => ({ career: "teacher", awards: { example: {} } }));
    await changePracticeState(database, "lesson-example", () => ({ attempt: "old answer" }));
  });
  await page.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 6 * 86400000;
  });
  // Read the internal expiry marker independently of the public progress API.
  const marker = await page.evaluate(async () => {
    await readPracticeRecords(database, [studyProgressKey]);
    return new Promise(resolve => {
      const get = database.transaction("practice").objectStore("practice").get(guestKey);
      get.onsuccess = () => resolve(get.result);
    });
  });
  expect(marker.lastStudyAt).toBeLessThan(await page.evaluate(() => Date.now() - 5 * 86400000));
  await page.evaluate(async () => {
    await new Promise(resolve => {
      const tx = database.transaction("practice", "readwrite");
      tx.objectStore("practice").put({ id: "legacy", lastStudyAt: Date.now() - 14 * 86400000 }, guestKey);
      tx.oncomplete = resolve;
    });
  });
  await home(page);
  expect(await page.evaluate(async () => {
    const data = await readPracticeRecords(database, [studyProgressKey, "lesson-example"]);
    return [data.get(studyProgressKey)?.career ?? null, data.get("lesson-example") ?? null, localStorage.getItem("unrelated")];
  })).toEqual([null, null, "keep"]);
});

test("grade quiz keeps the explanation with its question and clears expired local attempts", async ({ page }) => {
  await page.goto("../");
  const prompt = page.locator(".quiz h2");
  const question = await prompt.innerText();
  await page.locator("[data-answer]").first().click();
  await expect(page.locator(".feedback")).toContainText("정답은");
  await expect(prompt).toHaveText(question);
  await expect(page.locator("[data-answer]:enabled")).toHaveCount(0);
  await expect(page.locator("#next")).toHaveCount(0);
  await expect(page.locator(".study-result")).toBeVisible();
  await expect(page.locator("[data-answer]").first()).toBeEnabled();
  await expect(page.locator(".feedback")).toBeEmpty();
  await page.evaluate(() => {
    const key = "study-game-state-v1";
    const saved = JSON.parse(localStorage.getItem(key));
    saved.attempts[0].at = new Date(Date.now() - 7 * 86400000).toISOString();
    saved.stars = 100;
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.reload();
  await expect(page.locator(".stars")).toContainText("0개");
  expect(await page.evaluate(() => localStorage.getItem("study-game-state-v1"))).toBeNull();
});

test("switching grades during a result cancels the old transition", async ({ page }) => {
  await page.goto("../");
  await page.locator("[data-answer]").first().click();
  const card = page.locator(".study-result");
  await card.evaluate(element => element.getAnimations()[0].pause());
  await page.locator("#grade").selectOption("2");
  await expect(card).toHaveCount(0);
  await expect(page.locator(".subject")).toContainText("2학년");
  const question = await page.locator(".quiz h2").elementHandle();
  await page.waitForTimeout(2400);
  expect(await question.evaluate(element => element.isConnected)).toBe(true);
  await expect(page.locator("[data-answer]").first()).toBeEnabled();
});

test("picture math pauses the result while the progress dialog is open", async ({ page }) => {
  await page.goto("../visual-subtraction/");
  const value = await page.locator("#tray .fruit:not(.core)").count();
  await page.locator("#answers button").filter({ hasText: new RegExp("^" + value + "$") }).click();
  const card = page.locator(".study-result");
  await expect(card).toBeVisible();
  await page.locator("#openStats").click();
  await expect(card).toBeHidden();
  await expect(page.locator("#statsDialog")).toBeVisible();
  await page.waitForTimeout(2400);
  await expect(page.locator("#questionNum")).toHaveText("1");
  await page.locator("#closeStats").click();
  await expect(page.locator("#questionNum")).toHaveText("2");
  await expect(card).toHaveCount(0);
  await expect(page.locator("#answers button").first()).toBeFocused();
});

test("picture math treats retries as assisted and offers a smaller picture on two errors", async ({ page }) => {
  await page.goto("../visual-subtraction/");
  const answer = page.locator("#answers button");
  const correct = async () => String(await page.locator("#tray .fruit:not(.core)").count());
  const pick = value => answer.filter({ hasText: new RegExp("^" + value + "$") });
  await expect(answer).toHaveCount(3);
  await expect(page.locator("#scene")).not.toHaveAttribute("aria-label", /[0-9]/);
  const value = await correct();
  const order = await answer.allTextContents();
  const wrong = order.filter(v => v !== value);
  await pick(wrong[0]).click();
  await page.reload();
  await expect(pick(wrong[0])).toBeDisabled();
  expect(await answer.allTextContents()).toEqual(order);
  await pick(wrong[1]).click();
  await expect(page.locator("#feedback")).toContainText("더 쉬운 그림");
  await pick(await correct()).click();
  await expect(page.locator("#nextBtn")).toHaveCount(0);
  for (let i = 1; i < 5; i++) {
    await expect(page.locator("#questionNum")).toHaveText(String(i + 1));
    const right = await correct();
    await pick((await answer.allTextContents()).find(v => v !== right)).click();
    await pick(right).click();
  }
  await expect(page.locator("#reflection")).toBeVisible();
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem("studyGame.progress.v1")));
  expect(stats.lastSession).toMatchObject({ independent: 0, assisted: 5, retries: 6 });
  expect(stats.subtraction.level).toBe(1);
  expect(stats.daily.stars).toBe(5);
});

test("two independent reviews after an exhausted lesson reopen progression across days", async ({ page }) => {
  await page.addInitScript(() => {
    const now = Date.now;
    Date.now = () => now() + Number(sessionStorage.getItem("elapsed") || 0) * 86400000;
  });
  await home(page);
  await page.evaluate(async () => {
    const first = Object.fromEntries(Array.from({ length: 8 }, (_, i) =>
      ["letter-open-" + (i + 1), { correct: false, at: Date.now() + i, group: "post" }]));
    await changePracticeState(database, studyProgressKey, () => ({
      concepts: { "letter-open": { first, introducedDay: studyDay(Date.now()), lastGroup: "school" } },
    }));
    await changePracticeState(database, "lesson-letter-open", () => ({ history: Object.keys(first) }));
  });
  const groups = [];
  for (const day of [1, 4]) {
    await page.evaluate(value => sessionStorage.setItem("elapsed", String(value)), day);
    await page.goto("index.html?subject=korean");
    await page.locator("#study-review").click();
    await expect(page.locator("#lesson-choices button").first()).toBeEnabled();
    const question = await page.evaluate(() => questionFor(currentAttempt()));
    groups.push(question.group);
    const answer = page.locator('#lesson-choices [data-choice="' + question.answer + '"]');
    await answer.evaluate(button => { button.click(); button.click(); });
    await expect(page.locator("#study-home")).toBeVisible({ timeout: 12000 });
    await expect(page.locator("#study-review")).toBeHidden();
  }
  expect(groups[0]).not.toEqual(groups[1]);
  const progress = await page.evaluate(async () => (await readPracticeRecords(database, [studyProgressKey])).get(studyProgressKey));
  const lesson = progress.concepts["letter-open"];
  expect(lesson.unlocked).toBe(true);
  expect(lesson.recalls).toHaveLength(2);
  expect(lesson.dueDay - lesson.recalls[1].day).toBe(6);
  expect(Object.keys(progress.awards)).toHaveLength(0);
  await page.goto("lesson.html?concept=letter-final");
  await expect(page.locator("#lesson-choices button").first()).toBeEnabled();
});

test("an open guest tab expires without a reload by the player and stale tabs cannot restore it", async ({ page, context }) => {
  await home(page);
  await page.evaluate(async () => {
    await changePracticeState(database, studyProgressKey, () => ({ career: "teacher" }));
  });
  const other = await context.newPage();
  await home(other);
  // Advance both windows without running thousands of interim clock callbacks.
  for (const tab of [page, other]) await tab.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 7 * 86400000;
  });
  await Promise.all([other.waitForEvent("load"), other.evaluate(() => window.dispatchEvent(new Event("pageshow")))]);
  await expect(other.locator('[data-career="friend"]')).toHaveAttribute("aria-pressed", "true");
  await Promise.all([page.waitForEvent("load"), page.evaluate(async () => {
    try { await changePracticeState(database, studyProgressKey, () => ({ career: "doctor" })); } catch { /* stale */ }
  })]);
  await expect(page.locator('[data-career="friend"]')).toHaveAttribute("aria-pressed", "true");
});

test("legacy expired picture totals are discarded while a fresh independent game is untouched", async ({ page }) => {
  await home(page);
  await page.evaluate(() => {
    localStorage.setItem("study-game-state-v1", "other game");
    localStorage.setItem("studyGame.progress.v1", JSON.stringify({
      career: "교사", lastSession: { at: new Date(Date.now() - 8 * 86400000).toISOString() },
      subtraction: { history: [], level: 3 },
    }));
  });
  await page.goto("../visual-subtraction/");
  await expect(page.locator("#levelLabel")).toHaveText("기초 탐험");
  await expect(page.locator(".career.active")).toContainText("의사");
  expect(await page.evaluate(() => localStorage.getItem("study-game-state-v1"))).toBe("other game");
});
