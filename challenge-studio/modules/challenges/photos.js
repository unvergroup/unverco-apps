import { diffDays } from "./logic/dates.js";
import { announce } from "./fx.js";
import { btn, emptyBlock, h, ic, rise, topbar } from "./ui.js";

export function challengePicker(ctx, list, current) {
  if (list.length < 2) return null;
  const sel = h("select", { id: "chalPick", "aria-label": ctx.t("pick.label") }, list.map((c) => h("option", { value: c.id, text: c.name, selected: c.id === current.id })));
  sel.addEventListener("change", () => { ctx.sel = sel.value; ctx.refresh(); });
  return h("div", { class: "pick" }, sel);
}

export function renderPhotos(ctx) {
  const { t, i18n, model } = ctx;
  const screen = h("div", { class: "screen enter" });
  screen.append(topbar(ctx));
  const list = model.state.challenges.filter((c) => c.status !== "archived");
  if (!list.length) {
    screen.append(emptyBlock({ h1: true, title: t("photos.emptyNoChal"), text: t("photos.emptyNoChalText"), children: [h("a", { class: "btn btn-p", href: "#/library", text: t("today.browseShort") })] }));
    return screen;
  }
  const c = list.find((x) => x.id === ctx.sel) ?? list[0];
  const photos = model.photosOf(c);
  let afterId = photos.some((p) => p.id === ctx.photoAfter) ? ctx.photoAfter : photos.length ? photos[photos.length - 1].id : null;
  const beforeId = photos.some((p) => p.id === ctx.photoBefore) ? ctx.photoBefore : photos.length ? photos[0].id : null;
  const dayOf = (p) => diffDays(c.startDate, p.date) + 1;

  screen.append(rise(h("div", { class: "cmp-h" }, h("div", {}, h("p", { class: "eyebrow", text: t("photos.eyebrow") }), h("h1", { class: "h-lg h1focus", id: "h-ph", tabindex: "-1", text: t("photos.title") }))), 0));
  const pk = challengePicker(ctx, list, c);
  if (pk) screen.append(pk);
  screen.append(rise(h("span", { class: "chip", id: "deviceOnly" }, ic("smartphone", "", 16), t("photos.deviceOnly")), 1));
  screen.lastChild.style.marginTop = "10px";
  if (!model.photoStorage) screen.append(h("p", { class: "banner banner-warn", id: "noPhotoStorage", text: t("photos.noStorage") }));

  const stage = h("div", { id: "photoStage" });
  const paintStage = async () => {
    stage.replaceChildren();
    if (!photos.length) { stage.append(h("div", { class: "cmp-empty" }, h("div", {}, h("b", { text: t("photos.none") }), h("p", { text: t("photos.noneText") })))); return; }
    const before = photos.find((p) => p.id === beforeId) ?? photos[0], after = photos.find((p) => p.id === afterId) ?? photos[photos.length - 1];
    const img = (id) => { const im = h("img", { alt: "" }); model.photoUrl(id).then((u) => { if (u) im.src = u; }); return im; };
    if (photos.length === 1 || before.id === after.id) {
      stage.append(h("div", { class: "cmp photo-cmp", id: "cmp" }, h("div", { class: "ph" }, img(before.id), h("span", { class: "lbl", text: t("photos.dayN", { n: dayOf(before) }) }))));
      return;
    }
    const cmp = h("div", { class: "cmp photo-cmp", id: "cmp" });
    const phA = h("div", { class: "ph ph-a" }, img(before.id), h("span", { class: "lbl", text: t("photos.dayN", { n: dayOf(before) }) }));
    const phB = h("div", { class: "ph ph-b" }, img(after.id), h("span", { class: "lbl", text: t("photos.dayN", { n: dayOf(after) }) }));
    const r = h("input", { type: "range", min: "0", max: "100", value: "50", id: "cmpR", "aria-label": t("photos.compare") });
    const setCmp = (v) => { cmp.style.setProperty("--pos", `${v}%`); r.setAttribute("aria-valuetext", t("photos.cmpValue", { v: Math.round(v), a: dayOf(before), b: dayOf(after) })); };
    r.addEventListener("input", () => setCmp(Number(r.value)));
    cmp.append(phA, phB, h("div", { class: "line" }), r, h("div", { class: "knob", "aria-hidden": "true" }, ic("left"), ic("right")));
    setCmp(50);
    stage.append(cmp);
  };
  screen.append(rise(stage, 2));
  paintStage();
  if (photos.length > 1) {
    const opt = (p, cur) => h("option", { value: p.id, selected: p.id === cur, text: `${t("photos.dayN", { n: dayOf(p) })} · ${i18n.formatDate(p.date, { month: "short", day: "numeric" })}` });
    const pickSide = (id, label, cur, key) => {
      const sel = h("select", { id, "aria-label": label }, photos.map((p) => opt(p, cur)));
      sel.addEventListener("change", () => { ctx[key] = sel.value; ctx.refresh(); });
      return h("label", { class: "cmp-pick" }, h("span", { text: label }), sel);
    };
    screen.append(rise(h("div", { class: "cmp-picks", id: "cmpPicks" }, pickSide("cmpLeft", t("photos.left"), beforeId, "photoBefore"), pickSide("cmpRight", t("photos.right"), afterId, "photoAfter")), 2));
  }

  const addB = btn(t("photos.addToday"), { glyph: "camera", id: "addPhoto", disabled: !model.photoStorage, onClick: () => ctx.addPhotoFor(c, model.today()) });
  const backB = btn(t("photos.backup"), { variant: "s", glyph: "download", id: "backupBtn", onClick: () => ctx.backupNow({ includePhotos: true }) });
  screen.append(rise(h("div", { class: "row photo-actions" }, addB, backB), 3));

  screen.append(rise(h("h2", { class: "h-md", text: t("photos.timeline") }), 4));
  screen.lastChild.style.margin = "22px 2px 6px";
  const tl = h("ol", { class: "tl", id: "tl" });
  [...photos].reverse().forEach((p) => {
    const th = h("span", { class: "th", "aria-hidden": "true" }); const im = h("img", { alt: "" }); th.append(im); model.photoUrl(p.id).then((u) => { if (u) im.src = u; });
    const b = h("button", { class: "tlb", type: "button", "data-ph": p.id, "aria-pressed": String(p.id === afterId) }, th,
      h("span", { class: "tx" }, h("span", { class: "tt" }, t("photos.dayN", { n: dayOf(p) }), " ", h("span", { class: "mutedtxt", text: `· ${i18n.formatDate(p.date, { month: "short", day: "numeric" })}` }))),
      photos.length < 2 ? null : h("span", { class: "cm", text: p.id === afterId ? t("photos.comparing") : t("photos.compareBtn") }));
    b.addEventListener("click", () => { if (photos.length < 2) return; ctx.photoAfter = p.id; announce(t("photos.announce", { n: dayOf(p) })); ctx.refresh(); });
    const rm = h("button", { class: "mini-btn", type: "button", "aria-label": t("photos.remove", { n: dayOf(p) }), "data-rm": p.id, on: { click: () => ctx.removePhotoFor(c, p) } }, ic("trash-2", "", 18));
    const li = h("li", {}, h("div", { class: "tlrow" }, b, rm));
    tl.append(li);
  });
  screen.append(rise(tl, 5));
  return screen;
}
