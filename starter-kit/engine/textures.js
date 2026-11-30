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

// ---------------------------------------------------------------------------------------------
// Pattern textures for characters, fabrics and buildings (detail density without image assets).
// ---------------------------------------------------------------------------------------------

/** Stripes. colors cycle; widths are relative. vertical=true stripes run along V (vary along U). */
export function stripes({ colors = ['#FFC93C', '#FF6B6B'], widths = null, size = 256, vertical = true, repeat = [1, 1], edge = null }) {
  const [c, ctx] = canvas2d(size);
  const w = widths || colors.map(() => 1);
  const total = w.reduce((a, b) => a + b, 0);
  let acc = 0;
  colors.forEach((col, i) => {
    const len = (w[i] / total) * size;
    ctx.fillStyle = col;
    if (vertical) ctx.fillRect(acc, 0, len + 1, size); else ctx.fillRect(0, acc, size, len + 1);
    if (edge) { ctx.fillStyle = edge; if (vertical) ctx.fillRect(acc, 0, 2, size); else ctx.fillRect(0, acc, size, 2); }
    acc += len;
  });
  return finish(c, repeat);
}

/**
 * Woven textile: a base colour with horizontal pattern bands (zigzag, diamonds, dots, stripe).
 * bands: [{ v0, v1, kind: 'zigzag'|'diamond'|'dots'|'stripe', bg, fg, fg2 }] in 0..1 of height (v=0 at bottom).
 */
