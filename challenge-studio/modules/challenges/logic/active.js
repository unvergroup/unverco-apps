export const MAX_ACTIVE = 10;
export const MAX_TOTAL = 200;
export const DEMO_MAX_ACTIVE = 1;

export const activeOf = (list) => list.filter((c) => c.status === "active").sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

export function canStart(list, { mode = "full" } = {}) {
  const active = activeOf(list).length;
  if (mode !== "full" && active >= DEMO_MAX_ACTIVE) return { ok: false, reason: "demo_limit" };
  if (list.length >= MAX_TOTAL) return { ok: false, reason: "total_limit" };
  if (active >= MAX_ACTIVE) return { ok: false, reason: "active_limit" };
  return { ok: true };
}
