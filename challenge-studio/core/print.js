import { docToPdf, deliverFile, renderJpegs } from "./canvas-doc.js";

export const needsFileDelivery = (win = globalThis.window) => win?.navigator?.standalone === true;

export async function requestPrint({ build, paper = "letter", filename, title = "" }, { win = globalThis.window } = {}) {
  const d = win.document;
  const doc = build(paper);
  if (needsFileDelivery(win)) {
    const bytes = docToPdf(doc, null, title);
    return deliverFile({ bytes, filename: `${filename}.pdf`, title }, { win });
  }
  const pages = renderJpegs(doc, null, d);
  const root = d.getElementById("print-root");
  root.replaceChildren(...pages.map(({ url, width, height }) => {
    const im = d.createElement("img");
    im.className = width > height ? `print-page land ${paper === "a4" ? "a4" : "letter"}` : "print-page";
    im.alt = "";
    im.src = url;
    return im;
  }));
  d.body.dataset.paper = paper === "a4" ? "a4" : "letter";
  d.body.classList.add("printing");
  const old = d.title;
  if (title) d.title = title;
  const cleanup = () => { root.replaceChildren(); d.body.classList.remove("printing"); d.title = old; };
  await Promise.all([...root.querySelectorAll("img")].map((im) => (im.decode ? im.decode().catch(() => {}) : null)));
  win.addEventListener("afterprint", cleanup, { once: true });
  win.print();
  return "printed";
}
