import "./style.css";
import { questionsFor, recordAttempt, type Grade, type Question } from "./learning.ts";
import { loadState, saveState, STORAGE_KEY } from "./storage.ts";
import { isDue } from "./review.ts";
const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("Missing app root");
declare function guestStorage(key: string): Pick<Storage, "getItem" | "setItem">;
declare function createQuestionAdvance(): {
  play(source: HTMLElement, kind: string, title: string, detail: string, advance: () => void): void;
  cancel(): void;
};
const automaticAdvance = createQuestionAdvance();
const storage = guestStorage(STORAGE_KEY);
let answered = false;
let state = loadState(storage);
let selected: Question | null = null;
let usedHint = false;
let feedback = "";
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!,
  );
function chooseQuestion() {
  const all = questionsFor(state.grade);
  const previousId = selected?.id ?? state.attempts[state.attempts.length - 1]?.questionId;
  const candidates = all.length > 1 ? all.filter((q) => q.id !== previousId) : all;
  const due = candidates.filter((q) => isDue(state.reviews[q.skillId], new Date()));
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
  root.innerHTML = `<div class="shell"><header><h1>지식 탐험대 · 학년별 퀴즈</h1><p>문제를 풀고 마을을 키워요!</p></header><section class="toolbar"><label for="grade">학년 선택</label><select id="grade">${[1, 2, 3].map((n) => `<option value="${n}" ${state.grade === n ? "selected" : ""}>${n}학년</option>`).join("")}</select><span class="stars" aria-live="polite">${paperPiece("star")} ${state.stars}개</span></section><section class="village" aria-label="마을 성장"><div class="land">${paperPiece("house-lit")}${paperPiece("tree").repeat(Math.min(8, Math.floor(state.stars / 2)))}${state.stars >= 4 ? paperPiece("gate-fold") : ""}</div><small>정답을 맞힐 때마다 별을 모아요. 별 2개마다 나무가 자라요.</small></section>${q ? `<section class="quiz"><div class="subject">${q.subject === "math" ? paperPiece("lantern") + " 수학" : paperPiece("book") + " 국어"} · ${state.grade}학년</div><h2 tabindex="-1">${escape(q.prompt)}</h2><div class="choices">${q.choices.map((c, i) => `<button class="choice" data-answer="${i}" ${answered ? "disabled" : ""}>${escape(c)}</button>`).join("")}</div><button class="hint" id="hint" ${answered ? "disabled" : ""}>💡 힌트 보기</button><p id="hint-text">${usedHint ? escape(q.hint) : ""}</p><p class="feedback" role="status">${escape(feedback)}</p></section>` : ""}<footer>이 기기의 퀴즈 기록은 마지막 풀이 후 7일이 지나면 지워져요. 창을 닫아 두면 다음에 열 때 지워져요.</footer></div>`;
  root.querySelector<HTMLSelectElement>("#grade")?.addEventListener("change", (e) => {
    const n = Number((e.target as HTMLSelectElement).value) as Grade;
    automaticAdvance.cancel();
    state = { ...state, grade: n };
    if (!saveState(storage, state)) feedback = "저장할 수 없어요. 브라우저 설정을 확인해 주세요.";
    else feedback = "";
    chooseQuestion();
    render();
  });
  root.querySelector("#hint")?.addEventListener("click", () => {
    usedHint = true;
    render();
  });
  root.querySelectorAll<HTMLButtonElement>("[data-answer]").forEach((b) =>
    b.addEventListener("click", () => {
      if (!selected || answered) return;
      answered = true;
      const answer = selected.choices[Number(b.dataset.answer)];
      const correct = answer === selected.answer;
      const explanation = "정답은 ‘" + selected.answer + "’입니다. " + selected.explanation;
      state = recordAttempt(state, selected, answer, usedHint, new Date());
      const saved = saveState(storage, state);
      feedback =
        (correct ? "정답이에요! ⭐ " : "풀이를 살펴봐요. ") +
        explanation +
        (!saved ? " (저장 실패)" : "");
      render();
      automaticAdvance.play(
        root.querySelector<HTMLElement>(".feedback")!,
        correct ? "correct" : "incorrect",
        correct ? "정답이에요! 별 1개" : "오답이에요",
        explanation + (saved ? "" : " (저장 실패)"),
        () => {
          feedback = "";
          chooseQuestion();
          render();
          root.querySelector<HTMLElement>(".quiz h2")?.focus({ preventScroll: true });
        },
      );
    }),
  );
}
render();
