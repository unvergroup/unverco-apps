import { EngineError } from "./logic/engine.js";
import { LIBRARY } from "./logic/library.js";
import { LANG_NAMES, LANGS } from "../../core/i18n.js";
import { iosBrowserTab } from "../../core/pwa.js";
import { animateRing, announce, buildTicks, flameSvg, fxNow, ringEl, setRing, sparkle } from "./fx.js";
import { btn, emptyBlock, h, ic, rise, streakText, TASK_ICONS, TINTS, topbar } from "./ui.js";

export const QUICK = Object.freeze(["A01", "F01", "B01"]);

const statusOfToday = (s) => s.grid.find((g) => g.date === s.today)?.status ?? "future";

export function renderToday(ctx) {
  const { t, tn, i18n, model } = ctx;
  const screen = h("div", { class: "screen enter" });
  const act = model.active();
  screen.append(topbar(ctx));
  if (!act.length) { screen.append(model.state.challenges.length ? idleState(ctx) : firstRun(ctx, screen)); return screen; }
  let c = act.find((x) => x.id === ctx.sel) ?? act[0];
  ctx.sel = c.id;
  const s = model.summary(c);
  const rec = model.todayRecord(c);
  const doneIds = new Set(rec?.doneTaskIds ?? []);
  const isRest = Boolean(rec?.rest);
  const upcoming = s.state === "upcoming";

  const top = h("div", { class: "today-top" }, h("div", {},
    h("p", { class: "eyebrow", text: i18n.formatDate(s.today, { weekday: "long", month: "long", day: "numeric" }) }),
    upcoming
      ? h("h1", { class: "h-xl h1focus", id: "h-today", tabindex: "-1" }, h("span", { class: "of", text: tn("today.startsIn", Math.max(1, Math.round((Date.parse(`${c.startDate}T12:00:00Z`) - Date.parse(`${s.today}T12:00:00Z`)) / 86400000))) }))
      : h("h1", { class: "h-xl h1focus", id: "h-today", tabindex: "-1" }, t("today.dayWord"), " ", h("span", { class: "num", id: "tDayN", text: String(s.dayNumber) }), " ", h("span", { class: "of", text: t("today.ofTotal", { n: s.totalDays }) }))));
  screen.append(rise(top, 0));

  if (act.length > 1) {
    const chips = h("div", { class: "chips", role: "group", "aria-label": t("today.switch") });
    for (const a of act) chips.append(h("button", { type: "button", class: "fchip", "aria-pressed": String(a.id === c.id), text: a.name, on: { click: () => { ctx.sel = a.id; ctx.refresh(); } } }));
    screen.append(rise(chips, 0));
    ctx.after(() => { const on = chips.querySelector('[aria-pressed="true"]'); if (on && chips.scrollWidth > chips.clientWidth) chips.scrollLeft = Math.max(0, on.getBoundingClientRect().left - chips.getBoundingClientRect().left + chips.scrollLeft - (chips.clientWidth - on.offsetWidth) / 2); });
  }

  const streakB = h("b", { class: "num", id: "tStreakN", text: String(s.streak) });
  const streakL = h("small", { id: "tStreakL", text: s.streak === 0 ? t("today.startStreak") : tn("today.streakLabel", s.streak) });
  const fl = flameSvg();
  const streak = h("div", { class: `streak${s.streak === 0 ? " out" : ""}`, id: "tStreak", role: "img", "aria-label": streakText(ctx, s.streak) }, fl, h("div", {}, streakB, streakL));
  const dot = h("i", { class: "dot", "data-c": c.color });
  const cbtn = h("a", { class: "cbtn", href: `#/c/${c.id}` }, dot, h("span", { text: c.name }), ic("right"));
  const center = h("div", { class: "ring-c", "aria-hidden": "true" }, h("span", { class: "ring-k", text: t("today.completed") }), h("span", { class: "ring-n num", "data-n": "", text: "0" }), h("span", { class: "ring-s" }, tn("today.ofDays", s.plannedDays)));
  const ring = ringEl({ ticks: true, center });
  ring.id = "tRing"; ring.setAttribute("role", "img");
  const ringLabel = (x) => tn("today.ringLabel", x.plannedDays, { done: x.completed, total: x.plannedDays });
  ring.setAttribute("aria-label", ringLabel(s));
  buildTicks(ring.querySelector(".ring-ticks"), s.plannedDays, s.completed);
  const pct = h("b", { class: "num", id: "tPct", text: i18n.pct(s.progress) });
  const left = h("b", { class: "num", id: "tLeft", text: String(Math.max(0, s.plannedDays - s.completed)) });
  const restStat = h("b", { class: "num", id: "tRest", text: `${s.restDays}/${c.restAllowance}` });
  const hero = h("div", { class: "card hero" },
    h("div", { class: "hero-top" }, cbtn, streak), ring,
    h("div", { class: "hstats" },
      h("div", { class: "hstat" }, pct, h("span", { text: t("today.pct") })),
      h("div", { class: "hstat" }, left, h("span", { text: t("today.toGo") })),
      h("div", { class: "hstat" }, restStat, h("span", { text: t("today.restDays") }))));
  screen.append(rise(hero, 1));
  ctx.after(() => { setRing(ring, 0, s.plannedDays); animateRing(ring, 0, s.completed, s.plannedDays, 1000); if (s.streak > 0 && fxNow() === "full") { fl.classList.add("flick"); } });

  if (s.prompt) screen.append(rise(promptBox(ctx, c, s), 2));
  const nudge = model.nudge();
  if (nudge.show) screen.append(rise(nudgeBox(ctx, nudge), 2));

  const list = h("ul", { class: "tlist", id: "tList" });
  const cnt = h("span", { class: "cnt num", id: "tCnt" });
  const bar = h("i", { id: "tBar" });
  const paintCount = () => {
    const n = c.tasks.filter((x) => doneIds.has(x.id)).length;
    cnt.textContent = n === c.tasks.length ? t("today.allDone") : t("today.nOfM", { n, m: c.tasks.length });
    bar.style.width = `${(n / c.tasks.length) * 100}%`;
  };
  const paint = (r) => {
    ring.setAttribute("aria-label", ringLabel(r));
    pct.textContent = i18n.pct(r.progress); left.textContent = String(Math.max(0, r.plannedDays - r.completed)); restStat.textContent = `${r.restDays}/${c.restAllowance}`;
    streakB.textContent = String(r.streak); streakL.textContent = r.streak === 0 ? t("today.startStreak") : tn("today.streakLabel", r.streak);
    streak.classList.toggle("out", r.streak === 0);
    streak.setAttribute("aria-label", streakText(ctx, r.streak));
    buildTicks(ring.querySelector(".ring-ticks"), r.plannedDays, r.completed);
    const d = screen.querySelector("#tDayN"); if (d) d.textContent = String(r.dayNumber);
  };
  c.tasks.forEach((task, i) => {
    const done = doneIds.has(task.id);
    const tile = h("span", { class: "tile", "data-t": String(i) }, ic(TASK_ICONS[i % TASK_ICONS.length]));
    tile.style.background = TINTS[i % TINTS.length];
    const ts = h("span", { class: "ts", text: done ? t("today.done") : isRest ? t("today.taskResting") : t("today.tapToCheck") });
    const ck = h("span", { class: "ck" });
    const check = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    check.setAttribute("viewBox", "0 0 24 24"); check.setAttribute("aria-hidden", "true");
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", "M5 12.5l4.5 4.5L19 7.5"); check.append(p); ck.append(check);
    const b = h("button", { class: "task", type: "button", "aria-pressed": String(done), "data-task": task.id, "data-keep-pos": "", disabled: upcoming || isRest },
      tile, h("span", { class: "tx" }, h("span", { class: "tt", text: task.text }), ts), ck);
    b.addEventListener("click", async () => {
      const was = doneIds.has(task.id), wasDay = c.tasks.every((x) => doneIds.has(x.id));
      try {
        const res = await model.toggleTask(c, s.today, task.id, !was);
        if (!screen.querySelector("#backupNudge") && model.nudge().show) { const nb = rise(nudgeBox(ctx, model.nudge()), 2); sect.before(nb); }
        was ? doneIds.delete(task.id) : doneIds.add(task.id);
        b.setAttribute("aria-pressed", String(!was)); ts.textContent = !was ? t("today.done") : t("today.tapToCheck");
        paintCount();
        if (!was) sparkle(ck);
        const now = c.tasks.every((x) => doneIds.has(x.id));
        const r = res.summary;
        if (now && !wasDay) completeDay(ctx, c, res, ring, paint, fl, s.completed);
        else { setRing(ring, r.completed, r.plannedDays); paint(r); if (wasDay && !now) announce(tn("today.unmarked", r.plannedDays, { n: r.dayNumber, done: r.completed, total: r.plannedDays })); }
        if (r.state === "finished" && !(now && !wasDay)) ctx.refresh();
      } catch (e) { ctx.fail(e); }
    });
    list.append(h("li", {}, b));
  });
  paintCount();
  const tasksHead = h("div", { class: "tasks-h" }, h("h2", { class: "h-md", text: t("today.tasks") }), cnt);
  const sect = h("div", {}, tasksHead, h("div", { class: "mbar", "aria-hidden": "true" }, bar));
  if (upcoming) sect.append(h("p", { class: "banner", text: t("today.upcomingNote", { date: i18n.formatDate(c.startDate) }) }));
  if (isRest) sect.append(h("div", { class: "banner", id: "restNote" }, h("b", { text: t("today.restToday") }), h("p", { class: "hint", text: t("today.restKept") }),
    h("div", { class: "row" }, btn(t("today.cancelRest"), { variant: "s", glyph: "undo", id: "cancelRest", onClick: () => act2(ctx, () => model.setRest(c, s.today, false), t("today.restCancelled")) }))));
  sect.append(list);
  if (!upcoming && !isRest && statusOfToday(s) !== "done") {
    const rb = h("button", { class: "restbtn", type: "button", id: "restBtn" }, ic("moon"), t("today.takeRest"));
    rb.addEventListener("click", () => useRest(ctx, c, s.today));
    sect.append(rb);
  }
  screen.append(rise(sect, 2));

  const fin = finishedBox(ctx, false);
  if (fin) screen.append(rise(fin, 3));
  return screen;
}

