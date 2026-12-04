// iPhone Safari sekmesinde (ana ekrana eklenmemis) 7 gun kullanilmayan sitenin verisi silinebilir: yedek uyarisi (spec §6, Y1).
import { h } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";

export const isIosTab = (nav = globalThis.navigator) => /iPhone|iPad|iPod/.test(String(nav?.userAgent ?? "")) && nav?.standalone !== true;

/** Uyari satiri ya da null. Yalniz iPhone/iPad Safari sekmesinde. */
export function ios7Band(ctx) {
  if (!isIosTab()) return null;
  return h("p", { class: "note rr-ios7", id: "backup-banner" }, icon("alert", { size: 14 }), " ", ctx.i18n.t("rr.backup.ios7"), " ", h("a", { href: "#/settings", text: ctx.i18n.t("nav.settings") }));
}
