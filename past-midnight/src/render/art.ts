// Brand art. Loads everything in ./assets and slices it into game sprites at runtime:
// NFT + outfit images -> pixel portraits and icons (box-filter downscale + k-means palette),
// wordmark / logo masks -> crisp 1-bit pixel lettering in any colour.

const files = import.meta.glob("../../assets/**/*.{png,jpg,jpeg,webp}", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

export interface Art {
  wordmark: HTMLImageElement;
  tagline: HTMLImageElement;
  logoMark: HTMLImageElement;
  nft: HTMLImageElement[];
  outfitImgs: HTMLImageElement[];
  /** per outfit: 22x22 HUD portrait, 44x44 card portrait, 14x14 icon */
  portraits: HTMLCanvasElement[];
  portraitsBig: HTMLCanvasElement[];
  icons: HTMLCanvasElement[];
  /** pixel versions of the collection's own NFT busts (REGULAR 03, card fennec, any dropped-in art) */
  nftPx: HTMLCanvasElement[];
  nftPxBig: HTMLCanvasElement[];
}

const OUTFIT_FILES = ["leather", "shades", "mask", "pinstripe", "pinksuit"];

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error("failed to load " + url));
    im.src = url;
  });
}

function find(part: string): string | undefined {
  const k = Object.keys(files).find((f) => f.includes(part));
  return k ? files[k] : undefined;
}

interface Crop { x: number; y: number; w: number; h: number }

/** Box-filtered downscale of a crop, then k-means palette reduction for a pixel-art finish. */
export function pixelate(img: CanvasImageSource & { width: number; height: number }, crop: Crop, w: number, h: number, colors = 14, boost = 1.15): HTMLCanvasElement {
  // two-step downscale for a clean box filter
  const mid = document.createElement("canvas");
  mid.width = w * 4;
  mid.height = h * 4;
  const mctx = mid.getContext("2d")!;
  mctx.imageSmoothingEnabled = true;
  mctx.imageSmoothingQuality = "high";
  mctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, mid.width, mid.height);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(mid, 0, 0, w, h);
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  // contrast + saturation boost so the small image stays punchy
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    r = l + (r - l) * boost * 1.1;
    g = l + (g - l) * boost * 1.1;
    b = l + (b - l) * boost * 1.1;
    r = (r - 128) * boost + 128;
    g = (g - 128) * boost + 128;
    b = (b - 128) * boost + 128;
    d[i] = Math.max(0, Math.min(255, r));
    d[i + 1] = Math.max(0, Math.min(255, g));
    d[i + 2] = Math.max(0, Math.min(255, b));
  }
  // deterministic k-means (init = luminance-sorted samples)
  const px: number[][] = [];
  for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
  const sorted = px.slice().sort((a, b) => a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11 - (b[0] * 0.3 + b[1] * 0.59 + b[2] * 0.11));
  let cent = Array.from({ length: colors }, (_, k) => sorted[Math.floor(((k + 0.5) / colors) * (sorted.length - 1))].slice());
  const assign = new Int32Array(px.length);
  for (let it = 0; it < 10; it++) {
    for (let i = 0; i < px.length; i++) {
      let best = 0, bd = 1e12;
      for (let k = 0; k < cent.length; k++) {
        const dr = px[i][0] - cent[k][0], dg = px[i][1] - cent[k][1], db = px[i][2] - cent[k][2];
        const dd = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
        if (dd < bd) {
          bd = dd;
          best = k;
        }
      }
      assign[i] = best;
    }
    const sum = cent.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i++) {
      const s = sum[assign[i]];
      s[0] += px[i][0];
      s[1] += px[i][1];
      s[2] += px[i][2];
      s[3]++;
    }
    cent = cent.map((c, k) => (sum[k][3] ? [sum[k][0] / sum[k][3], sum[k][1] / sum[k][3], sum[k][2] / sum[k][3]] : c));
  }
  for (let i = 0; i < px.length; i++) {
    const c = cent[assign[i]];
    d[i * 4] = c[0];
    d[i * 4 + 1] = c[1];
    d[i * 4 + 2] = c[2];
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return out;
}

