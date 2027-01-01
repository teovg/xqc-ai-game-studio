/**
 * Pure-browser 2D PNG -> Palette-Snapped Pixel Art & Textured 3D Relief (.glb)
 * Zero external dependencies, zero GPU/VRAM cost.
 * Uses merged-run silhouette extrusion (inspired by orangeegg-sandbox/xqc-ai-game-studio).
 */

export interface PixelGridResult {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  pngBlob: Blob;
  dataUrl: string;
  opaqueCount: number;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colorDistSq(r: number, g: number, b: number, c: [number, number, number]): number {
  const dr = r - c[0];
  const dg = g - c[1];
  const db = b - c[2];
  return dr * dr + dg * dg + db * db;
}

export async function loadImageFromSource(src: string | File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let objectUrl: string | null = null;
    img.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode source image.'));
    };
    if (typeof src === 'string') {
      img.src = src;
    } else {
      objectUrl = URL.createObjectURL(src);
      img.src = objectUrl;
    }
  });
}

export async function buildPixelGrid(
  src: string | File,
  longestEdge: number,
  paletteHex: string[] = [],
): Promise<PixelGridResult> {
  const img = await loadImageFromSource(src);
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) throw new Error('Canvas 2D unavailable.');
  sctx.drawImage(img, 0, 0, srcW, srcH);
  const srcData = sctx.getImageData(0, 0, srcW, srcH).data;

  const targetSide = Math.max(16, Math.min(256, Math.round(longestEdge)));
  const scale = targetSide / Math.max(srcW, srcH);
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const rgba = new Uint8ClampedArray(width * height * 4);

  const palette = paletteHex
    .map(hexToRgb)
    .filter((c): c is [number, number, number] => c !== null);

  let opaqueCount = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = Math.floor((x * srcW) / width);
      const sy = Math.floor((y * srcH) / height);
      const ex = Math.max(sx + 1, Math.floor(((x + 1) * srcW) / width));
      const ey = Math.max(sy + 1, Math.floor(((y + 1) * srcH) / height));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let row = sy; row < ey; row++) {
        for (let col = sx; col < ex; col++) {
          const i = (row * srcW + col) * 4;
          const w = srcData[i + 3];
          r += srcData[i] * w;
          g += srcData[i + 1] * w;
          b += srcData[i + 2] * w;
          a += w;
        }
      }
      if (a < 128 * (ex - sx) * (ey - sy)) continue;
      opaqueCount++;
      let nr = Math.round(r / a);
      let ng = Math.round(g / a);
      let nb = Math.round(b / a);
      if (palette.length > 0) {
        let best = palette[0];
        let bestD = colorDistSq(nr, ng, nb, best);
        for (let p = 1; p < palette.length; p++) {
          const d = colorDistSq(nr, ng, nb, palette[p]);
          if (d < bestD) {
            bestD = d;
            best = palette[p];
          }
        }
        [nr, ng, nb] = best;
      }
      const out = (y * width + x) * 4;
      rgba[out] = nr;
      rgba[out + 1] = ng;
      rgba[out + 2] = nb;
      rgba[out + 3] = 255;
    }
  }

  if (opaqueCount === 0) {
    throw new Error('No visible pixels found at this resolution.');
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const octx = outCanvas.getContext('2d');
  if (!octx) throw new Error('Canvas 2D unavailable.');
  octx.putImageData(new ImageData(rgba, width, height), 0, 0);

  const dataUrl = outCanvas.toDataURL('image/png');
  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed.'))), 'image/png');
  });

  return { width, height, rgba, pngBlob, dataUrl, opaqueCount };
}

/**
 * Builds a valid binary glTF 2.0 (.glb) relief extrusion from a pixel grid.
 * Merges consecutive opaque runs along front, back, and silhouette side walls.
 */
