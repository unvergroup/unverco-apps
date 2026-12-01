import { announce, burstFrom, countUp, fxNow, rain, star } from "./fx.js";
import { btn, h, ic, streakText, topbar } from "./ui.js";

const NS = "http://www.w3.org/2000/svg";
const BIG = ["m30", "m50", "m75", "m100", "finish"];
const MID = ["m7", "m14", "m21"];

function svgEl(tag, attrs = {}, kids = []) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  for (const k of kids) e.append(k);
  return e;
}
const stop = (o, c, op) => svgEl("stop", { offset: o, "stop-color": c, ...(op === undefined ? {} : { "stop-opacity": op }) });

function badgeSvg(num, daysLabel, lang) {
  const rays = svgEl("g", { class: "rays", opacity: ".9" });
  for (let i = 0; i < 16; i++) {
    const long = i % 2 === 0;
    rays.append(svgEl("path", { d: `M100 100 L${long ? 96 : 97.5} ${long ? 2 : 14} L${long ? 104 : 102.5} ${long ? 2 : 14} Z`, fill: "url(#bgr)", opacity: long ? 0.55 : 0.35, transform: `rotate(${i * 22.5} 100 100)` }));
  }
  const ticks = svgEl("g");
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; ticks.append(svgEl("circle", { cx: (100 + Math.cos(a) * 62).toFixed(1), cy: (100 + Math.sin(a) * 62).toFixed(1), r: 1.6, fill: "#FFC94A", opacity: 0.8 })); }
  const defs = svgEl("defs", {}, [
    svgEl("linearGradient", { id: "bgr", x1: 0, y1: 0, x2: 1, y2: 1 }, [stop(0, "#FF4D6D"), stop(0.5, "#FF8A3D"), stop(1, "#FFC94A")]),
    svgEl("radialGradient", { id: "bdisc", cx: ".5", cy: ".35", r: ".7" }, [stop(0, "#4A1A2C"), stop(1, "#160B12")]),
    svgEl("linearGradient", { id: "bshine", x1: 0, y1: 0, x2: 1, y2: 0 }, [stop(0, "#fff", 0), stop(0.5, "#fff", 0.55), stop(1, "#fff", 0)]),
    svgEl("clipPath", { id: "bclip" }, [svgEl("circle", { cx: 100, cy: 100, r: 70 })])]);
  const t1 = svgEl("text", { x: 100, y: 124, "text-anchor": "middle", fill: "#FFF3EC", class: "bn" }); t1.textContent = String(num);
  const t2 = svgEl("text", { x: 100, y: 144, "text-anchor": "middle", fill: "#FFC94A", class: "bl" }); t2.textContent = daysLabel.toLocaleUpperCase(lang);
  const use = svgEl("use", { href: "#star4", x: 88, y: 46, width: 24, height: 24, fill: "#FFF3EC" });
  const shine = svgEl("g", { class: "shine" }, [svgEl("rect", { x: 40, y: 0, width: 56, height: 200, fill: "url(#bshine)", transform: "skewX(-20)" })]);
  return svgEl("svg", { class: "badge", viewBox: "0 0 200 200", "aria-hidden": "true" }, [defs, rays, svgEl("circle", { cx: 100, cy: 100, r: 78, fill: "url(#bgr)" }), svgEl("circle", { cx: 100, cy: 100, r: 70, fill: "url(#bdisc)" }), ticks, use, t1, t2, svgEl("g", { "clip-path": "url(#bclip)" }, [shine])]);
}

