// "Yazdir / PDF olarak kaydet". Belge basligi gecici olarak PDF dosya adi olur.
export function printDocument({ title, win = globalThis.window, doc = globalThis.document } = {}) {
  const old = doc.title;
  if (title) doc.title = title;
  try {
    win.print();
  } finally {
    doc.title = old;
  }
}
