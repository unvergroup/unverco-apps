// Ice aktarma: dosya sec / surukle-birak / metin yapistir; onizleme (tarih sirasi sorusu, tutar isareti, elle esleme); birlestirme.
import { h, btn, openDialog } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { decodeStatement, importCsv, MAX_FILE_BYTES } from "../csv.js";
import { addTransactions, loadSample } from "../data.js";
import { hello, glueNum } from "./common.js";
import { parserDateOptions } from "../../../core/i18n.js";

let pending = []; // { id, name, text, opts, res }
let seq = 0;
export const pendingCount = () => pending.length;
export const clearPending = () => { pending = []; };

function addText(ctx, name, text) {
  // Belirsiz tarih ipucu (dateOrderHint): kullanicinin kayitli secimi > bicimin sirasi (en-US MDY, en-GB/de/fr/es/tr DMY, zh YMD = ayristiricida yok sayilir).
  const opts = { dateOrder: "auto", outflow: "auto", ...parserDateOptions(ctx.prefs) };
  pending.push({ id: ++seq, name, text, opts, res: importCsv(text, opts) });
}

async function readFiles(ctx, files) {
  const { t } = ctx.i18n;
  for (const f of files) {
    if (f.size > MAX_FILE_BYTES) { ctx.notify(t("import.tooLarge", { name: f.name }), "error"); continue; }
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") { pending.push({ id: ++seq, name: f.name, text: "", opts: {}, res: { ok: false, reason: "pdf" } }); continue; }
    // decodeStatement: BOM'lu UTF-8 / UTF-16, Windows-1252/1254 ve GBK banka dosyalari dogru harflerle okunur (csv.js).
    try { addText(ctx, f.name, decodeStatement(await f.arrayBuffer())); } catch (e) { ctx.fail(e); }
  }
}

export function openHowTo(ctx) {
  const { t } = ctx.i18n;
  const d = openDialog({ title: t("howto.title"), id: "howto-dlg", closeLabel: t("common.close") });
  d.body.append(h("p", { text: t("howto.intro") }), h("ol", { class: "sf-steps" }, [1, 2, 3, 4, 5].map((n) => h("li", { text: t(`howto.s${n}`) }))),
    h("p", { class: "note" }, icon("info", { size: 14 }), " ", t("howto.pdf")));
  d.foot.append(btn({ label: t("common.close"), cls: "primary", id: "howto-close", onClick: () => d.close() }));
}

/** Birakma alani + dosya secimi + yapistirma + ornek veri. hero: bos ana ekran icin buyuk surum. */
export async function mountDropzone(ctx, root, { hero = false } = {}) {
  const { t } = ctx.i18n;
  const input = h("input", { type: "file", id: "file-input", accept: ".csv,.txt,.tsv,text/csv,text/plain,application/pdf", multiple: true, class: "sr", "aria-label": t("import.choose") });
  const go = async (files) => { if (!files.length) return; await readFiles(ctx, files); ctx.navigate("import"); };
  input.addEventListener("change", async () => { await go([...input.files]); input.value = ""; });
  const zone = h("div", { class: `sf-drop glass${hero ? " hero" : ""}`, id: "dropzone", tabindex: "-1" },
    h("span", { class: "sf-drop-ico" }, icon("upload", { size: 34 })),
    h("h2", { text: hero ? t("start.title") : t("import.dropTitle") }),
    h("p", { text: hero ? t("start.sub") : t("import.dropSub") }),
    h("p", { class: "note", id: "import-tip", text: t("import.tip") }),
    h("div", { class: "btnrow center" },
      btn({ label: t("import.choose"), cls: "primary", icon: "file", id: "choose-file", onClick: () => input.click() }),
      btn({ label: t("import.paste"), icon: "paste", id: "paste-toggle", onClick: () => { const p = document.getElementById("paste-box"); p.hidden = !p.hidden; if (!p.hidden) document.getElementById("paste-text").focus(); } }),
      btn({ label: t("start.sample"), icon: "sparkle", id: "load-sample", onClick: async () => { try { await ctx.change(() => loadSample(ctx.store, ctx.today()), t("start.sampleLoaded")); clearPending(); ctx.navigate("found"); } catch (e) { ctx.fail(e); } } })),
    input);
  ["dragenter", "dragover"].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.remove("over"); }));
  zone.addEventListener("drop", (e) => go([...(e.dataTransfer?.files ?? [])]));
  const ta = h("textarea", { id: "paste-text", rows: "6", placeholder: t("import.pastePlaceholder"), "aria-label": t("import.paste") });
  const paste = h("div", { class: "card glass", id: "paste-box", hidden: true }, h("div", { class: "field" }, h("label", { for: "paste-text", text: t("import.pasteLabel") }), ta),
    h("div", { class: "btnrow" }, btn({ label: t("import.usePasted"), cls: "primary", id: "paste-go", onClick: () => { if (!ta.value.trim()) return; addText(ctx, t("import.pastedName"), ta.value); ctx.navigate("import"); } })));
  root.append(zone, paste);
  if (hero) {
    root.append(h("ul", { class: "sf-points", id: "start-points" }, [["lock", "start.p1"], ["wifi", "start.p2"], ["ban", "start.p3"]].map(([ic, k]) => h("li", { class: "glass" }, icon(ic), h("span", { text: t(k) })))),
      h("div", { class: "btnrow center" }, btn({ label: t("howto.link"), cls: "ghost", icon: "info", id: "howto-open", onClick: () => openHowTo(ctx) }),
        btn({ label: t("help.open"), cls: "ghost", icon: "info", id: "start-help", onClick: () => ctx.openHelp() })),
      h("p", { class: "note", id: "disclaimer" }, icon("shield", { size: 14 }), " ", t("disclaimer")));
  }
}

