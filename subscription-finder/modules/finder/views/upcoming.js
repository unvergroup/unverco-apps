// Yaklasan yenilemeler: 30 gunluk takvim + liste, "Cancel by" tarihleri.
import { h, btn } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { addDays, diffDays, startOfWeek, firstWeekday } from "../../../core/dates.js";
import { hello, isDemo, badge, emptyState, money, wmd, disclaimerNote, glueNum } from "./common.js";
import { openDetail } from "./dialogs.js";

const rel = (t, n) => (n === 0 ? t("up.today") : n === 1 ? t("up.tomorrow") : glueNum(t("up.inDays", { n })));

export async function mountUpcoming(ctx, root, { state, today }) {
  const { t } = ctx.i18n;
  ctx.setActions();
  root.append(hello(t("up.title"), t("up.sub")));
  const shown = isDemo(ctx) ? new Set(state.subs.filter((x) => !x.lapsed).slice(0, ctx.config.demoVisible).map((x) => x.key)) : null;
  const list = shown ? state.upcoming.filter((u) => shown.has(u.sub.key)) : state.upcoming;
  const total = list.reduce((n, u) => n + u.sub.amountMinor, 0);
  root.append(h("section", { class: "card glass sf-upsum glow" },
    h("div", {}, h("small", { text: glueNum(t("up.next30")) }), h("b", { class: "num", id: "up-total", "data-value": String(total), text: money(ctx, total) })),
    h("p", { id: "up-count", text: ctx.i18n.tn("up.count", list.length) })));

  // ---- Takvim: bugunun haftasindan 5 hafta; hafta bicim dilinin ilk gunuyle baslar (en-US Pazar, de/fr/es/zh/tr Pazartesi) ----
  const start = startOfWeek(today, firstWeekday(ctx.i18n.locale, ctx.i18n.lang));
  const byDay = new Map();
  for (const u of list) byDay.set(u.date, [...(byDay.get(u.date) ?? []), u]);
  // Gun basliklari dilin kendi kisa adlariyla (Intl "narrow": en S M T, zh 日 一 二, tr P P S); hafta dilin ilk gunuyle baslar.
  const dows = Array.from({ length: 7 }, (_, i) => h("span", { class: "sf-dow", "aria-hidden": "true", text: ctx.i18n.formatDate(addDays(start, i), { weekday: "narrow" }) }));
  const cells = [];
  for (let i = 0; i < 35; i++) {
    const iso = addDays(start, i);
    const items = byDay.get(iso) ?? [];
    const out = iso < today || diffDays(today, iso) > 30;
    const label = `${wmd(ctx, iso)}${items.length ? `${t("punct.colon")}${items.map((u) => u.sub.name).join(t("list.sep"))}` : ""}`;
    cells.push(h("div", { class: `sf-day${out ? " out" : ""}${iso === today ? " today" : ""}${items.length ? " has" : ""}`, role: "img", "aria-label": label, "data-date": iso, "data-count": String(items.length) },
      h("b", { text: String(Number(iso.slice(8, 10))) }),
      items.length ? h("span", { class: "sf-dots" }, items.slice(0, 3).map((u) => h("i", { class: `d${u.sub.decision === "cancel" ? " c" : ""}` }))) : null));
  }
  root.append(h("section", { class: "card glass", "aria-label": t("up.calendar") }, h("div", { class: "sf-cal", id: "calendar" }, dows, cells)));

  // ---- Cancel by ----
  const cb = state.subs.filter((s) => s.cancelBy && !s.lapsed && (!shown || shown.has(s.key))).sort((a, b) => (a.cancelBy < b.cancelBy ? -1 : 1));
  if (cb.length) root.append(h("section", { class: "card glass", id: "cancel-by" }, h("h2", { text: t("up.cancelBy") }),
    h("div", { class: "list" }, cb.map((s) => h("div", { class: "item tap", "data-key": s.key },
      badge(s.key, s.name), h("div", { class: "tx" }, h("b", { text: s.name }), h("small", { text: t("up.cancelByDate", { date: wmd(ctx, s.cancelBy), rel: rel(t, diffDays(today, s.cancelBy)) }) })),
      btn({ label: t("common.edit"), cls: "ghost sm", id: `cb-edit-${s.key}`, onClick: () => openDetail(ctx, s) }))))));

  // ---- Liste ----
  const body = list.length
    ? h("div", { class: "list", id: "up-list" }, list.map((u) => h("div", { class: "item", "data-key": u.sub.key, "data-date": u.date },
      badge(u.sub.key, u.sub.name),
      h("div", { class: "tx" }, h("b", { text: u.sub.name }), h("small", { text: `${wmd(ctx, u.date)} · ${rel(t, u.inDays)}` }),
        u.sub.decision === "cancel" ? h("span", { class: "tag coral" }, icon("ban", { size: 14 }), t("dec.cancel")) : null),
      h("span", { class: "amt num", text: money(ctx, u.sub.amountMinor) }))))
    : emptyState("calendar", t("up.emptyTitle"), t("up.emptyText"));
  root.append(h("section", { class: "card glass" }, h("h2", { text: t("up.list") }), body), disclaimerNote(ctx));
}