function finishedBox(ctx, open) {
  const { t, tn, model } = ctx;
  const fin = model.finished();
  if (!fin.length) return null;
  return h("details", { class: "card fair", id: "finishedBox", open: open ? "" : undefined }, h("summary", { class: "h-md", text: t("today.finished") }),
    h("ul", { class: "attempts" }, fin.map((f) => { const fs = model.summary(f); return h("li", {}, h("a", { href: `#/c/${f.id}`, text: `${f.name}: ${tn("today.result", fs.plannedDays, { n: fs.completed, m: fs.plannedDays })}` })); })));
}

function idleState(ctx) {
  const { t } = ctx;
  const wrap = h("div", { class: "welcome", id: "idleState" });
  const empty = emptyBlock({ h1: true, title: t("today.idleTitle"), text: t("today.idleText") });
  empty.querySelector("p").classList.add("lead");
  wrap.append(empty);
  const fin = finishedBox(ctx, true);
  if (fin) wrap.append(fin);
  wrap.append(h("div", { class: "actions-row" },
    h("a", { class: "btn btn-p", href: "#/library", id: "pickNew" }, ic("grid"), h("span", { text: t("today.pickNew") })),
    btn(t("today.buildOwn"), { variant: "s", glyph: "plus", id: "buildOwn", onClick: () => ctx.openEditor({ mode: "new" }) })));
  return wrap;
}

