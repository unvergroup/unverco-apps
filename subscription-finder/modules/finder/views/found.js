// Ana ekran "Found": buyuk animasyonlu toplam, "back in your pocket" sayaci (Keep / Review / Cancel ile CANLI), abonelik kartlari.
import { h, btn } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { animateNumber } from "../../../core/anim.js";
import { summarize } from "../engine.js";
import { setDecision } from "../data.js";
import { badge, disclaimerNote, emptyState, etsyButton, freqUnit, isDemo, md, mdSmart, money, yearLine } from "./common.js";
import { mountDropzone } from "./import.js";
import { openDetail, openShare } from "./dialogs.js";
import { ios7Band } from "../../refund/views/band.js";
import { loadRr } from "../../refund/data.js";
import { statusTag, rrStatusCard } from "../../refund/views/proof.js";

const FILTERS = ["all", "flagged", "undecided", "cancel"];
let filter = "all";
let shown = { monthly: 0, yearly: 0, back: 0 }; // ekranda en son gosterilen degerler (animasyon buradan baslar)

const DEC = [["keep", "check"], ["review", "eye"], ["cancel", "ban"]];

function tagsFor(ctx, s) {
  const { t } = ctx.i18n;
  const out = [];
  if (s.flags.priceUp) out.push(h("span", { class: "tag coral", "data-flag": "price-up" }, icon("trend-up", { size: 14 }), t("badge.priceUp", { amount: money(ctx, s.flags.priceUp.delta) })));
  if (s.flags.trial) out.push(h("span", { class: "tag gold", "data-flag": "trial" }, icon("gift", { size: 14 }), t("badge.trial")));
  if (s.flags.duplicate) out.push(h("span", { class: "tag coral", "data-flag": "duplicate" }, icon("copy", { size: 14 }), t("badge.duplicate")));
  if (s.confidence === "possible") out.push(h("span", { class: "tag paid", "data-flag": "possible" }, t("badge.possible")));
  if (s.confidence === "medium") out.push(h("span", { class: "tag paid", "data-flag": "medium" }, t("badge.medium")));
  if (s.source === "manual") out.push(h("span", { class: "tag paid", "data-flag": "manual" }, t("badge.manual")));
  if (s.cancelBy) out.push(h("span", { class: "tag gold", "data-flag": "cancel-by" }, icon("bell", { size: 14 }), t("badge.cancelBy", { date: md(ctx, s.cancelBy) })));
  return out;
}

// Alt satir parcalari ("Monthly", "Last Dec 7", "Next Jan 7") kendi span'inda, satir icinde bolunmez (.sf-part nowrap):
// Han metninde "下次12月7日" karakter arasindan kirilmasin (zh cevirmen bulgusu, 2 Ara 2026). Kirilma yalniz parcalar arasinda.
const subLine = (parts) => h("div", { class: "sf-sub" }, parts.map((p, i) => [i ? " · " : null, h("span", { class: "sf-part", text: p })]));

