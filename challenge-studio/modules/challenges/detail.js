import { LIBRARY, resolveTemplate, tplRuleText } from "./logic/library.js";
import { btn, emptyBlock, h, ic, level, rise, segment, streakText, topbar } from "./ui.js";

export const RULE_OF = Object.freeze({ strict: "restart", fair: "extend", gentle: "continue" });
const RULE_KEY = Object.freeze({ restart: "strict", extend: "fair", continue: "gentle" });

export function dayEndLabel(ctx, hour) {
  if (hour === 0) return ctx.t("settings.midnight");
  return new Intl.DateTimeFormat(`${ctx.i18n.locale}-u-nu-latn`, { hour: "numeric", minute: "2-digit" }).format(new Date(2027, 0, 1, hour, 0));
}

export function backTarget(ctx) {
  const k = ["today", "photos", "share"].includes(ctx.from) ? ctx.from : "library";
  return { href: `#/${k}`, label: ctx.t(k === "library" ? "nav.explore" : `nav.${k}`) };
}

export function renderChallenge(ctx, id) {
  const { t, i18n, model } = ctx;
  const c = model.get(id);
  const screen = h("div", { class: "screen enter" });
  screen.append(topbar(ctx, { back: backTarget(ctx) }));
  if (!c) { screen.append(emptyBlock({ h1: true, title: t("detail.notFound"), children: [h("a", { class: "btn btn-p", href: "#/library", text: t("nav.explore") })] })); return screen; }
  ctx.sel = c.status === "active" ? c.id : ctx.sel;
  const s = model.summary(c);
  const recs = model.recordsOf(c).filter((r) => r.attempt === c.attempt);
  const done = s.completed;
  const eyebrow = c.status === "archived" ? t("detail.archived") : s.state === "finished" ? t("detail.finishedLabel") : s.state === "upcoming" ? t("detail.upcoming") : t("detail.active");

  const hero = h("div", { class: `dhero${c.durationDays >= 75 ? " darkc" : ""}`, "data-c": c.color },
    h("p", { class: "eyebrow", text: eyebrow }),
    h("h1", { class: "h-lg h1focus", id: "h-det", tabindex: "-1", text: c.name }),
    h("p", { text: ctx.tn("detail.sub", c.tasks.length, { date: i18n.formatDate(c.startDate, { month: "short", day: "numeric" }) }) }));
  const bar = h("i"); bar.style.width = `${(done / s.plannedDays) * 100}%`;
  hero.append(h("div", { class: "dbar", "aria-hidden": "true" }, bar), h("div", { class: "dmeta" }, h("span", { text: ctx.tn("detail.daysDone", s.plannedDays, { n: done, m: s.plannedDays }) }), h("span", { text: t("detail.toGo", { n: Math.max(0, s.plannedDays - done) }) })));
  screen.append(rise(hero, 0));

  const info = h("p", { class: "dinfo", id: "dInfo", "aria-live": "polite", text: t("detail.tapDay") });
  const grid = h("div", { class: "dgrid", id: "dGrid", role: "group", "aria-label": t("detail.gridLabel") });
  const label = (g, rec) => {
    const date = i18n.formatDate(g.date, { month: "long", day: "numeric" });
    const st = g.status === "done" ? t("day.done") : g.status === "partial" ? ctx.tn("day.partial", c.tasks.length, { n: rec?.doneTaskIds.length ?? 0, m: c.tasks.length }) : g.status === "rest" ? t("day.rest") : g.status === "missed" ? t("day.missed") : g.status === "today" ? t("day.today") : t("day.future");
    return { aria: t("day.aria", { n: g.day, date, status: st }), st };
  };
  s.grid.forEach((g, i) => {
    const rec = recs.find((r) => r.date === g.date);
    const { aria, st } = label(g, rec);
    const cls = g.status === "done" ? "done" : g.status === "rest" ? "rest" : g.status === "today" ? "today" : g.status === "partial" ? "partial" : g.status === "missed" ? "missed" : "future";
    const b = h("button", { type: "button", class: `day ${cls}`, "data-d": String(g.day), "data-date": g.date, "data-status": g.status, "aria-label": aria, disabled: g.status === "future" || c.status === "archived" },
      g.status === "rest" ? ic("moon", "", 12) : null, g.status === "done" ? ic("check", "", 12) : null,
      h("span", { class: "num", text: String(g.day) }), g.status === "partial" ? h("span", { class: "tiny", text: `${rec.doneTaskIds.length}/${c.tasks.length}` }) : null);
    b.style.setProperty("--i", String(Math.min(i, 40)));
    b.addEventListener("click", () => { info.textContent = i18n.lang === "zh" ? `${t("day.line", { n: g.day })}${st}。` : `${t("day.line", { n: g.day })} ${st}.`; ctx.openDaySheet(c, g.date, b); });
    grid.append(b);
  });
  const legend = h("div", { class: "legend", "aria-hidden": "true" },
    h("span", {}, h("i", { class: "lg-done" }), t("day.done")), h("span", {}, h("i", { class: "lg-rest" }), t("day.rest")), h("span", {}, h("i", { class: "lg-missed" }), t("day.missed")), h("span", {}, h("i", { class: "lg-today" }), t("day.today")), h("span", {}, h("i", { class: "lg-future" }), t("day.future")));
  const secH = h("div", { class: "sec-h" }, h("h2", { class: "h-md", text: ctx.tn("detail.yourDays", s.totalDays) }), h("span", { class: "chip" }, ic("flame", "", 16), streakText(ctx, s.streak)));
  screen.append(rise(h("div", {}, secH, grid, legend, info), 1));

  const hr = model.state.prefs.dayEndHour;
  const endTxt = dayEndLabel(ctx, hr);
  const fLeft = h("b", { class: "num", id: "fLeft" });
  const fBar = h("i");
  const clock = h("div", { class: "fclock" },
    h("div", { class: "l" }, h("span", {}, t("detail.closesAt", { n: s.dayNumber || 1 }), " ", h("b", { id: "fEnd", text: endTxt })), fLeft),
    h("div", { class: "bar", "aria-hidden": "true" }, fBar), h("div", { class: "ends" }, h("span", { text: t("detail.opened", { time: endTxt }) }), h("span", { text: t("detail.closes", { time: endTxt }) })));
  const tick = () => {
    const now = new Date(), end = new Date(now); end.setHours(hr, 0, 0, 0); if (end <= now) end.setDate(end.getDate() + 1);
    const start = new Date(end); start.setDate(start.getDate() - 1);
    const left = end - now;
    fLeft.textContent = t("detail.left", { h: Math.floor(left / 3600000), m: String(Math.floor((left % 3600000) / 60000)).padStart(2, "0") });
    fBar.style.width = `${(((now - start) / (end - start)) * 100).toFixed(1)}%`;
  };
  tick(); ctx.interval(tick, 60000);
  const pips = h("span", { class: "pips", "aria-hidden": "true" }, Array.from({ length: Math.min(c.restAllowance, 14) }, (_, i) => h("i", { class: i < s.restDays ? "on" : "" })));
  const ruleDesc = h("p", { class: "rdesc", id: "ruleDesc", "aria-live": "polite", text: t(`rule.${RULE_KEY[c.missRule]}.desc`) });
  const seg = segment({ label: t("detail.missLabel"), value: RULE_KEY[c.missRule], full: true, options: ["gentle", "fair", "strict"].map((k) => ({ value: k, label: t(`rule.${k}`) })),
    onChange: async (v) => { try { await model.setMissRule(c, RULE_OF[v]); ruleDesc.textContent = t(`rule.${v}.desc`); } catch (e) { ctx.fail(e); } } });
  const pastBtn = btn(t("detail.logPast"), { variant: "g", glyph: "plus", id: "logPast", cls: "linkbtn", onClick: () => {
    const y = model.today(); const d = new Date(`${y}T12:00:00`); d.setDate(d.getDate() - 1);
    const pad = (n) => String(n).padStart(2, "0"); const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    ctx.openDaySheet(c, iso < c.startDate ? c.startDate : iso, pastBtn);
  } });
  const fair = h("section", { class: "card fair", "aria-labelledby": "h-fair" },
    h("h2", { class: "h-md", id: "h-fair" }, t("detail.fairTitle"), " ", h("span", { class: "chip chip-ok" }, ic("check", "", 16), t("common.on"))), clock,
    h("ul", { class: "frules" },
      h("li", {}, ic("clock"), h("span", {}, t("detail.ruleEnd", { time: endTxt }))),
      h("li", {}, ic("cal"), h("span", {}, t("detail.rulePast"), h("br"), pastBtn)),
      h("li", {}, ic("moon"), h("span", {}, t("detail.ruleRest", { used: s.restDays, total: c.restAllowance }), pips))),
    h("fieldset", { class: "miss" }, h("legend", { text: t("detail.missLabel") }), seg, ruleDesc));
  screen.append(rise(fair, 2));

  const bb = model.badges(c);
  const bg = h("div", { class: "badges", id: "badgeBox" }, bb.earned.map((e) => h("div", { class: "bd", "data-kind": e.kind }, ic("trophy", "", 18), t(`badge.kind.${e.kind}`))));
  if (bb.next) bg.append(h("div", { class: "bd next", "data-kind": bb.next.kind }, ic("trophy", "", 18), ctx.tn("badge.next", bb.next.remaining, { name: t(`badge.kind.${bb.next.kind}`) })));
  if (!bg.children.length) bg.append(h("p", { class: "hint", text: t("badge.none") }));
  const atts = model.attempts(c);
  const attBox = atts.length ? h("ul", { class: "attempts", id: "attempts" }, atts.map((a) => h("li", { text: ctx.tn("detail.attempt", a.completed, { n: a.attempt, d: a.completed }) }))) : null;
  screen.append(rise(h("section", { class: "card fair" }, h("h2", { class: "h-md", text: t("badge.title") }), bg, attBox ? h("p", { class: "eyebrow", text: t("detail.attempts") }) : null, attBox), 3));

  const row = h("div", { class: "actions-row" });
  if (c.status === "active") row.append(btn(t("detail.goToday"), { glyph: "check", id: "dCta", onClick: () => { ctx.sel = c.id; ctx.go("#/today"); } }));
  if (s.state === "finished" && c.status !== "archived") row.append(btn(t("detail.runAgain"), { glyph: "rotate-ccw", id: "runAgain", onClick: async () => { try { const r = await model.runAgain(c); ctx.sel = r.id; ctx.toast(t("today.started", { name: r.name }), { kind: "success" }); ctx.go("#/today"); } catch (e) { ctx.fail(e); } } }));
  row.append(
    btn(t("detail.sharePlain"), { variant: "s", glyph: "share-2", id: "dShare", onClick: () => { ctx.sel = c.id; ctx.go("#/share"); } }),
    btn(t("poster.open"), { variant: "s", glyph: "printer", id: "dPoster", onClick: () => ctx.openPoster(c) }),
    btn(t("cert.open"), { variant: "s", glyph: "trophy", id: "dCert", disabled: s.state !== "finished", title: s.state === "finished" ? undefined : t("cert.locked"), onClick: () => ctx.openCertificate(c) }),
    btn(t("detail.photos"), { variant: "s", glyph: "image", id: "dPhotos", onClick: () => { ctx.sel = c.id; ctx.go("#/photos"); } }),
    btn(t("common.edit"), { variant: "s", glyph: "edit", id: "dEdit", onClick: () => ctx.openEditor({ mode: "edit", challenge: c }) }),
    btn(c.status === "archived" ? t("detail.unarchive") : t("detail.archive"), { variant: "s", glyph: "archive", id: "dArchive", onClick: async () => { try { await model.setArchived(c, c.status !== "archived"); ctx.toast(t(c.status === "archived" ? "detail.unarchived" : "detail.archivedMsg"), { kind: "success" }); ctx.go("#/library"); ctx.refresh(); } catch (e) { ctx.fail(e); } } }),
    btn(t("common.delete"), { variant: "g", glyph: "trash-2", id: "dDelete", onClick: async () => {
      if (!(await ctx.confirm({ title: t("detail.deleteTitle"), message: t("detail.deleteBody", { name: c.name }), confirmLabel: t("common.delete"), danger: true }))) return;
      try { await model.remove(c); ctx.toast(t("detail.deleted"), { kind: "success" }); ctx.go("#/library"); ctx.refresh(); } catch (e) { ctx.fail(e); }
    } }));
  screen.append(rise(row, 4));
  return screen;
}