async function act2(ctx, fn, okMsg) {
  try { await fn(); if (okMsg) ctx.toast(okMsg, { kind: "success" }); ctx.refresh(); } catch (e) { ctx.fail(e); }
}

export async function useRest(ctx, c, date) {
  const { t, model } = ctx;
  try {
    let res;
    try { res = await model.setRest(c, date, true); }
    catch (e) {
      if (!(e instanceof EngineError) || e.code !== "has_tasks") throw e;
      const n = model.recordFor(c, date)?.doneTaskIds.length ?? 0;
      const ok = await ctx.confirm({ title: t("rest.confirmTitle"), message: ctx.tn("rest.confirmBody", n), confirmLabel: t("rest.confirmOk"), danger: false });
      if (!ok) return;
      res = await model.setRest(c, date, true, true);
    }
    const left = res.summary.restLeft;
    ctx.toast(t("today.restSaved", { n: left }), { kind: "success", ms: 6000, action: { id: "toast-undo", label: t("common.undo"), onClick: async () => { await model.undo(); ctx.refresh(); } } });
    announce(t("today.restSaved", { n: left }));
    ctx.refresh();
  } catch (e) { ctx.fail(e); }
}

function completeDay(ctx, c, res, ring, paint, fl, prev) {
  const sum = res.summary;
  paint(sum);
  animateRing(ring, prev, sum.completed, sum.plannedDays, 700);
  if (sum.streak > 0 && fxNow() === "full") { fl.classList.remove("flick"); void fl.getBoundingClientRect(); fl.classList.add("flick"); }
  ctx.onDayComplete(c, res, ring);
}