export function showCelebration(ctx, c, kind) {
  const { t, model } = ctx;
  const s = model.summary(c), st = model.stats(c);
  const n = /^m(\d+)$/.test(kind) ? Number(kind.slice(1)) : s.completed;
  const finished = kind === "finish";
  const badgeName = t(`badge.kind.${kind}`);
  const prev = document.activeElement;
  const layer = h("div", { class: "cele-layer", id: "celebration", role: "dialog", "aria-modal": "true", "aria-labelledby": "h-cele" });
  const cele = h("div", { class: "cele" });
  const replay = h("button", { class: "ibtn replay", type: "button", id: "replayBtn", "aria-label": t("cele.replay") }, ic("rotate-ccw"));
  const sparks = [["-4px", "30px", ".5s", 22], ["0", "6px", ".65s", 16], ["-8px", "40px", ".8s", 22], ["14px", "8px", ".95s", 14]].map(([a, b, d, sz], i) => {
    const sp = h("span", { class: "spk" }, star()); sp.style.width = `${sz}px`; sp.style.height = `${sz}px`; sp.style.animationDelay = d;
    if (i === 0) { sp.style.left = a; sp.style.top = b; } else if (i === 1) { sp.style.right = a; sp.style.top = b; } else if (i === 2) { sp.style.right = a; sp.style.bottom = b; } else { sp.style.left = a; sp.style.bottom = b; }
    return sp;
  });
  const bw = h("div", { class: "badge-wrap", role: "img", "aria-label": `${badgeName}, ${ctx.tn("cele.nDays", n)}` }, badgeSvg(n, t("cele.days"), ctx.i18n.lang), ...sparks);
  const title = h("h1", { class: "cele-title h1focus", id: "h-cele", tabindex: "-1", text: finished ? t(s.completed >= s.plannedDays ? "finish.complete" : "finish.partial") : t("cele.dayTitle", { n }) });
  const fu = (el, d) => { el.classList.add("fade-up"); el.style.animationDelay = `${d}s`; return el; };
  const sub = fu(h("p", { class: "cele-sub", text: finished ? t("cele.finishSub", { name: c.name }) : ctx.tn("cele.msSub", n, { name: c.name }) }), 0.45);
  const unlock = fu(h("div", { class: "unlock", id: "unlockChip" }, ic("trophy"), t("badge.earned", { name: badgeName })), 0.55);
  const stat = (v, l, id) => h("div", {}, h("b", { class: "num", id, "data-count": String(v), text: String(v) }), h("span", { text: l }));
  const stats = fu(h("div", { class: "cstats", id: "celeStats" }, stat(st.days, t("cele.daysDone"), "cs-days"), stat(st.bestStreak, t("cele.bestStreak"), "cs-streak"), stat(st.tasks, t("cele.tasksDone"), "cs-tasks")), 0.65);
  const close = () => { layer.remove(); document.documentElement.classList.remove("no-scroll"); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); ctx.refresh(); };
  const btns = fu(h("div", { class: "cbtns" },
    btn(t("cele.share"), { glyph: "share-2", full: true, id: "celeShare", onClick: () => { ctx.sel = c.id; layer.remove(); ctx.go("#/share"); ctx.refresh(); } }),
    s.state === "finished" ? btn(t("cele.round2"), { variant: "s", glyph: "rotate-ccw", full: true, id: "roundBtn", onClick: async () => { try { const r = await model.runAgain(c); ctx.sel = r.id; layer.remove(); ctx.toast(t("today.started", { name: r.name }), { kind: "success" }); ctx.go("#/today"); ctx.refresh(); } catch (e) { ctx.fail(e); } } }) : null,
    s.state === "finished" ? btn(t("cert.open"), { variant: "s", glyph: "trophy", full: true, id: "celeCert", onClick: () => ctx.openCertificate(c) }) : null,
    btn(t("cele.continue"), { variant: "g", full: true, id: "celeClose", onClick: close })), 0.75);
  cele.append(h("div", { class: "cele-bg", "aria-hidden": "true" }), replay, bw, title, sub, unlock, stats, btns);
  layer.append(topbar(ctx, { overlay: true }), cele);
  let lock = 0;
  const play = () => {
    cele.classList.remove("play"); void cele.offsetWidth; cele.classList.add("play");
    if (fxNow() === "full") {
      rain(120, 1600);
      for (const el of cele.querySelectorAll("[data-count]")) countUp(el, Number(el.dataset.count), 900, 650);
      replay.disabled = true; clearTimeout(lock); lock = setTimeout(() => { replay.disabled = false; }, 1700);
    }
    announce(`${title.textContent}. ${t("badge.earned", { name: badgeName })}`);
  };
  replay.addEventListener("click", play);
  layer.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  document.body.append(layer);
  title.focus({ preventScroll: true });
  play();
}

export function onDayComplete(ctx, c, res, ringNode) {
  const { t } = ctx;
  const pend = res.celebrations ?? [], s = res.summary;
  const kinds = pend.map((p) => p.kind);
  const big = kinds.find((k) => BIG.includes(k)), mid = kinds.find((k) => MID.includes(k));
  const msg = t("cele.dayComplete", { n: s.dayNumber, streak: streakText(ctx, s.streak) });
  const share = { id: "toast-share", label: t("cele.shareShort"), onClick: () => { ctx.sel = c.id; ctx.go("#/share"); } };
  if (big) { announce(`${msg} ${t("badge.earned", { name: t(`badge.kind.${big}`) })}`); showCelebration(ctx, c, big); return; }
  if (mid) {
    rain(120, 1600);
    const ms = t("cele.milestone", { name: t(`badge.kind.${mid}`) });
    announce(`${msg} ${ms}`); ctx.toast(`${t("cele.dayDone", { n: s.dayNumber })} ${ms}`, { kind: "success", ms: 6000, action: share });
    return;
  }
  burstFrom(ringNode, 40);
  if (kinds.includes("comeback")) { announce(`${msg} ${t("comeback.welcome")}`); ctx.toast(t("comeback.welcome"), { kind: "success", ms: 6000, action: share }); return; }
  announce(msg);
  ctx.toast(t("cele.dayDoneSee", { n: s.dayNumber }), { kind: "success", ms: 6000, action: share });
}

export function onSheetCelebrate(ctx, c, res) {
  const kinds = (res.celebrations ?? []).map((p) => p.kind);
  const big = kinds.find((k) => BIG.includes(k));
  if (big) { showCelebration(ctx, c, big); return; }
  const mid = kinds.find((k) => MID.includes(k));
  if (mid) { rain(120, 1600); ctx.toast(ctx.t("cele.milestone", { name: ctx.t(`badge.kind.${mid}`) }), { kind: "success" }); }
}