export function renderTemplate(ctx, id) {
  const { t } = ctx;
  const screen = h("div", { class: "screen enter" });
  screen.append(topbar(ctx, { back: backTarget(ctx) }));
  const x = LIBRARY.find((q) => q.id === id), tpl = x ? resolveTemplate(id, ctx.dict) : null;
  if (!tpl) { screen.append(emptyBlock({ h1: true, title: t("detail.notFound"), children: [h("a", { class: "btn btn-p", href: "#/library", text: t("nav.explore") })] })); return screen; }
  const lv = level(x.days, x.taskCount);
  screen.append(rise(h("div", { class: `dhero${x.days >= 75 ? " darkc" : ""}`, "data-c": x.color },
    h("p", { class: "eyebrow", text: t("detail.preview") }), h("h1", { class: "h-lg h1focus", id: "h-det", tabindex: "-1", text: tpl.name }),
    h("p", { text: ctx.tn("libx.metaFull", x.taskCount, { days: x.days, tasks: x.taskCount, level: lv }) })), 0));
  screen.append(rise(h("section", { class: "card fair" }, h("h2", { class: "h-md", text: t("detail.tasksTitle") }),
    h("ul", { class: "frules", id: "tplTasks" }, tpl.tasks.map((tx) => h("li", {}, ic("check"), h("span", { text: tx })))),
    h("p", { class: "hint tpl-rule", text: tplRuleText(ctx, x.restAllowance) })), 1));
  const row = h("div", { class: "actions-row" },
    btn(t("detail.startNow"), { glyph: "flame", id: "tplStart", onClick: async () => { try { const r = await ctx.model.quickStart(id, ctx.dict); ctx.sel = r.id; ctx.toast(t("today.started", { name: r.name }), { kind: "success" }); ctx.go("#/today"); } catch (e) { ctx.fail(e); } } }),
    btn(t("detail.customize"), { variant: "s", glyph: "edit", id: "tplCustomize", onClick: () => ctx.openEditor({ mode: "new", templateId: id }) }));
  screen.append(rise(row, 2));
  return screen;
}
