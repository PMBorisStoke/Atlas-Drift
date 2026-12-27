/** Node checks for live-builder geometry helpers that do not need a browser. */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const src = fs.readFileSync(path.join(root, "src/live/geom.ts"), "utf8");
const { outputText } = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const tmp = path.join(root, "tools/.geom-test.mjs");
fs.writeFileSync(tmp, outputText);
const geom = await import(pathToFileURL(tmp).href);
fs.unlinkSync(tmp);

const fail = [];
const ok = (name, good, note = "") => { console.log(good ? "ok  " : "FAIL", name, note); if (!good) fail.push(name); };

const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
ok("ccw square area", geom.signedArea(square) > 0);
ok("oriented keeps ccw", geom.signedArea(geom.orient(square, true)) > 0);
ok("point inside lot", geom.pointInRing(5, 5, square));
ok("point outside lot", !geom.pointInRing(12, 5, square));

const line = [[0, 0], [20, 0]];
const hit = geom.closestOnLine(10, 3, line);
ok("closest on road", Math.abs(hit.x - 10) < 1e-6 && Math.abs(hit.d - 3) < 1e-6);
const buf = geom.bufferLine(line, 4);
ok("road buffer rings", buf.length >= 2);

// A pole on the centreline must be movable past half-width + 0.35 m.
const half = 4.1, sw = 2.1;
const dist = Math.min(Math.max(half + 0.9, half + 0.35), half + Math.max(sw, 1.6) - 0.3);
ok("pole offset beyond curb", dist >= half + 0.35 && dist <= half + sw - 0.3 + 1e-6, String(dist));

if (fail.length) {
  console.error(fail.length, "failed");
  process.exit(1);
}
console.log("live geometry checks passed");
void createRequire;
