// Yerellestirme: kitin Ingilizce urettigi bicimli metinler (ortam etiketi, kontrol adi, profil adi) ve yerlesik ornek sonuclar
// secili dile cevrilir. Kitin serbest metinleri (hata iletisi, yeniden uretme, duzeltme istemi) gercek sonuclarda oldugu gibi kalir (Yardim bunu soyler).
// Ornek sonuc kayitli kalir (Ingilizce); GORUNTULENIRKEN secili dile cevrilir, bu yuzden dil degisince kayitli ornek de yerellesir.
import { SAMPLE_DONT_SHIP } from "./sample.js";

export const CHECK_KEYS = Object.freeze({
  "Main journey": "main_journey", "Blank screen": "blank_screen", "Blank screen (image analysis)": "blank_image", "Horizontal overflow": "overflow",
  "Clipped text": "clipped", "Touch target 44px": "touch", "Console errors": "console", "Offline launch": "offline", "Data persistence": "persistence",
  "Primary action reachable": "primary", "Print page count": "print",
});
// Ortam kisa adlari ozel adlardir (urun / tarayici adi); cevrilmez.
const ENV_SHORT = { "web-chromium": "Chromium", "web-firefox": "Firefox", "web-webkit": "WebKit", "android-emulator": "Android", "ios-simulator": "iOS",
  "windows-edge": "Edge (Windows)", "windows-chrome": "Chrome (Windows)", "windows-firefox": "Firefox (Windows)" };
export const envShort = (id) => ENV_SHORT[id] ?? id;

export const checkName = (t, name) => (CHECK_KEYS[name] ? t(`check.${CHECK_KEYS[name]}`) : name);

export function envLabel(t, label) {
  let m;
  if ((m = /^Chrome engine \(Chromium\), (\d+) device profiles$/.exec(label))) return t("env.label.chromium", { n: m[1] });
  if ((m = /^Firefox engine, (\d+) device profiles$/.exec(label))) return t("env.label.firefox", { n: m[1] });
  if ((m = /^Safari engine \(WebKit\), (\d+) device profiles$/.exec(label))) return t("env.label.webkit", { n: m[1] });
  if ((m = /^(Microsoft Edge|Google Chrome|Firefox) on Windows, (\d+) device profiles$/.exec(label))) return t("env.label.windows", { name: m[1], n: m[2] });
  if ((m = /^Android (\S+) \(API (\d+)\) emulator, Chrome$/.exec(label))) return t("env.label.android", { v: m[1], api: m[2] });
  if ((m = /^(.+) \(iOS (\S+) simulator\), Mobile Safari$/.exec(label))) return t("env.label.ios", { device: m[1], ios: m[2] });
  return label;
}

export function profileName(t, p) {
  let m;
  if ((m = /^(.+) landscape$/.exec(p))) return t("profile.landscape", { name: profileName(t, m[1]) });
  if ((m = /^(.+) \(iOS (\S+) simulator\)$/.exec(p))) return t("profile.ios", { device: m[1], ios: m[2] });
  if ((m = /^Android (\S+) \(API (\d+)\) emulator$/.exec(p))) return t("profile.android", { v: m[1], api: m[2] });
  return p;
}

/** "ship" | "dontship" | null: yerlesik ornek mi (depo adi ornek depodur ve kayit kaynagi ornek)? */
export const sampleKind = (entry) => (entry?.source === "sample" && entry.data?.repo === "example-owner/example-app" ? (entry.data.summary.verdict === "SHIP" ? "ship" : "dontship") : null);
/** Gecmis listesinde ve iceri aktarma bildiriminde gorunen ad: ornek ise dile gore, degilse dosya adi. */
export const entryName = (t, entry) => { const k = sampleKind(entry); return k ? t(`home.sample.${k}`) : entry.name; };

/** Goruntulenecek veri: ortam etiketleri, kontrol ve profil adlari yerel; ornekse tum ornek metinler secili dilde. Kayitli veri degismez. */
export function localData(ctx, entry) {
  const { t } = ctx;
  const d = entry.data;
  const kind = sampleKind(entry);
  const localSample = kind !== null && ctx.i18n.lang !== "en";
  const envs = d.environments.map((e) => ({ ...e, label: envLabel(t, e.label) }));
  const labelOf = (id) => envs.find((e) => e.id === id)?.label ?? id;
  const failures = d.failures.map((f) => {
    const n = /^F(\d)$/.exec(f.id)?.[1];
    const check = checkName(t, f.check);
    let profile = profileName(t, f.profile);
    if (!(localSample && n && SAMPLE_DONT_SHIP.failures.some((s) => s.id === f.id))) return { ...f, check, profile };
    const msgKey = `sample.f${n}.msg`;
    const message = t(msgKey) === msgKey ? f.message : t(msgKey); // F2: kitin teknik konsol iletisi oldugu gibi
    const pk = `sample.f${n}.profile`;
    if (t(pk) !== pk) profile = t(pk);
    const repro = t(`sample.f${n}.repro`);
    const app = t("sample.app");
    return { ...f, check, profile, app, message, repro,
      fix_prompt: t("sample.prompt", { app, check, meaning: t(`sample.f${n}.mean`), env: labelOf(f.environment), profile, message, repro }) };
  });
  return { ...d, environments: envs, failures, notes: localSample ? [t("sample.note")] : d.notes };
}
