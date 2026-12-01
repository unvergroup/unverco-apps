import dictEn from "../../../locales/en.js";

export const CATEGORIES = Object.freeze([
  { id: "A", icon: "sparkles", color: "rose", nameKey: "cat.A" },
  { id: "B", icon: "sunrise", color: "amber", nameKey: "cat.B" },
  { id: "C", icon: "target", color: "coral", nameKey: "cat.C" },
  { id: "D", icon: "footprints", color: "mint", nameKey: "cat.D" },
  { id: "E", icon: "glass-water", color: "sky", nameKey: "cat.E" },
  { id: "F", icon: "book-open", color: "violet", nameKey: "cat.F" },
  { id: "G", icon: "piggy-bank", color: "lime", nameKey: "cat.G" },
  { id: "H", icon: "house", color: "teal", nameKey: "cat.H" },
  { id: "I", icon: "palette", color: "rose", nameKey: "cat.I" },
  { id: "J", icon: "heart-handshake", color: "coral", nameKey: "cat.J" },
]);

const ROWS = [
  ["A01", "A", 30, 5, "continue"],
  ["A02", "A", 14, 4, "continue"],
  ["A03", "A", 7, 5, "continue"],
  ["A04", "A", 30, 4, "continue"],
  ["A05", "A", 30, 3, "continue"],
  ["A06", "A", 21, 3, "continue"],
  ["A07", "A", 21, 4, "continue"],
  ["A08", "A", 14, 4, "continue"],
  ["B01", "B", 30, 5, "continue"],
  ["B02", "B", 21, 4, "continue"],
  ["B03", "B", 21, 4, "continue"],
  ["B04", "B", 14, 3, "continue"],
  ["B05", "B", 30, 3, "continue"],
  ["B06", "B", 7, 4, "continue"],
  ["C01", "C", 75, 6, "extend"],
  ["C02", "C", 75, 5, "continue"],
  ["C03", "C", 30, 3, "continue"],
  ["C04", "C", 7, 3, "continue"],
  ["C05", "C", 30, 3, "continue"],
  ["C06", "C", 21, 3, "continue"],
  ["D01", "D", 30, 3, "continue"],
  ["D02", "D", 30, 3, "continue"],
  ["D03", "D", 30, 2, "continue"],
  ["D04", "D", 100, 2, "continue"],
  ["D05", "D", 30, 3, "continue"],
  ["D06", "D", 14, 2, "continue"],
  ["E01", "E", 30, 3, "continue"],
  ["E02", "E", 30, 3, "continue"],
  ["E03", "E", 21, 3, "continue"],
  ["E04", "E", 30, 3, "continue"],
  ["E05", "E", 30, 2, "continue"],
  ["E06", "E", 14, 3, "continue"],
  ["F01", "F", 30, 2, "continue"],
  ["F02", "F", 7, 2, "continue"],
  ["F03", "F", 30, 3, "continue"],
  ["F04", "F", 30, 3, "continue"],
  ["F05", "F", 21, 2, "continue"],
  ["F06", "F", 30, 2, "continue"],
  ["F07", "F", 100, 2, "continue"],
  ["G01", "G", 30, 3, "continue"],
  ["G02", "G", 7, 3, "continue"],
  ["G03", "G", 30, 2, "continue"],
  ["G04", "G", 30, 2, "continue"],
  ["G05", "G", 14, 2, "continue"],
  ["G06", "G", 14, 2, "continue"],
  ["H01", "H", 30, 3, "continue"],
  ["H02", "H", 21, 3, "continue"],
  ["H03", "H", 14, 3, "continue"],
  ["H04", "H", 30, 2, "continue"],
  ["H05", "H", 14, 3, "continue"],
  ["I01", "I", 30, 2, "continue"],
  ["I02", "I", 30, 2, "continue"],
  ["I03", "I", 30, 3, "continue"],
  ["I04", "I", 30, 2, "continue"],
  ["I05", "I", 30, 2, "continue"],
  ["I06", "I", 21, 3, "continue"],
  ["J01", "J", 21, 2, "continue"],
  ["J02", "J", 30, 2, "continue"],
  ["J03", "J", 14, 2, "continue"],
  ["J04", "J", 14, 2, "continue"],
  ["J05", "J", 7, 2, "continue"],
]

export const LIBRARY = Object.freeze(ROWS.map(([id, category, days, taskCount, missRule]) => {
  const cat = CATEGORIES.find((c) => c.id === category);
  return Object.freeze({ id, category, days, taskCount, icon: cat.icon, color: cat.color, missRule, restAllowance: Math.floor(days / 7) });
}));

export function resolveTemplate(id, dict, fallback = dictEn) {
  const x = LIBRARY.find((q) => q.id === id);
  if (!x) return null;
  const get = (k) => dict?.[k] || fallback?.[k] || "";
  return { id, category: x.category, name: get(`lib.${id}.name`), durationDays: x.days, tasks: Array.from({ length: x.taskCount }, (_, i) => get(`lib.${id}.t${i + 1}`)), icon: x.icon, color: x.color, missRule: x.missRule, restAllowance: x.restAllowance };
}

export function templateToChallenge(id, dict, { today, startDate } = {}) {
  const t = resolveTemplate(id, dict);
  if (!t) return null;
  return { templateId: id, name: t.name, icon: t.icon, color: t.color, durationDays: t.durationDays, tasks: t.tasks.map((text, i) => ({ id: `t${i + 1}`, text })),
    startDate: startDate ?? today, missRule: t.missRule, restAllowance: t.restAllowance };
}

export function searchLibrary({ category, days, query } = {}, dict, fallback = dictEn) {
  const q = String(query ?? "").trim().toLowerCase();
  return LIBRARY.filter((x) => (!category || x.category === category) && (!days || x.days === days)).filter((x) => {
    if (!q) return true;
    const t = resolveTemplate(x.id, dict, fallback);
    return [t.name, ...t.tasks].some((s) => s.toLowerCase().includes(q));
  }).map((x) => x.id);
}

export function tplRuleText(ctx, rest) {
  return rest === 0 ? ctx.t("detail.tplRule.none") : ctx.tn("detail.tplRule", rest, { rest });
}
