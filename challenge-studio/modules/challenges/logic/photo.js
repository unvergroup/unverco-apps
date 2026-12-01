export const MAX_EDGE = 1280;
export const TARGET_BYTES = 350 * 1000;
export const MIN_EDGE = 480;
export const QUALITIES = Object.freeze([0.88, 0.75, 0.62, 0.5]);
export const SCALE_STEP = 0.8;
export const MAX_TRIES = 24;

const pos = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;

export function fitSize(width, height, max = MAX_EDGE) {
  if (!pos(width) || !pos(height)) return null;
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

export function orientedSize(width, height, orientation) {
  return orientation >= 5 && orientation <= 8 && Number.isInteger(orientation) ? { width: height, height: width } : { width, height };
}

export function planCompression({ width, height, orientation, encode }) {
  const o = orientedSize(width, height, orientation);
  let size = fitSize(o.width, o.height);
  let tries = 0;
  while (size && Math.max(size.width, size.height) >= Math.min(MIN_EDGE, MAX_EDGE)) {
    for (const quality of QUALITIES) {
      if (tries >= MAX_TRIES) return null;
      tries++;
      const bytes = encode(size.width, size.height, quality);
      if (bytes <= TARGET_BYTES) return { width: size.width, height: size.height, quality, bytes };
    }
    size = { width: Math.round(size.width * SCALE_STEP), height: Math.round(size.height * SCALE_STEP) };
  }
  return null;
}

export const MAX_INPUT_BYTES = 40 * 1024 * 1024;
export const MAX_INPUT_PIXELS = 50_000_000;
export function checkPhotoInput({ size, width = 0, height = 0 }) {
  return size <= MAX_INPUT_BYTES && width * height <= MAX_INPUT_PIXELS;
}
