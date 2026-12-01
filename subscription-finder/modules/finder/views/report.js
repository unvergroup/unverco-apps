// Rapor: tek sayfa ozet + liste onizlemesi, Print / Save PDF, CSV disa aktarma, JSON yedek (al / geri yukle).
import { h, btn, field } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { downloadText } from "../../../core/files.js";
import { renderPlanCanvas } from "../../../core/print.js";
import { buildReportModel } from "../report.js";
import { csvEscape, hello, isDemo, etsyButton } from "./common.js";
import { backupButtons } from "./settings.js";

export function subscriptionsCsv(ctx, state) {
  const { t } = ctx.i18n;
  const head = [t("csv.name"), t("csv.frequency"), t("csv.amount"), t("csv.perMonth"), t("csv.perYear"), t("csv.last"), t("csv.next"), t("csv.decision"), t("csv.cancelBy"), t("csv.confidence"), t("csv.notes")];
  const rows = state.subs.map((s) => [s.name, t(`freq.${s.interval}`), (s.amountMinor / 100).toFixed(2), (s.monthlyMinor / 100).toFixed(2), (s.yearlyMinor / 100).toFixed(2), s.lastDate, s.nextDate, s.decision ? t(`dec.${s.decision}`) : "", s.cancelBy, s.lapsed ? "ended" : s.confidence,
    [s.flags.priceUp ? `price up ${(s.flags.priceUp.delta / 100).toFixed(2)}` : "", s.flags.trial ? "trial" : "", s.flags.duplicate ? "possible duplicate" : "", s.note ?? ""].filter(Boolean).join("; ")]);
  return [head, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n") + "\r\n";
}

export async function mountReport(ctx, root, { state, today }) {
  const { t } = ctx.i18n;
  ctx.setActions();
  root.append(hello(t("report.pageTitle"), t("report.sub")));
  const demo = isDemo(ctx);
  const paper = field({ label: t("set.paper"), id: "print-paper", value: ctx.prefs.paper, options: [{ value: "letter", label: "US Letter" }, { value: "a4", label: "A4" }] });
  paper.input.addEventListener("change", async () => { await ctx.setPrefs({ paper: paper.input.value }); });
  const model = buildReportModel(state, ctx.i18n, today);
  let img = null;
  if (!demo) {
    const canvas = await renderPlanCanvas(model, ctx.prefs.paper, { logoSrc: ctx.logoSrc("paper") });
    img = h("img", { id: "print-preview", alt: t("report.previewAlt"), width: canvas.width, height: canvas.height });
    img.src = canvas.toDataURL("image/png");
  }
  const lockedNote = demo ? h("div", { class: "sf-demo" }, icon("lock"), h("p", { text: t("demo.lockedExport") }), etsyButton(ctx)) : null;
  root.append(h("section", { class: "card glass" }, h("div", { class: "formgrid two" }, paper.el, h("div", { class: "field" }, h("span", { class: "field-hint", text: t("report.phoneHint") }),
    btn({ label: t("report.print"), cls: "primary", icon: "printer", id: "print-go", disabled: demo || !state.hasData, onClick: () => ctx.print(model, paper.input.value) }))),
    h("div", { class: "btnrow" },
      btn({ label: t("report.csv"), icon: "download", id: "export-csv", disabled: demo || !state.hasData, onClick: () => { downloadText(`${ctx.config.fileSlug}-${today}.csv`, subscriptionsCsv(ctx, state), "text/csv"); ctx.notify(t("report.csvDone")); } })),
    lockedNote),
    img ? h("div", { class: "card glass preview-wrap" }, img) : null,
    h("section", { class: "card glass", id: "report-backup" }, h("h2", { text: t("set.backupTitle") }), h("p", { text: t("set.backupHint") }), backupButtons(ctx, state)),
    h("p", { class: "note" }, icon("info", { size: 14 }), " ", t("print.whiteNote")));
}