export async function buildReliefGlb(grid: PixelGridResult, depthPct = 14): Promise<Blob> {
  const { width: w, height: h, rgba, pngBlob } = grid;
  const filled = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && rgba[(y * w + x) * 4 + 3] !== 0;

  const pos: number[] = [];
  const norm: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const unit = 1 / Math.max(w, h);
  const halfDepth = Math.max(2, Math.min(40, depthPct)) / 200;

  const quad = (
    normal: [number, number, number],
    corners: [number, number, number, number?, number?][],
  ) => {
    const base = pos.length / 3;
    for (const [x, y, z, u = x, v = y] of corners) {
      pos.push((x - w / 2) * unit, (h - y) * unit, z * halfDepth);
      norm.push(normal[0], normal[1], normal[2]);
      uv.push(u / w, v / h);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const runs = (
    n: number,
    include: (i: number) => boolean,
    draw: (start: number, end: number) => void,
  ) => {
    let i = 0;
    while (i < n) {
      if (!include(i)) {
        i++;
        continue;
      }
      const start = i;
      while (i < n && include(i)) i++;
      draw(start, i);
    }
  };

  // Front & back merged horizontal runs
  for (let y = 0; y < h; y++) {
    runs(w, (x) => filled(x, y), (x0, x1) => {
      quad([0, 0, 1], [[x0, y + 1, 1], [x1, y + 1, 1], [x1, y, 1], [x0, y, 1]]);
      quad([0, 0, -1], [[x1, y + 1, -1], [x0, y + 1, -1], [x0, y, -1], [x1, y, -1]]);
    });
    // Top & bottom silhouette walls
    runs(w, (x) => filled(x, y) && !filled(x, y - 1), (x0, x1) => {
      quad([0, 1, 0], [[x0, y, 1, x0, y + 0.5], [x1, y, 1, x1, y + 0.5], [x1, y, -1, x1, y + 0.5], [x0, y, -1, x0, y + 0.5]]);
    });
    runs(w, (x) => filled(x, y) && !filled(x, y + 1), (x0, x1) => {
      quad([0, -1, 0], [[x1, y + 1, 1, x1, y + 0.5], [x0, y + 1, 1, x0, y + 0.5], [x0, y + 1, -1, x0, y + 0.5], [x1, y + 1, -1, x1, y + 0.5]]);
    });
  }

  // Left & right silhouette walls
  for (let x = 0; x < w; x++) {
    runs(h, (y) => filled(x, y) && !filled(x - 1, y), (y0, y1) => {
      quad([-1, 0, 0], [[x, y1, -1, x + 0.5, y1], [x, y1, 1, x + 0.5, y1], [x, y0, 1, x + 0.5, y0], [x, y0, -1, x + 0.5, y0]]);
    });
    runs(h, (y) => filled(x, y) && !filled(x + 1, y), (y0, y1) => {
      quad([1, 0, 0], [[x + 1, y1, 1, x + 0.5, y1], [x + 1, y1, -1, x + 0.5, y1], [x + 1, y0, -1, x + 0.5, y0], [x + 1, y0, 1, x + 0.5, y0]]);
    });
  }

  const posArr = new Float32Array(pos);
  const normArr = new Float32Array(norm);
  const uvArr = new Float32Array(uv);
  const idxArr = new Uint32Array(indices);
  const texBytes = new Uint8Array(await pngBlob.arrayBuffer());

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < posArr.length; i += 3) {
    if (posArr[i] < minX) minX = posArr[i];
    if (posArr[i] > maxX) maxX = posArr[i];
    if (posArr[i + 1] < minY) minY = posArr[i + 1];
    if (posArr[i + 1] > maxY) maxY = posArr[i + 1];
    if (posArr[i + 2] < minZ) minZ = posArr[i + 2];
    if (posArr[i + 2] > maxZ) maxZ = posArr[i + 2];
  }

  const pad4 = (n: number) => (4 - (n % 4)) % 4;
  const parts = [
    new Uint8Array(posArr.buffer),
    new Uint8Array(normArr.buffer),
    new Uint8Array(uvArr.buffer),
    new Uint8Array(idxArr.buffer),
    texBytes,
  ];
  const offsets: number[] = [];
  let binLen = 0;
  for (const part of parts) {
    offsets.push(binLen);
    binLen += part.byteLength + pad4(part.byteLength);
  }
  const binBuf = new Uint8Array(binLen);
  parts.forEach((part, idx) => binBuf.set(part, offsets[idx]));

  const gltf = {
    asset: { version: '2.0', generator: 'OPEN_STUDIO Pixel Relief Exporter' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'StudioReliefProp', mesh: 0 }],
    meshes: [
      {
        primitives: [
          {
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
            indices: 3,
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        name: 'ReliefMat',
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicFactor: 0.05,
          roughnessFactor: 0.72,
        },
      },
    ],
    textures: [{ sampler: 0, source: 0 }],
    samplers: [{ magFilter: 9728, minFilter: 9728, wrapS: 33071, wrapT: 33071 }],
    images: [{ bufferView: 4, mimeType: 'image/png' }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: posArr.length / 3, type: 'VEC3', min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
      { bufferView: 1, componentType: 5126, count: normArr.length / 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: uvArr.length / 2, type: 'VEC2' },
      { bufferView: 3, componentType: 5125, count: idxArr.length, type: 'SCALAR' },
    ],
    bufferViews: parts.map((p, i) => ({
      buffer: 0,
      byteOffset: offsets[i],
      byteLength: p.byteLength,
      ...(i < 3 ? { target: 34962 } : i === 3 ? { target: 34963 } : {}),
    })),
    buffers: [{ byteLength: binLen }],
  };

  const jsonRaw = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonPad = pad4(jsonRaw.byteLength);
  const jsonChunkLen = jsonRaw.byteLength + jsonPad;
  const totalLen = 12 + 8 + jsonChunkLen + 8 + binLen;
  const glb = new ArrayBuffer(totalLen);
  const view = new DataView(glb);
  const bytes = new Uint8Array(glb);

  // GLB Header
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);
  // JSON Chunk
  view.setUint32(12, jsonChunkLen, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  bytes.set(jsonRaw, 20);
  for (let i = 0; i < jsonPad; i++) bytes[20 + jsonRaw.byteLength + i] = 0x20;
  // BIN Chunk
  const binStart = 20 + jsonChunkLen;
  view.setUint32(binStart, binLen, true);
  view.setUint32(binStart + 4, 0x004e4942, true); // 'BIN\0'
  bytes.set(binBuf, binStart + 8);

  return new Blob([glb], { type: 'model/gltf-binary' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
