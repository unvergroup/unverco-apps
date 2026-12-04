// Budget: zarflar (donem siniri; gunluk tutardan DUSULMEZ, yalniz paylastirma). Birikim hedefleri (kumbaralar) 2.0'dan beri Goals ekraninda.
import { h, btn, field, openDialog } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { addDays, diffDays } from "../../../core/dates.js";
import { ENVELOPE_ICONS } from "../logic/schema.js";
import { deleteEnvelope, saveEnvelope, showEnvelope } from "../logic/actions.js";
import { envelopeSpent, spendableThisPeriod } from "../logic/engine.js";
import { bar, disclaimerNote, envIdOf, envName, hello, md, money, plainMoney, readMoney } from "./common.js";
import { amountErrorKey } from "../logic/amount.js";

export async function mountBudget(ctx, root, { state, result: res, today, param }) {
  const { t } = ctx.i18n;
  if (param === "funds") { ctx.navigate("goals"); return; } // 1.x baglantisi: kumbaralar artik Goals'ta
  ctx.setActions();
  const total = diffDays(res.periodStart, res.nextPay);
  const dayN = Math.min(total, diffDays(res.periodStart, today) + 1);
  root.append(hello(t("budget.title"), t("budget.sub", { from: md(ctx, res.periodStart), to: md(ctx, addDays(res.nextPay, -1)), n: dayN, total }), t("budget.desc")));
  const envSec = h("section", { "aria-labelledby": "h-env", id: "sec-env" });
  root.append(envSec);

  // ---- Zarflar ----
  const visible = state.envelopes.filter((e) => !e.hidden);
  const limits = visible.reduce((n, e) => n + (e.limitPerPeriodMinor || 0), 0);
  envSec.append(h("div", { class: "sect" }, h("h2", { id: "h-env", text: t("budget.envelopes") }), btn({ label: t("common.add"), cls: "ghost sm", icon: "plus", id: "env-add", onClick: () => openEnvForm(ctx, null) })),
    h("div", { class: "summary glass", id: "env-summary" }, h("div", {}, h("small", { text: t("budget.envTotal") }), h("b", { class: "num", text: money(ctx, limits) })),
      h("div", { class: "right" }, h("small", { text: t("budget.spendablePeriod") }), h("b", { class: "num mint", text: money(ctx, spendableThisPeriod(state, res, today)) }))));
  const grid = h("div", { class: "envgrid", id: "env-grid" });
  for (const e of visible) {
    const id = envIdOf(e);
    const spent = envelopeSpent(state.transactions, id, res.periodStart, res.nextPay);
    const lim = e.limitPerPeriodMinor || 0;
    const over = lim > 0 && spent > lim;
    const card = h("button", { type: "button", class: `env glass${over ? " over" : ""}`, id: `env-${id}`, "aria-label": t("budget.editEnvNamed", { name: envName(ctx, e) }), on: { click: () => openEnvForm(ctx, e) } },
      h("div", { class: "top" }, h("span", { class: "chipico" }, icon(e.icon || "tag")), h("b", { text: envName(ctx, e) })));
    if (lim > 0) {
      card.append(h("div", { class: "left num" }, over ? t("env.over", { amount: money(ctx, spent - lim) }) : money(ctx, lim - spent), h("small", { text: t(over ? "env.thisPeriod" : "env.left") })),
        bar((spent / lim) * 100), h("div", { class: "of num", text: t("env.of", { spent: money(ctx, spent), limit: money(ctx, lim) }) }));
    } else card.append(h("div", { class: "left num" }, money(ctx, spent), h("small", { text: t("env.spentNoLimit") })), h("div", { class: "nolimit", text: t("env.noLimit") }));
    grid.append(card);
  }
  envSec.append(grid);
  const hidden = state.envelopes.filter((e) => e.hidden);
  if (hidden.length) envSec.append(h("div", { class: "hiddenlist" }, h("span", { class: "field-hint", text: t("budget.hidden") }), hidden.map((e) => btn({ label: envName(ctx, e), cls: "ghost sm", icon: "eye", id: `env-show-${envIdOf(e)}`, onClick: async () => { await ctx.change(() => showEnvelope(ctx.store, e.id)); ctx.refresh(); } }))));

  root.append(disclaimerNote(ctx));
}

function openEnvForm(ctx, env) {
  const { t } = ctx.i18n;
  const d = openDialog({ title: t(env ? "budget.editEnv" : "budget.addEnv"), id: "env-dlg", closeLabel: t("common.close") });
  const preset = Boolean(env && env.presetId);
  const name = field({ label: t("budget.envName"), id: "env-name", value: env ? envName(ctx, env) : "", attrs: { maxlength: 40, disabled: preset, autocomplete: "off" } });
  const limit = field({ label: t("budget.envLimit"), id: "env-limit", value: env && env.limitPerPeriodMinor ? plainMoney(env.limitPerPeriodMinor) : "", attrs: { inputmode: "decimal", autocomplete: "off" }, hint: t("budget.envLimitHint") });
  const ic = field({ label: t("budget.envIcon"), id: "env-icon", value: env?.icon ?? "tag", options: ENVELOPE_ICONS.map((i) => ({ value: i, label: t(`icon.${i}`) })) });
  d.body.append(name.el, limit.el, ic.el);
  if (env) d.foot.append(btn({ label: t(preset ? "budget.hide" : "common.delete"), cls: "danger", icon: preset ? "eye-off" : "trash", id: "env-delete", onClick: async () => {
    if (!preset && !(await ctx.confirm({ title: t("budget.deleteEnvTitle"), message: t("budget.deleteEnvMsg") }))) return;
    try { await ctx.change(() => deleteEnvelope(ctx.store, env.id), (r) => t(r === "hidden" ? "done.hidden" : "done.deleted")); d.close(true); ctx.refresh(); } catch (e) { ctx.fail(e); }
  } }));
  d.foot.append(btn({ label: t("common.cancel"), id: "env-cancel", onClick: () => d.close() }), btn({ label: t("common.save"), cls: "primary", id: "env-save", onClick: async () => {
    const raw = limit.input.value.trim();
    const v = raw ? readMoney(raw) : 0;
    if (raw) { const ak = amountErrorKey(raw, v); if (ak) { limit.setError(t(ak)); return; } }
    if (!preset && !name.input.value.trim()) { name.setError(t("bills.err.name")); return; }
    try { await ctx.change(() => saveEnvelope(ctx.store, env?.id, { name: preset ? undefined : name.input.value, icon: ic.input.value, limitPerPeriodMinor: v })); d.close(true); ctx.refresh(); } catch (e) { ctx.fail(e); }
  } }));
  (preset ? limit : name).input.focus();
}

