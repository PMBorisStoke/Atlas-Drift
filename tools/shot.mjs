// Renders stills of the built game: node tools/shot.mjs out.jpg W H "x,z,dir,pitch,hour[,y]" ...
// A US place: node tools/shot.mjs out.jpg W H --jump lat,lon,dir,pitch,hour
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const req = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = createRequire("/")("playwright")); }
catch { ({ chromium } = req("playwright")); }
const [out, W, H, ...shots] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, "../dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".json": "application/json", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const srv = http.createServer((r, s) => {
  const f = path.join(root, decodeURIComponent(new URL(r.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!fs.existsSync(f)) { s.writeHead(404).end(); return; }
  s.writeHead(200, { "content-type": types[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(s);
}).listen(0);
await new Promise((r) => srv.once("listening", r));
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
p.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GPU stall|fonts/.test(m.text())) console.log(m.type(), m.text().slice(0, 1500)); });
p.on("pageerror", (e) => console.log("pageerror", e.message));
await p.goto(`http://127.0.0.1:${srv.address().port}/?still=1`, { waitUntil: "domcontentloaded" });
const ok = await p.waitForFunction(() => document.body.dataset.ready ?? (/could not load/.test(document.getElementById("boot").textContent) ? "failed" : ""), null, { timeout: 120000 }).then((h) => h.jsonValue(), () => "timeout");
if (ok !== "1") { console.log("page did not start:", ok); await b.close(); process.exit(1); }
await p.addStyleTag({ content: "#boot{display:none!important}" });
for (let i = 0; i < shots.length; i++) {
  const jump = shots[i] === "--jump" ? shots[++i] : null;
  const url = jump
    ? await p.evaluate(async ([a]) => { await atlas.jump(...a); return { d: document.getElementById("view").toDataURL("image/jpeg", 0.9), i: atlas.view.renderer.info.render }; }, [jump.split(",").map(Number)])
    : await p.evaluate(async ([a]) => { await atlas.shot(...a); return { d: document.getElementById("view").toDataURL("image/jpeg", 0.9), i: atlas.view.renderer.info.render }; }, [shots[i].split(",").map(Number)]);
  const named = shots.filter((s) => s !== "--jump");
  const f = named.length > 1 ? out.replace(/(\.\w+)$/, `${i}$1`) : out;
  fs.writeFileSync(f, Buffer.from(url.d.split(",")[1], "base64"));
  console.log(f, "calls", url.i.calls, "tris", url.i.triangles);
}
await b.close(); srv.close();