const COLS = ["date", "desc", "amount", "debit", "credit"];

function mappingForm(ctx, p) {
  const { t } = ctx.i18n;
  const rows = p.res.rawRows ?? [];
  const n = p.res.columns ?? 0;
  const opts = (none) => [...(none ? [{ v: -1, l: t("map.none") }] : []), ...Array.from({ length: n }, (_, i) => ({ v: i, l: `${t("map.column", { n: i + 1 })} — ${String(rows[0]?.[i] ?? "").slice(0, 24)}` }))];
  const sels = {};
  const form = h("div", { class: "formgrid two" });
  for (const k of COLS) {
    const s = h("select", { id: `map-${p.id}-${k}` }, opts(k !== "date" && k !== "desc").map((o) => h("option", { value: String(o.v), text: o.l, selected: (p.res.mapping[k] ?? -1) === o.v })));
    sels[k] = s;
    form.append(h("div", { class: "field" }, h("label", { for: s.id, text: t(`map.${k}`) }), s));
  }
  const hdr = h("input", { type: "checkbox", id: `map-${p.id}-header` });
  // Baslik satiri var ama taninmadiysa "baslik yok" denmez (Avrupa / Cin bankalarinin cogu buraya duser).
  return h("div", { class: "sf-map" }, h("p", { id: `map-${p.id}-intro`, text: t(p.res.headerPresent ? "map.intro.unknownHeader" : "map.intro.noHeader") }), form, h("label", { class: "check" }, hdr, t("map.header")),
    btn({ label: t("map.apply"), cls: "primary", id: `map-${p.id}-apply`, onClick: () => {
      const mapping = Object.fromEntries(COLS.map((k) => [k, Number(sels[k].value)])); mapping.type = -1;
      p.opts = { ...p.opts, mapping, headerRow: hdr.checked ? 0 : -1 };
      const r = importCsv(p.text, p.opts);
      p.res = r.ok ? r : { ...r, needsMapping: true, mapping, rawRows: p.res.rawRows, columns: p.res.columns, headerPresent: p.res.headerPresent, reason: r.reason ?? "no_rows" };
      ctx.refresh();
    } }));
}

