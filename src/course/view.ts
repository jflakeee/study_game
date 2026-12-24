import "./course.css";
import type { Grade } from "../learning.ts";
import type { StateStore } from "../storage.ts";
import { subjects, type Card, type Subject, type Term } from "./catalog.ts";
import { evaluate, type Support } from "./evaluate.ts";
import {
  recordCourse,
  summary,
  transfers,
  type Submission,
  type CourseEvent,
} from "./record.ts";
import { matches, plan, shuffle, type Filter } from "./session.ts";
import { shapeOption } from "./illustrations.ts";
import {
  esc,
  board,
  bins,
  scene,
  solutionScene,
  explanation,
  responseText,
  paper,
  type Board,
} from "./scenes.ts";

export interface Advance {
  play(
    source: HTMLElement,
    kind: string,
    title: string,
    detail: string,
    done: () => void,
  ): void;
  cancel(): void;
  setActive(active: boolean): void;
}
interface Host {
  root: HTMLElement;
  store: StateStore;
  advance: Advance;
  cards: Card[];
  grade: Grade;
  back: (grade: Grade) => void;
}
const date = (v: Date | string) =>
  new Date(v).toLocaleString("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const resultNames = {
  independent: "혼자 해결",
  assisted: "도움받아 해결",
  wrong: "다시 볼 문제",
  shown: "풀이 확인",
  observed: "함께 한 활동",
};
const option = (k: string, title: string, v: string) =>
  '<option value="' +
  k +
  '" ' +
  (k === v ? "selected" : "") +
  ">" +
  title +
  "</option>";
const uid = () =>
  globalThis.crypto?.randomUUID?.() ??
  Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
const button = (action: string, title: string, style = "soft") =>
  '<button class="' +
  style +
  '" data-act="' +
  action +
  '">' +
  title +
  "</button>";

