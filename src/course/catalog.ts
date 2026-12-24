import type { Grade } from "../learning.ts";
import { validDiagram, type Diagram } from "./diagrams.ts";

export const subjects = {
  math: "수학",
  korean: "국어",
  right: "바른 생활",
  inquiry: "슬기로운 생활",
  joyful: "즐거운 생활",
  social: "사회",
  science: "과학",
  ethics: "도덕",
  english: "영어",
  pe: "체육",
  music: "음악",
  art: "미술",
} as const;
export const labels: Record<string, string> = {
  red: "빨강",
  blue: "파랑",
  circle: "동그라미",
  triangle: "세모",
  fact: "사실",
  opinion: "의견",
  two: "두 다리",
  four: "네 다리",
  A: "왼쪽 주머니",
  B: "오른쪽 주머니",
};
export type Subject = keyof typeof subjects;
export type Term = `${Grade}-${1 | 2}`;
export type Rule = {
  code: string;
  subject: Subject;
  scope: "unit" | "school" | "integrated" | "band";
  band: string;
  termExamples: string[];
  schoolExamples: string[];
  supplement: boolean;
};
export const pictures = {
  twoStreetIllustrations: ["past", "today"],
  fourAnimalIllustrations: ["bird", "hen", "cat", "rabbit"],
} as const;
export type Asset = keyof typeof pictures;
export interface Piece {
  id: string;
  text?: string;
  color?: string;
  pattern?: string;
  shape?: string;
}
export interface Pass {
  by: string;
  bins: string[];
  expected: Record<string, string>;
}
interface Scene {
  needs: Asset[];
}
interface Base {
  id: string;
  version: number;
  status: string;
  approvedVersion: number | null;
  placementApprovedVersion: number | null;
  elective?: true;
  code: string;
  subject: Subject;
  grade: Grade;
  term: Term;
  skillId: string;
  context: string;
  usage: "start" | "transfer";
  phase: "R1" | "R2" | "R3" | "R4";
  task: string;
  prompt: string;
  hint: string;
  feedback: string;
  followUp: string;
}
type ChoiceScene = Scene &
  (
    | Diagram
    | { type: "move"; total: number; moved: number; unit: string }
    | { type: "groups"; groups: number; perGroup: number }
    | { type: "capacity"; total: number; capacity: number; unit: string }
    | { type: "graph"; unit: number; rows: { day: string; icons: number }[] }
  );
export type ChoiceCard = Base & {
  route: "practice";
  kind: "choice";
  scene: ChoiceScene;
  options: { id: string; text: string }[];
  answer: string;
};
export type PlacementCard = Base & {
  route: "practice";
  scene: Scene & { type: "beads" | "tokens"; objects: Piece[] };
} & (
    | { kind: "split"; bins: string[]; rule: "nonemptyMixed" }
    | { kind: "sort"; passes: Pass[] }
  );
export type ObservationCard = Base & {
  route: "partner";
  kind: "observe";
  rubric: string;
  scene: Scene & { type: "partner"; text?: string[]; adultOnly?: string };
};
export type Card = ChoiceCard | PlacementCard | ObservationCard;
export type Catalog = { enabled: boolean; cards: Card[]; rules?: Rule[] };
export function unique<T>(xs: T[], key: (x: T) => string) {
  const map = new Map<string, T>();
  for (const x of xs) {
    const id = key(x);
    if (map.has(id)) throw Error("Duplicate: " + id);
    map.set(id, x);
  }
  return map;
}
const text = (x: unknown): x is string => typeof x === "string" && !!x.trim();
const id = (x: unknown) => text(x) && /^[a-zA-Z0-9][\w.-]*$/.test(x);
const count = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 100;
const distinct = (xs: string[]) =>
  xs.every(text) && new Set(xs).size === xs.length;
