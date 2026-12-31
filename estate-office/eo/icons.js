// Simgeler: kendi cizimlerimiz, satir ici SVG (dis dosya yok). 24x24, cizgi; renk CSS'ten (currentColor).
// CSP satir ici stil ve betige izin vermez: SVG, DOM ile (createElementNS) kurulur.
const NS = "http://www.w3.org/2000/svg";
const P = {
  house: ["M3.5 11.5L12 4l8.5 7.5M5.5 10v10h13V10M10 20v-5.5h4V20"],
  estate: ["M2.5 20.5h19M4.5 20.5V11l7.5-6 7.5 6v9.5M9.5 20.5V14h5v6.5M12 5V2.5M7 11.5h2M15 11.5h2"],
  door: ["M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M4 21h16M14.5 12.2v.3"],
  shield: ["M12 3l7.5 3v6c0 4.6-3.2 7.9-7.5 9-4.3-1.1-7.5-4.4-7.5-9V6L12 3zM9 12l2.2 2.2L15.2 10"],
  bolt: ["M13 3L5.5 13.5H11L10 21l8-11h-5.5L13 3z"],
  book: ["M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v15H7a2.5 2.5 0 0 0-2.5 2.5v-15zM4.5 20.5A2.5 2.5 0 0 0 7 21h12.5M9 7.5h6M9 11h4"],
  car: ["M4 16.5v-4l2-5.5a1.5 1.5 0 0 1 1.4-1h9.2A1.5 1.5 0 0 1 18 7l2 5.500v4M3 12.5h18M5 16.500h14v2H5z", "c7.5 14.5 0.6", "c16.5 14.5 0.6"],
  frame: ["M3.5 4.5h17v15h-17zM6.5 7.5h11v9h-11zM6.5 14.5l3-3 2.5 2.5 2-2 3.500 3.500"],
  glass: ["M7 3h10l-.6 5.500a4.400 4.400 0 0 1-8.800 0L7 3zM12 13v7.500M8.500 20.500h7M7.400 7h9.200"],
  sofa: ["M5 11V8.500A2.500 2.500 0 0 1 7.500 6h9A2.500 2.500 0 0 1 19 8.500V11M3.500 11.500a1.500 1.500 0 0 1 3 0V14h11v-2.500a1.500 1.500 0 0 1 3 0V17.500h-17v-6zM5.500 17.500V20M18.500 17.500V20"],
  helm: ["c12 12 6.5", "c12 12 1.6", "M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22M4.9 4.9l2.5 2.5M16.6 16.6l2.5 2.5M19.1 4.9l-2.5 2.5M7.4 16.6l-2.5 2.5"],
  boat: ["M3 15h18l-2.2 4.2a2 2 0 0 1-1.8 1.1H7a2 2 0 0 1-1.8-1.1L3 15zM12 3v9M12 4l6 8h-6M12 6l-4 6h4"],
  log: ["M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM5 17a3 3 0 0 1 3-3h11M9 8h6M9 11h4"],
  wrench: ["M14.5 6.5a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3l8.5-8.5a4 4 0 0 0-2-2zM14.5 6.5l3 3"],
  box: ["M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5v-9zM3.5 7.5L12 12l8.5-4.5M12 12v9"],
  buoy: ["c12 12 9", "c12 12 3.6", "M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"],
  doc: ["M7 3h7l5 5v13H7V3zM14 3v5h5M10 13h6M10 17h6"],
  cal: ["M6 5h12a2.5 2.5 0 0 1 2.5 2.5V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V7.5A2.5 2.5 0 0 1 6 5zM3.5 10h17M8 3v4M16 3v4"],
  crew: ["c9 8.5 3.2", "M3 20a6 6 0 0 1 12 0M16 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.4A6 6 0 0 1 21 20"],
  coin: ["c12 12 9", "M15 9.2c-.5-1-1.6-1.7-3-1.7-1.8 0-3 1-3 2.2 0 3 6 1.5 6 4.6 0 1.2-1.2 2.2-3 2.2-1.5 0-2.7-.7-3.2-1.8M12 5.5v13"],
  chart: ["M4 4v16h16M8 16v-4M12 16V8M16 16v-6"],
  check: ["M4 6.5l2 2 3.5-3.5M4 13.5l2 2 3.5-3.5M13 7h7M13 14h7M13 20h7M4 20h3"],
  fuel: ["M5 20V5.5A1.5 1.5 0 0 1 6.500 4h6A1.5 1.5 0 0 1 14 5.5V20M3.5 20h12M7.5 8h4M14 10h2a2 2 0 0 1 2 2v4.5a1.5 1.5 0 0 0 3 0V9l-3-3"],
  gear: ["c12 12 3", "M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.800 1.800M16.6 16.6l1.800 1.800M18.4 5.6l-1.800 1.800M7.4 16.6l-1.800 1.800"],
  sync: ["M20 5v5h-5M4 19v-5h5M19.5 10A8 8 0 0 0 5.5 7.5M4.5 14a8 8 0 0 0 14 2.5"],
  more: ["c5 12 1.3", "c12 12 1.3", "c19 12 1.3"],
  anchor: ["c12 5.5 2.300", "M12 7.800V21M5 13a7 7 0 0 0 14 0M9 11h6M3.500 13H6M18 13h2.500"],
  route: ["c6 18 2.200", "c18 6 2.200", "M8.200 18H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h5.800"],
  clock: ["c12 12 9", "M12 7v5l3.500 2"],
  gauge: ["M4 17a8 8 0 1 1 16 0M12 17l4-5M7.500 17h9"],
  clipboard: ["M8 5h8v3H8zM8 6H6.500A1.500 1.500 0 0 0 5 7.500V19a1.500 1.500 0 0 0 1.500 1.500h11A1.500 1.500 0 0 0 19 19V7.500A1.500 1.500 0 0 0 17.500 6H16M9 12h6M9 16h4"],
  alert: ["M12 4l9 16H3l9-16zM12 10v4.500M12 17.300v.200"],
  basket: ["M4 10h16l-1.500 9a1.500 1.500 0 0 1-1.500 1.300H7a1.500 1.500 0 0 1-1.500-1.300L4 10zM8 10l3-6M16 10l-3-6M9 14v3M12 14v3M15 14v3"],
  crane: ["M5 21V5l12-2v3L5 8M17 6v6M15 12h4v3h-4zM3 21h8"],
  card: ["M4 6h16a1.500 1.500 0 0 1 1.500 1.500v9A1.500 1.500 0 0 1 20 18H4a1.500 1.500 0 0 1-1.500-1.500v-9A1.500 1.500 0 0 1 4 6z", "c8.500 11 1.800", "M5.500 15.500a3 3 0 0 1 6 0M14 10h4.500M14 13.500h3"],
  receipt: ["M6 3h12v18l-2.500-1.500L13 21l-2-1.500L9 21l-3-1.500V3zM9 8h6M9 12h6M9 16h3"],
  heart: ["M12 20s-7-4.300-7-10a4 4 0 0 1 7-2.600A4 4 0 0 1 19 10c0 5.700-7 10-7 10z"],
  key: ["c8 15 4", "M11 12.200L20 3.500M16.500 7l2.500 2.500M14 9.500l2 2"],
  wallet: ["M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7zM4 7l11-3v3M15.500 13.500h4.500"],
  target: ["c12 12 9", "c12 12 5", "c12 12 1.200"],
  help: ["c12 12 9", "M9.500 9.500a2.600 2.600 0 1 1 3.800 2.300c-.800.500-1.300 1.100-1.300 2.200M12 17.300v.200"],
  plus: ["M12 5v14M5 12h14"],
  print: ["M7 8V3.500h10V8M7 17H5a1.500 1.500 0 0 1-1.500-1.500v-6A1.500 1.500 0 0 1 5 8h14a1.500 1.500 0 0 1 1.500 1.500v6A1.500 1.500 0 0 1 19 17h-2M7 14h10v6.500H7z"],
  back: ["M15 5l-7 7 7 7"],
  down: ["M12 4v12M6.500 11l5.500 5.500 5.500-5.500M5 20h14"],
  up: ["M12 20V8M6.500 13L12 7.500 17.500 13M5 4h14"],
  bell: ["M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15L6 16zM10 20.500a2 2 0 0 0 4 0"],
  search: ["c11 11 6.500", "M16 16l4.500 4.500"],
};