export function weave({ base = '#6C5CE7', bands = [], w = 512, h = 512, repeat = [1, 1], grain = 'rgba(0,0,0,0.05)', seed = 9 }) {
  const [c, ctx] = canvas2d(w, h);
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  const rand = mulberry32(seed);
  // fine weave grain
  ctx.fillStyle = grain;
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  for (let i = 0; i < 900; i++) ctx.fillRect(rand() * w, rand() * h, 2, 1);
  for (const b of bands) {
    const y0 = h * (1 - b.v1), y1 = h * (1 - b.v0), bh = y1 - y0;
    if (b.bg) { ctx.fillStyle = b.bg; ctx.fillRect(0, y0, w, bh); }
    ctx.fillStyle = b.fg || '#FFC93C';
    const n = b.count || 16, step = w / n;
    if (b.kind === 'zigzag') {
      ctx.beginPath();
      ctx.moveTo(0, y1);
      for (let i = 0; i <= n; i++) { ctx.lineTo(i * step, i % 2 ? y0 + bh * 0.25 : y1 - bh * 0.25); }
      ctx.lineTo(w, y1); ctx.closePath(); ctx.fill();
    } else if (b.kind === 'diamond') {
      for (let i = 0; i < n; i++) {
        const cx = (i + 0.5) * step, cy = (y0 + y1) / 2;
        ctx.fillStyle = i % 2 ? (b.fg2 || b.fg) : b.fg;
        ctx.beginPath(); ctx.moveTo(cx, y0 + bh * 0.12); ctx.lineTo(cx + step * 0.42, cy); ctx.lineTo(cx, y1 - bh * 0.12); ctx.lineTo(cx - step * 0.42, cy); ctx.closePath(); ctx.fill();
        ctx.fillStyle = b.bg || base;
        ctx.beginPath(); ctx.arc(cx, cy, Math.min(step, bh) * 0.12, 0, Math.PI * 2); ctx.fill();
      }
    } else if (b.kind === 'dots') {
      for (let i = 0; i < n; i++) { ctx.fillStyle = i % 2 ? (b.fg2 || b.fg) : b.fg; ctx.beginPath(); ctx.arc((i + 0.5) * step, (y0 + y1) / 2, bh * 0.28, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ctx.fillRect(0, y0, w, bh);
    }
  }
  return finish(c, repeat);
}

/** Adobe / plaster: soft blotches, hairline cracks, darker base grime. */
export function plaster({ base = '#F1D2A6', spot = '#E7C090', size = 512, seed = 41, repeat = [1, 1] }) {
  const tex = blotch({ base, spot, size, scale: 4, threshold: 0.52, soft: 0.06, speckle: 'rgba(120,80,50,0.25)', speckleCount: 220, speckleSize: [0.8, 1.8], seed, repeat });
  const c = tex.image, ctx = c.getContext('2d');
  const rand = mulberry32(seed + 3);
  ctx.strokeStyle = 'rgba(120,70,40,0.28)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    let x = rand() * size, y = rand() * size;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += (rand() - 0.5) * 30; y += (rand() - 0.5) * 30; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  const g = ctx.createLinearGradient(0, size * 0.75, 0, size);
  g.addColorStop(0, 'rgba(150,90,50,0)'); g.addColorStop(1, 'rgba(150,90,50,0.25)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  tex.needsUpdate = true;
  return tex;
}

/** Leather with a stitched border and soft wear. */
export function leather({ base = '#9A6234', dark = '#7A4826', stitch = '#F3D9A8', size = 256, seed = 17, repeat = [1, 1] }) {
  const tex = blotch({ base, spot: dark, size, scale: 3, threshold: 0.56, soft: 0.08, seed, repeat });
  const c = tex.image, ctx = c.getContext('2d');
  ctx.strokeStyle = stitch; ctx.lineWidth = 3; ctx.setLineDash([9, 7]);
  ctx.strokeRect(12, 12, size - 24, size - 24);
  tex.needsUpdate = true;
  return tex;
}

/** Cut stone blocks with mortar lines (pillars, arches, ruins). Optional carved sun glyph band. */
export function blocks({ base = '#E9D6B8', alt = '#DCC4A0', mortar = '#9C8466', rows = 6, cols = 3, size = 512, seed = 23, glyphRow = -1, repeat = [1, 1] }) {
  const [c, ctx] = canvas2d(size);
  const rand = mulberry32(seed);
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (size / cols / 2);
    for (let k = -1; k <= cols; k++) {
      const x = k * (size / cols) + off;
      ctx.fillStyle = rand() < 0.5 ? base : alt;
      ctx.fillRect(x, r * rh, size / cols, rh);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x + 3, r * rh + 3, size / cols - 6, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      for (let d = 0; d < 6; d++) ctx.fillRect(x + rand() * size / cols, r * rh + rand() * rh, 3, 2);
    }
    ctx.fillStyle = mortar; ctx.fillRect(0, r * rh, size, 3);
    for (let k = -1; k <= cols; k++) ctx.fillRect(k * (size / cols) + off, r * rh, 3, rh);
    if (r === glyphRow) {
      ctx.strokeStyle = mortar; ctx.lineWidth = 4;
      for (let k = 0; k < cols * 2; k++) {
        const cx = (k + 0.5) * size / (cols * 2), cy = (r + 0.5) * rh, rr = rh * 0.22;
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke();
        for (let a = 0; a < 8; a++) { const an = a * Math.PI / 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(an) * rr * 1.4, cy + Math.sin(an) * rr * 1.4); ctx.lineTo(cx + Math.cos(an) * rr * 1.9, cy + Math.sin(an) * rr * 1.9); ctx.stroke(); }
      }
    }
  }
  return finish(c, repeat);
}

/** Painted wooden sign board. Draw after fonts load (call again from the first render). */
export function signBoard({ text = 'SIGN', base = '#C9925A', dark = '#8E5E33', ink = '#2A1B14', w = 512, h = 128, font = '800 64px Rubik' }) {
  const tex = planks({ count: 2, base, dark, seam: '#4A2E1A', size: 256, seed: 77, nails: true });
  const [c, ctx] = canvas2d(w, h);
  const redraw = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(tex.image, 0, 0, w, h);
    ctx.fillStyle = ink; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 4);
    out.needsUpdate = true;
  };
  const out = finish(c, [1, 1]);
  out.wrapS = out.wrapT = THREE.ClampToEdgeWrapping;
  out.redraw = redraw;
  redraw();
  return out;
}
