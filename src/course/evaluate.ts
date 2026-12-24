import type { Card, Piece } from "./catalog.ts";
export type Support = "hint" | "readAloud";
export type Placement = Record<string, string>;
export type Response =
  string | { A: string[]; B: string[] } | Placement[] | null;
export type Outcome =
  "independent" | "assisted" | "wrong" | "observed" | "shown";
export type Verdict =
  | { outcome: Outcome; response: Response }
  | { outcome: "skipped" | "blocked"; reason: string };
const blocked = (reason: string): Verdict => ({ outcome: "blocked", reason });
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
export function complete(
  items: Piece[],
  bins: string[],
  value: unknown,
): value is Placement {
  return (
    object(value) &&
    Object.keys(value).length === items.length &&
    items.every(
      (o) =>
        Object.hasOwn(value, o.id) &&
        typeof value[o.id] === "string" &&
        bins.includes(value[o.id] as string),
    )
  );
}
export function evaluate(
  card: Card,
  input: unknown,
  support: readonly Support[] = [],
): Verdict {
  if (card.kind === "observe") {
    if (input === "skip") return { outcome: "skipped", reason: "건너뜀" };
    return input === "alone" || input === "help"
      ? { outcome: "observed", response: input }
      : blocked("어떻게 해냈는지 골라 주세요.");
  }
  if (
    object(input) &&
    input.action === "show" &&
    Object.keys(input).length === 1
  )
    return { outcome: "shown", response: null };
  const grade = (correct: boolean, response: Response): Verdict => ({
    outcome: !correct ? "wrong" : support.length ? "assisted" : "independent",
    response,
  });
  if (card.kind === "choice") {
    if (typeof input !== "string" || !card.options.some((o) => o.id === input))
      return blocked("보기에서 답을 골라 줘.");
    return grade(card.answer === input, input);
  }
  const items = card.scene.objects;
  if (card.kind === "split") {
    if (
      !object(input) ||
      Object.keys(input).length !== 2 ||
      !Array.isArray(input.A) ||
      !Array.isArray(input.B) ||
      !input.A.length ||
      !input.B.length
    )
      return blocked("두 주머니에 하나 이상씩 넣어 줘.");
    const ids = [...input.A, ...input.B];
    if (ids.length !== items.length || !items.every((o) => ids.includes(o.id)))
      return blocked("모든 구슬을 한 번씩 넣어 줘.");
    const mixed = [input.A, input.B].some(
      (bin) =>
        new Set(items.filter((o) => bin.includes(o.id)).map((o) => o.color))
          .size > 1,
    );
    return grade(mixed, { A: [...input.A], B: [...input.B] });
  }
  if (
    !Array.isArray(input) ||
    input.length !== card.passes.length ||
    !card.passes.every((pass, i) => complete(items, pass.bins, input[i]))
  )
    return blocked("물건을 모두 나눠 줘.");
  return grade(
    card.passes.every((pass, i) =>
      items.every((o) => pass.expected[o.id] === input[i][o.id]),
    ),
    input.map((p) => ({ ...p })),
  );
}