/** Crisp 1-bit version of a white alpha mask at a given width, tinted. */
const maskCache = new Map<string, HTMLCanvasElement>();
export function maskPx(img: HTMLImageElement, width: number, color: string, threshold = 110): HTMLCanvasElement {
  const key = `${img.src}:${width}:${color}:${threshold}`;
  const hit = maskCache.get(key);
  if (hit) return hit;
  const h = Math.max(1, Math.round((img.height / img.width) * width));
  const c = document.createElement("canvas");
  c.width = width;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, h);
  const id = ctx.getImageData(0, 0, width, h);
  const n = parseInt(color.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  for (let i = 0; i < id.data.length; i += 4) {
    const on = id.data[i + 3] > threshold;
    id.data[i] = r;
    id.data[i + 1] = g;
    id.data[i + 2] = b;
    id.data[i + 3] = on ? 255 : 0;
  }
  ctx.putImageData(id, 0, 0);
  maskCache.set(key, c);
  return c;
}

/** Glowing neon-tube version of a mask: bright core + coloured edge, plus a soft halo canvas. */
export function neonMask(img: HTMLImageElement, width: number, color: string, core = "#fff3f0"): HTMLCanvasElement {
  const key = `neon:${img.src}:${width}:${color}`;
  const hit = maskCache.get(key);
  if (hit) return hit;
  const base = maskPx(img, width, color);
  const c = document.createElement("canvas");
  c.width = base.width + 4;
  c.height = base.height + 4;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(base, 2, 2);
  const id = ctx.getImageData(0, 0, c.width, c.height);
  const d = id.data, W = c.width, H = c.height;
  const src = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) src[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  const cn = parseInt(core.slice(1), 16);
  const cr = (cn >> 16) & 255, cg = (cn >> 8) & 255, cb = cn & 255;
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!src[i]) continue;
      // interior pixels (all 4 neighbours on) become the hot white core of the tube
      if (src[i - 1] && src[i + 1] && src[i - W] && src[i + W]) {
        d[i * 4] = cr;
        d[i * 4 + 1] = cg;
        d[i * 4 + 2] = cb;
      }
    }
  ctx.putImageData(id, 0, 0);
  maskCache.set(key, c);
  return c;
}

export async function loadArt(): Promise<Art> {
  const need = (p: string) => {
    const u = find(p);
    if (!u) throw new Error("missing asset " + p);
    return load(u);
  };
  const [wordmark, tagline, logoMark] = await Promise.all([need("brand/wordmark.png"), need("brand/tagline.png"), need("brand/logo-mark.png")]);
  const nftUrls = Object.keys(files).filter((k) => k.includes("/nft/")).sort().map((k) => files[k]);
  const nft = await Promise.all(nftUrls.map(load));
  const outfitImgs = await Promise.all(OUTFIT_FILES.map((n) => need(`outfits/${n}.png`)));

  // the whole outfit image (head, ears and collar) reads far better than a tight face crop
  const full = (im: HTMLImageElement): Crop => ({ x: im.width * 0.04, y: 0, w: im.width * 0.92, h: im.height * 0.92 });
  const portraits = outfitImgs.map((im) => pixelate(im, full(im), 24, 24, 10, 1.25));
  const portraitsBig = outfitImgs.map((im) => pixelate(im, full(im), 44, 44, 16, 1.15));
  const icons = portraits;
  const nftPx = nft.map((im) => pixelate(im, { x: 0, y: 0, w: im.width, h: im.height }, 40, 40, 16, 1.1));
  const nftPxBig = nft.map((im) => pixelate(im, { x: 0, y: 0, w: im.width, h: im.height }, 64, 64, 20, 1.1));
  return { wordmark, tagline, logoMark, nft, outfitImgs, portraits, portraitsBig, icons, nftPx, nftPxBig };
}
