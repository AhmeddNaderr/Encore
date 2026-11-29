// Deterministic trailer capture: renders every frame of a kit page in headless Chromium and
// pipes lossless PNGs straight into ffmpeg -> 1920x1080 60fps H.264 (BT.709, faststart).
//
// node capture/capture.mjs --page demo/index.html --out out/clip.mp4 [--frames 420] [--start 0]
//        [--ss 2] [--crf 16] [--query "preset=golden"] [--stills 0,120,300] [--stills-only] [--audio mix.wav]
//        [--vertical]  (native 1080x1920)   [--events-only]  (simulate + write the event log, no rendering)
//
// Frame i is a pure function of i (see engine/core.js), so re-running gives identical video.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { serve, ROOT } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
const page = args.page || 'demo/index.html';
const out = path.resolve(ROOT, args.out || 'out/capture.mp4');
const ss = parseFloat(args.ss || '2');
const crf = String(args.crf || '16');
const start = parseInt(args.start || '0', 10);
const stills = String(args.stills || '').split(',').filter(Boolean).map(Number);
const stillsOnly = !!args['stills-only'];
const eventsOnly = !!args['events-only'];
fs.mkdirSync(path.dirname(out), { recursive: true });

const server = await serve(0);
const url = `http://127.0.0.1:${server.address().port}/${page}?capture=1&ss=${ss}${args.vertical ? '&vertical=1' : ''}${args.query ? '&' + args.query : ''}`;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'] });
const vertical = !!args.vertical;
const VW = vertical ? 1080 : 1920, VH = vertical ? 1920 : 1080;
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
const tab = await ctx.newPage();
const errors = [];
tab.on('pageerror', (e) => errors.push(String(e)));
tab.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[page ${m.type()}] ${m.text()}`); });
await tab.goto(url);
await tab.waitForFunction(() => window.__encore && window.__encore.ready, null, { timeout: 120000 });
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const total = parseInt(args.frames || (await tab.evaluate(() => window.__encore.totalFrames)) || '300', 10);
const fps = await tab.evaluate(() => window.__encore.fps);
const eventsFile = out.replace(/\.mp4$/, '') + '.events.json';
const writeEvents = async () => {
  const events = await tab.evaluate(() => window.__encore.events);
  fs.writeFileSync(eventsFile, JSON.stringify({ fps, frames: total, duration: total / fps, events }, null, 1));
  console.log(`wrote ${eventsFile} (${events.length} events)`);
};
if (eventsOnly) {
  await tab.evaluate((n) => window.__encore.simulateTo(n), start + total);
  await writeEvents();
  await browser.close(); server.close(); process.exit(0);
}

let ff = null;
if (!stillsOnly) {
  const ffArgs = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-'];
  if (args.audio) ffArgs.push('-i', path.resolve(ROOT, args.audio));
  ffArgs.push(
    '-vf', `scale=${VW}:${VH}:flags=lanczos,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-profile:v', 'high', '-level:v', '4.2',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-g', String(fps * 2), '-bf', '2', '-movflags', '+faststart',
  );
  if (args.audio) ffArgs.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-shortest');
  ffArgs.push(out);
  ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
}

const frames = stillsOnly ? stills : Array.from({ length: total }, (_, i) => start + i);
const t0 = Date.now();
for (let n = 0; n < frames.length; n++) {
  const i = frames[n];
  await tab.evaluate((f) => window.__encore.renderFrame(f), i);
  const png = await tab.screenshot({ type: 'png', animations: 'disabled', caret: 'hide' });
  if (stills.includes(i)) fs.writeFileSync(out.replace(/\.mp4$/, '') + `_f${String(i).padStart(4, '0')}.png`, png);
  if (ff && !ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
  if (n % 30 === 0 || n === frames.length - 1) {
    const per = (Date.now() - t0) / (n + 1);
    process.stdout.write(`frame ${i} (${n + 1}/${frames.length})  ${per.toFixed(0)} ms/frame  eta ${((frames.length - n - 1) * per / 60000).toFixed(1)} min\n`);
  }
}
if (errors.length) console.error('Page errors:\n' + errors.join('\n'));
if (!stillsOnly) await writeEvents();
if (ff) { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log('wrote', out); }
await browser.close();
server.close();
