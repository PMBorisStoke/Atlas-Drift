/** Capture verification screenshots of baked towns, live drop-ins, the map, and the load bar. */
import { chromium, devices } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const out = process.argv[2] || "/opt/cursor/artifacts";
fs.mkdirSync(out, { recursive: true });
const root = path.resolve(import.meta.dirname, "../dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".bin": "application/octet-stream", ".json": "application/json" };
const srv = http.createServer((r, s) => {
  const url = decodeURIComponent(new URL(r.url, "http://x").pathname);
  const f = path.join(root, url === "/" ? "/index.html" : url);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404).end(); return; }
  s.writeHead(200, { "content-type": types[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(s);
}).listen(0);
await new Promise((r) => srv.once("listening", r));
const origin = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function shot(name, url, opts = {}, waitReady = true) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror", name, e.message));
  await page.goto(origin + url, { waitUntil: "domcontentloaded", timeout: 120000 });
  if (name.includes("load")) {
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(out, `${name}.png`) });
  }
  if (waitReady) await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 180000 });
  await page.waitForTimeout(600);
  if (!name.includes("load") || waitReady) await page.screenshot({ path: path.join(out, `${name}.png`) });
  console.log("shot", name);
  await ctx.close();
}

await shot("load-gettysburg", "/?hour=14&still=1", {}, false);
await shot("gettysburg", "/?hour=14&still=1");
await shot("rancho", "/?town=rancho&hour=14&still=1");
await shot("cedar", "/?town=cedar&hour=14&still=1");
await shot("hyde", "/?town=hyde&hour=14&still=1");

const live = [
  ["live-strip", "33.9533,-117.3962"], // Corona commercial strip
  ["live-residential", "34.0689,-118.0276"], // Rosemead houses
  ["live-mainstreet", "39.0911,-84.4958"], // Covington KY Main-ish
];
for (const [name, ll] of live) {
  await shot(`load-${name}`, `/?live=${ll}&hour=14&still=1`, {}, false);
  await shot(name, `/?live=${ll}&hour=14&still=1`);
}

{
  const ctx = await browser.newContext({ ...devices["iPhone 13"], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(origin + "/?hour=14", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 120000 });
  await page.click(".map-btn");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(out, "map-mobile.png") });
  console.log("shot map-mobile");
  await ctx.close();
}

await browser.close();
srv.close();
console.log("done", out);
