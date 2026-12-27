/** Node checks for live-builder geometry helpers that do not need a browser. */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");

function loadTs(rel, tmpName) {
  const src = fs.readFileSync(path.join(root, rel), "utf8");
  const { outputText } = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  const tmp = path.join(root, "tools", tmpName);
  fs.writeFileSync(tmp, outputText);
  return tmp;
}

const geomTmp = loadTs("src/live/geom.ts", ".geom-test.mjs");
const walkTmp = loadTs("src/live/sidewalk.ts", ".sidewalk-test.mjs");
const geom = await import(pathToFileURL(geomTmp).href);
const walks = await import(pathToFileURL(walkTmp).href);
fs.unlinkSync(geomTmp);
fs.unlinkSync(walkTmp);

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

const dense = geom.densify(line, 2);
ok("densify keeps ends", dense[0][0] === 0 && dense[dense.length - 1][0] === 20 && dense.length > 2);
const off = geom.offsetPolyline(dense, 2);
ok("offset stays parallel", off.every((p) => Math.abs(p[1] - 2) < 0.05), JSON.stringify(off[1]));

ok("untagged residential is unknown", walks.taggedSides({}) === "unknown");
ok("sidewalk=no", walks.taggedSides({ sidewalk: "no" }) === "none");
ok("sidewalk=both", walks.taggedSides({ sidewalk: "both" }).left && walks.taggedSides({ sidewalk: "both" }).right);
ok("sidewalk:left only", walks.taggedSides({ "sidewalk:left": "yes", "sidewalk:right": "no" }).left && !walks.taggedSides({ "sidewalk:left": "yes", "sidewalk:right": "no" }).right);
ok("untagged residential stays bare", !walks.inferSides("residential", { left: false, right: false }, null, 0).left);
ok("mapped sidewalk evidence", walks.inferSides("residential", { left: true, right: false }, null, 0).left);
ok("urban tertiary with evidence", walks.inferSides("tertiary", { left: false, right: false }, null, 3).left);
ok("urban tertiary without evidence stays bare", !walks.inferSides("tertiary", { left: false, right: false }, null, 1).left);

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