function card(ctx, s, onDecide, locked) {
  const rrCase = s.rrCase ?? null;
  const { t } = ctx.i18n;
  if (locked) {
    return h("article", { class: "sf-card glass sf-locked", "aria-label": t("demo.lockedCard") },
      h("div", { class: "sf-blur", "aria-hidden": "true" },
        h("div", { class: "sf-top" }, h("span", { class: "sf-badge h2" }, "•"), h("div", { class: "sf-main" }, h("b", { class: "sf-name", text: t("demo.hiddenName") }), subLine([t("freq.monthly"), t("card.next", { date: md(ctx, "2026-01-01") })])), h("div", { class: "sf-amt" }, h("b", { class: "num", text: money(ctx, 0) }), h("small", {}, h("span", { class: "sf-amty", text: t("card.perYear", { amount: money(ctx, 0) }) })))),
        h("div", { class: "sf-dec" }, ...DEC.map(([d]) => h("span", { class: "sf-decbtn", text: t(`dec.${d}`) })))),
      h("div", { class: "sf-lock" }, icon("lock"), h("p", { text: t("demo.locked") }), etsyButton(ctx, "btn primary sm")));
  }
  const sub = [t(`freq.${s.interval}`)];
  if (s.lastDate) sub.push(t("card.last", { date: mdSmart(ctx, s.lastDate, s.interval) }));
  if (s.nextDate && !s.lapsed) sub.push(t("card.next", { date: mdSmart(ctx, s.nextDate, s.interval) }));
  const el = h("article", { class: `sf-card glass${s.decision ? ` d-${s.decision}` : ""}${s.lapsed ? " sf-lapsed" : ""}`, "data-key": s.key, id: `card-${s.key.replace(/[^\w-]/g, "_")}` },
    h("div", { class: "sf-top" },
      badge(s.key, s.name),
      h("div", { class: "sf-main" },
        h("button", { type: "button", class: "linklike sf-name", "data-act": "detail", title: s.name, on: { click: () => openDetail(ctx, s) } }, h("span", { class: "sf-nm", text: s.name })),
        subLine(sub)),
      h("div", { class: "sf-amt" }, h("b", { class: "num", text: money(ctx, s.amountMinor) }), h("small", {}, h("span", { class: "sf-amtu", text: freqUnit(ctx, s.interval) }), s.interval === "yearly" ? null : h("span", { class: "sf-amts", text: " · " }), s.interval === "yearly" ? null : h("span", { class: "sf-amty", text: yearLine(t("card.perYear", { amount: money(ctx, s.yearlyMinor) }), money(ctx, s.yearlyMinor)) })))),
    h("div", { class: "sf-tags" }, tagsFor(ctx, s)),
    h("div", { class: "sf-dec", role: "group", "aria-label": t("card.decide", { name: s.name }) }, DEC.map(([d, ic]) =>
      h("button", { type: "button", class: `sf-decbtn dec-${d}`, "data-dec": d, "aria-pressed": String(s.decision === d), on: { click: () => onDecide(s, s.decision === d ? "" : d) } }, icon(ic, { size: 18 }), h("span", { text: t(`dec.${d}`) })))));
  // Refund Ready girisi (yalniz tam surum): karar Cancel iken "Keep proof"; dosya varsa durum etiketi dosyaya gider. Karar satiri 3 dugme kalir.
  if (!isDemo(ctx)) el.append(h("div", { class: "rr-entry" },
    h("a", { class: "btn sm rr-keep", href: `#/record/${encodeURIComponent(s.key)}`, hidden: s.decision !== "cancel" }, icon("shield-check", { size: 16 }), h("span", { text: t("rr.entry.keepProofShort") })),
    rrCase ? h("a", { class: "rr-state", href: `#/case/${encodeURIComponent(rrCase.id)}` }, statusTag(ctx, rrCase)) : null));
  return el;
}

