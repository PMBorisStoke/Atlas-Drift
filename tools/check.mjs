// Drives the built game like a visitor on a phone (both ways up) and on a computer: node tools/check.mjs <folder for pictures>
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const { chromium, devices } = createRequire(import.meta.url)("playwright");
const out = process.argv[2];
const root = path.resolve(import.meta.dirname, "../dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
let sent = 0;
const srv = http.createServer((r, s) => {
  const f = path.join(root, decodeURIComponent(new URL(r.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!fs.existsSync(f)) { s.writeHead(404).end(); return; }
  sent += fs.statSync(f).size;
  s.writeHead(200, { "content-type": types[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(s);
}).listen(0);
await new Promise((r) => srv.once("listening", r));
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "127.0.0.1" } : undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const fail = [];
const ok = (name, good, note = "") => { console.log(good ? "ok  " : "FAIL", name, note); if (!good) fail.push(name); };
const where = (p) => p.evaluate(() => ({ x: atlasWalker.x, z: atlasWalker.z, h: atlasWalker.heading }));
async function open(opts) {
  const p = await (await b.newContext(opts)).newPage();
  p.on("pageerror", (e) => ok("no script errors", false, e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/fonts|ERR_/.test(m.text())) ok("no console errors", false, m.text().slice(0, 400)); });
  sent = 0;
  await p.goto(`http://127.0.0.1:${srv.address().port}/?hour=14&probe=1`, { waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 });
  return p;
}
for (const [name, dev] of process.argv[3] === "desktop" ? [] : [["portrait", devices["iPhone 13"]], ["landscape", devices["iPhone 13 landscape"]]]) {
  const p = await open({ ...dev, deviceScaleFactor: 1 });
  console.log(name, "first view needed", (sent / 1e6).toFixed(2), "MB");
  const { width: W, height: H } = p.viewportSize();
  const c = await p.context().newCDPSession(p);
  const touch = (type, pts) => c.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const a = await where(p);
  await touch("touchStart", [[W * 0.2, H * 0.7, 1]]);
  await touch("touchMove", [[W * 0.2, H * 0.7 - 50, 1]]);
  await p.waitForTimeout(1500);
  ok(`${name}: joystick shows under the thumb`, await p.evaluate(() => getComputedStyle(document.querySelector(".stick")).opacity !== "0"));
  await p.screenshot({ path: `${out}/${name}-walk.jpg`, type: "jpeg", quality: 85 });
  await touch("touchMove", [[W * 0.2, H * 0.7 - 50, 1]]);
  await touch("touchStart", [[W * 0.2, H * 0.7 - 50, 1], [W * 0.8, H * 0.5, 2]]);
  await touch("touchMove", [[W * 0.2, H * 0.7 - 50, 1], [W * 0.8 - 60, H * 0.5, 2]]);
  await p.waitForTimeout(700);
  await touch("touchEnd", []);
  const d = await where(p);
  ok(`${name}: left thumb walks`, Math.hypot(d.x - a.x, d.z - a.z) > 0.3, `${Math.hypot(d.x - a.x, d.z - a.z).toFixed(2)} m`);
  ok(`${name}: right thumb looks`, Math.abs(d.h - a.h) > 0.1);
  await p.waitForTimeout(400);
  ok(`${name}: joystick hides when let go`, await p.evaluate(() => !document.querySelector(".stick").classList.contains("on")));
  await touch("touchStart", [[W * 0.2, H * 0.7, 3]]);
  await p.evaluate(() => document.querySelector(".burger").click());
  await p.waitForTimeout(600);
  ok(`${name}: joystick is gone while the menu is open`, await p.evaluate(() => !document.querySelector(".stick").classList.contains("on")));
  await touch("touchEnd", []);
  await p.screenshot({ path: `${out}/${name}-menu.jpg`, type: "jpeg", quality: 85 });
  await p.evaluate(() => [...document.querySelectorAll(".menu button")].find((b) => b.textContent.startsWith("Soldiers' National Monument")).click());
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/${name}-sheet.jpg`, type: "jpeg", quality: 85 });
  const jump = () => p.evaluate(() => [...document.querySelectorAll(".sheet button")].find((b) => b.textContent === "Jump there").click());
  await jump();
  await p.waitForFunction(() => !document.body.classList.contains("menu-open") && document.getElementById("boot").classList.contains("done") && atlasWalker.z > 1000, null, { timeout: 30000 });
  ok(`${name}: a waypoint takes you there`, (await where(p)).z > 1000);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${out}/${name}-jump.jpg`, type: "jpeg", quality: 85 });
  const text = () => p.evaluate(() => document.querySelector(".where").textContent);
  ok(`${name}: coordinates match the place`, /39\.8(19|20)\d+° N, 77\.231\d+° W$/.test(await text()), await text());
  const seek = async (q) => { await p.evaluate(() => { if (!document.body.classList.contains("menu-open")) document.querySelector(".burger").click(); }); await p.fill("#find", q); await p.waitForFunction(() => document.querySelector("#found").childElementCount > 0 && document.querySelector("#found").innerText !== "Searching", null, { timeout: 25000 }); await p.waitForTimeout(500); return p.evaluate(() => document.querySelector("#found").innerText.replace(/\n+/g, " / ")); };
  let said = await seek("1600 Pennsylvania Avenue, Washington");
  ok(`${name}: an address elsewhere is found too`, /1600 Pennsylvania/.test(said), said.slice(0, 80));
  said = await seek("528 Baltimore St, Gettysburg, PA 17325");
  ok(`${name}: an address is found`, /^\d+ Baltimore Street/.test(said), said.slice(0, 80));
  await p.screenshot({ path: `${out}/${name}-search.jpg`, type: "jpeg", quality: 85 });
  await p.evaluate(() => document.querySelector("#found button").click());
  await jump();
  await p.waitForFunction(() => !document.body.classList.contains("menu-open") && document.getElementById("boot").classList.contains("done") && atlasWalker.z < 1000 && atlasWalker.z > 100, null, { timeout: 30000 });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/${name}-address.jpg`, type: "jpeg", quality: 85 });
  await p.context().close();
}
{
  const p = await open({ viewport: { width: 1280, height: 720 } });
  const a = await where(p);
  await p.keyboard.down("KeyW");
  await p.waitForFunction((start) => Math.hypot(atlasWalker.x - start.x, atlasWalker.z - start.z) > 0.3, a, { timeout: 20000 }).catch(() => {});
  await p.keyboard.up("KeyW");
  const d = await where(p);
  ok("desktop: W walks", Math.hypot(d.x - a.x, d.z - a.z) > 0.3, `${Math.hypot(d.x - a.x, d.z - a.z).toFixed(2)} m`);
  await p.mouse.click(700, 400);
  await p.waitForTimeout(500);
  ok("desktop: a click takes the mouse for looking", await p.evaluate(() => document.pointerLockElement?.id === "view"));
  await p.mouse.move(850, 400, { steps: 4 });
  await p.waitForTimeout(700);
  ok("desktop: mouse looks", Math.abs((await where(p)).h - d.h) > 0.05);
  await p.keyboard.press("KeyF");
  const from = await p.evaluate(() => ({ x: atlasCar.x, z: atlasCar.z }));
  await p.keyboard.down("KeyW"); await p.waitForFunction((f) => Math.hypot(atlasCar.x - f.x, atlasCar.z - f.z) > 2, from, { timeout: 30000 }).catch(() => {}); await p.keyboard.up("KeyW");
  const went = await p.evaluate((f) => Math.hypot(atlasCar.x - f.x, atlasCar.z - f.z), from);
  ok("desktop: F gets the car and it drives", went > 2, `${went.toFixed(1)} m`);
  await p.screenshot({ path: `${out}/desktop.jpg`, type: "jpeg", quality: 85 });
}
{
  // Away from Gettysburg the roofs around the visitor come from the laser survey.
  const p = await (await b.newContext({ viewport: { width: 640, height: 400 } })).newPage();
  p.on("pageerror", (e) => ok("no script errors", false, e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/?live=41.925,-87.7045&hour=14&probe=1`, { waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 });
  const real = () => [...atlasLand().spots.values()].reduce((n, s) => n + (s.p?.parts.filter((q) => q.pl).length ?? 0), 0);
  await p.waitForFunction(`(${real})() > 20`, null, { timeout: 40000 }).catch(() => {});
  const n = await p.evaluate(real);
  ok("Chicago: roofs are measured", n > 20, `${n} sloping roofs`);
  await p.screenshot({ path: `${out}/chicago.jpg`, type: "jpeg", quality: 85 });
}
await b.close();
srv.close();
process.exit(fail.length ? 1 : 0);
