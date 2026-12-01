import { downloadBlob } from "../../core/files.js";
import { deliverFile } from "../../core/canvas-doc.js";
import { cardModel, cardProgress, drawCard } from "./card.js";
import { animateRing, markSvg, ringEl } from "./fx.js";
import { challengePicker } from "./photos.js";
import { btn, emptyBlock, h, ic, rise, topbar } from "./ui.js";

const STYLE_BG = { ember: "linear-gradient(150deg,#FF4D6D,#3A0D1E)", rose: "linear-gradient(150deg,#FF6FAE,#4A0F33)", night: "linear-gradient(150deg,#FFB547,#1A1638)" };

export function renderShare(ctx) {
  const { t, model } = ctx;
  const screen = h("div", { class: "screen enter" });
  screen.append(topbar(ctx));
  const list = model.state.challenges.filter((c) => c.status !== "archived");
  if (!list.length) {
    screen.append(emptyBlock({ h1: true, title: t("share.emptyTitle"), text: t("share.emptyText"), children: [h("a", { class: "btn btn-p", href: "#/today", text: t("today.browseShort") })] }));
    return screen;
  }
  const c = list.find((x) => x.id === ctx.sel) ?? list[0];
  let style = ctx.cardStyle;
  const m0 = cardModel(ctx, c, style);
  screen.append(rise(h("div", {}, h("p", { class: "eyebrow", text: t("share.eyebrow") }), h("h1", { class: "h-lg h1focus", id: "h-sh", tabindex: "-1", text: t("share.title", { n: m0.day }) })), 0));
  const pk = challengePicker(ctx, list, c);
  if (pk) screen.append(pk);
  const center = h("div", { class: "ring-c" }, h("span", { class: "ring-k", text: m0.labels.day }), h("span", { class: "ring-n num", "data-n": "", text: "0" }), h("span", { class: "ring-s", text: m0.labels.of }));
  const ring = ringEl({ center }); ring.setAttribute("aria-hidden", "true");
  const prog = cardProgress(m0);
  ctx.after(() => animateRing(ring, 0, prog.day, prog.total, 900));
  const cols = prog.total <= 30 ? 15 : prog.total <= 60 ? 20 : 25;
  const dots = h("div", { class: "dots", "aria-hidden": "true" });
  dots.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
  for (let i = 0; i < prog.N; i++) dots.append(h("i", { class: i < prog.on ? "on" : "" }));
  const card = h("div", { class: "scard", id: "scard", "data-s": style, role: "img", "aria-label": ctx.tn("share.cardLabel", m0.tasksTotal, { n: m0.day, m: m0.total, name: c.name, streak: m0.labels.streak, done: m0.tasksDone, tasks: m0.tasksTotal }) },
    h("div", { class: "sh", "aria-hidden": "true" }, markSvg(), "UNVERCO"), ring,
    h("p", { class: "big", "aria-hidden": "true", text: m0.labels.dayOfTotal }), h("p", { class: "nm", "aria-hidden": "true", text: c.name }),
    h("div", { class: "pills", "aria-hidden": "true" }, h("span", {}, ic("flame", "", 14), m0.labels.streak), h("span", {}, ic("check", "", 14), m0.labels.today)),
    dots, h("p", { class: "ft", "aria-hidden": "true", text: m0.labels.footer }));
  screen.append(card);
  const pillBox = card.querySelector(".pills");
  const fitPills = () => { for (let px = 11; px >= 8; px--) { pillBox.style.setProperty("--pill-fs", `${px}px`); const sp = [...pillBox.children]; if (sp.every((e) => e.offsetTop === sp[0].offsetTop)) break; } };
  ctx.after(() => { fitPills(); try { document.fonts?.ready.then(fitPills); } catch { } });

  const sw = h("fieldset", { class: "styles", role: "radiogroup", "aria-label": t("share.style"), id: "styles" }, h("legend", { text: t("share.style") }));
  const btns = [];
  for (const k of ["ember", "rose", "night"]) {
    const i = h("i", {}); i.style.background = STYLE_BG[k];
    const b = h("button", { class: "sw", type: "button", role: "radio", "aria-checked": String(k === style), "data-s": k, "aria-label": t(`share.style.${k}`), tabindex: k === style ? "0" : "-1" }, i);
    btns.push(b);
    b.addEventListener("click", () => pick(k, b));
    b.addEventListener("keydown", (e) => {
      const idx = btns.indexOf(b); let j = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (idx + 1) % btns.length; if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (idx - 1 + btns.length) % btns.length;
      if (j !== null) { e.preventDefault(); pick(["ember", "rose", "night"][j], btns[j]); btns[j].focus(); }
    });
    sw.append(h("div", { class: "swl" }, b, h("span", { text: t(`share.style.${k}`) })));
  }
  function pick(k, b) { style = k; ctx.cardStyle = k; card.dataset.s = k; btns.forEach((x) => { x.setAttribute("aria-checked", String(x === b)); x.tabIndex = x === b ? 0 : -1; }); }
  screen.append(sw);

  const filename = `UNVERCO-${ctx.config.fileSlug}-day-${m0.day}.png`;
  const render = async () => { const cv = await drawCard(cardModel(ctx, c, style)); return new Promise((r) => cv.toBlob(r, "image/png")); };
  const dl = btn(t("share.download"), { glyph: "download", id: "dlBtn", onClick: async () => {
    dl.disabled = true; const lbl = dl.querySelector("span"); lbl.textContent = t("share.preparing");
    try { const blob = await render(); downloadBlob(filename, blob); ctx.toast(t("share.saved", { file: filename }), { kind: "success" }); }
    catch (e) { console.error(e); ctx.toast(t("share.failed"), { kind: "error" }); }
    dl.disabled = false; lbl.textContent = t("share.download");
  } });
  const shr = btn(t("share.share"), { variant: "s", glyph: "share-2", id: "shareBtn", onClick: async () => {
    try {
      const blob = await render();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const r = await deliverFile({ bytes, filename, type: "image/png", title: m0.labels.dayOfTotal });
      if (r === "downloaded") ctx.toast(t("share.saved", { file: filename }), { kind: "success" });
    } catch (e) { console.error(e); ctx.toast(t("share.failed"), { kind: "error" }); }
  } });
  const pst = btn(t("poster.open"), { variant: "s", glyph: "printer", id: "sharePoster", onClick: () => ctx.openPoster(c) });
  screen.append(h("div", { class: "row" }, dl, shr), h("div", { class: "actions-row" }, pst), h("p", { class: "fine", text: t("share.fine") }));
  return screen;
}
