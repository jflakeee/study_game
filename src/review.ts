import type {Rating,Review} from './learning.ts';
/** Transparent MVP scheduling heuristic, not Anki FSRS. Calendar days are UTC-based. */
const MAX_INTERVAL_DAYS = 6; // Guest progress expires after seven inactive days.
const MAX_REPETITIONS = 1000000;
export function scheduleReview(previous: Review | undefined, skillId: string, rating: Rating, now: Date): Review {
  if (!Number.isFinite(now.getTime())) throw new Error('Invalid review date');
  const oldRepetitions = Number.isSafeInteger(previous?.repetitions) ? Math.max(0, previous!.repetitions) : 0;
  const repetitions = rating === 'again' ? 0 : Math.min(MAX_REPETITIONS, oldRepetitions + 1);
  const storedDays = previous?.intervalDays;
  const previousDays = Number.isSafeInteger(storedDays) ? Math.min(MAX_INTERVAL_DAYS, Math.max(0, storedDays!)) : 0;
  const proposedDays = rating === 'again' ? 1 : rating === 'hard' ? Math.max(1, Math.round(previousDays * 1.2) || 1) : rating === 'good' ? (previousDays ? Math.max(previousDays+1,Math.round(previousDays*2.2)) : 1) : (previousDays ? Math.max(previousDays+2,Math.round(previousDays*3)) : 3);
  const intervalDays = Math.min(MAX_INTERVAL_DAYS, proposedDays);
  const due = new Date(now.getTime() + intervalDays * 86400000);
  if (!Number.isFinite(due.getTime())) throw new Error('Invalid next review date');
  const dueAt = due.toISOString();
  return {skillId,repetitions,intervalDays,dueAt,lastRating:rating};
}
export function isDue(review: Review | undefined, now: Date): boolean {
  if (!review) return true;
  const dueTime = Date.parse(review.dueAt);
  return !Number.isFinite(dueTime) || dueTime <= now.getTime();
}
