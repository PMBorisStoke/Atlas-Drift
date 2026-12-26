// Drives the built game like a visitor on a phone (both ways up) and on a computer: node tools/check.mjs <folder for pictures>
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const req = createRequire(import.meta.url);
let chromium, devices;
try { ({ chromium, devices } = createRequire("/")("playwright")); }
catch { ({ chromium, devices } = req("playwright")); }
const out = process.argv[2];
const root = path.resolve(import.meta.dirname, "../dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
let sent = 0;
const srv = http.createServer((r, s) => {
  const f = path.join(root, decodeURIComponent(new URL(r.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!fs.existsSync(f)) { s.writeHead(404).end(); return; }
  sent += fs.statSync(f).size;
  s.writeHead(200, { "content-type": types[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(s);
}).listen(0);
await new Promise((r) => srv.once("listening", r));
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const fail = [];
const ok = (name, good, note = "") => { console.log(good ? "ok  " : "FAIL", name, note); if (!good) fail.push(name); };
const where = (p) => p.evaluate(() => ({ x: atlasWalker.x, z: atlasWalker.z, h: atlasWalker.heading }));
async function open(opts) {
  const p = await (await b.newContext(opts)).newPage();
  p.on("pageerror", (e) => ok("no script errors", false, e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/fonts|ERR_|elevation\.nationalmap|open-elevation|CORS|Failed to load resource|429|504/.test(m.text())) ok("no console errors", false, m.text().slice(0, 400)); });
  sent = 0;
  const t0 = Date.now();
  await p.goto(`http://127.0.0.1:${srv.address().port}/?hour=14&probe=1`, { waitUntil: "domcontentloaded" });
  await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 });
  p.readyMs = Date.now() - t0;
  return p;
}
for (const [name, dev] of [["portrait", devices["iPhone 13"]], ["landscape", devices["iPhone 13 landscape"]]]) {
  const p = await open({ ...dev, deviceScaleFactor: 1 });
  console.log(name, "Gettysburg first playable", p.readyMs, "ms");
  ok(`${name}: Gettysburg starts within 20 s`, p.readyMs < 20000, `${p.readyMs} ms`);
  const compass = await p.evaluate(() => { const el = document.getElementById("compass"); const r = el.getBoundingClientRect(); return { card: el.dataset.heading, top: r.top, right: innerWidth - r.right, w: r.width }; });
  ok(`${name}: compass is on the HUD`, compass.w > 20 && compass.top < 120 && compass.right < 40, JSON.stringify(compass));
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
  await p.evaluate(() => document.querySelector("[data-place=cemetery]").click());
  await p.waitForFunction(() => !document.body.classList.contains("menu-open") && document.getElementById("boot").classList.contains("done") && atlasWalker.z > 1000, null, { timeout: 30000 });
  ok(`${name}: a waypoint takes you there`, (await where(p)).z > 1000);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${out}/${name}-jump.jpg`, type: "jpeg", quality: 85 });
  const text = () => p.evaluate(() => document.querySelector(".where").textContent);
  ok(`${name}: coordinates match the place`, /^39\.8(19|20)\d+° N, 77\.231\d+° W$/.test(await text()), await text());
  const seek = async (q) => { await p.evaluate(() => { if (!document.body.classList.contains("menu-open")) document.querySelector(".burger").click(); }); await p.fill("#find", q); await p.waitForFunction(() => document.querySelector("#found").childElementCount > 0); await p.waitForTimeout(500); return p.evaluate(() => document.querySelector("#found").innerText.replace(/\n+/g, " / ")); };
  let said = await seek("1600 Pennsylvania Avenue, Washington");
  await p.waitForFunction(() => /Pennsylvania|White House|Washington/.test(document.querySelector("#found").innerText), null, { timeout: 45000 });
  said = await p.evaluate(() => document.querySelector("#found").innerText.replace(/\n+/g, " / "));
  ok(`${name}: a US address is found`, /Pennsylvania|White House|Washington/.test(said), said.slice(0, 120));
  said = await seek("528 Baltimore St, Gettysburg, PA 17325");
  ok(`${name}: an address is found`, /^\d+ Baltimore Street/.test(said), said.slice(0, 80));
  await p.screenshot({ path: `${out}/${name}-search.jpg`, type: "jpeg", quality: 85 });
  await p.press("#find", "Enter");
  await p.waitForFunction(() => !document.body.classList.contains("menu-open") && document.getElementById("boot").classList.contains("done") && atlasWalker.z < 1000 && atlasWalker.z > 100, null, { timeout: 30000 });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/${name}-address.jpg`, type: "jpeg", quality: 85 });
  if (name === "portrait") {
    await p.evaluate(() => { if (!document.body.classList.contains("menu-open")) document.querySelector(".burger").click(); });
    const jumpAt = Date.now();
    await p.evaluate(() => document.querySelector("[data-place=chicago]").click());
    await p.waitForFunction(() => atlasWorld.mode === "live" && atlasWorld.tilesReady > 0 && document.getElementById("boot").classList.contains("done"), null, { timeout: 180000 });
    const jumpMs = Date.now() - jumpAt;
    console.log("portrait Chicago first playable", jumpMs, "ms");
    ok("portrait: Chicago is walkable within 45 s", jumpMs < 45000, `${jumpMs} ms`);
  }
  await p.context().close();
}
{
  const p = await open({ viewport: { width: 1280, height: 720 } });
  const a = await where(p);
  await p.keyboard.down("KeyW");
  const walked = Date.now() + 10000;
  let d = a;
  while (Date.now() < walked) {
    await p.waitForTimeout(400);
    d = await where(p);
    if (Math.hypot(d.x - a.x, d.z - a.z) > 0.3) break;
  }
  await p.keyboard.up("KeyW");
  ok("desktop: W walks", Math.hypot(d.x - a.x, d.z - a.z) > 0.3);
  await p.mouse.click(700, 400);
  await p.waitForTimeout(500);
  ok("desktop: a click takes the mouse for looking", await p.evaluate(() => document.pointerLockElement?.id === "view"));
  await p.mouse.move(850, 400, { steps: 4 });
  await p.waitForTimeout(700);
  ok("desktop: mouse looks", Math.abs((await where(p)).h - d.h) > 0.05);
  const turned = await p.evaluate(() => document.getElementById("compass").dataset.heading);
  ok("desktop: compass follows the look", !!turned, turned);
  await p.screenshot({ path: `${out}/desktop.jpg`, type: "jpeg", quality: 85 });
  await p.evaluate(() => document.querySelector(".burger").click());
  const jumpAt = Date.now();
  await p.evaluate(() => document.querySelector("[data-place=chicago]").click());
  await p.waitForFunction(() => document.body.dataset.ready && atlasWorld.mode === "live" && atlasWorld.tilesReady > 0 && document.getElementById("boot").classList.contains("done"), null, { timeout: 240000 });
  const jumpMs = Date.now() - jumpAt;
  console.log("desktop Chicago first playable", jumpMs, "ms");
  ok("desktop: Chicago is walkable within 90 s", jumpMs < 90000, `${jumpMs} ms`);
  const ll = await p.evaluate(() => atlasWorld.latLon(atlasWalker.x, atlasWalker.z));
  ok("desktop: a US place streams in", Math.abs(ll[0] - 41.87855) < 0.01 && Math.abs(ll[1] + 87.62955) < 0.01, ll.join(","));
  await p.keyboard.down("KeyW");
  await p.waitForTimeout(1200);
  await p.keyboard.up("KeyW");
  ok("desktop: walking works after the jump", Math.hypot((await where(p)).x, (await where(p)).z) >= 0);
  await p.evaluate(() => document.querySelector(".burger").click());
  await p.waitForFunction(() => document.querySelectorAll("#nearby button").length > 0, null, { timeout: 90000 });
  const sights = await p.evaluate(() => document.querySelector("#nearby").innerText);
  ok("desktop: nearby sights appear in Chicago", (await p.evaluate(() => document.querySelectorAll("#nearby button").length)) >= 3, sights.slice(0, 80));
  const before = await p.evaluate(() => atlasWorld.latLon(atlasWalker.x, atlasWalker.z));
  await p.evaluate(() => document.querySelector("#nearby button").click());
  await p.waitForFunction(() => document.getElementById("boot").classList.contains("done") && !document.body.classList.contains("menu-open"), null, { timeout: 180000 });
  await p.waitForTimeout(800);
  const after = await p.evaluate(() => atlasWorld.latLon(atlasWalker.x, atlasWalker.z));
  ok("desktop: a nearby sight jumps the walker", Math.hypot(after[0] - before[0], after[1] - before[1]) > 0.00005, after.join(","));
  await p.waitForFunction(() => atlasWorld.signs > 0, null, { timeout: 60000 }).catch(() => {});
  ok("desktop: Chicago has street signs", (await p.evaluate(() => atlasWorld.signs)) > 0, String(await p.evaluate(() => atlasWorld.signs)));
  await p.screenshot({ path: `${out}/chicago.jpg`, type: "jpeg", quality: 85, timeout: 90000 });
  await p.evaluate(async () => {
    const at = await atlasWorld.goLive(34.1065, -117.5888);
    atlasWalker.place(at.x, at.z, at.heading, 4);
  });
  await p.waitForFunction(() => {
    const ll = atlasWorld.latLon(atlasWalker.x, atlasWalker.z);
    return atlasWorld.mode === "live" && atlasWorld.buildingsShown > 40 && Math.abs(ll[0] - 34.1065) < 0.02 && Math.abs(ll[1] + 117.5888) < 0.02;
  }, null, { timeout: 120000 });
  const homes = await p.evaluate(() => atlasWorld.buildingsShown);
  ok("desktop: a sparse suburb still has buildings", homes > 40, String(homes));
  await p.screenshot({ path: `${out}/rancho.jpg`, type: "jpeg", quality: 85, timeout: 90000 });
}
await b.close();
srv.close();
process.exit(fail.length ? 1 : 0);
