// Procedural, tileable surface textures in the reference's hand-made style:
// two-tone soft "blotch" patterns, speckles, painted strata, planks with seams.
// Everything is generated from a seed, so there are no image assets to license or ship.
import * as THREE from 'three';
import { mulberry32 } from './core.js';

const hex = (c) => new THREE.Color(c);

// Periodic value noise: lattice of `period` cells across [0,1), so the result tiles.
function periodicNoise(seed) {
  const rand = mulberry32(seed);
  const vals = new Float32Array(1024);
  for (let i = 0; i < vals.length; i++) vals[i] = rand();
  const lat = (x, y, period) => {
    const ix = ((x % period) + period) % period;
    const iy = ((y % period) + period) % period;
    return vals[(ix * 73856093 ^ iy * 19349663 ^ period * 83492791) & 1023];
  };
  return (u, v, period) => {
    const x = u * period, y = v * period;
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = lat(ix, iy, period), b = lat(ix + 1, iy, period);
    const c = lat(ix, iy + 1, period), d = lat(ix + 1, iy + 1, period);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

function fbm(noise, u, v, base, octaves = 4) {
  let sum = 0, amp = 0.5, norm = 0, p = base;
  for (let o = 0; o < octaves; o++) { sum += noise(u, v, p) * amp; norm += amp; amp *= 0.5; p *= 2; }
  return sum / norm;
}

function finish(canvas, repeat = [1, 1]) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function canvas2d(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

// Wrap-around dot drawing so speckles tile.
function wrapDots(ctx, w, h, rand, count, color, rMin, rMax, stretch = 1) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const x = rand() * w, y = rand() * h, r = rMin + rand() * (rMax - rMin);
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      const px = x + ox, py = y + oy;
      if (px < -r * 3 || px > w + r * 3 || py < -r * 3 || py > h + r * 3) continue;
      ctx.beginPath();
      ctx.ellipse(px, py, r * stretch, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Two-tone soft blotches (grass, moss, stone, sand) with optional speckles. */
export function blotch({
  base, spot, size = 512, scale = 4, threshold = 0.5, soft = 0.035, octaves = 4,
  speckle = null, speckleCount = 0, speckleSize = [1.2, 2.6], speckleStretch = 1,
  seed = 1, repeat = [1, 1],
}) {
  const [c, ctx] = canvas2d(size);
  const img = ctx.createImageData(size, size);
  const noise = periodicNoise(seed);
  const A = hex(base), B = hex(spot);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm(noise, x / size, y / size, scale, octaves);
      let t = (n - (threshold - soft)) / (2 * soft);
      t = t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
      const i = (y * size + x) * 4;
      img.data[i] = (A.r + (B.r - A.r) * t) * 255;
      img.data[i + 1] = (A.g + (B.g - A.g) * t) * 255;
      img.data[i + 2] = (A.b + (B.b - A.b) * t) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (speckle && speckleCount) wrapDots(ctx, size, size, mulberry32(seed + 99), speckleCount, speckle, speckleSize[0], speckleSize[1], speckleStretch);
  return finish(c, repeat);
}

/** Horizontal rock strata with wobbly band edges, blotches and a few cracks (for cliffs/mesas). */
export function strata({ bands, size = 512, wobble = 0.035, seed = 3, repeat = [3, 1], crack = '#00000033', blotchColor = '#00000014' }) {
  const [c, ctx] = canvas2d(size);
  const img = ctx.createImageData(size, size);
  const noise = periodicNoise(seed);
  const cols = bands.map((b) => ({ c: hex(b.color), h: b.h }));
  const total = cols.reduce((s, b) => s + b.h, 0);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size + (fbm(noise, u, y / size, 3, 3) - 0.5) * wobble * 2;
      let acc = 0, col = cols[cols.length - 1].c;
      const vv = ((v % 1) + 1) % 1;
      for (const b of cols) { acc += b.h / total; if (vv < acc) { col = b.c; break; } }
      const i = (y * size + x) * 4;
      img.data[i] = col.r * 255; img.data[i + 1] = col.g * 255; img.data[i + 2] = col.b * 255; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const rand = mulberry32(seed + 7);
  wrapDots(ctx, size, size, rand, 70, blotchColor, 6, 22, 1.8);
  ctx.strokeStyle = crack; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    let x = rand() * size, y = rand() * size;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) { x += (rand() - 0.5) * 18; y += 8 + rand() * 18; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return finish(c, repeat);
}

/** Wooden planks running along U, with dark seams, grain streaks and nail dots. */
export function planks({ base = '#B9824C', dark = '#7A4E2A', seam = '#3B2416', count = 4, size = 256, seed = 5, repeat = [1, 1], nails = true }) {
  const [c, ctx] = canvas2d(size);
  const rand = mulberry32(seed);
  const h = size / count;
  const A = hex(base), D = hex(dark);
  for (let i = 0; i < count; i++) {
    const t = 0.1 + rand() * 0.25;
    const col = A.clone().lerp(D, t);
    ctx.fillStyle = '#' + col.getHexString();
    ctx.fillRect(0, i * h, size, h);
    ctx.strokeStyle = '#' + A.clone().lerp(D, t + 0.35).getHexString();
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 4; g++) {
      const gy = i * h + 4 + rand() * (h - 8);
      ctx.beginPath(); ctx.moveTo(-5, gy);
      ctx.bezierCurveTo(size * 0.3, gy + (rand() - 0.5) * 6, size * 0.6, gy + (rand() - 0.5) * 6, size + 5, gy);
      ctx.stroke();
    }
    if (nails) {
      ctx.fillStyle = seam;
      for (const nx of [10, size - 10]) { ctx.beginPath(); ctx.arc(nx, i * h + h / 2, 2.6, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.fillStyle = seam;
    ctx.fillRect(0, i * h, size, 3);
  }
  return finish(c, repeat);
}

/** Diagonal twist stripes for ropes. */
export function rope({ base = '#D9B77E', dark = '#9C7442', size = 64, repeat = [8, 1] }) {
  const [c, ctx] = canvas2d(size);
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = dark; ctx.lineWidth = size / 6;
  for (let i = -2; i < 4; i++) { ctx.beginPath(); ctx.moveTo(i * size / 2, 0); ctx.lineTo(i * size / 2 + size, size); ctx.stroke(); }
  return finish(c, repeat);
}

/** Soft painted cloud sprite: union of circles with a flat-ish bottom and a cool underside. */
export function cloudSprite({ seed = 1, w = 512, h = 256, top = '#FFFFFF', bottom = '#DCEBFA', blur = 10 }) {
  const [c, ctx] = canvas2d(w, h);
  const rand = mulberry32(seed);
  const shape = document.createElement('canvas');
  shape.width = w; shape.height = h;
  const s = shape.getContext('2d');
  const grad = s.createLinearGradient(0, h * 0.2, 0, h * 0.85);
  grad.addColorStop(0, top); grad.addColorStop(0.55, top); grad.addColorStop(1, bottom);
  s.fillStyle = grad;
  const baseY = h * 0.72;
  const lumps = 5 + Math.floor(rand() * 3);
  for (let i = 0; i < lumps; i++) {
    const x = w * (0.18 + 0.64 * (i / (lumps - 1))) + (rand() - 0.5) * w * 0.06;
    const r = h * (0.16 + rand() * 0.2) * (1 - Math.abs(i / (lumps - 1) - 0.5) * 0.8);
    s.beginPath(); s.arc(x, baseY - r * 0.55, r, 0, Math.PI * 2); s.fill();
  }
  s.beginPath();
  s.ellipse(w / 2, baseY - h * 0.03, w * 0.36, h * 0.09, 0, 0, Math.PI * 2);
  s.fill();
  s.globalCompositeOperation = 'destination-out';
  s.fillRect(0, baseY + h * 0.03, w, h);
  ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(shape, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Radial soft glow for light halos and pickups (use with additive blending). */
export function glowSprite({ size = 128, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)' } = {}) {
  const [c, ctx] = canvas2d(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(0.25, inner.replace(/[\d.]+\)$/, '0.55)')); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
