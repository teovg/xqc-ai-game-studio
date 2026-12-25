function toHexChannel(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${toHexChannel(r)}${toHexChannel(g)}${toHexChannel(b)}`;
}

interface ColorBucket {
  count: number;
  rSum: number;
  gSum: number;
  bSum: number;
}

function colorDistance(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number }
): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export async function extractImagePalette(src: string, maxColors = 6): Promise<string[]> {
  if (typeof document === 'undefined' || !src) return [];
  const limit = Math.max(1, Math.min(12, Math.floor(maxColors) || 6));

  const image = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  if (!image) return [];

  let pixels: Uint8ClampedArray;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    ctx.drawImage(image, 0, 0, 64, 64);
    pixels = ctx.getImageData(0, 0, 64, 64).data;
  } catch {
    return [];
  }

  const buckets = new Map<number, ColorBucket>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha < 160) continue;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.count += 1;
      bucket.rSum += r;
      bucket.gSum += g;
      bucket.bSum += b;
    } else {
      buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
    }
  }

  const sorted = Array.from(buckets.values())
    .map((bucket) => ({
      count: bucket.count,
      r: bucket.rSum / bucket.count,
      g: bucket.gSum / bucket.count,
      b: bucket.bSum / bucket.count,
    }))
    .sort((a, b) => b.count - a.count);

  const picked: { r: number; g: number; b: number }[] = [];
  for (const color of sorted) {
    if (picked.length >= limit) break;
    if (picked.every((chosen) => colorDistance(color, chosen) > 56)) picked.push(color);
  }
  if (picked.length < limit) {
    for (const color of sorted) {
      if (picked.length >= limit) break;
      if (!picked.includes(color)) picked.push(color);
    }
  }

  return picked.map((color) => rgbToHex(color.r, color.g, color.b));
}

type EyeDropperInstance = { open: () => Promise<{ sRGBHex: string }> };
type EyeDropperCtor = new () => EyeDropperInstance;

export async function pickScreenColor(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const ctor = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
    if (!ctor) return null;
    const result = await new ctor().open();
    return typeof result?.sRGBHex === 'string' ? result.sRGBHex : null;
  } catch {
    return null;
  }
}

function triggerDownload(filename: string, href: string): void {
  if (typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
  }
}

export function downloadJsonFile(filename: string, data: unknown): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const objectUrl = URL.createObjectURL(blob);
  try {
    triggerDownload(filename, objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function downloadDataUrlPng(filename: string, dataUrl: string): void {
  if (typeof document === 'undefined' || !dataUrl) return;
  triggerDownload(filename, dataUrl);
}
