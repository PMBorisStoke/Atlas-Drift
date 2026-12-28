/** Verification screenshots for live drop-ins and rebaked towns. */
import { chromium, webkit, devices } from "playwright";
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

async function shot(browser, name, url, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => { errors.push(e.message); console.log("pageerror", name, e.message); });
  await page.goto(origin + url, { waitUntil: "domcontentloaded", timeout: 180000 });
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 240000 });
  await page.evaluate(async () => {
    const a = window.atlas;
    if (!a?.shot) return;
    const w = a.walker;
    await a.shot(w.x, w.z, (w.heading * 180) / Math.PI, 3, 14);
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  const stage = await page.evaluate(() => document.getElementById("boot")?.dataset?.stage || "");
  console.log("shot", name, stage, errors.length ? errors.join(" | ") : "ok");
  await ctx.close();
}

const chrome = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const spots = [
  ["live-alta-loma", "/?live=34.14513,-117.58697&hour=14&still=1"],
  ["live-phoenix", "/?live=33.44840,-112.07400&hour=14&still=1"],
  ["live-portland", "/?live=45.52310,-122.67650&hour=14&still=1"],
  ["live-chicago", "/?live=41.88270,-87.62330&hour=14&still=1"],
  ["live-austin", "/?live=30.26720,-97.74310&hour=14&still=1"],
  ["live-seattle", "/?live=47.60620,-122.33210&hour=14&still=1"],
  ["live-sf-hyde", "/?live=37.80210,-122.41840&hour=14&still=1"],
  ["live-midwest-rural", "/?live=42.04920,-93.45300&hour=14&still=1"],
  ["live-new-england", "/?live=43.20810,-71.53760&hour=14&still=1"],
  ["town-rancho", "/?town=rancho&hour=14&still=1"],
  ["town-hyde", "/?town=hyde&hour=14&still=1"],
  ["town-santafe", "/?town=santafe&hour=14&still=1"],
  ["town-cedar", "/?town=cedar&hour=14&still=1"],
  ["gettysburg", "/?hour=14&still=1"],
];
for (const [name, url] of spots) await shot(chrome, name, url);
await chrome.close();

try {
  const wk = await webkit.launch();
  await shot(wk, "iphone-alta-loma", "/?live=34.14513,-117.58697&hour=14&still=1", { ...devices["iPhone 13"], deviceScaleFactor: 1 });
  await wk.close();
} catch (e) {
  console.log("webkit skipped", e.message);
}

srv.close();
console.log("done", out);
