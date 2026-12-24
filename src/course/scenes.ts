/// <reference types="vite/client" />
import {
  labels,
  assetPath,
  type Piece,
  type Card,
  type PlacementCard,
} from "./catalog.ts";
import type { Placement } from "./evaluate.ts";
import type { CourseEvent } from "./record.ts";

import { esc, illustrate } from "./illustrations.ts";
export { esc };
export const paper = (name: string) =>
  '<span class="paper-object" aria-hidden="true" data-piece="' +
  name +
  '"></span>';
export const art = (name: string) => import.meta.env.BASE_URL + assetPath(name);
const titles: Record<string, string> = {
  letter: "초대장",
  seed: "모종",
  meal: "도시락",
  dumpling: "만두",
  book: "책 그림",
};
function objects(name: string, n: number) {
  const single = ["letter", "book"].includes(name)
    ? paper(name)
    : '<span class="cut ' + name + '" aria-hidden="true"></span>';
  return (
    '<span class="countable" role="img" aria-label="' +
    titles[name] +
    '">' +
    single +
    "</span>"
  ).repeat(n);
}
function group(title: string, body: string) {
  return (
    '<div class="pile"><small>' +
    title +
    '</small><div class="pieces">' +
    body +
    "</div></div>"
  );
}
export function scene(c: Card, solution = false) {
  if (c.kind === "observe") {
    if (c.scene.needs.includes("twoStreetIllustrations"))
      return (
        '<div class="streets">' +
        ["past", "today"]
          .map(
            (name, i) =>
              '<figure><img src="' +
              art(name) +
              '" alt="' +
              (i
                ? "다리 앞으로 보도와 가로등이 있는 거리"
                : "다리 앞으로 흙길이 이어진 거리") +
              '"><figcaption>' +
              (i ? "오늘날" : "옛날") +
              "</figcaption></figure>",
          )
          .join("") +
        "</div>"
      );
    if (c.scene.text?.some((t) => t.length > 4))
      return (
        '<div class="reading">' +
        c.scene.text.map((t) => "<p>" + esc(t) + "</p>").join("") +
        "</div>"
      );
    if (c.scene.text)
      return (
        '<div class="syllables">' +
        c.scene.text.map((t) => "<span>" + esc(t) + "</span>").join("") +
        "</div>"
      );
    return "";
  }
  if (c.kind !== "choice") return "";
  const s = c.scene;
  const mail = c.context === "post";
  if (s.type === "move") {
    const name = mail ? "letter" : "seed";
    return (
      '<div class="moved">' +
      group(mail ? "남은 초대장" : "쟁반", objects(name, s.total - s.moved)) +
      group(mail ? "보냈어요" : "심었어요", objects(name, s.moved)) +
      "</div>"
    );
  }
  if (s.type === "graph")
    return (
      '<div class="graph">' +
      s.rows
        .map(
          (row) =>
            "<div><b>" +
            esc(row.day) +
            "요일</b>" +
            objects("book", row.icons) +
            "</div>",
        )
        .join("") +
      "<small>" +
      paper("book") +
      " 책 그림 하나는 " +
      s.unit +
      "권</small></div>"
    );
  if (s.type === "capacity" && !solution)
    return group(
      mail ? "보낼 초대장" : "옮길 도시락",
      objects(mail ? "letter" : "meal", s.total),
    );
  if (s.type !== "capacity" && s.type !== "groups")
    return illustrate(s, solution);
  const n = s.type === "capacity" ? Math.ceil(s.total / s.capacity) : s.groups;
  return (
    '<div class="groups">' +
    Array.from({ length: n }, (_, i) => {
      const amount =
        s.type === "groups"
          ? s.perGroup
          : Math.min(s.capacity, s.total - i * s.capacity);
      return (
        '<div class="bundle ' +
        (mail ? "envelope" : s.type === "groups" ? "plate" : "carton") +
        '" role="group" aria-label="' +
        (mail ? "봉투" : s.type === "groups" ? "접시" : "상자") +
        '">' +
        objects(
          mail ? "letter" : s.type === "groups" ? "dumpling" : "meal",
          amount,
        ) +
        "</div>"
      );
    }).join("") +
    "</div>"
  );
}
const shapeName = (item: Piece) => (item.shape ? labels[item.shape] : "구슬");
export function pieceName(item: Piece) {
  return (
    item.text ??
    [
      labels[item.color ?? ""],
      item.pattern === "stripe" ? "줄무늬" : "점무늬",
      shapeName(item),
    ].join(" ")
  );
}
function token(item: Piece, animal: boolean) {
  if (animal)
    return (
      '<img alt="" src="' +
      art(item.id) +
      '"><span>' +
      esc(item.text!) +
      "</span>"
    );
  if (item.text) return esc(item.text);
  return (
    '<span class="token ' +
    (item.color === "red" ? "dots" : "lines") +
    (item.shape === "triangle" ? " triangle" : "") +
    '"></span>'
  );
}
export function bins(c: PlacementCard, step: number) {
  return c.kind === "split" ? c.bins : c.passes[step].bins;
}
export interface Board {
  step: number;
  selection: string;
  placed: Placement;
  past: Placement[];
  actions: Placement[];
  pieces: Piece[];
}
export function board(c: PlacementCard, b: Board) {
  const keys = bins(c, b.step),
    animal = c.scene.needs.includes("fourAnimalIllustrations");
  const focus = b.pieces.find((x) => x.id === b.selection);
  const part = c.kind === "sort" && c.passes.length > 1;
  const hint = part
    ? b.step === 0
      ? "먼저 색으로 나눠 봐."
      : "이번엔 모양으로 나눠 봐."
    : "먼저 하나를 고르고 놓을 곳을 눌러 줘.";
  const row = (key: string) =>
    b.pieces
      .map((item, index) => {
        if ((b.placed[item.id] ?? "") !== key) return "";
        return (
          '<button class="piece ' +
          (animal ? "animal" : item.text ? "sentence" : "") +
          '" aria-label="' +
          esc(pieceName(item)) +
          " " +
          (index + 1) +
          '" data-item="' +
          esc(item.id) +
          '" aria-pressed="' +
          (b.selection === item.id) +
          '">' +
          token(item, animal) +
          "</button>"
        );
      })
      .join("");
  const pending = b.pieces.length - Object.keys(b.placed).length;
  const ready =
    pending === 0 &&
    (c.kind !== "split" ||
      keys.every((k) => Object.values(b.placed).includes(k)));
  return (
    '<div class="board"><div class="board-tip" role="status">' +
    (focus ? esc(pieceName(focus)) + " 선택 · 놓을 곳을 골라 줘." : hint) +
    "</div>" +
    '<div class="unplaced" role="group" aria-label="남은 물건">' +
    (row("") || "<small>모두 놓았어. 한 번 살펴봐!</small>") +
    "</div>" +
    '<div class="bins">' +
    keys
      .map(
        (key) =>
          '<div class="bin" role="group" aria-label="' +
          labels[key] +
          '"><button class="put" data-bin="' +
          key +
          '" ' +
          (!focus ? "disabled" : "") +
          ">" +
          labels[key] +
          '</button><div class="placed">' +
          row(key) +
          "</div></div>",
      )
      .join("") +
    "</div>" +
    '<div class="board-actions"><button class="soft" data-act="undo" ' +
    (b.actions.length || b.step ? "" : "disabled") +
    '>되돌리기</button><button class="primary" data-act="submit" ' +
    (ready ? "" : "disabled") +
    ">" +
    (part && b.step === 0 ? "색 분류 마치기" : "배치 확인") +
    "</button></div></div>"
  );
}
// Read-only examples. Reviewing a solution cannot submit another attempt.
export function solutionScene(c: Card) {
  if (c.kind === "choice" || c.kind === "observe") return scene(c, true);
  const items = c.scene.objects;
  const animal = c.scene.needs.includes("fourAnimalIllustrations");
  const show = (keys: string[], placed: Placement) =>
    '<div class="solution">' +
    keys
      .map((key) => {
        const pieces = items.filter((o) => placed[o.id] === key);
        return (
          '<div class="solution-bin"><b>' +
          esc(labels[key]) +
          (c.kind === "split" ? " · " + pieces.length + "개" : "") +
          "</b><div>" +
          pieces
            .map(
              (item) =>
                '<span class="solution-piece' +
                (animal ? " animal" : "") +
                '" role="img" aria-label="' +
                esc(pieceName(item)) +
                '">' +
                token(item, animal) +
                "</span>",
            )
            .join("") +
          "</div></div>"
        );
      })
      .join("") +
    "</div>";
  if (c.kind === "sort")
    return c.passes.map((p) => show(p.bins, p.expected)).join("");
  const other = items.find((o) => o.color !== items[0].color);
  const example = Object.fromEntries(
    items.map((o) => [o.id, o === items[0] || o === other ? "A" : "B"]),
  );
  return "<b>나누는 방법 한 가지</b>" + show(c.bins, example);
}
export function explanation(c: Card, e: CourseEvent) {
  if (e.outcome === "observed")
    return e.response === "help"
      ? "도움을 받아 해 본 활동이야."
      : "혼자 해 본 활동이야.";
  if (c.kind === "split" && (e.outcome === "wrong" || e.outcome === "shown"))
    return "왼쪽에 빨강과 파랑을 하나씩 넣고, 나머지는 오른쪽에 넣어도 돼.";
  if (
    c.kind === "choice" &&
    e.outcome !== "independent" &&
    c.scene.type === "groups"
  ) {
    return (
      c.scene.perGroup +
      (c.context === "post" ? "장씩 " : "개씩 ") +
      c.scene.groups +
      "묶음이야. " +
      c.options.find((o) => o.id === c.answer)!.text
    );
  }
  return c.feedback;
}
export function responseText(c: Card, e: CourseEvent) {
  if (e.outcome === "shown") return "답을 고르기 전에 풀이를 봤어요.";
  if (c.kind === "observe")
    return e.response === "alone" ? "혼자 해냈어요." : "도움을 받아 해냈어요.";
  if (c.kind === "choice")
    return c.options.find((o) => o.id === e.response)?.text ?? "보기 없음";
  const answer = e.response;
  if (!answer || typeof answer !== "object") return "";
  return (
    Array.isArray(answer)
      ? answer
      : [
          Object.fromEntries(
            Object.keys(answer).flatMap((key) =>
              answer[key as "A" | "B"].map((id) => [id, key]),
            ),
          ),
        ]
  )
    .map((placed, i) =>
      bins(c, i)
        .map((key) => {
          const items = c.scene.objects.filter((o) => placed[o.id] === key);
          const counts = new Map<string, number>();
          for (const item of items) {
            const name = pieceName(item);
            counts.set(name, (counts.get(name) ?? 0) + 1);
          }
          return (
            labels[key] +
            "에 " +
            ([...counts]
              .map(
                ([name, n]) =>
                  name + (items.some((o) => o.text) ? "" : " " + n + "개"),
              )
              .join(", ") || "없음")
          );
        })
        .join(" / "),
    )
    .join(" · ");
}
