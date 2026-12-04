// Tarayici gorsel araclari (proof-store imageTools): kodu cozer, en uzun kenari 1600 px'e kucultur, JPEG'e cevirir. Cozulemezse proof-store dosya eki olarak saklar.
export const imageTools = {
  async decodeSize(bytes, mime) {
    const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
    const size = { w: bmp.width, h: bmp.height };
    bmp.close?.();
    return size;
  },
  async resize(bytes, mime, maxEdge) {
    const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
    const k = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const c2d = canvas.getContext("2d");
    c2d.fillStyle = "white"; // saydam PNG beyaz zemine oturur (JPEG saydamlik tasimaz)
    c2d.fillRect(0, 0, w, h);
    c2d.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error("encode_failed");
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: "image/jpeg" };
  },
};