export function icon(name, { size = 20, cls = "" } = {}) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", `ico ${cls}`.trim());
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const d of P[name] ?? P.helm) {
    if (d[0] === "c") {
      const [cx, cy, r] = d.slice(1).split(" ");
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", cx); c.setAttribute("cy", cy); c.setAttribute("r", r);
      svg.append(c);
    } else {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      svg.append(p);
    }
  }
  return svg;
}
export const ICON_NAMES = Object.keys(P);

/** Halka gosterge (denize hazirlik). value: 0..100 ya da null. */
export function ring(value, { size = 210, label = "" } = {}) {
  const svg = document.createElementNS(NS, "svg");
  const r = 88;
  const len = 2 * Math.PI * r;
  svg.setAttribute("viewBox", "0 0 210 210");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("class", "ring");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  const mk = (tag, attrs) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    svg.append(el);
    return el;
  };
  mk("circle", { cx: 105, cy: 105, r, class: "ring-track" });
  if (typeof value === "number") {
    const v = Math.max(0, Math.min(100, value));
    mk("circle", { cx: 105, cy: 105, r, class: "ring-value", "stroke-dasharray": `${(len * v) / 100} ${len}`, transform: "rotate(-90 105 105)" });
  }
  mk("path", { d: "M105 30v9M105 171v9M30 105h9M171 105h9M52 52l6 6M152 152l6 6M158 52l-6 6M58 152l-6 6", class: "ring-ticks" });
  return svg;
}
