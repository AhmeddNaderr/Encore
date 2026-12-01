// PAST MIDNIGHT trailer recorder.
//
// Opens the attract mode (?demo=1&record=1) in headless Chromium at 1920x1080 and captures it
// deterministically: every video frame is exactly one fixed 60 Hz simulation step. Frames are read
// back from the WebGL canvas and streamed over a local HTTP POST straight into ffmpeg. The game's own
// audio engine then renders the soundtrack + SFX offline from the run's event log, and ffmpeg muxes
// everything into trailer.mp4 (H.264 High, 1080p60, yuv420p, AAC).
//
//   npx tsx record.ts                       full pipeline (build, capture, audio, encode)
//   npx tsx record.ts --encode-only         re-encode from out/ without recapturing
//   npx tsx record.ts --audio-only          re-render the soundtrack (fast) and re-encode, keeping the video
//   npx tsx record.ts --frames 600          capture only the first 10 s
//   npx tsx record.ts --bitrate 16M --out trailer.mp4
//
// Needs ffmpeg on PATH and a Playwright Chromium (npx playwright install chromium).

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = (name: string, def: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const has = (name: string) => args.includes(name);

const W = 1920, H = 1080, FPS = 60;
const FRAMES = Number(arg("--frames", "2400"));
const OUT = path.resolve(ROOT, arg("--out", "trailer.mp4"));
const WORK = path.resolve(ROOT, "out");
const BITRATE = arg("--bitrate", "16M");
const INTER = path.join(WORK, "capture.mkv");
const WAV = path.join(WORK, "audio.wav");

fs.mkdirSync(WORK, { recursive: true });

function run(cmd: string, a: string[], opts: { quiet?: boolean } = {}) {
  const r = spawnSync(cmd, a, { stdio: opts.quiet ? "pipe" : "inherit", cwd: ROOT });
  if (r.status !== 0) {
    if (opts.quiet) process.stderr.write(r.stderr?.toString() ?? "");
    throw new Error(`${cmd} ${a.join(" ")} failed (${r.status})`);
  }
  return r;
}

const MIME: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".svg": "image/svg+xml",
};

