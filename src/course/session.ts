import type { GameState, Grade } from "../learning.ts";
import type { Card, Subject, Term } from "./catalog.ts";
import { isDue } from "../review.ts";

export type Filter = { grade: Grade; term: Term | ""; subject: Subject | "" };
export const matches = (card: Card, f: Filter) =>
  card.grade === f.grade &&
  (!f.term || f.term === card.term) &&
  (!f.subject || f.subject === card.subject);
const byId = (a: Card, b: Card) => a.id.localeCompare(b.id);

export function plan(cards: Card[], f: Filter, state: GameState, now: Date) {
  const groups = new Map<string, Card[]>(),
    partner: Card[] = [];
  for (const c of cards.filter((c) => matches(c, f))) {
    if (c.route === "partner") {
      partner.push(c);
      continue;
    }
    if (!groups.has(c.skillId)) groups.set(c.skillId, []);
    groups.get(c.skillId)!.push(c);
  }
  const due: { card: Card; time: number }[] = [],
    fresh: Card[] = [];
  let next = Infinity;
  const last = new Map(state.course?.events.map((e) => [e.skillId, e]));
  for (const [skill, group] of groups) {
    const review = state.reviews[skill];
    group.sort(byId);
    if (!review) {
      const start = group.find((c) => c.usage === "start");
      if (start) fresh.push(start);
      continue;
    }
    const time = Date.parse(review.dueAt);
    if (!isDue(review, now)) {
      next = Math.min(next, time);
      continue;
    }
    const prev = last.get(skill);
    const card =
      group.find((c) => c.id !== prev?.id && c.context !== prev?.context) ??
      group[0];
    due.push({ card, time: Number.isFinite(time) ? time : -Infinity });
  }
  due.sort(
    (a, b) => a.time - b.time || a.card.skillId.localeCompare(b.card.skillId),
  );
  fresh.sort(
    (a, b) =>
      a.phase.localeCompare(b.phase) || a.skillId.localeCompare(b.skillId),
  );
  const ready = [...due.map((r) => r.card), ...fresh];
  return {
    ready,
    practice: ready.slice(0, 3),
    partner,
    next: Number.isFinite(next) ? new Date(next) : null,
    dueCount: Math.min(due.length, 3),
  };
}
export function shuffle<T>(list: readonly T[]) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
