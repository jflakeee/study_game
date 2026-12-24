import type { GameState, Grade } from "../learning.ts";
import { scheduleReview } from "../review.ts";
import type { Card, Term } from "./catalog.ts";
import {
  evaluate,
  type Outcome,
  type Response,
  type Support,
} from "./evaluate.ts";

export interface CourseEvent {
  submissionId: string;
  id: string;
  version: number;
  code: string;
  skillId: string;
  context: string;
  grade: Grade;
  term: Term;
  response: Response;
  support: Support[];
  outcome: Outcome;
  correct: boolean | null;
  at: string;
}
export interface CourseData {
  schema: 1;
  events: CourseEvent[];
}
export interface Submission {
  submissionId: string;
  card: Card;
  input: unknown;
  support: Support[];
  at: Date;
}

export function recordCourse(state: GameState, s: Submission): GameState {
  const history = state.course?.events ?? [];
  if (history.some((e) => e.submissionId === s.submissionId)) return state;
  const { card: c, at, support, submissionId } = s;
  const v = evaluate(c, s.input, support);
  if (!("response" in v)) return state;
  if (!submissionId || !Number.isFinite(at.getTime()))
    throw Error("Invalid submission");
  const ok = v.outcome === "independent" || v.outcome === "assisted";
  const event: CourseEvent = {
    submissionId,
    id: c.id,
    version: c.version,
    code: c.code,
    skillId: c.skillId,
    context: c.context,
    grade: c.grade,
    term: c.term,
    response: v.response,
    support: [...new Set(support)],
    outcome: v.outcome,
    correct: ok ? true : v.outcome === "wrong" ? false : null,
    at: at.toISOString(),
  };
  const next: GameState = {
    ...state,
    course: { schema: 1, events: [...history, event] },
    stars: state.stars + Number(ok),
  };
  if (v.outcome !== "observed") {
    const rating =
      v.outcome === "independent"
        ? "good"
        : v.outcome === "assisted"
          ? "hard"
          : "again";
    next.reviews = {
      ...state.reviews,
      [c.skillId]: scheduleReview(
        state.reviews[c.skillId],
        c.skillId,
        rating,
        at,
      ),
    };
  }
  return next;
}

const object = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const nonEmpty = (s: unknown) => typeof s === "string" && !!s.trim();
function validResponse(e: CourseEvent) {
  const r = e.response;
  if (e.outcome === "observed")
    return e.correct === null && (r === "alone" || r === "help");
  if (e.outcome === "shown") return e.correct === null && r === null;
  if (e.outcome === "wrong" ? e.correct !== false : e.correct !== true)
    return false;
  if (
    (e.outcome === "independent" && e.support.length) ||
    (e.outcome === "assisted" && !e.support.length)
  )
    return false;
  if (Array.isArray(r))
    return (
      !!r.length &&
      r.every(
        (v) =>
          object(v) &&
          !!Object.keys(v).length &&
          Object.values(v).every(nonEmpty),
      )
    );
  if (object(r))
    return (
      Object.keys(r).length === 2 &&
      [r.A, r.B].every(
        (a) => Array.isArray(a) && !!a.length && a.every(nonEmpty),
      )
    );
  return nonEmpty(r);
}
export function validCourse(c: CourseData): boolean {
  if (!c || c.schema !== 1 || !Array.isArray(c.events)) return false;
  const seen = new Set<string>();
  return c.events.every((e) => {
    if (
      !e ||
      ![e.submissionId, e.id, e.code, e.context, e.skillId, e.at].every(
        nonEmpty,
      ) ||
      seen.has(e.submissionId)
    )
      return false;
    seen.add(e.submissionId);
    return (
      Number.isSafeInteger(e.version) &&
      e.version >= 1 &&
      e.skillId.startsWith("course.") &&
      Number.isFinite(Date.parse(e.at)) &&
      [1, 2, 3].includes(e.grade) &&
      (e.term === e.grade + "-1" || e.term === e.grade + "-2") &&
      Array.isArray(e.support) &&
      e.support.every((s) => s === "hint" || s === "readAloud") &&
      ["independent", "assisted", "wrong", "shown", "observed"].includes(
        e.outcome,
      ) &&
      validResponse(e)
    );
  });
}
export function summary(events: CourseEvent[]) {
  const count = (outcome: Outcome) =>
    events.filter((e) => e.outcome === outcome).length;
  const independent = count("independent"),
    assisted = count("assisted"),
    wrong = count("wrong");
  return {
    independent,
    assisted,
    wrong,
    shown: count("shown"),
    graded: independent + assisted + wrong,
    alone: events.filter(
      (e) => e.outcome === "observed" && e.response === "alone",
    ).length,
    help: events.filter(
      (e) => e.outcome === "observed" && e.response === "help",
    ).length,
  };
}
export function transfers(events: CourseEvent[]) {
  const previous = new Map<string, string>(),
    result = new Set<string>();
  for (const e of events) {
    if (
      e.outcome === "independent" &&
      previous.has(e.skillId) &&
      previous.get(e.skillId) !== e.context
    )
      result.add(e.submissionId);
    previous.set(e.skillId, e.context);
  }
  return result;
}
