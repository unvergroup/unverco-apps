// Fits lists and figures to the width they actually have. Measured in the browser, so it holds for any data.
// Lists: 1) tighten spacing and stack the row buttons, 2) hide secondary columns (they stay in the record),
// 3) show each row as a card. Columns marked data-keep (name, status, money, due date) are never hidden.
// Figures: a large amount is never broken inside the number; its box widens first, then the type gets smaller.
const MIN_COLUMNS = 4;
const MIN_FIGURE_PX = 14;
const PHONE = "(max-width: 720px)"; // same breakpoint as the card layout in app.css

function fitTable(wrap) {
  const table = wrap.querySelector("table");
  const toolbar = wrap.previousElementSibling;
  wrap.classList.remove("tight", "cards");
  toolbar?.classList.remove("cards");
  for (const cell of table.querySelectorAll(".col-off")) cell.classList.remove("col-off");
  if (matchMedia(PHONE).matches || !wrap.clientWidth) return;
  const fits = () => wrap.scrollWidth <= wrap.clientWidth;
  if (fits()) return;
  wrap.classList.add("tight");
  if (fits()) return;
  const heads = [...table.tHead.rows[0].cells];
  const data = heads.filter((th) => !th.classList.contains("actions-col"));
  // Kind-like columns go first, then from right to left.
  const order = data.map((th, i) => ({ th, i })).filter((x) => x.i > 0 && !x.th.dataset.keep)
    .sort((a, b) => Number(b.th.dataset.first ?? 0) - Number(a.th.dataset.first ?? 0) || b.i - a.i);
  let shown = data.length;
  for (const { th } of order) {
    if (shown <= MIN_COLUMNS) break;
    for (const row of table.rows) row.cells[th.cellIndex].classList.add("col-off");
    shown -= 1;
    if (fits()) return;
  }
  for (const cell of table.querySelectorAll(".col-off")) cell.classList.remove("col-off");
  wrap.classList.add("cards");
  toolbar?.classList.add("cards");
}

function fitFigure(el) {
  const box = el.closest(".stat");
  el.style.fontSize = "";
  box?.classList.remove("wide");
  el.classList.toggle("one", !el.textContent.includes(" ")); // one amount (no breakable space): keep it on one line
  const over = () => el.scrollWidth > el.clientWidth;
  if (!el.clientWidth || !over()) return;
  box?.classList.add("wide");
  for (let px = Math.floor(parseFloat(getComputedStyle(el).fontSize)) - 1; over() && px >= MIN_FIGURE_PX; px -= 1) el.style.fontSize = `${px}px`;
}

export function fitLayout(root) {
  for (const wrap of root.querySelectorAll(".table-wrap")) fitTable(wrap);
  for (const el of root.querySelectorAll(".stat-value, .money b")) fitFigure(el);
}

/** Refits after every redraw (before paint) and whenever the available width changes. */
export function watchLayout(root) {
  new MutationObserver(() => fitLayout(root)).observe(root, { childList: true, subtree: true });
  let width = 0;
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width === width) return;
    width = entry.contentRect.width;
    requestAnimationFrame(() => fitLayout(root));
  }).observe(root);
}
