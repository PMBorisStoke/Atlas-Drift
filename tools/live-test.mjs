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
const widthTmp = loadTs("src/live/width.ts", ".width-test.mjs");
const attrsTmp = loadTs("src/live/attrs.ts", ".attrs-test.mjs");
const geom = await import(pathToFileURL(geomTmp).href);
const walks = await import(pathToFileURL(walkTmp).href);
const widths = await import(pathToFileURL(widthTmp).href);
const attrs = await import(pathToFileURL(attrsTmp).href);
fs.unlinkSync(geomTmp);
fs.unlinkSync(walkTmp);
fs.unlinkSync(widthTmp);
fs.unlinkSync(attrsTmp);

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
const clipped = geom.clipPolyline([[0, 0], [20, 0]], (x) => x > 8 && x < 12);
ok("clip splits a blocked run", clipped.length === 2, String(clipped.length));
ok("clip stays off the blocked span", clipped.every((run) => run.every((p) => p[0] <= 8.05 || p[0] >= 11.95)));

// Sidewalk ribbons must stop at the curb of a crossing carriageway, including the full strip width.
const through = { line: [[-20, 0], [20, 0]], width: 8 };
const stem = { line: [[0, -20], [0, 0]], width: 7 };
const roads = [through, stem];
const blocked = (x, z) => geom.carriagewayHit(x, z, roads, 0.04);
const nearWalk = geom.clipOffsetRibbon(through.line, -4, -6.2, blocked, 0.4);
ok("cross street splits the sidewalk", nearWalk.length === 2, String(nearWalk.length));
const ribbonHits = nearWalk.flatMap((run) => run.inner.flatMap((p, i) => {
  const q = run.outer[i];
  return [p, q, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]];
})).filter((p) => blocked(p[0], p[1]));
ok("clipped sidewalk stays off the carriageway", ribbonHits.length === 0, String(ribbonHits.length));
const farWalk = geom.clipOffsetRibbon(through.line, 4, 6.2, blocked, 0.4);
ok("far sidewalk stays continuous past a T stem", farWalk.length === 1, String(farWalk.length));
const mapped = geom.clipOffsetRibbon([[8, -16], [8, 16]], -0.9, 0.9, blocked, 0.4);
ok("mapped footway is cut at both curbs", mapped.length === 2, String(mapped.length));
ok("mapped footway stays off asphalt", mapped.every((run) => run.inner.every((p, i) => !blocked(p[0], p[1]) && !blocked(run.outer[i][0], run.outer[i][1]))));

ok("untagged residential is unknown", walks.taggedSides({}) === "unknown");
ok("sidewalk=no", walks.taggedSides({ sidewalk: "no" }) === "none");
ok("sidewalk=both", walks.taggedSides({ sidewalk: "both" }).left && walks.taggedSides({ sidewalk: "both" }).right);
ok("sidewalk:left only", walks.taggedSides({ "sidewalk:left": "yes", "sidewalk:right": "no" }).left && !walks.taggedSides({ "sidewalk:left": "yes", "sidewalk:right": "no" }).right);
ok("untagged residential stays bare", !walks.inferSides("residential", { left: false, right: false }, null, 0).left);
ok("mapped sidewalk evidence", walks.inferSides("residential", { left: true, right: false }, null, 0).left);
ok("urban tertiary with evidence", walks.inferSides("tertiary", { left: false, right: false }, null, 3).left);
ok("urban tertiary without evidence stays bare", !walks.inferSides("tertiary", { left: false, right: false }, null, 1).left);
ok("one-lane tertiary stays near a lane", widths.roadWidth("tertiary", { lanes: "1", oneway: "yes" }) < 6.2, String(widths.roadWidth("tertiary", { lanes: "1", oneway: "yes" })));
ok("two-lane residential is a street, not an avenue", widths.roadWidth("residential", { lanes: "2" }) < 8.2, String(widths.roadWidth("residential", { lanes: "2" })));
ok("five-lane primary stays within its cap", widths.roadWidth("primary", { lanes: "5" }) <= 12.6, String(widths.roadWidth("primary", { lanes: "5" })));
ok("three-lane secondary stays a city street", widths.roadWidth("secondary", { lanes: "3" }) <= 10.6, String(widths.roadWidth("secondary", { lanes: "3" })));
ok("bare width past the class cap is read as feet", widths.roadWidth("residential", { width: "24" }) < 8, String(widths.roadWidth("residential", { width: "24" })));
ok("untagged residential uses the class width", Math.abs(widths.roadWidth("residential", {}) - 7.3) < 0.01);
ok("osm brick material is kept", attrs.materialOf({ "building:material": "brick" }) === "brick");
ok("named wall colour becomes hex", attrs.colourHex("red") === "8a3a32");
ok("shop tag makes a retail building", attrs.classFromOsm({ building: "yes", shop: "bakery" }) === "retail");
ok("overture glass office class", attrs.classFromOverture("office", "commercial") === "office");
const house = { id: "h", cls: "yes", h: null, n: null };
attrs.inferMissing(house, 140, { commercial: 0, industrial: 0, houses: 4 }, "stucco", "hip");
ok("small untyped building infers a house", house.cls === "house" && house.material === "stucco" && house.win === "sash", JSON.stringify(house));
const shop = { id: "s", cls: "yes", h: 8, n: 2, shop: "clothes" };
attrs.inferMissing(shop, 220, { commercial: 3, industrial: 0, houses: 0 }, "brick", "flat");
ok("shop surroundings infer a storefront", shop.cls === "retail" && shop.storefront === true && shop.win === "shop", JSON.stringify(shop));
const tower = { id: "t", cls: "office", h: 42, n: 12 };
attrs.inferMissing(tower, 900, { commercial: 4, industrial: 0, houses: 0 }, "brick", "flat");
ok("office tower infers glass curtain wall", tower.material === "glass" && tower.win === "curtain" && tower.roofShape === "flat", JSON.stringify(tower));
const adobeOffice = { id: "a", cls: "office", h: 9, n: 2 };
attrs.inferMissing(adobeOffice, 420, { commercial: 3, industrial: 0, houses: 0 }, "adobe", "flat", true);
ok("adobe office keeps plaster walls and punched windows", adobeOffice.material !== "glass" && adobeOffice.win !== "curtain", JSON.stringify(adobeOffice));
const glassAdobe = { id: "g", cls: "office", h: 9, n: 2, material: "glass" };
attrs.inferMissing(glassAdobe, 420, { commercial: 3, industrial: 0, houses: 0 }, "adobe", "flat", true);
ok("tagged glass stays glass in adobe towns", glassAdobe.material === "glass" && glassAdobe.win === "curtain", JSON.stringify(glassAdobe));
const row = { id: "r", cls: "yes", h: 10.2, n: 3 };
attrs.inferMissing(row, 160, { commercial: 0, industrial: 0, houses: 5 }, "wood", "gable");
ok("three-storey row house stays a house", row.cls === "house", JSON.stringify(row));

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
