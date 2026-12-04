// Karsilastirma: ayni mulkun tasinma girisi ve cikisi kalem kalem yan yana; kotulesenler kirmizi, iyilesenler yesil.
import { h, btn, field } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { compareReports, pickPair, summarize } from "../logic/compare.js";
import { formatReportDate } from "../logic/dates.js";
import { tpair } from "../logic/plural.js";
import { empty, hello, statusPill, thumbUrls, typeBadge } from "./common.js";
import { openPhotoViewer } from "./dialogs.js";

const TAG_ICON = { worse: "worse", better: "better", same: "equal", added: "plus", removed: "minus", na: "ban", unrated: "ban" };

export async function mountCompare(ctx, root, { state, params }) {
  const { t } = ctx.i18n;
  ctx.setActions();
  const [aId, bId] = params;
  const before = state.reports.find((r) => r.id === aId), after = state.reports.find((r) => r.id === bId);
  if (!before || !after) return picker(ctx, root, state);

  const prop = state.properties.find((p) => p.id === before.propertyId);
  const cmp = compareReports(before, after);
  const ids = cmp.rooms.flatMap((r) => r.rows.flatMap((x) => [...(x.before?.photos ?? []), ...(x.after?.photos ?? [])]));
  const urls = await thumbUrls(ctx, ids);
  const summary = summarize(cmp.counts, t);

  root.append(h("section", { class: "reporthead glass", id: "compare-head" },
    h("a", { class: "backlink", href: "#/compare", id: "back-compare" }, icon("left", { size: 18 }), h("span", { text: t("compare.pick") })),
    h("div", { class: "rh-title" }, h("h1", { text: prop?.name ?? t("compare.title") }), h("p", { class: "cmp-dates" },
      h("a", { class: "chip-link", href: `#/report/${before.id}` }, typeBadge(t, before.type), ` ${formatReportDate(before.date, ctx.i18n.locale)}`), icon("right", { size: 16 }),
      h("a", { class: "chip-link", href: `#/report/${after.id}` }, typeBadge(t, after.type), ` ${formatReportDate(after.date, ctx.i18n.locale)}`))),
    h("p", { class: `cmp-summary${cmp.changes ? (cmp.counts.worse ? " bad" : " good") : ""}`, id: "compare-summary", text: summary }),
    h("div", { class: "kpis" },
      [["worse", cmp.counts.worse, "compare.kpi.worse"], ["better", cmp.counts.better, "compare.kpi.better"], ["same", cmp.counts.same + cmp.counts.na + cmp.counts.unrated, "compare.kpi.same"]].map(([k, n, label]) => h("div", { class: `kpi kpi-${k}`, id: `kpi-${k}` }, h("b", { text: String(n) }), h("span", { text: t(label) }))),
      cmp.counts.added ? h("div", { class: "kpi kpi-added" }, h("b", { text: String(cmp.counts.added) }), h("span", { text: t("compare.kpi.added") })) : null,
      cmp.counts.removed ? h("div", { class: "kpi kpi-removed" }, h("b", { text: String(cmp.counts.removed) }), h("span", { text: t("compare.kpi.removed") })) : null),
    h("div", { class: "btnrow" },
      btn({ label: t("rep.printPdf"), cls: "primary", icon: "printer", id: "print-compare", onClick: () => ctx.exportCompare(before.id, after.id, "print") }),
      btn({ label: t("rep.downloadPdf"), icon: "download", id: "download-compare", onClick: () => ctx.exportCompare(before.id, after.id, "download") }))));

  const only = h("input", { type: "checkbox", id: "only-changes", checked: true });
  const toggle = h("label", { class: "check", for: "only-changes" }, only, h("span", { text: t("compare.onlyChanges") }));
  root.append(h("div", { class: "cmp-toolbar" }, h("h2", { class: "sec", text: t("compare.items") }), toggle));

  const thumbs = (item) => h("div", { class: "cmp-thumbs" }, (item?.photos ?? []).filter((id) => urls[id]).map((id) => h("button", { type: "button", class: "thumb", "aria-label": t("photo.view"), "data-photo": id, on: { click: () => openPhotoViewer(ctx, id, { caption: ctx.names.item(item) }) } }, h("img", { src: urls[id], alt: "" }))));
  const side = (label, item, type) => h("div", { class: "cmp-side" }, h("span", { class: "cmp-label", text: label }),
    item ? h("div", {}, statusPill(t, item.status), item.note ? h("p", { class: "cmp-note", text: item.note }) : h("p", { class: "cmp-note muted", text: t("compare.noNote") }), thumbs(item)) : h("p", { class: "muted", text: t("compare.notInReport") }));

  const body = h("div", { class: "cmp-body", id: "compare-body" });
  const apply = () => body.classList.toggle("only-changes", only.checked);
  for (const room of cmp.rooms) {
    const changes = room.rows.filter((x) => ["worse", "better", "added", "removed"].includes(x.result)).length;
    const sec = h("section", { class: `cmp-room${changes ? " has-changes" : ""}`, id: `cmp-room-${room.name.replace(/[^\p{L}\p{N}]+/gu, "-")}` },
      h("header", {}, h("h3", { text: ctx.names.room(room) }), h("span", { class: `pill ${changes ? "neutral" : "st-good"}`, text: changes ? tpair(ctx.i18n, "compare.change1", "compare.changesN", changes) : t("compare.noChangesShort") })));
    for (const row of room.rows) {
      sec.append(h("article", { class: `cmp-row ${row.result}`, "data-result": row.result },
        h("div", { class: "cmp-head" }, h("span", { class: `tag tag-${row.result}` }, icon(TAG_ICON[row.result] ?? "ban", { size: 15 }), h("span", { text: t(`compare.tag.${row.result}`) })), h("b", { text: ctx.names.item(row) })),
        h("div", { class: "cmp-cols" }, side(`${t(`type.${before.type}`)}`, row.before), side(`${t(`type.${after.type}`)}`, row.after))));
    }
    body.append(sec);
  }
  if (!cmp.rooms.length) body.append(empty({ iconName: "compare", title: t("compare.nothingToShow") }));
  only.addEventListener("change", apply); apply();
  root.append(body);
  root.append(h("p", { class: "note" }, icon("info", { size: 14 }), " ", t("disclaimer")));
}