export async function mountFound(ctx, root, { state }) {
  const { t } = ctx.i18n;
  ctx.setActions();
  if (!state.hasData) { await mountDropzone(ctx, root, { hero: true }); return; }
  const rr = isDemo(ctx) ? null : await loadRr(ctx.store, ctx.today());
  const subs = state.subs.map((s) => ({ ...s, rrCase: rr ? rr.cases.find((c) => c.subKey === s.key) ?? null : null }));
  const live = () => subs.filter((s) => !s.lapsed);
  const decisions = () => Object.fromEntries(subs.filter((s) => s.decision).map((s) => [s.key, s.decision]));

  // ---- Hero ----
  const mo = h("b", { class: "num sf-big", id: "total-month", "aria-live": "polite" });
  const yr = h("b", { class: "num", id: "total-year" });
  const back = h("b", { class: "num", id: "back-year" });
  const pocket = h("div", { class: "sf-pocket", id: "pocket" },
    h("span", { class: "sf-pocket-ico" }, icon("piggy")),
    h("p", {}, t("hero.ifCancel"), " ", back, " ", t("hero.backInPocket")));
  const fill = h("i", { id: "pocket-bar" });
  const bar = h("div", { class: "sf-bar", "aria-hidden": "true" }, fill);
  const meta = h("p", { class: "sf-meta", id: "hero-meta" });
  const hero = h("section", { class: "sf-hero glass glow", "aria-labelledby": "hero-h" },
    h("h1", { id: "hero-h", class: "sf-eyebrow", text: t("hero.title") }),
    h("div", { class: "sf-line" }, mo, h("span", { class: "sf-slash", text: t("hero.perMonth") })),
    h("p", { class: "sf-year" }, t("hero.that"), " ", yr, " ", t("hero.perYear")),
    pocket, bar, meta,
    h("div", { class: "btnrow" },
      btn({ label: t("hero.share"), cls: "primary", icon: "share", id: "share-open", onClick: () => openShare(ctx, { subs: live(), summary: summarize(subs, decisions()) }) }),
      h("a", { class: "btn ghost", href: "#/import", id: "hero-add" }, icon("upload"), t("hero.addStatement"))));
  if (rr && rr.cases.length) { const band = ios7Band(ctx); if (band) root.append(band); }
  root.append(hero);
  if (rr) root.append(rrStatusCard(ctx, rr, ctx.today())); // Refund Ready durum karti SF ozetinin altinda (prototip 01)

  const paint = (animate = true) => {
    const sum = summarize(subs, decisions());
    const f = (n) => money(ctx, n);
    const ms = animate ? 900 : 0;
    animateNumber(mo, shown.monthly, sum.monthlyMinor, f, { ms });
    animateNumber(yr, shown.yearly, sum.yearlyMinor, f, { ms });
    animateNumber(back, shown.back, sum.backYearlyMinor, f, { ms: animate ? 600 : 0 });
    shown = { monthly: sum.monthlyMinor, yearly: sum.yearlyMinor, back: sum.backYearlyMinor };
    pocket.classList.toggle("on", sum.cancelCount > 0);
    pocket.dataset.cancel = String(sum.cancelCount);
    fill.style.width = `${sum.yearlyMinor ? Math.round((sum.backYearlyMinor / sum.yearlyMinor) * 100) : 0}%`;
    meta.textContent = ctx.i18n.tn("hero.meta", sum.count, { f: sum.flagged, c: sum.cancelCount });
    return sum;
  };
  paint(true);
  hero.dataset.ready = "1";

  // ---- Filtre + liste ----
  const listEl = h("div", { class: "sf-list", id: "sub-list" });
  const chips = h("div", { class: "seg", role: "group", "aria-label": t("filter.label"), id: "filters" });
  const matches = (s, f) => f === "all" || (f === "flagged" && (s.flags.priceUp || s.flags.trial || s.flags.duplicate)) || (f === "undecided" && !s.decision) || (f === "cancel" && s.decision === "cancel");
  const onDecide = async (s, dec) => {
    try {
      await setDecision(ctx.store, s.key, dec);
      s.decision = dec;
      const el = listEl.querySelector(`[data-key="${CSS.escape(s.key)}"]`);
      if (el) {
        el.className = `sf-card glass${dec ? ` d-${dec}` : ""}${s.lapsed ? " sf-lapsed" : ""}`;
        el.querySelectorAll("[data-dec]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.dec === dec)));
        const keep = el.querySelector(".rr-keep");
        if (keep) keep.hidden = dec !== "cancel";
      }
      paint(true); drawChips();
      if (filter !== "all" && !matches(s, filter)) drawList();
    } catch (e) { ctx.fail(e); }
  };
  const drawChips = () => {
    const sum = summarize(subs, decisions());
    const count = { all: sum.count, flagged: sum.flagged, undecided: sum.undecided, cancel: sum.cancelCount };
    chips.replaceChildren(...FILTERS.map((f) => h("button", { type: "button", id: `filter-${f}`, "aria-pressed": String(filter === f), on: { click: () => { filter = f; drawChips(); drawList(); } } }, t("filter.count", { label: t(`filter.${f}`), n: count[f] }))));
  };
  const drawList = () => {
    const vis = live().filter((s) => matches(s, filter));
    const lim = isDemo(ctx) ? ctx.config.demoVisible : Infinity;
    listEl.replaceChildren(...(vis.length ? vis.map((s, i) => card(ctx, s, onDecide, i >= lim)) : [emptyState("check", t("filter.emptyTitle"), t("filter.emptyText"))]));
  };
  root.append(chips, listEl);
  drawChips(); drawList();

  // ---- Bitmis olabilecekler ----
  const ended = subs.filter((s) => s.lapsed);
  if (ended.length) root.append(h("details", { class: "card glass sf-more", id: "ended" }, h("summary", { text: t("ended.title", { n: ended.length }) }), h("p", { class: "listempty", text: t("ended.text") }), ...ended.map((s) => card(ctx, s, onDecide, false))));
  if (state.ignored.length) root.append(h("details", { class: "card glass sf-more", id: "hidden-list" }, h("summary", { text: t("hidden.title", { n: state.ignored.length }) }), h("p", { class: "listempty", text: t("hidden.text") }),
    ...state.ignored.map((x) => h("div", { class: "item" }, h("div", { class: "tx" }, h("b", { text: x.name })), btn({ label: t("hidden.restore"), cls: "ghost sm", id: `unhide-${x.key}`, onClick: () => ctx.unhide(x.key, x.name) })))));
  if (isDemo(ctx)) root.append(h("div", { class: "card glass sf-demo", id: "demo-banner" }, icon("sparkle"), h("p", { text: t("demo.banner") }), etsyButton(ctx)));
  root.append(h("div", { class: "btnrow center", id: "found-helprow" }, btn({ label: t("help.open"), cls: "ghost", icon: "info", id: "found-help", onClick: () => ctx.openHelp() })), disclaimerNote(ctx));
}
