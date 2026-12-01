import { CATEGORIES, LIBRARY, resolveTemplate, searchLibrary } from "./logic/library.js";
import { animateRing, ringEl } from "./fx.js";
import { btn, emptyBlock, h, ic, level, planDots, rise, streakText, topbar } from "./ui.js";

export function renderLibrary(ctx) {
  const { t, model } = ctx;
  const st = ctx.libState;
  const screen = h("div", { class: "screen enter" });
  screen.append(topbar(ctx));
  screen.append(rise(h("div", {}, h("p", { class: "eyebrow", text: t("libx.eyebrow") }), h("h1", { class: "h-lg h1focus", id: "h-lib", tabindex: "-1", text: t("libx.title") })), 0));
  const input = h("input", { id: "libQ", type: "search", placeholder: t("libx.search"), autocomplete: "off", value: st.q });
  screen.append(rise(h("div", { class: "search" }, h("label", { class: "sr", for: "libQ", text: t("libx.search") }), ic("search"), input), 1));
  const chips = h("div", { class: "chips", role: "group", "aria-label": t("libx.filter"), id: "libChips" });
  const mkChip = (id, label) => h("button", { class: "fchip", type: "button", "data-cat": id, "aria-pressed": String(st.cat === id), text: label, on: { click: () => { st.cat = id; for (const b of chips.children) b.setAttribute("aria-pressed", String(b.dataset.cat === id)); paint(); } } });
  chips.append(mkChip("all", t("libx.all")), ...CATEGORIES.map((c) => mkChip(c.id, ctx.dict[c.nameKey] || t(c.nameKey))));
  screen.append(rise(chips, 2));

  const act = model.active();
  if (act.length) {
    const c = act.find((x) => x.id === ctx.sel) ?? act[0];
    const s = model.summary(c);
    const r = ringEl({ mini: true, size: 44, th: 6 }); r.setAttribute("aria-hidden", "true");
    ctx.after(() => animateRing(r, 0, s.completed, s.plannedDays, 700));
    screen.append(rise(h("div", {}, h("a", { class: "cont", href: `#/c/${c.id}`, id: "continueCard" }, r,
      h("span", { class: "tx" }, h("span", { class: "tt", text: t("libx.continue", { name: c.name }) }), h("span", { class: "ts", text: `${t("libx.dayOf", { n: s.dayNumber, m: s.totalDays })} · ${streakText(ctx, s.streak)}` })), ic("right"))), 3));
  }
  screen.append(rise(h("h2", { class: "h-md", id: "allHead", text: t("libx.all2") }), 4));
  screen.lastChild.style.margin = "20px 2px 12px";
  const grid = h("div", { class: "lgrid", id: "libGrid" });
  screen.append(grid);

  function paint() {
    const ids = searchLibrary({ category: st.cat === "all" ? undefined : st.cat, query: st.q }, ctx.dict);
    const cat = CATEGORIES.find((x) => x.id === st.cat);
    const head = screen.querySelector("#allHead");
    if (head) head.textContent = st.q.trim() ? t("libx.results", { q: st.q.trim() }) : cat ? ctx.dict[cat.nameKey] || t(cat.nameKey) : t("libx.all2");
    grid.replaceChildren();
    if (!ids.length) {
      const e = emptyBlock({ title: t("libx.noMatch", { q: st.q || st.cat }), text: t("libx.noMatchText"), children: [btn(t("libx.create"), { glyph: "plus", id: "libCreateEmpty", onClick: () => ctx.openEditor({ mode: "new" }) })] });
      e.classList.add("lempty");
      grid.append(e);
      return;
    }
    const wideOk = ids.length > 1;
    ids.forEach((id, i) => {
      const x = LIBRARY.find((q) => q.id === id), tpl = resolveTemplate(id, ctx.dict);
      const dark = x.days >= 75, tag = id === "A01" ? t("libx.startHere") : dark ? t("libx.longHaul") : "";
      const wide = wideOk && (id === "A01" || (dark && id === ids.find((k) => LIBRARY.find((q) => q.id === k).days >= 75)));
      const lv = level(x.days, x.taskCount);
      const label = `${tpl.name}, ${ctx.tn("libx.metaFull", x.taskCount, { days: x.days, tasks: x.taskCount, level: lv })}${tag ? `, ${tag}` : ""}`;
      const a = h("a", { class: `ccard${wide ? " wide" : ""}${dark ? " darkc" : ""} rise`, href: `#/t/${id}`, "data-c": x.color, "data-id": id, "aria-label": label },
        h("span", { class: "art", "aria-hidden": "true" }, ic(x.icon, "", 120)),
        h("span", { class: "top" }, h("span", { class: "ic", "aria-hidden": "true" }, ic(x.icon, "", 22)), tag ? h("span", { class: "tag", "aria-hidden": "true", text: tag }) : null),
        h("span", { class: "bt", "aria-hidden": "true" }, h("span", { class: "nm", text: tpl.name }), h("span", { class: "mt" }, ctx.tn("libx.meta", x.taskCount, { days: x.days, tasks: x.taskCount }), " ", planDots(3, lv))));
      a.style.setProperty("--i", String(Math.min(i + 5, 14)));
      grid.append(a);
    });
    if (st.cat === "all" && !st.q.trim()) {
      const mk = h("button", { class: "ccard make rise", type: "button", id: "libCreate", on: { click: () => ctx.openEditor({ mode: "new" }) } },
        h("span", { class: "top" }, h("span", { class: "ic", "aria-hidden": "true" }, ic("plus", "", 22))),
        h("span", { class: "bt" }, h("span", { class: "nm", text: t("libx.create") }), h("span", { class: "mt", text: t("libx.createSub") })));
      mk.style.setProperty("--i", "10");
      grid.append(mk);
    }
  }
  input.addEventListener("input", () => { st.q = input.value; paint(); });
  paint();
  return screen;
}
