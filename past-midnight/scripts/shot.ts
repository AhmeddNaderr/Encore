// Art-review screenshots. Opens a page at 1920x1080 and saves PNGs.
//   npx tsx scripts/shot.ts "<url>" out.png                      (waits for window.__ready)
//   npx tsx scripts/shot.ts "<url>?demo=1&record=1" out.png 600 900 1500   (steps to those frames)

import { chromium } from "playwright";

const [url, out, ...frames] = process.argv.slice(2);
if (!url || !out) {
  console.error("usage: tsx scripts/shot.ts <url> <out.png> [frame...]");
  process.exit(1);
}

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") console.log(`[${m.type()}]`, m.text());
});
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url);
await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready === true, null, { timeout: 60000 });
if (frames.length === 0) {
  await page.screenshot({ path: out });
  console.log("saved", out);
} else {
  for (const f of frames.map(Number).sort((a, b) => a - b)) {
    await page.evaluate((n) => (window as unknown as { __rec: { stepTo(n: number): void } }).__rec.stepTo(n), f);
    const p = out.replace(/\.png$/, `_${String(f).padStart(5, "0")}.png`);
    await page.screenshot({ path: p });
    console.log("saved", p);
  }
}
await browser.close();
