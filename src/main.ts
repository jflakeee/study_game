import "./style.css";
import {
  questionsFor,
  recordAttempt,
  type Grade,
  type Question,
} from "./learning.ts";
import { stateStore, STORAGE_KEY } from "./storage.ts";
import { loadCatalog, type Card } from "./course/catalog.ts";
import { mountCourse, type Advance } from "./course/view.ts";
import { isDue } from "./review.ts";
const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("Missing app root");
declare function guestStorage(
  key: string,
): Pick<Storage, "getItem" | "setItem">;
declare function createQuestionAdvance(): Advance;
const automaticAdvance = createQuestionAdvance();
window.addEventListener("pagehide", () => automaticAdvance.setActive(false));
window.addEventListener("pageshow", () => automaticAdvance.setActive(true));
const store = stateStore(guestStorage(STORAGE_KEY));
let courseCards: Card[] = [];
let busy = false;
let answered = false;
let state = store.read();
let selected: Question | null = null;
let usedHint = false;
let feedback = "";
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ]!,
  );
function chooseQuestion() {
  const all = questionsFor(state.grade);
  const previousId =
    selected?.id ?? state.attempts[state.attempts.length - 1]?.questionId;
  const candidates =
    all.length > 1 ? all.filter((q) => q.id !== previousId) : all;
  const due = candidates.filter((q) =>
    isDue(state.reviews[q.skillId], new Date()),
  );
  const pool = due.length ? due : candidates;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  selected = null;
  if (picked) {
    const choices = [...picked.choices];
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    selected = { ...picked, choices };
  }
  usedHint = false;
  answered = false;
}
function paperPiece(kind: string) {
  return `<span class="paper-object" data-piece="${kind}" aria-hidden="true"></span>`;
}
function render() {
  if (!root) return;
  if (!selected) chooseQuestion();
  const q = selected;
  root.innerHTML = `<div class="shell"><header><h1>지식 탐험대 · 학년별 퀴즈</h1><p>문제를 풀고 마을을 키워요!</p></header><section class="toolbar"><label for="grade">학년 선택</label><select id="grade">${[1, 2, 3].map((n) => `<option value="${n}" ${state.grade === n ? "selected" : ""}>${n}학년</option>`).join("")}</select><span class="stars" aria-live="polite">${paperPiece("star")} ${state.stars}개</span><button id="course" class="course-entry" hidden>교육과정 연습 <span aria-hidden="true">→</span></button></section><section class="village" aria-label="마을 성장"><div class="land">${paperPiece("house-lit")}${paperPiece("tree").repeat(Math.min(8, Math.floor(state.stars / 2)))}${state.stars >= 4 ? paperPiece("gate-fold") : ""}</div><small>정답을 맞힐 때마다 별을 모아요. 별 2개마다 나무가 자라요.</small></section>${q ? `<section class="quiz"><div class="subject">${q.subject === "math" ? paperPiece("lantern") + " 수학" : paperPiece("book") + " 국어"} · ${state.grade}학년</div><h2 tabindex="-1">${escape(q.prompt)}</h2><div class="choices">${q.choices.map((c, i) => `<button class="choice" data-answer="${i}" ${answered ? "disabled" : ""}>${escape(c)}</button>`).join("")}</div><button class="hint" id="hint" ${answered ? "disabled" : ""}>💡 힌트 보기</button><p id="hint-text">${usedHint ? escape(q.hint) : ""}</p><p class="feedback" role="status">${escape(feedback)}</p></section>` : ""}<footer>이 기기의 퀴즈 기록은 마지막 풀이 후 7일이 지나면 지워져요. 창을 닫아 두면 다음에 열 때 지워져요.</footer></div>`;
  const enter = root.querySelector<HTMLButtonElement>("#course")!;
  enter.hidden = !courseCards.length;
  enter.addEventListener("click", () => {
    if (busy || !courseCards.length) return;
    automaticAdvance.cancel();
    const landing = document.querySelector<HTMLElement>(".landing");
    if (landing) landing.hidden = true;
    mountCourse({
      root,
      store,
      cards: courseCards,
      advance: automaticAdvance,
      grade: state.grade,
      back(grade) {
        if (landing) landing.hidden = false;
        state = { ...store.read(), grade };
        feedback = "";
        chooseQuestion();
        render();
        root.querySelector<HTMLElement>("#course")?.focus();
      },
    });
  });
  root
    .querySelector<HTMLSelectElement>("#grade")
    ?.addEventListener("change", async (e) => {
      if (busy) return;
      const grade = Number((e.target as HTMLSelectElement).value) as Grade;
      automaticAdvance.cancel();
      busy = true;
      root
        .querySelectorAll<HTMLButtonElement | HTMLSelectElement>(
          "button,select",
        )
        .forEach((el) => (el.disabled = true));
      feedback = "";
      try {
        state = await store.update((s) => ({ ...s, grade }));
      } catch {
        state = { ...state, grade };
        feedback = "학년을 저장할 수 없어요. 브라우저 설정을 확인해 주세요.";
      }
      busy = false;
      chooseQuestion();
      render();
    });
  root.querySelector("#hint")?.addEventListener("click", () => {
    if (busy || answered) return;
    usedHint = true;
    render();
  });
  root.querySelectorAll<HTMLButtonElement>("[data-answer]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!selected || answered || busy || !b.isConnected) return;
      const question = selected;
      answered = true;
      busy = true;
      root
        .querySelectorAll<HTMLButtonElement | HTMLSelectElement>(
          "button,select",
        )
        .forEach((el) => (el.disabled = true));
      const answer = question.choices[Number(b.dataset.answer)];
      const correct = answer === question.answer;
      const explanation =
        "정답은 ‘" + question.answer + "’입니다. " + question.explanation;
      const at = new Date();
      let saved = true;
      try {
        state = await store.update((s) =>
          recordAttempt(
            { ...s, grade: question.grade },
            question,
            answer,
            usedHint,
            at,
          ),
        );
      } catch {
        // Keep the regular quiz playable without showing a reward that was never saved.
        saved = false;
      }
      busy = false;
      const title = correct
        ? saved
          ? "정답이에요! 별 1개"
          : "정답이에요!"
        : "오답이에요";
      const detail =
        explanation + (saved ? "" : " (기록을 저장하지 못했어요.)");
      feedback = title + " " + detail;
      render();
      automaticAdvance.play(
        root.querySelector<HTMLElement>(".feedback")!,
        correct ? "correct" : "incorrect",
        title,
        detail,
        () => {
          feedback = "";
          chooseQuestion();
          render();
          root
            .querySelector<HTMLElement>(".quiz h2")
            ?.focus({ preventScroll: true });
        },
      );
    }),
  );
}
render();
void loadCatalog(import.meta.env.BASE_URL).then((cards) => {
  courseCards = cards;
  const entry = root.querySelector<HTMLButtonElement>("#course");
  if (entry) entry.hidden = !cards.length;
});