function picker(ctx, root, state) {
  const { t } = ctx.i18n;
  root.append(hello(t("compare.title"), t("compare.sub")));
  const props = state.properties.filter((p) => state.reports.some((r) => r.propertyId === p.id));
  if (!props.length) { root.append(empty({ iconName: "compare", title: t("compare.emptyTitle"), text: t("compare.emptyText"), actions: [h("a", { class: "btn primary", href: "#/home" }, t("nav.home"))] })); return; }
  const first = props.find((p) => pickPair(state.reports.filter((r) => r.propertyId === p.id))) ?? props[0];
  const pf = field({ label: t("rep.property"), id: "cmp-property", value: first.id, options: props.map((p) => ({ value: p.id, label: p.name })) });
  const lab = (r) => `${t(`type.${r.type}`)} · ${formatReportDate(r.date, ctx.i18n.locale)}`;
  const af = field({ label: t("compare.before"), id: "cmp-before", options: [] });
  const bf = field({ label: t("compare.after"), id: "cmp-after", options: [] });
  const go = h("a", { class: "btn primary", id: "cmp-go", href: "#/compare" }, icon("compare"), h("span", { text: t("compare.go") }));
  const fill = () => {
    const mine = state.reports.filter((r) => r.propertyId === pf.input.value);
    const pair = pickPair(mine);
    const opts = (sel) => sel.replaceChildren(...mine.map((r) => h("option", { value: r.id, text: lab(r) })));
    opts(af.input); opts(bf.input);
    if (pair) { af.input.value = pair.moveIn.id; bf.input.value = pair.moveOut.id; }
    else if (mine.length > 1) { af.input.value = mine[mine.length - 1].id; bf.input.value = mine[0].id; }
    link();
  };
  const link = () => { go.setAttribute("href", `#/compare/${af.input.value}/${bf.input.value}`); const same = af.input.value === bf.input.value || !af.input.value; go.setAttribute("aria-disabled", String(same)); go.classList.toggle("disabled", same); };
  pf.input.addEventListener("change", fill); af.input.addEventListener("change", link); bf.input.addEventListener("change", link);
  go.addEventListener("click", (e) => { if (go.getAttribute("aria-disabled") === "true") { e.preventDefault(); ctx.notify(t("compare.needTwo"), "error"); } });
  fill();
  root.append(h("section", { class: "card glass" }, h("div", { class: "formgrid" }, pf.el, af.el, bf.el), h("div", { class: "btnrow" }, go), h("p", { class: "muted small", text: t("compare.hint") })));
}