async function capture(audioOnly = false) {
  if (!has("--no-build")) {
    console.log("> building");
    run("npx", ["vite", "build", "--logLevel", "warn"]);
  }
  const dist = path.join(ROOT, "dist");

  // ffmpeg #1: raw RGBA (bottom-up from readPixels) -> near-lossless intermediate
  const ff = spawn("ffmpeg", audioOnly ? ["-version"] : [
    "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-",
    "-vf", "vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv444p",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "6", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    INTER,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const ffDone = new Promise<void>((res, rej) => ff.on("close", (c) => (c === 0 ? res() : rej(new Error("ffmpeg capture failed " + c)))));

  // frames may arrive out of order (the page pipelines uploads); write them strictly in order
  let frames = 0;
  let nextWrite = 0;
  const pending = new Map<number, Buffer>();
  let writing = Promise.resolve();
  const flush = () => {
    writing = writing.then(async () => {
      while (pending.has(nextWrite)) {
        const buf = pending.get(nextWrite)!;
        pending.delete(nextWrite);
        nextWrite++;
        frames++;
        if (!ff.stdin.write(buf)) await new Promise<void>((r) => ff.stdin.once("drain", () => r()));
      }
    });
    return writing;
  };
  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url?.startsWith("/frame")) {
      const idx = Number(new URL(req.url, "http://x").searchParams.get("i"));
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", async () => {
        const buf = Buffer.concat(chunks);
        if (buf.length !== W * H * 4) {
          res.writeHead(400).end("bad frame size " + buf.length);
          return;
        }
        pending.set(idx, buf);
        await flush();
        res.writeHead(200).end("ok");
      });
      return;
    }
    if (req.method === "POST" && req.url === "/audio") {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        fs.writeFileSync(WAV, Buffer.concat(chunks));
        res.writeHead(200).end("ok");
      });
      return;
    }
    const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
    const file = path.join(dist, url === "/" ? "index.html" : url);
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const port = (server.address() as { port: number }).port;

  const exe = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch({
    executablePath: exe || undefined,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"],
  });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.error("[page]", e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error("[console]", m.text());
  });
  await page.goto(`http://127.0.0.1:${port}/index.html?demo=1&record=1`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true, null, { timeout: 120000 });

  const t0 = Date.now();
  if (audioOnly) {
    console.log(`> simulating ${FRAMES} frames for the audio event log (no video)`);
    await page.evaluate((n) => (window as unknown as { __rec: { simTo(n: number): void } }).__rec.simTo(n), FRAMES);
  } else console.log(`> capturing ${FRAMES} frames at ${W}x${H}@${FPS}`);
  // the page renders frame N+1 while frame N is still uploading (up to 3 in flight)
  const CHUNK = 60;
  for (let f = 0; f < (audioOnly ? 0 : FRAMES); f += CHUNK) {
    const n = Math.min(CHUNK, FRAMES - f);
    await page.evaluate(async ([start, count]) => {
      const rec = (window as unknown as { __rec: { step(k: number): void; readPixels(): Uint8Array } }).__rec;
      const inflight: Promise<void>[] = [];
      for (let i = 0; i < count; i++) {
        rec.step(1);
        const px = rec.readPixels();
        const idx = start + i;
        inflight.push(fetch(`/frame?i=${idx}`, { method: "POST", body: new Blob([px as unknown as BlobPart]) }).then(async (r) => {
          if (!r.ok) throw new Error(await r.text());
        }));
        if (inflight.length >= 3) await inflight.shift();
      }
      await Promise.all(inflight);
    }, [f, n]);
    if ((f + n) % 240 === 0 || f + n === FRAMES) {
      const el = (Date.now() - t0) / 1000;
      const eta = (el / (f + n)) * (FRAMES - f - n);
      console.log(`  ${f + n}/${FRAMES}  ${((f + n) / el).toFixed(2)} fps  eta ${eta.toFixed(0)}s`);
    }
  }
  await flush();
  const stats = await page.evaluate(() => (window as unknown as { __rec: { stats(): unknown } }).__rec.stats());
  console.log("> run stats", stats);

  console.log("> rendering game audio offline");
  await page.evaluate(async (seconds) => {
    const rec = (window as unknown as { __rec: { renderAudio(s: number): Promise<ArrayBuffer> } }).__rec;
    const wav = await rec.renderAudio(seconds);
    await fetch("/audio", { method: "POST", body: wav });
  }, FRAMES / FPS);

  await browser.close();
  if (!audioOnly) ff.stdin.end();
  await ffDone;
  server.close();
  console.log(`> captured ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

function encode() {
  if (!fs.existsSync(INTER) || !fs.existsSync(WAV)) throw new Error("nothing captured yet: run without --encode-only first");
  console.log(`> encoding ${path.basename(OUT)} (H.264 High, 2-pass ${BITRATE})`);
  const log = path.join(WORK, "x264pass");
  const common = [
    "-c:v", "libx264", "-preset", "slow", "-b:v", BITRATE, "-maxrate", "26M", "-bufsize", "40M",
    "-profile:v", "high", "-level", "4.2", "-pix_fmt", "yuv420p", "-g", "120", "-bf", "3",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
    "-x264-params", "aq-mode=3:psy-rd=1.0,0.15", "-passlogfile", log,
  ];
  run("ffmpeg", ["-y", "-loglevel", "error", "-i", INTER, ...common, "-pass", "1", "-an", "-f", "null", "-"]);
  run("ffmpeg", [
    "-y", "-loglevel", "error", "-i", INTER, "-i", WAV, ...common, "-pass", "2",
    "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2", "-shortest", "-movflags", "+faststart", OUT,
  ]);
  const probe = run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height,r_frame_rate,nb_frames,pix_fmt:format=duration,size,bit_rate", "-of", "default=nw=1", OUT], { quiet: true });
  console.log(probe.stdout.toString().trim());
}

(async () => {
  if (!has("--encode-only")) await capture(has("--audio-only"));
  encode();
  console.log("> done:", OUT);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
