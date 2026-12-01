import { addDays, diffDays, eachDay } from "./dates.js";

export class EngineError extends Error {
  constructor(code, message) { super(message ?? code); this.name = "EngineError"; this.code = code; }
}

const taskIds = (c) => new Set(c.tasks.map((t) => t.id));
export const recordId = (c, date) => `d-${c.id}-${c.attempt}-${date}`;
const mine = (c, records) => records.filter((r) => r.challengeId === c.id && r.attempt === c.attempt);
const byDate = (c, records) => new Map(mine(c, records).map((r) => [r.date, r]));
const doneCount = (c, r) => (r ? r.doneTaskIds.filter((id) => c.tasks.some((t) => t.id === id)).length : 0);

export function dayStatus(c, r, date, today) {
  if (date > today) return "future";
  if (r && r.rest) return "rest";
  const n = doneCount(c, r);
  if (n > 0 && n >= c.tasks.length) return "done";
  if (n > 0) return "partial";
  return date === today ? "today" : "missed";
}

const counts = (s) => s === "done" || s === "rest";

export function summarize(c, records, today) {
  const recs = byDate(c, records);
  const N = c.durationDays;
  const start = c.startDate;
  const lastDay = today < start ? null : today;
  const statusOf = (date) => dayStatus(c, recs.get(date), date, today);

  const doneDates = [];
  const restCount = [];
  const missed = [];
  if (lastDay) for (const date of eachDay(start, lastDay)) {
    const s = statusOf(date);
    if (counts(s)) doneDates.push(date);
    if (s === "rest") restCount.push(date);
    if (s === "missed") missed.push(date);
  }
  let endDate = addDays(start, N - 1);
  let finishedOn = null;
  if (c.missRule === "extend") {
    if (doneDates.length >= N) {
      finishedOn = doneDates[N - 1];
      endDate = finishedOn;
    } else {
      endDate = addDays(start, N - 1 + missed.length);
    }
  } else if (doneDates.length >= N) {
    finishedOn = doneDates[N - 1];
  } else if (today > endDate) {
    finishedOn = endDate;
  }
  const finished = finishedOn !== null;
  const effMissed = finished ? missed.filter((d) => d <= finishedOn) : missed;
  const completed = finished ? doneDates.filter((d) => d <= finishedOn).length : doneDates.length;
  const restDays = finished ? restCount.filter((d) => d <= finishedOn).length : restCount.length;
  const doneOnly = doneDates.length - restCount.length;

  const raw = diffDays(start, today) + 1;
  const totalDays = diffDays(start, endDate) + 1;
  const state = today < start ? "upcoming" : finished ? "finished" : "active";

  let streak = 0;
  if (state !== "upcoming") {
    let d = statusOf(today) === "done" ? today : addDays(today, -1);
    for (; d >= start; d = addDays(d, -1)) {
      const s = statusOf(d);
      if (s === "done") streak++;
      else if (s === "rest") continue;
      else break;
    }
  }

  const prompt = c.missRule === "restart" && state === "active" && effMissed.length
    ? { kind: "restart", missedDates: effMissed.slice(), firstMissedDay: diffDays(start, effMissed[0]) + 1 }
    : null;

  const gridEnd = state === "upcoming" ? addDays(start, N - 1) : endDate;
  const grid = eachDay(start, gridEnd).map((date, i) => ({ date, day: i + 1, status: statusOf(date) }));

  return {
    today, state, attempt: c.attempt,
    dayNumber: state === "upcoming" ? 0 : Math.min(Math.max(raw, 1), totalDays),
    totalDays, plannedDays: N, endDate, finishedOn,
    completed, doneDays: Math.max(0, finished ? completed - restDays : doneOnly), restDays,
    restLeft: Math.max(0, c.restAllowance - restDays),
    missed: effMissed, streak,
    progress: Math.min(100, Math.round((completed / N) * 100)),
    prompt, grid,
  };
}

function checkDate(c, records, date, today) {
  if (date > today) throw new EngineError("future_day", "That day hasn't arrived yet.");
  if (date < c.startDate) throw new EngineError("out_of_range", "Before the start date.");
  const s = summarize(c, records, today);
  if (s.state === "upcoming") throw new EngineError("future_day", "The challenge hasn't started yet.");
  if (date > s.endDate) throw new EngineError("out_of_range", "After the finish date.");
}

function put(c, records, date, patch) {
  const others = records.filter((r) => !(r.challengeId === c.id && r.attempt === c.attempt && r.date === date));
  const old = records.find((r) => r.challengeId === c.id && r.attempt === c.attempt && r.date === date);
  const next = { id: old?.id ?? recordId(c, date), challengeId: c.id, attempt: c.attempt, date, doneTaskIds: old?.doneTaskIds ?? [], rest: old?.rest ?? false, ...patch };
  const empty = next.doneTaskIds.length === 0 && !next.rest;
  if (!old && empty) return records.slice();
  return empty ? others : [...others, next].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function setTask(c, records, { date, taskId, checked, today }) {
  checkDate(c, records, date, today);
  if (!taskIds(c).has(taskId)) throw new EngineError("bad_task", "Unknown task.");
  const cur = records.find((r) => r.challengeId === c.id && r.attempt === c.attempt && r.date === date);
  const set = new Set(cur?.doneTaskIds ?? []);
  if (checked) set.add(taskId); else set.delete(taskId);
  const ordered = c.tasks.map((t) => t.id).filter((id) => set.has(id)).concat([...set].filter((id) => !taskIds(c).has(id)));
  return put(c, records, date, { doneTaskIds: ordered, rest: false });
}

export function setRest(c, records, { date, rest: on, today, force = false }) {
  checkDate(c, records, date, today);
  const recs = mine(c, records);
  const already = recs.some((r) => r.date === date && r.rest);
  if (on && !already && recs.filter((r) => r.rest).length >= c.restAllowance) throw new EngineError("rest_limit", `No rest days left. You set ${c.restAllowance} for this challenge.`);
  if (on && !force && recs.some((r) => r.date === date && !r.rest && r.doneTaskIds.length)) throw new EngineError("has_tasks", "This day has checked tasks. Using a rest day clears them.");
  return put(c, records, date, on ? { doneTaskIds: [], rest: true } : { rest: false });
}

export const keepGoing = (c) => ({ ...c, missRule: "continue" });

export const startOver = (c, today) => ({ ...c, attempt: c.attempt + 1, startDate: today, status: "active", finishedOn: "" });

export function attemptSummaries(c, records) {
  const out = [];
  for (let a = 1; a < c.attempt; a++) {
    const set = new Set(records.filter((r) => r.challengeId === c.id && r.attempt === a && (r.rest || (c.tasks.length > 0 && doneCount(c, r) >= c.tasks.length))).map((r) => r.date));
    out.push({ attempt: a, completed: set.size });
  }
  return out;
}
