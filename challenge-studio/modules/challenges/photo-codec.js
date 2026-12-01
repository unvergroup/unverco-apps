import { checkPhotoInput, planCompression } from "./logic/photo.js";

export class PhotoError extends Error { constructor(code) { super(code); this.name = "PhotoError"; this.code = code; } }

function decode(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve({ img, url }); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new PhotoError("unreadable")); };
    img.src = url;
  });
}

export async function fileToJpeg(file) {
  if (!file || !file.size) throw new PhotoError("unreadable");
  if (!checkPhotoInput({ size: file.size })) throw new PhotoError("too_large");
  const { img, url } = await decode(file);
  try {
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new PhotoError("unreadable");
    if (!checkPhotoInput({ size: file.size, width: w, height: h })) throw new PhotoError("too_large");
    const cv = document.createElement("canvas");
    const encode = (cw, ch, q) => {
      cv.width = cw; cv.height = ch;
      const c2d = cv.getContext("2d");
      c2d.fillStyle = "#ffffff"; c2d.fillRect(0, 0, cw, ch);
      c2d.drawImage(img, 0, 0, cw, ch);
      return Math.floor(((cv.toDataURL("image/jpeg", q).length - 23) * 3) / 4);
    };
    const plan = planCompression({ width: w, height: h, orientation: 1, encode });
    if (!plan) throw new PhotoError("unreadable");
    const bytes = encode(plan.width, plan.height, plan.quality);
    const b64 = cv.toDataURL("image/jpeg", plan.quality).split(",")[1];
    cv.width = 1; cv.height = 1;
    return { b64, width: plan.width, height: plan.height, bytes };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function pickImageFile() {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.addEventListener("change", () => resolve((input.files && input.files[0]) || null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