export function mountCourse({
  root,
  store,
  advance,
  cards,
  grade,
  back,
}: Host) {
  let state = store.read();
  const filter: Filter = { grade, term: "", subject: "" };
  let queue: Card[] = [],
    position = 0,
    session = 0,
    submissionId = "",
    pending: Submission | undefined;
  let page:
    | "menu"
    | "ready"
    | "editing"
    | "saving"
    | "saveError"
    | "result"
    | "summary"
    | "history" = "menu";
  let round: CourseEvent[] = [],
    support: Support[] = [],
    edit: Board,
    choices: { id: string; text: string }[] = [];
  let hint = false,
    reading = false,
    adult = false,
    container: HTMLElement;
  const unavailable = new Set<Card>();
  const lookup = (id: string, version: number) =>
    cards.find(
      (c) => c.id === id && c.version === version && !unavailable.has(c),
    );
  const scoped = () => cards.filter((c) => !unavailable.has(c));
  const outline = () => plan(scoped(), filter, state, new Date());
  const events = () => state.course?.events ?? [];
  const active = () => queue[position];
  const paths = () =>
    events().filter((e) => {
      const card = lookup(e.id, e.version);
      return card
        ? matches(card, filter)
        : e.grade === filter.grade &&
            (!filter.term || e.term === filter.term) &&
            !filter.subject;
    });
  function stopVoice() {
    if (reading) window.speechSynthesis?.cancel();
    reading = false;
  }
  function cancel() {
    session++;
    advance.cancel();
    advance.setActive(true);
    stopVoice();
    pending = undefined;
  }
  function navigate(target: string, scroll = true) {
    const el = container.querySelector<HTMLElement>(target);
    if (scroll) window.scrollTo({ top: 0, behavior: "instant" });
    el?.focus({ preventScroll: scroll });
  }
  function layout(html: string, focus = "h1", scroll = true) {
    const inMenu = page === "menu";
    const home = inMenu || page === "summary";
    const nav = button(
      home ? "exit" : "menu",
      "‹ " + (home ? "학년별 퀴즈" : "연습 목록"),
      "link",
    );
    root.innerHTML =
      '<section class="course"><div class="c-top">' +
      nav +
      '<label class="grade-control"><span class="sr-only">학년 선택</span><select id="grade" ' +
      (page === "saving" ? "disabled" : "") +
      ">" +
      [1, 2, 3]
        .map((g) => option(String(g), g + "학년", String(filter.grade)))
        .join("") +
      '</select></label><span class="stars">' +
      paper("star") +
      " " +
      state.stars +
      "개</span></div>" +
      html +
      "<footer>이 기기의 기록은 마지막 풀이 후 7일 동안 보관해요.</footer></section>";
    container = root.querySelector(".course")!;
    container.addEventListener("click", click);
    container.querySelector<HTMLSelectElement>("#grade")!.onchange = (e) => {
      if (page === "saving") return;
      filter.grade = Number((e.target as HTMLSelectElement).value) as Grade;
      filter.term = "";
      filter.subject = "";
      menu();
    };
    container.querySelectorAll("img").forEach(
      (img) =>
        (img.onerror = () => {
          if (!img.isConnected) return;
          const c = active();
          if (c && (page === "ready" || page === "editing")) {
            unavailable.add(c);
            menu("그림을 불러오지 못해 이 활동은 쉬어 갈게요.");
          }
        }),
    );
    if (focus) navigate(focus, scroll);
  }
  function menu(message = "", focus = "h1") {
    cancel();
    page = "menu";
    state = store.read();
    queue = [];
    const available = scoped().filter((c) => c.grade === filter.grade);
    const terms = new Set(available.map((c) => c.term));
    const subjectsHere = [
      ...new Set(
        available
          .filter((c) => !filter.term || c.term === filter.term)
          .map((c) => c.subject),
      ),
    ];
    if (filter.subject && !subjectsHere.includes(filter.subject))
      filter.subject = "";
    const { practice, ready, partner, next, dueCount } = outline();
    const mission = practice.map((c) => c.task).join(" · ");
    const pickOne =
      ready.length > 1
        ? '<details class="pick-one"><summary>한 문제 골라 풀기 · ' +
          ready.length +
          "개</summary>" +
          ready
            .map(
              (c) =>
                '<button class="partner" data-single="' +
                esc(c.id) +
                '"><span>' +
                c.term[2] +
                "학기 · " +
                subjects[c.subject] +
                "</span>" +
                esc(c.task) +
                (state.reviews[c.skillId]
                  ? '<span class="elective">복습</span>'
                  : "") +
                '<b aria-hidden="true">›</b></button>',
            )
            .join("") +
          "</details>"
        : "";
    const options = subjectsHere
      .map((s) => option(s, subjects[s], filter.subject))
      .join("");
    const reviewCount = paths().length;
    const partnerList = partner
      .map(
        (c, i) =>
          '<button class="partner" data-partner="' +
          i +
          '"><span>' +
          subjects[c.subject] +
          "</span>" +
          esc(c.task) +
          (c.elective ? '<span class="elective">선택</span>' : "") +
          '<b aria-hidden="true">›</b></button>',
      )
      .join("");
    layout(
      '<div class="c-banner"><div><small>지식 탐험대</small><h1 tabindex="-1">교육과정 연습</h1></div></div>' +
        '<div class="filters"><label>학기<select id="term">' +
        option("", "전체 학기", filter.term) +
        [...terms]
          .sort()
          .map((t) => option(t, t.slice(-1) + "학기", filter.term))
          .join("") +
        '</select></label><label>과목<select id="subject">' +
        option("", "전체 과목", filter.subject) +
        options +
        "</select></label></div>" +
        (message
          ? '<p class="notice" role="alert">' + esc(message) + "</p>"
          : "") +
        '<section class="sheet intro"><div class="row"><h2>혼자 풀기</h2><span class="tag">' +
        (practice.length ? practice.length + "문제" : "쉬는 중") +
        "</span></div>" +
        (practice.length
          ? "<p>" +
            (dueCount ? "복습 " + dueCount + "문제부터 · " : "") +
            esc(mission) +
            "</p>" +
            button("start", "연습 시작하기  →", "primary wide") +
            pickOne
          : "<p>" +
            (next
              ? "다음 복습은 " + date(next) + "에 열려요."
              : "이 학기에 준비된 혼자 풀기 문제가 없어요.") +
            "</p>" +
            button("exit", "학년별 퀴즈로 돌아가기")) +
        "</section>" +
        (partner.length
          ? '<section class="sheet together"><div class="row"><h2>함께 해 보기</h2><span class="tag">어른과 함께</span></div>' +
            (partner.some((c) => c.elective)
              ? '<p class="optional-note">선택 활동은 학교에서 배우는 순서에 맞춰 골라요.</p>'
              : "") +
            partnerList +
            "</section>"
          : "") +
        '<button data-act="history" class="soft wide history-link">' +
        paper("book") +
        " 풀이 다시 보기 · " +
        reviewCount +
        "건</button>",
      focus,
      focus === "h1",
    );
    container.querySelector<HTMLSelectElement>("#term")!.onchange = (e) => {
      filter.term = (e.target as HTMLSelectElement).value as Term;
      menu("", "#term");
    };
    container.querySelector<HTMLSelectElement>("#subject")!.onchange = (e) => {
      filter.subject = (e.target as HTMLSelectElement).value as Subject | "";
      menu("", "#subject");
    };
  }
  function begin(list: Card[]) {
    cancel();
    if (!list.length) {
      menu();
      return;
    }
    queue = list;
    position = 0;
    round = [];
    open();
  }
  function open() {
    const c = active();
    submissionId = uid();
    support = [];
    pending = undefined;
    adult = false;
    hint = false;
    reading = false;
    page = c.kind === "split" || c.kind === "sort" ? "editing" : "ready";
    edit = {
      step: 0,
      selection: "",
      pieces:
        c.kind === "split" || c.kind === "sort" ? shuffle(c.scene.objects) : [],
      past: [],
      actions: [],
      placed: {},
    };
    choices = c.kind === "choice" ? shuffle(c.options) : [];
    question();
  }
  function question() {
    const c = active();
    const progress = queue
      .map(
        (_, i) =>
          '<span class="' +
          (i < position ? "done" : i === position ? "current" : "") +
          '"></span>',
      )
      .join("");
    const choicesHtml = choices
      .map(
        (o) =>
          '<button class="answer" data-pick="' +
          esc(o.id) +
          '">' +
          (c.kind === "choice" && c.scene.type === "pattern"
            ? shapeOption(o.text)
            : esc(o.text)) +
          "</button>",
      )
      .join("");
    const form =
      c.kind === "choice"
        ? '<div class="answers ' +
          (c.scene.type === "pattern"
            ? "short shape-answers"
            : c.scene.type !== "clock" &&
                c.scene.type !== "passage" &&
                choices.every((o) => o.text.length < 6)
              ? "short"
              : "") +
          '">' +
          choicesHtml +
          "</div>"
        : c.kind === "observe"
          ? '<div id="adult">' +
            button("adult", "어른이 확인하기", "primary wide") +
            "</div>"
          : board(c, edit);
    const voice =
      c.kind !== "observe" && "speechSynthesis" in window
        ? button("read", "문제 듣기", "text")
        : "";
    layout(
      '<section class="sheet quiz-card"><div class="row"><span class="tag">' +
        subjects[c.subject] +
        " · " +
        c.term[2] +
        "학기" +
        (c.elective ? " · 선택 활동" : "") +
        '</span><span class="track">' +
        progress +
        " " +
        (position + 1) +
        " / " +
        queue.length +
        "</span></div>" +
        '<h1 tabindex="-1">' +
        esc(c.prompt) +
        '</h1><div class="illustration">' +
        scene(c) +
        "</div>" +
        '<div id="response">' +
        form +
        '</div><div class="aids">' +
        button("hint", "힌트 보기", "text") +
        voice +
        (c.kind === "observe"
          ? button("skip", "건너뛰기", "text")
          : button("show", "풀이 보기", "text")) +
        "</div>" +
        '<p class="notice" hidden id="help" role="status"></p><div id="result" role="status"></div></section>',
    );
  }
  function redraw(target: string) {
    const c = active();
    if (c.kind !== "sort" && c.kind !== "split") return;
    container.querySelector(".board")!.outerHTML = board(c, edit);
    navigate(target, false);
  }
  function place(key: string) {
    const c = active();
    if (
      !(c.kind === "sort" || c.kind === "split") ||
      !edit.selection ||
      !bins(c, edit.step).includes(key)
    )
      return;
    edit.actions.push(edit.placed);
    edit.placed = { ...edit.placed, [edit.selection]: key };
    edit.selection = "";
    redraw(".unplaced button,.board-actions .primary:enabled");
    if (
      !container.querySelector(
        ".unplaced button,.board-actions .primary:enabled",
      )
    ) {
      help("두 주머니에 하나 이상씩 넣어 줘.");
      navigate(".placed button", false);
    } else if (!hint)
      container.querySelector<HTMLElement>("#help")!.hidden = true;
  }
  function confirm() {
    const c = active();
    if (c.kind === "sort") {
      if (c.passes.length > edit.step + 1) {
        edit.past.push(edit.placed);
        edit.step++;
        edit.placed = {};
        edit.actions = [];
        edit.selection = "";
        redraw(".unplaced button");
        return;
      }
      void submit([...edit.past, edit.placed]);
    } else if (c.kind === "split") {
      void submit(
        Object.fromEntries(
          c.bins.map((k) => [
            k,
            Object.keys(edit.placed).filter((id) => edit.placed[id] === k),
          ]),
        ),
      );
    }
  }
  function undo() {
    edit.selection = "";
    if (edit.actions.length) edit.placed = edit.actions.pop()!;
    else if (edit.step) {
      edit.step--;
      edit.placed = edit.past.pop()!;
    }
    redraw(".unplaced button,.placed button");
  }
  function help(text: string) {
    const p = container.querySelector<HTMLElement>("#help")!;
    p.hidden = false;
    p.textContent = text;
  }
  function read() {
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
      help("이 기기에서는 소리 내어 읽을 수 없어요.");
      return;
    }
    stopVoice();
    reading = true;
    const key = submissionId;
    const card = active();
    const voice = new SpeechSynthesisUtterance(
      card.kind === "choice" && card.scene.type === "passage"
        ? [card.prompt, ...card.scene.lines].join(" ")
        : card.prompt,
    );
    voice.lang = "ko-KR";
    voice.rate = 0.88;
    voice.onstart = () => {
      if (reading && submissionId === key && !support.includes("readAloud"))
        support.push("readAloud");
    };
    voice.onerror = () => {
      if (reading && submissionId === key)
        help("읽어 줄 목소리가 없어요. 어른에게 부탁해 봐요.");
    };
    synth.speak(voice);
  }
  function adultPanel() {
    const c = active();
    if (c.kind !== "observe") return;
    adult = !adult;
    container.querySelector("#adult")!.innerHTML = adult
      ? '<section class="rubric"><h2 tabindex="-1">어른이 확인해 주세요</h2>' +
        (c.scene.adultOnly ? "<p>" + esc(c.scene.adultOnly) + "</p>" : "") +
        "<p>" +
        esc(c.rubric) +
        '</p><div class="answers">' +
        button("alone", "혼자 했어요", "primary") +
        button("help", "도움받아 했어요") +
        button("adult", "아이 화면으로", "text") +
        "</div></section>"
      : button("adult", "어른이 확인하기", "primary wide");
    navigate(adult ? ".rubric h2" : "[data-act=adult]", false);
  }
  async function submit(input: unknown) {
    if (!["ready", "editing"].includes(page)) return;
    const card = active(),
      v = evaluate(card, input, support);
    if (v.outcome === "blocked") {
      help(v.reason);
      return;
    }
    if (v.outcome === "skipped") {
      menu();
      return;
    }
    pending = {
      card,
      submissionId,
      input,
      support: [...support],
      at: new Date(),
    };
    await commit();
  }
  async function commit() {
    const data = pending;
    if (!data || page === "saving" || page === "result") return;
    const token = session;
    page = "saving";
    stopVoice();
    container
      .querySelectorAll<HTMLButtonElement | HTMLSelectElement>("button,select")
      .forEach((b) => (b.disabled = true));
    const source = container.querySelector<HTMLElement>("#result")!;
    source.textContent = "";
    let saved;
    try {
      saved = await store.update((latest) => {
        const updated = recordCourse(latest, data);
        return latest === updated
          ? latest
          : { ...updated, grade: filter.grade };
      });
    } catch {
      if (session !== token) return;
      page = "saveError";
      source.innerHTML =
        '<div class="save-error"><p tabindex="-1">기록을 저장하지 못했어요. 답은 그대로 있어요.</p>' +
        button("retry", "다시 저장", "primary") +
        button("menu", "기록 없이 나가기") +
        "</div>";
      navigate(".save-error p", false);
      return;
    }
    if (session !== token || data.submissionId !== submissionId) return;
    state = saved;
    const event = events().find((e) => e.submissionId === submissionId);
    if (!event) {
      menu("저장된 답을 확인할 수 없어요.");
      return;
    }
    round.push(event);
    page = "result";
    pending = undefined;
    const c = data.card;
    const detail = explanation(c, event);
    const title = event.correct
      ? "정답이에요! 별 1개"
      : event.outcome === "wrong"
        ? "한 번 살펴봐요"
        : event.outcome === "shown"
          ? "풀이를 볼까요?"
          : "함께 해냈어요";
    if (c.kind === "choice") {
      container
        .querySelectorAll<HTMLButtonElement>("[data-pick]")
        .forEach((b) => {
          if (b.dataset.pick === c.answer) b.classList.add("right");
        });
      const illustration = container.querySelector(".illustration")!;
      if (
        c.scene.type !== "move" &&
        c.scene.type !== "graph" &&
        c.scene.type !== "groups"
      )
        illustration.innerHTML = scene(c, true);
      if (c.scene.type === "capacity" || c.scene.type === "move")
        illustration.classList.add("solved");
    }
    container.querySelector(".stars")!.innerHTML =
      paper("star") + " " + state.stars + "개";
    container
      .querySelectorAll<HTMLButtonElement | HTMLSelectElement>(
        ".c-top button,.c-top select",
      )
      .forEach((b) => (b.disabled = false));
    source.textContent = title + " " + detail;
    advance.play(
      source,
      event.correct
        ? "correct"
        : event.outcome === "wrong"
          ? "incorrect"
          : "guide",
      title,
      detail,
      () => {
        if (
          session !== token ||
          submissionId !== data.submissionId ||
          page !== "result"
        )
          return;
        if (c.kind === "observe") {
          menu();
          return;
        }
        if (++position < queue.length) open();
        else finish();
      },
    );
  }
  function finish() {
    page = "summary";
    const x = summary(round),
      due = outline().next;
    layout(
      '<section class="sheet finish"><div class="big-star">' +
        paper("star") +
        '</div><h1 tabindex="-1">오늘의 연습을 마쳤어!</h1><p>' +
        (x.graded
          ? x.graded +
            "문제를 풀고 별 " +
            (x.assisted + x.independent) +
            "개를 모았어."
          : "아직 채점한 문제가 없어요.") +
        '</p><div class="tally"><span>혼자 해결<b>' +
        x.independent +
        "</b></span><span>도움받아 해결<b>" +
        x.assisted +
        "</b></span><span>다시 보기<b>" +
        (x.wrong + x.shown) +
        "</b></span></div>" +
        (due ? "<p>다음 복습 · " + date(due) + "</p>" : "") +
        button("history", "풀이 다시 보기", "primary wide") +
        button("menu", "연습 목록", "soft wide") +
        "</section>",
    );
  }
  function history() {
    page = "history";
    const list = paths(),
      x = summary(list),
      other = transfers(events());
    const rows = list
      .reverse()
      .map((e) => {
        const c = lookup(e.id, e.version);
        const status = other.has(e.submissionId)
          ? "다른 장면에서 혼자 해결"
          : resultNames[e.outcome];
        const aid = e.support
          .map((s) => (s === "hint" ? "힌트" : "읽기 도움"))
          .join(", ");
        if (!c)
          return (
            '<div class="archive">' + esc(e.code) + " · " + status + "</div>"
          );
        return (
          "<details><summary><span>" +
          esc(c.task) +
          " · " +
          status +
          "</span><small>" +
          date(e.at) +
          "</small></summary><p>" +
          esc(c.prompt) +
          "</p>" +
          "<p><b>내 답</b> " +
          esc(responseText(c, e)) +
          (aid ? " · " + aid : "") +
          "</p>" +
          "<p><b>함께 살펴봐요</b> " +
          esc(c.kind === "observe" ? c.rubric : c.feedback) +
          "</p>" +
          (c.kind === "choice"
            ? "<p>정답 · " +
              esc(c.options.find((o) => o.id === c.answer)!.text) +
              "</p>"
            : "") +
          solutionScene(c) +
          '<p class="notice">' +
          esc(c.followUp) +
          "</p></details>"
        );
      })
      .join("");
    layout(
      '<section class="sheet history"><h1 tabindex="-1">풀이 다시 보기</h1><p>' +
        (x.graded
          ? "채점 " +
            x.graded +
            "건 · 혼자 해결 " +
            x.independent +
            "건 · 도움받아 해결 " +
            x.assisted +
            "건 · 오답 " +
            x.wrong +
            "건"
          : "아직 채점한 문제가 없어요.") +
        "</p>" +
        (x.alone + x.help
          ? "<p>함께 한 활동 · 혼자 " +
            x.alone +
            "건 · 도움받아 " +
            x.help +
            "건</p>"
          : "") +
        rows +
        "</section>",
    );
  }
  function click(e: MouseEvent) {
    const target = e.target as Element;
    const b =
      target.closest("button") ??
      target.closest(".bin")?.querySelector<HTMLButtonElement>(".put");
    if (!b || !b.isConnected || b.disabled || page === "saving") return;
    const a = b.dataset.act;
    if (a === "exit") {
      cancel();
      back(filter.grade);
      return;
    }
    if (a === "menu") {
      menu();
      return;
    }
    if (a === "history") {
      history();
      return;
    }
    if (b.dataset.single && page === "menu") {
      state = store.read();
      const match = outline().ready.find((c) => c.id === b.dataset.single);
      if (match) begin([match]);
      else menu("이미 풀었어요. 복습할 때 다시 만나요.");
      return;
    }
    if (a === "start" || b.dataset.partner !== undefined) {
      state = store.read();
      const p = outline();
      begin(
        a === "start"
          ? p.practice
          : p.partner.slice(
              Number(b.dataset.partner),
              Number(b.dataset.partner) + 1,
            ),
      );
      return;
    }
    if (page === "saveError" && a === "retry") {
      void commit();
      return;
    }
    if (page !== "ready" && page !== "editing") return;
    if (b.dataset.pick !== undefined) {
      void submit(b.dataset.pick);
      return;
    }
    if (b.dataset.item) {
      edit.selection = edit.selection === b.dataset.item ? "" : b.dataset.item;
      redraw(edit.selection ? ".put" : ".piece");
      return;
    }
    if (b.dataset.bin) {
      place(b.dataset.bin);
      return;
    }
    switch (a) {
      case "undo":
        undo();
        break;
      case "submit":
        confirm();
        break;
      case "adult":
        adultPanel();
        break;
      case "alone":
      case "help":
      case "skip":
        void submit(a);
        break;
      case "show":
        void submit({ action: "show" });
        break;
      case "read":
        read();
        break;
      case "hint":
        if (!hint) {
          hint = true;
          support.push("hint");
        }
        container.querySelector(".illustration")?.classList.add("hinted");
        help(active().hint);
        break;
    }
  }
  menu();
}
