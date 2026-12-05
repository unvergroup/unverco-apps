// NOT: UID bicimi tests/rr-ics.test.mjs I2 (spec §8.3) ile ayni; spec §22 karar 6 ('rr-<caseId>-<checkDate>@unverco') ile CELISIR: Sef karari raporda.
// .ics takvim hatirlatmasi (RFC 5545; spec §8.3). SAF: metin uretir, indirme core/files.js downloadText ile. Tum gun olayi, 09:00 alarmi, adres yok.
import { addDays } from "../../core/dates.js";

const CRLF = "\r\n";
// RFC 5545 3.3.11: ters bolu, noktali virgul, virgul kacislanir; CRLF, tek CR ve tek LF "\n" olur (ciplak CR satir acmaz).
const esc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
const noUrl = (s) => String(s ?? "").replace(/\b(?:https?|ftp):\/\/\S*/gi, "").replace(/\bwww\.\S*/gi, "").replace(/mailto:\S*/gi, "").replace(/:\/\//g, "");
const compact = (iso) => iso.replace(/-/g, "");
const utcStamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const enc = new TextEncoder();

// 75 oktet katlama: cok baytli karakter (Han, aksan) ASLA bolunmez; devam satiri bosluk ile baslar (bosluk 1 oktet sayilir).
export function fold(line) {
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = "", n = 0, limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > limit) { out.push(cur); cur = " "; n = 1; limit = 75; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join(CRLF);
}

/** { caseId, checkDate, summary, description } -> .ics metni. now: DTSTAMP icin (test). */
export function buildIcs({ caseId, checkDate, summary, description }, now = new Date()) {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//UNVERCO//Subscription Finder Refund Ready//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${caseId}-${checkDate}@subscription-finder.unverco`, `DTSTAMP:${utcStamp(now)}`,
    `DTSTART;VALUE=DATE:${compact(checkDate)}`, `DTEND;VALUE=DATE:${compact(addDays(checkDate, 1))}`,
    `SUMMARY:${esc(noUrl(summary))}`, `DESCRIPTION:${esc(noUrl(description))}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(noUrl(summary))}`, "TRIGGER:PT9H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join(CRLF) + CRLF;
}
