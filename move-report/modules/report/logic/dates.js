// Rapor tarihi: "YYYY-MM-DD" metni; gosterim Intl ile (saat dilimi kaymaz).
import { parseIso } from "../../../core/dates.js";

export function formatReportDate(iso, locale = "en-US", opts = { dateStyle: "medium" }) {
  const p = parseIso(iso);
  if (!p) return "";
  return new Intl.DateTimeFormat(locale, opts).format(new Date(p.year, p.month - 1, p.day));
}
