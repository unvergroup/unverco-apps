import { addDays, isIso } from "./dates.js";
import { stripInvisible } from "../../../core/sanitize.js";
import { LIBRARY } from "./library.js";

export const ICONS = Object.freeze(["sparkles", "sunrise", "target", "footprints", "glass-water", "book-open", "piggy-bank", "house", "palette", "heart-handshake",
  "flame", "heart", "star", "sun", "moon", "dumbbell", "coffee", "music", "camera", "pen-line", "leaf", "brain", "trophy", "bike"]);
export const COLORS = Object.freeze(["coral", "amber", "rose", "mint", "sky", "violet", "lime", "teal"]);
export const MISS_RULES = Object.freeze(["continue", "extend", "restart"]);
export const LIMITS = Object.freeze({ nameMax: 60, taskMax: 80, tasksMin: 1, tasksMax: 10, daysMin: 7, daysMax: 100, restMax: 14, startWindow: 30, certNameMax: 40 });

const len = (s) => [...s].length;

export function plainText(v) {
  if (typeof v !== "string") return null;
  return stripInvisible(v.replace(/[\r\n\t]+/g, " ")).replace(/ {2,}/g, " ").trim();
}

export function validateChallenge(input, { today } = {}) {
  const errors = {};
  const src = input ?? {};
  const name = plainText(src.name);
  if (name === null || name === "") errors.name = "nameRequired";
  else if (len(name) > LIMITS.nameMax) errors.name = "nameLong";

  const d = src.durationDays;
  const durationDays = Number.isInteger(d) && d >= LIMITS.daysMin && d <= LIMITS.daysMax ? d : null;
  if (durationDays === null) errors.durationDays = "duration";

  const tasks = [];
  if (!Array.isArray(src.tasks)) errors.tasks = "tasksRequired";
  else {
    const ids = new Set();
    let n = 0;
    for (const raw of src.tasks) {
      const obj = typeof raw === "string" ? { text: raw } : raw;
      const text = plainText(obj?.text);
      if (text === null) { errors.tasks = "taskText"; continue; }
      if (text === "") continue;
      if (len(text) > LIMITS.taskMax) { errors.tasks = "taskLong"; continue; }
      n++;
      let id = typeof obj.id === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(obj.id) ? obj.id : `t${n}`;
      if (ids.has(id)) { errors.tasks = "taskDuplicate"; continue; }
      ids.add(id);
      tasks.push({ id, text });
    }
    if (!errors.tasks && tasks.length < LIMITS.tasksMin) errors.tasks = "tasksRequired";
    if (tasks.length > LIMITS.tasksMax) errors.tasks = "tasksMany";
  }

  if (!ICONS.includes(src.icon)) errors.icon = "icon";
  if (!COLORS.includes(src.color)) errors.color = "color";

  const missRule = src.missRule === undefined ? "continue" : src.missRule;
  if (!MISS_RULES.includes(missRule)) errors.missRule = "missRule";

  let restAllowance = src.restAllowance;
  if (restAllowance === undefined) restAllowance = durationDays === null ? 0 : Math.min(LIMITS.restMax, Math.floor(durationDays / 7));
  if (!Number.isInteger(restAllowance) || restAllowance < 0 || restAllowance > LIMITS.restMax) errors.restAllowance = "restAllowance";

  const startDate = src.startDate;
  if (!isIso(startDate)) errors.startDate = "startDate";
  else if (today && isIso(today) && (startDate < addDays(today, -LIMITS.startWindow) || startDate > addDays(today, LIMITS.startWindow))) errors.startDate = "startWindow";

  const ok = Object.keys(errors).length === 0;
  return { ok, errors, value: { name: name ?? "", icon: src.icon, color: src.color, durationDays, tasks, startDate, missRule, restAllowance, templateId: typeof src.templateId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(src.templateId) && LIBRARY.some((x) => x.id === src.templateId) ? src.templateId : null } };
}

export function validateCertName(v) {
  const s = plainText(v ?? "");
  if (s === null || len(s) > LIMITS.certNameMax) return { ok: false, value: "" };
  return { ok: true, value: s };
}