function previewCard(ctx, p) {
  const { t, tn, formatDate } = ctx.i18n;
  const r = p.res;
  const head = h("div", { class: "sf-file-head" }, h("span", { class: "chipico" }, icon("file")), h("div", { class: "tx" }, h("b", { text: p.name }),
    h("small", { text: r.ok ? t("preview.summary", { charges: glueNum(tn("preview.charges", r.stats.spend)), incoming: glueNum(tn("preview.incoming", r.stats.inflow)), unreadable: glueNum(tn("preview.unreadable", r.stats.skipped)) }) : t(`import.err.${r.reason ?? "mapping"}`) })),
    btn({ label: t("common.remove"), cls: "ghost sm", id: `remove-${p.id}`, onClick: () => { pending = pending.filter((x) => x.id !== p.id); ctx.refresh(); } }));
  const card = h("section", { class: `card glass sf-file${r.ok ? "" : " bad"}`, id: `file-${p.id}` }, head);
  if (r.needsMapping) { card.append(mappingForm(ctx, p)); return card; }
  if (!r.ok) { if (r.reason === "pdf") card.append(h("p", { class: "note" }, icon("info", { size: 14 }), " ", t("howto.pdf")), btn({ label: t("howto.link"), cls: "ghost", id: `howto-${p.id}`, onClick: () => openHowTo(ctx) })); return card; }
  if (r.stats.from) card.append(h("p", { class: "sf-range", text: t("preview.range", { from: formatDate(r.stats.from), to: formatDate(r.stats.to) }) }));
  if (r.dateAmbiguous) {
    const ex = r.rows[0] ? p.text.split(/\r\n|\n|\r/).find((l) => /\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(l)) : "";
    const m = /(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/.exec(ex ?? "");
    const seg = h("div", { class: "seg", role: "group", "aria-label": t("preview.dateOrder") }, [["MDY", t("fmt.order.MDY")], ["DMY", t("fmt.order.DMY")]].map(([v, l]) =>
      h("button", { type: "button", id: `order-${p.id}-${v}`, "aria-pressed": String(r.dateOrder === v), on: { click: () => { p.opts.dateOrder = v; p.res = importCsv(p.text, p.opts); p.res.dateAmbiguous = true; ctx.refresh(); } } }, l)));
    card.append(h("div", { class: "sf-ask", id: `ask-${p.id}` }, icon("calendar"), h("div", {}, h("b", { text: t("preview.askDate") }), h("p", { text: t("preview.askDateText", { raw: m ? m[1] : "03/04/2026", date: r.rows[0] ? formatDate(r.rows[0].date, { dateStyle: "long" }) : "" }) }), seg)));
  }
  if (r.outflow !== "split") {
    const seg = h("div", { class: "seg", role: "group", "aria-label": t("preview.signLabel") }, [["auto", t("preview.signAuto", { how: t(`preview.sign.${r.outflow}`) })], ["negative", t("preview.sign.negative")], ["positive", t("preview.sign.positive")]].map(([v, l]) =>
      h("button", { type: "button", id: `sign-${p.id}-${v}`, "aria-pressed": String((p.opts.outflow ?? "auto") === v), on: { click: () => { p.opts.outflow = v; p.res = importCsv(p.text, p.opts); ctx.refresh(); } } }, l)));
    card.append(h("details", { class: "sf-adv" }, h("summary", { text: t("preview.advanced") }), h("p", { class: "listempty", text: t("preview.signHelp") }), seg));
  }
  if (r.preview.length) card.append(h("table", { class: "sf-table" }, h("thead", {}, h("tr", {}, ["col.date", "col.desc", "col.amount"].map((k) => h("th", { text: t(`preview.${k}`) })))),
    h("tbody", {}, r.preview.map((x) => h("tr", {}, h("td", { text: formatDate(x.date) }), h("td", { text: x.desc }), h("td", { class: "num", text: ctx.i18n.formatCurrency(x.amountMinor) }))))));
  return card;
}

export async function mountImport(ctx, root) {
  const { t } = ctx.i18n;
  ctx.setActions();
  root.append(hello(t("import.title"), t("import.sub")));
  await mountDropzone(ctx, root);
  if (pending.length) {
    root.append(h("div", { id: "pending" }, pending.map((p) => previewCard(ctx, p))));
    const ok = pending.filter((p) => p.res.ok && p.res.rows.length);
    root.append(h("div", { class: "btnrow sticky-go" },
      btn({ label: t("import.go"), cls: "primary", icon: "search", id: "import-go", disabled: !ok.length, onClick: async () => {
        try {
          const out = await ctx.change(async () => { let a = 0, d = 0; for (const p of ok) { const r = await addTransactions(ctx.store, p.res.rows); a += r.added; d += r.duplicates; } return { a, d }; }, (o) => t("import.done", { added: ctx.i18n.tn("import.added", o.a), skipped: ctx.i18n.tn("import.skipped", o.d) }));
          clearPending();
          ctx.navigate("found");
          void out;
        } catch (e) { ctx.fail(e); }
      } }),
      btn({ label: t("import.clear"), id: "import-clear", onClick: () => { clearPending(); ctx.refresh(); } })));
  } else root.append(h("p", { class: "center" }, btn({ label: t("howto.link"), cls: "ghost", icon: "info", id: "howto-open", onClick: () => openHowTo(ctx) })));
  root.append(h("p", { class: "note", id: "disclaimer" }, icon("shield", { size: 14 }), " ", t("disclaimer")));
}