function promptBox(ctx, c, s) {
  const { t, model } = ctx;
  const first = s.prompt.missedDates[0];
  const box = h("div", { class: "banner banner-warn", id: "missPrompt", role: "group", "aria-label": t("miss.restart.title", { n: s.prompt.firstMissedDay }) },
    h("b", { text: t("miss.restart.title", { n: s.prompt.firstMissedDay }) }),
    h("p", { class: "hint", text: ctx.tn("miss.completed", s.completed) }));
  const row = h("div", { class: "actions-row" });
  row.append(btn(t("miss.restart.checkNow"), { variant: "s", cls: "sm", id: "miss-check", onClick: () => ctx.openDaySheet(c, first) }));
  if (s.restLeft > 0) row.append(btn(t("miss.restart.useRest"), { variant: "s", cls: "sm", id: "miss-rest", onClick: () => useRest(ctx, c, first) }));
  row.append(btn(t("miss.restart.keepGoing"), { variant: "s", cls: "sm", id: "miss-keep", onClick: () => act2(ctx, () => model.keepGoing(c)) }));
  row.append(btn(t("miss.restart.startOver"), { variant: "g", cls: "sm", id: "miss-over", onClick: async () => {
    if (await ctx.confirm({ title: t("miss.restart.startOver"), message: t("miss.startOverBody"), confirmLabel: t("miss.restart.startOver"), danger: true })) act2(ctx, () => model.startOver(c));
  } }));
  box.append(row);
  return box;
}

function nudgeBox(ctx, n) {
  const { t, model } = ctx;
  return h("div", { class: "banner", id: "backupNudge" }, h("p", { text: n.daysAgo === null ? t("nudge.never") : ctx.tn("nudge.backup", n.daysAgo) }),
    h("div", { class: "row" },
      btn(t("settings.backupNow"), { variant: "s", cls: "sm", id: "nudge-backup", onClick: () => ctx.backupNow({ includePhotos: true }) }),
      btn(t("nudge.later"), { variant: "g", cls: "sm", id: "nudge-later", onClick: async () => { await model.savePrefs({ backupNudgeSnoozedUntil: new Date(Date.now() + 86400000).toISOString() }); ctx.refresh(); } })));
}

function firstRun(ctx, screen) {
  const { t, i18n, model } = ctx;
  const wrap = h("div", { class: "welcome" });
  const pick = h("select", { id: "lang-pick", "aria-label": t("settings.language") }, LANGS.map((l) => h("option", { value: l, text: LANG_NAMES[l], selected: l === i18n.lang })));
  pick.addEventListener("change", () => ctx.setLang(pick.value));
  const quick = h("div", { class: "qs", id: "quickStart" }, QUICK.map((id) => {
    const lib = LIBRARY.find((x) => x.id === id);
    const name = ctx.dict[`lib.${id}.name`] || ctx.dictEn[`lib.${id}.name`];
    const r = ringEl({ mini: true }); r.dataset.zero = "1"; r.style.setProperty("--p", "0");
    const b = h("button", { class: "cont", type: "button", "data-quick": id }, r, h("span", { class: "tx" }, h("span", { class: "tt", text: name }), h("span", { class: "ts", text: ctx.tn("libx.meta", lib.taskCount, { days: lib.days, tasks: lib.taskCount }) })), h("span", { class: "chip", text: t("today.start") }));
    b.addEventListener("click", async () => {
      try {
        const rec = await model.quickStart(id, ctx.dict);
        ctx.sel = rec.id;
        ctx.toast(t("today.started", { name: rec.name }), { kind: "success" });
        await model.savePrefs({ onboarded: true });
        ctx.go("#/today"); ctx.refresh();
      } catch (e) { ctx.fail(e); }
    });
    return b;
  }));
  const empty = emptyBlock({ h1: true, title: t("today.firstTitle"), text: t("today.firstText"), children: [quick] });
  empty.querySelector("p").classList.add("lead");
  wrap.append(h("div", { class: "lang-pick" }, h("label", { for: "lang-pick", class: "lbl2", text: t("settings.language") }), pick), empty,
    h("div", { class: "actions-row" },
      h("a", { class: "btn btn-s", href: "#/library", id: "browse61" }, ic("grid"), h("span", { text: t("today.browse", { n: LIBRARY.length }) })),
      btn(t("today.buildOwn"), { variant: "s", glyph: "plus", id: "buildOwn", onClick: () => ctx.openEditor({ mode: "new" }) }),
      btn(t("today.restore"), { variant: "g", glyph: "upload", id: "restoreFirst", onClick: () => ctx.restoreFlow() })));
  if (iosBrowserTab()) wrap.append(h("p", { class: "banner banner-warn", id: "iosBox", text: t("today.iosHome") }));
  void screen;
  return wrap;
}