function validKind(c: Card): boolean {
  if (
    !c.scene ||
    !Array.isArray(c.scene.needs) ||
    !c.scene.needs.every((k) => Object.hasOwn(pictures, k))
  )
    return false;
  if (c.kind === "observe")
    return (
      c.route === "partner" &&
      c.scene.type === "partner" &&
      text(c.rubric) &&
      (!c.scene.text ||
        (Array.isArray(c.scene.text) && c.scene.text.every(text))) &&
      (!c.scene.adultOnly || text(c.scene.adultOnly))
    );
  if (c.route !== "practice") return false;
  if (c.kind === "choice") {
    if (
      !Array.isArray(c.options) ||
      c.options.length < 2 ||
      !c.options.every((o) => o && id(o.id) && text(o.text)) ||
      !distinct(c.options.map((o) => o.id)) ||
      !distinct(c.options.map((o) => o.text)) ||
      !c.options.some((o) => o.id === c.answer)
    )
      return false;
    const s = c.scene;
    switch (s.type) {
      case "move":
        return count(s.total) && count(s.moved) && s.moved <= s.total;
      case "capacity":
        return count(s.total) && count(s.capacity);
      case "groups":
        return (
          count(s.groups) && count(s.perGroup) && s.groups * s.perGroup <= 100
        );
      case "graph":
        return (
          count(s.unit) &&
          Array.isArray(s.rows) &&
          s.rows.length === 2 &&
          s.rows.every((r) => r && text(r.day) && count(r.icons))
        );
      default:
        return validDiagram(
          s,
          c.grade,
          c.options.map((o) => o.text),
          c.options.find((o) => o.id === c.answer)!.text,
        );
    }
  }
  const items = c.scene.objects;
  if (
    !Array.isArray(items) ||
    items.length < 2 ||
    !items.every(
      (o) =>
        o &&
        id(o.id) &&
        (text(o.text) || ["red", "blue"].includes(o.color ?? "")),
    ) ||
    !distinct(items.map((o) => o.id))
  )
    return false;
  if (c.kind === "split")
    return (
      c.scene.type === "beads" &&
      c.rule === "nonemptyMixed" &&
      Array.isArray(c.bins) &&
      c.bins.join(",") === "A,B" &&
      items.length >= 3 &&
      items.every((o) => o.color === "red" || o.color === "blue") &&
      items.some((o) => o.color !== items[0].color)
    );
  if (
    c.kind !== "sort" ||
    c.scene.type !== "tokens" ||
    !Array.isArray(c.passes) ||
    !c.passes.length
  )
    return false;
  return c.passes.every(
    (p) =>
      p &&
      Array.isArray(p.bins) &&
      p.bins.length === 2 &&
      distinct(p.bins) &&
      p.bins.every((b) => Object.hasOwn(labels, b)) &&
      p.expected &&
      Object.keys(p.expected).length === items.length &&
      items.every(
        (o) =>
          Object.hasOwn(p.expected, o.id) && p.bins.includes(p.expected[o.id]),
      ) &&
      (p.by !== "legs" ||
        (c.scene.needs.includes("fourAnimalIllustrations") &&
          items.every((o) =>
            pictures.fourAnimalIllustrations.some((i) => i === o.id),
          ))),
  );
}
export function needsPlacement(r: Rule) {
  return r.scope !== "unit" || r.supplement;
}
export function isElective(rule: Rule) {
  return rule.scope === "integrated" || rule.scope === "school";
}
// Recompute eligibility from the standard. Never accept a client-supplied placementCheck.
export function selectPublished(
  cards: Card[],
  rules: Rule[],
  available: ReadonlySet<string>,
) {
  const standards = unique(rules, (r) => r.code);
  unique(cards, (c) => c.id + "/" + c.version);
  unique(
    cards.filter((c) => c.status === "published"),
    (c) => c.id,
  );
  const accepted: Card[] = [];
  const excluded: { id: string; version: number; reason: string }[] = [];
  for (const c of cards) {
    const r = standards.get(c.code);
    if (
      !r ||
      typeof r.supplement !== "boolean" ||
      !id(c.id) ||
      !Number.isSafeInteger(c.version) ||
      c.version < 1 ||
      !Object.hasOwn(subjects, c.subject) ||
      r.subject !== c.subject ||
      ![1, 2, 3].includes(c.grade) ||
      !/^[1-3]-[12]$/.test(c.term) ||
      Number(c.term[0]) !== c.grade ||
      (c.grade === 3 ? "3-4" : "1-2") !== r.band
    )
      throw Error("Invalid course reference: " + c.id);
    const termOK =
      r.scope === "unit"
        ? r.termExamples.includes(c.term)
        : r.scope === "school"
          ? r.schoolExamples.includes(c.term) && c.route === "partner"
          : r.scope === "integrated" && c.grade <= 2;
    let reason = "";
    if (r.scope === "band") reason = "band";
    else if (!termOK) reason = "term";
    else if (c.status !== "published" || c.approvedVersion !== c.version)
      reason = "approval";
    else if (needsPlacement(r) && c.placementApprovedVersion !== c.version)
      reason = "placement";
    else if (
      !id(c.context) ||
      !/^course\.[a-zA-Z0-9.-]+$/.test(c.skillId) ||
      !["start", "transfer"].includes(c.usage) ||
      !["R1", "R2", "R3", "R4"].includes(c.phase) ||
      ![c.prompt, c.hint, c.task, c.feedback, c.followUp].every(text) ||
      !validKind(c)
    )
      reason = "schema";
    else if (c.scene.needs.some((k) => !available.has(k))) reason = "asset";
    if (reason) excluded.push({ id: c.id, version: c.version, reason });
    else {
      // Reconstruct the label from the rule, even for a hand-edited catalog.
      const { elective: _, ...activity } = c;
      accepted.push(isElective(r) ? { ...activity, elective: true } : activity);
    }
  }
  return { accepted, excluded };
}

export const assetPath = (name: string) => "course/art/" + name + ".svg";
export async function loadCatalog(base: string) {
  try {
    const response = await fetch(base + "course/catalog.json", {
      cache: "no-store",
    });
    if (!response.ok) return [];
    const catalog: Catalog = await response.json();
    if (catalog.enabled !== true || !Array.isArray(catalog.cards)) return [];
    const ready = new Set<string>();
    const needs = new Set(catalog.cards.flatMap((c) => c.scene.needs));
    await Promise.all(
      [...needs].map(async (k) => {
        if (!Object.hasOwn(pictures, k)) return;
        try {
          await Promise.all(
            pictures[k].map((name) => {
              const image = new Image();
              image.src = base + assetPath(name);
              return image.decode();
            }),
          );
          ready.add(k);
        } catch {
          /* Keep other activities playable when an illustration fails. */
        }
      }),
    );
    return selectPublished(catalog.cards, catalog.rules ?? [], ready).accepted;
  } catch {
    return [];
  }
}
