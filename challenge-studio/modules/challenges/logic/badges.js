import { summarize } from "./engine.js";

export const MILESTONES = Object.freeze([7, 14, 21, 30, 50, 75, 100]);
export const KINDS = Object.freeze(["first", "comeback", ...MILESTONES.map((n) => `m${n}`), "finish"]);

const have = (existing, c, kind) => existing.some((e) => e.challengeId === c.id && e.attempt === c.attempt && e.kind === kind);

export function pendingCelebrations({ challenge: c, records, today, existing = [] }) {
  const s = summarize(c, records, today);
  const out = [];
  const add = (kind, on = today) => { if (!have(existing, c, kind)) out.push({ id: `cel-${c.id}-${c.attempt}-${kind}`, challengeId: c.id, attempt: c.attempt, kind, on }); };
  const cells = s.grid.filter((g) => g.date <= today);
  const firstDone = cells.findIndex((g) => g.status === "done");
  if (firstDone >= 0) add("first");
  const lastMissedAfterDone = (() => {
    let seenDone = false, seenMiss = false;
    for (const g of cells) {
      if (g.status === "done") { if (seenDone && seenMiss) return true; seenDone = true; }
      else if (g.status === "missed" && seenDone) seenMiss = true;
    }
    return false;
  })();
  if (lastMissedAfterDone) add("comeback");
  for (const n of MILESTONES) if (n <= c.durationDays && s.completed >= n) add(`m${n}`);
  if (s.state === "finished") add("finish", s.finishedOn);
  return out;
}

export function badgeBoard({ challenge: c, records, today, existing = [] }) {
  const s = summarize(c, records, today);
  const earned = existing.filter((e) => e.challengeId === c.id && e.attempt === c.attempt);
  const n = MILESTONES.find((m) => m <= c.durationDays && m > s.completed);
  return { earned, next: n ? { kind: `m${n}`, remaining: n - s.completed } : null };
}
