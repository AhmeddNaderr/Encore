// Tiny pixel rasterizer for procedural sprites. Coordinates are in sprite space with the origin
// at (ox, oy) and y pointing UP, so poses read like a skeleton standing on the ground.
// Everything is hard-edged; an outline pass and a rim-light pass give it the pixel-art finish.

export type Col = number; // 0xAABBGGRR (ImageData little-endian)

export function col(hex: string, a = 255): Col {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

export function shade(c: Col, k: number): Col {
  const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255, a = (c >>> 24) & 255;
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return ((a << 24) | (f(b) << 16) | (f(g) << 8) | f(r)) >>> 0;
}

export function mixCol(c1: Col, c2: Col, t: number): Col {
  const ch = (c: Col, s: number) => (c >> s) & 255;
  const m = (s: number) => Math.round(ch(c1, s) + (ch(c2, s) - ch(c1, s)) * t);
  return (((c1 >>> 24) << 24) | (m(16) << 16) | (m(8) << 8) | m(0)) >>> 0;
}

export class Raster {
  data: Uint32Array;
  constructor(public w: number, public h: number, public ox: number, public oy: number) {
    this.data = new Uint32Array(w * h);
  }
  private idx(x: number, y: number): number {
    const cx = Math.round(this.ox + x), cy = Math.round(this.oy - y);
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return -1;
    return cy * this.w + cx;
  }
  set(x: number, y: number, c: Col) {
    const i = this.idx(x, y);
    if (i >= 0) this.data[i] = c;
  }
  get(x: number, y: number): Col {
    const i = this.idx(x, y);
    return i >= 0 ? this.data[i] : 0;
  }
  /** set only where already opaque (for painting details onto a shape) */
  paint(x: number, y: number, c: Col) {
    const i = this.idx(x, y);
    if (i >= 0 && this.data[i] >>> 24) this.data[i] = c;
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: Col) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, c);
  }
  /** Scanline polygon fill, sampled at pixel centers. */
  poly(pts: [number, number][], c: Col, onlyOpaque = false) {
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) {
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const sy = y + 0.0;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a[1] <= sy && b[1] > sy) || (b[1] <= sy && a[1] > sy)) xs.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.round(xs[k]); x <= Math.round(xs[k + 1]) - 0; x++) onlyOpaque ? this.paint(x, y, c) : this.set(x, y, c);
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Col, onlyOpaque = false) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.25), dy = (y - cy) / (ry + 0.25);
        if (dx * dx + dy * dy <= 1) onlyOpaque ? this.paint(x, y, c) : this.set(x, y, c);
      }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Col, thick = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      if (thick <= 1) this.set(x, y, c);
      else {
        const r = (thick - 1) / 2;
        for (let dy = -Math.floor(r); dy <= Math.ceil(r); dy++)
          for (let dx = -Math.floor(r); dx <= Math.ceil(r); dx++) this.set(x + dx, y + dy, c);
      }
    }
  }
  /** 1px outline around every opaque pixel (4-neighbourhood), drawn into transparent pixels. */
  outline(c: Col, diag = false) {
    const { w, h, data } = this;
    const src = data.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (src[i] >>> 24) continue;
        const o = (xx: number, yy: number) => xx >= 0 && yy >= 0 && xx < w && yy < h && src[yy * w + xx] >>> 24 && src[yy * w + xx] !== c;
        if (o(x - 1, y) || o(x + 1, y) || o(x, y - 1) || o(x, y + 1) || (diag && (o(x - 1, y - 1) || o(x + 1, y - 1) || o(x - 1, y + 1) || o(x + 1, y + 1)))) data[i] = c;
      }
  }
  /** Light the pixels on one edge of the silhouette (neon rim light). dir: -1 = left edge, 1 = right edge, 2 = top */
  rim(c: Col, dir: -1 | 1 | 2, strength = 0.55, skip: Col = 0) {
    const { w, h, data } = this;
    const src = data.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const v = src[i];
        if (!(v >>> 24) || v === skip) continue;
        const nx = dir === 2 ? x : x + dir, ny = dir === 2 ? y - 1 : y;
        const n = nx >= 0 && ny >= 0 && nx < w && ny < h ? src[ny * w + nx] : 0;
        if (!(n >>> 24) || n === skip) data[i] = mixCol(v, c, strength);
      }
  }
  toCanvas(): HTMLCanvasElement {
    const cv = document.createElement("canvas");
    cv.width = this.w;
    cv.height = this.h;
    const ctx = cv.getContext("2d")!;
    const img = ctx.createImageData(this.w, this.h);
    new Uint32Array(img.data.buffer).set(this.data);
    ctx.putImageData(img, 0, 0);
    return cv;
  }
}
