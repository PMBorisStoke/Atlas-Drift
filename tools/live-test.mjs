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
const suburbTmp = loadTs("src/live/suburb.ts", ".suburb-test.mjs");
const shopTmp = loadTs("src/world/shopsign.ts", ".shopsign-test.mjs");
const placeKindTmp = loadTs("src/live/placekind.ts", ".placekind-test.mjs");
const occupancyTmp = loadTs("src/live/occupancy.ts", ".occupancy-test.mjs");
const geom = await import(pathToFileURL(geomTmp).href);
const walks = await import(pathToFileURL(walkTmp).href);
const widths = await import(pathToFileURL(widthTmp).href);
const attrs = await import(pathToFileURL(attrsTmp).href);
fs.writeFileSync(suburbTmp, fs.readFileSync(suburbTmp, "utf8").replace('from "./geom"', `from ${JSON.stringify(pathToFileURL(geomTmp).href)}`));
const suburb = await import(pathToFileURL(suburbTmp).href);
fs.unlinkSync(geomTmp);
fs.unlinkSync(walkTmp);
fs.unlinkSync(widthTmp);
fs.unlinkSync(attrsTmp);
fs.unlinkSync(suburbTmp);
const shopsign = await import(pathToFileURL(shopTmp).href);
fs.unlinkSync(shopTmp);
const placekind = await import(pathToFileURL(placeKindTmp).href);
fs.unlinkSync(placeKindTmp);
const occupancy = await import(pathToFileURL(occupancyTmp).href);
fs.unlinkSync(occupancyTmp);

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
ok("parking lanes widen an untagged residential street", widths.roadWidth("residential", { "parking:lane:both": "parallel" }) > 10, String(widths.roadWidth("residential", { "parking:lane:both": "parallel" })));
ok("parking both sides detected", widths.parkingSides({ "parking:lane:both": "parallel" }).left && widths.parkingSides({ "parking:lane:both": "parallel" }).right);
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

const twoStory = { id: "two", cls: "house", h: 8.8, n: 2 };
attrs.inferMissing(twoStory, 240, { commercial: 0, industrial: 0, houses: 4 }, "stucco", "hip");
ok("untagged two-storey house is not given a flat roof", twoStory.roofShape !== "flat" && twoStory.roofShape !== "skillion", JSON.stringify(twoStory));
const taggedFlat = { id: "flat", cls: "house", h: 6.2, n: 1, roofShape: "flat" };
attrs.inferMissing(taggedFlat, 180, { commercial: 0, industrial: 0, houses: 3 }, "stucco", "hip");
ok("explicit flat roof tag is kept", taggedFlat.roofShape === "flat", JSON.stringify(taggedFlat));

const road = { kind: "residential", width: 7.3, line: [[0, 40], [0, 0]], service: "" };
const bulbs = suburb.bulbsFor([road], [{ x: 0, z: 0 }]);
ok("cul-de-sac bulb is round and wider than the street", bulbs.some((b) => b.r >= 11 && suburb.bulbRing(b, b.r, 36).length >= 36), JSON.stringify(bulbs));
const flare = suburb.culdesacShape(bulbs[0], [road]);
ok("cul-de-sac neck flares wider than the street before the bulb", !!flare && flare.curb.some((p) => Math.abs(p[0]) > road.width / 2 + 1.2) && flare.curb.every((p) => Math.hypot(p[0], p[1]) < bulbs[0].r + 6), JSON.stringify(flare?.curb?.slice(0, 3)));
ok("cul-de-sac curb stays out of the incoming throat", !!flare && flare.curb.every((p) => !suburb.inCuldesacThroat(p[0], p[1], bulbs[0], [road])), String(flare?.curb.filter((p) => suburb.inCuldesacThroat(p[0], p[1], bulbs[0], [road])).length));
ok("missing aerial keeps the suburban bulb radius", suburb.fitBulbFromPavement(bulbs[0], () => false).r === bulbs[0].r);
const imageryGeomTmp = loadTs("src/live/geom.ts", ".geom-imagery-test.mjs");
const imageryTmp = loadTs("src/live/imagery.ts", ".imagery-test.mjs");
const rasterTmp = loadTs("src/live/raster.ts", ".raster-test.mjs");
const osmImageryTmp = loadTs("src/live/osm.ts", ".osm-imagery-test.mjs");
fs.writeFileSync(osmImageryTmp, fs.readFileSync(osmImageryTmp, "utf8").replace('from "./geom"', `from ${JSON.stringify(pathToFileURL(imageryGeomTmp).href)}`));
fs.writeFileSync(imageryTmp, fs.readFileSync(imageryTmp, "utf8").replace('from "./raster"', `from ${JSON.stringify(pathToFileURL(rasterTmp).href)}`).replace('from "./osm"', `from ${JSON.stringify(pathToFileURL(osmImageryTmp).href)}`).replace('from "./geom"', `from ${JSON.stringify(pathToFileURL(imageryGeomTmp).href)}`));
const imagery = await import(pathToFileURL(imageryTmp).href);
ok("bright concrete counts as driveway pavement", imagery.drivewayPavementRgb([198, 186, 174]) && !imagery.pavementRgb([198, 186, 174]));
ok("lawn is not driveway pavement", imagery.lawnRgb([82, 96, 74]) && !imagery.drivewayPavementRgb([82, 96, 74]));
fs.unlinkSync(imageryGeomTmp);
fs.unlinkSync(imageryTmp);
fs.unlinkSync(rasterTmp);
fs.unlinkSync(osmImageryTmp);
const houses = [
  { id: "a", cls: "house", ring: [[-22, -14], [-12, -14], [-12, -24], [-22, -24]] },
  { id: "b", cls: "house", ring: [[12, -14], [22, -14], [22, -24], [12, -24]] },
];
const plans = suburb.planDrives(houses, [road], bulbs);
ok("each suburban driveway reaches the curb", plans.length === 2 && plans.every((p) => suburb.driveReachesCurb(p, [road], bulbs)), JSON.stringify(plans));
ok("cul-de-sac driveways meet the bulb curb", plans.every((p) => Math.abs(Math.hypot(p.curb[0], p.curb[1]) - 12.8) < 0.35), JSON.stringify(plans.map((p) => p.curb)));
ok("neighbouring cul-de-sac driveways do not overlap", plans.length === 2 && suburb.driveGap(plans[0], plans[1]) >= 0.35, plans.length === 2 ? String(suburb.driveGap(plans[0], plans[1])) : "missing");
ok("driveway meets a garage bay rather than the wall midpoint", plans.every((p) => Math.abs(p.garageAt - p.doorAt) > 1.4), JSON.stringify(plans.map((p) => [p.garageAt, p.doorAt])));
const tight = [
  { id: "c", cls: "house", ring: [[-20, 16], [-11, 16], [-11, 26], [-20, 26]] },
  { id: "d", cls: "house", ring: [[-9.5, 16.5], [-1, 17], [-1, 27], [-9.2, 26.5]] },
];
const tightPlans = suburb.planDrives(tight, [road], bulbs);
ok("tight cul-de-sac lots keep separate driveways", tightPlans.length === 2 && suburb.driveGap(tightPlans[0], tightPlans[1]) >= 0.2, JSON.stringify(tightPlans.map((p) => [p.id, p.half, p.curb])));
ok("untagged suburban roof helper stays pitched", suburb.houseRoofShape("house", 260, 8.6, 2, "", "hip") === "hip");
ok("explicit flat roof helper is preserved", suburb.houseRoofShape("house", 260, 8.6, 2, "flat", "hip") === "flat");
ok("garage opening is measured from the facade wall end", Math.abs(suburb.facadeAlong(10, 7.2) - 2.8) < 1e-6);
const trail = { kind: "bridleway", width: 1.8, line: [[-30, -10], [-8, -10]], service: "" };
const streetPlans = suburb.planDrives(houses, [trail, road], bulbs);
ok("driveways ignore a nearer bridleway and meet the street", streetPlans.length === 2 && streetPlans.every((p) => suburb.driveReachesCurb(p, [road], bulbs)), JSON.stringify(streetPlans.map((p) => p.curb)));

ok("untagged strip-mall height stays one storey", shopsign.retailFloors(null, 5.7) === 1 && shopsign.retailFloors(undefined, 6.4) === 1);
ok("measured two-storey retail keeps upper windows", shopsign.retailFloors(2, 5.7) === 2 && shopsign.retailFloors(null, 8.2) >= 2);
ok("one-storey fascia sits above the glass", shopsign.shopFasciaY(0, 5.7, null) > 3.0 && shopsign.shopFasciaY(0, 5.7, null) < 3.6);
ok("tall one-storey fascia stays just above the glass", shopsign.shopFasciaY(0, 6.8, null) < 3.6);
ok("two-storey fascia stays below the upper windows", shopsign.shopFasciaY(0, 8.4, 2) < 3.8);
ok("short shell fascia stays on the wall below the eave", shopsign.shopFasciaY(0, 2.9, 1) <= 2.9 - 0.28 && shopsign.shopSignBand(0, 2.9, 1).y1 <= 2.86);
ok("shop sign keeps every word of Big 5 Sporting Goods", shopsign.shopSignLines("Big 5 Sporting Goods").join(" ") === "BIG 5 SPORTING GOODS", JSON.stringify(shopsign.shopSignLines("Big 5 Sporting Goods")));
ok("shop sign keeps CVS Pharmacy", shopsign.shopSignLines("CVS Pharmacy").join(" ") === "CVS PHARMACY");
ok("long shop names wrap on a word boundary", shopsign.shopSignLines("Sunright Tea Studio Rancho Cucamonga").every((line) => !line.endsWith(" ") && line.length > 0) && shopsign.shopSignLines("Sunright Tea Studio Rancho Cucamonga").join(" ") === "SUNRIGHT TEA STUDIO RANCHO CUCAMONGA");
ok("overture bakery is a storefront shop", placekind.placeKind("bakery")?.storefront === true && placekind.placeKind("bakery")?.cls === "retail");
ok("overture pharmacy maps to a chemist storefront", placekind.placeKind("pharmacy")?.amenity === "pharmacy");
ok("low-confidence overture place is skipped", !placekind.highConfidencePlace({ name: "Corner Shop", confidence: 0.4 }));
ok("high-confidence named place is kept", placekind.highConfidencePlace({ name: "Corner Shop", confidence: 0.82 }));
ok("closed overture place is skipped", !placekind.highConfidencePlace({ name: "Old Shop", confidence: 0.9, status: "permanently_closed" }));
ok("FEMA single family is a house", occupancy.occupancyLook("Residential", "Single Family Dwelling").cls === "house");
ok("FEMA multi family is apartments", occupancy.occupancyLook("Residential", "Multi - Family Dwelling").cls === "apartments");
ok("FEMA retail is a storefront", occupancy.occupancyLook("Commercial", "Retail Trade").cls === "retail" && occupancy.occupancyLook("Commercial", "Retail Trade").storefront === true);
ok("FEMA school stays education", occupancy.occupancyLook("Education", "Pre-K - 12 Schools").cls === "school");

await checkGeneratedCuldesac();
await checkShopSigns();
await checkStairs();

if (fail.length) {
  console.error(fail.length, "failed");
  process.exit(1);
}
console.log("live geometry checks passed");
void createRequire;

async function checkGeneratedCuldesac() {
  const dist = path.join(root, "dist");
  if (!fs.existsSync(path.join(dist, "index.html"))) {
    ok("generated cul-de-sac tiles are available", false, "run the production build first");
    return;
  }
  const { chromium } = await import("playwright");
  const http = await import("node:http");
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".bin": "application/octet-stream", ".json": "application/json" };
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.join(dist, url === "/" ? "/index.html" : url);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  }).listen(0);
  await new Promise((resolve) => srv.once("listening", resolve));
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(`http://127.0.0.1:${srv.address().port}/?live=34.14569,-117.58694&hour=14&still=1`, { waitUntil: "domcontentloaded", timeout: 180000 });
    await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 360000 });
    const report = await page.evaluate(async () => {
      const atlas = window.atlas;
      for (const [tx, tz] of [[-256, -256], [256, -256], [-256, 256], [256, 256]]) await atlas.world.ready(tx, tz);
      for (let i = 0; i < 80 && !atlas.world?.furniture; i++) { atlas.world.update(atlas.walker.x, atlas.walker.z); await new Promise((r) => setTimeout(r, 40)); }
      const driveTint = (r, g, b) => {
        const R = Math.round(r * 255), G = Math.round(g * 255), B = Math.round(b * 255);
        // Drive concrete is a light slab with a slightly darker edge.
        const curb = Math.abs(R - 172) < 6 && Math.abs(G - 168) < 6 && Math.abs(B - 157) < 6;
        return !curb && ((R > 200 && G > 190 && B > 175 && R >= G && G + 2 >= B)
          || (Math.abs(R - 178) < 8 && Math.abs(G - 169) < 8 && Math.abs(B - 155) < 8)
          || (Math.abs(R - 210) < 12 && Math.abs(G - 203) < 12 && Math.abs(B - 192) < 14));
      };
      const roadTint = (r, g, b) => {
        const R = Math.round(r * 255), G = Math.round(g * 255), B = Math.round(b * 255);
        return Math.abs(R - G) < 8 && Math.abs(G - B) < 8 && R > 90 && R < 150;
      };
      const drives = [];
      const roads = [];
      const streetTris = [];
      const distToTri = (x, z, tri) => {
        const pts = tri.vx.map((vx, i) => [vx, tri.vz[i]]);
        const [a, b, c] = pts;
        const v0x = c[0] - a[0], v0z = c[1] - a[1], v1x = b[0] - a[0], v1z = b[1] - a[1], v2x = x - a[0], v2z = z - a[1];
        const dot00 = v0x * v0x + v0z * v0z, dot01 = v0x * v1x + v0z * v1z, dot02 = v0x * v2x + v0z * v2z;
        const dot11 = v1x * v1x + v1z * v1z, dot12 = v1x * v2x + v1z * v2z;
        const den = dot00 * dot11 - dot01 * dot01;
        if (Math.abs(den) > 1e-8) {
          const u = (dot11 * dot02 - dot01 * dot12) / den;
          const v = (dot00 * dot12 - dot01 * dot02) / den;
          if (u >= -0.02 && v >= -0.02 && u + v <= 1.02) return 0;
        }
        let best = 99;
        for (let i = 0; i < 3; i++) {
          const p = pts[i], q = pts[(i + 1) % 3];
          const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / L2));
          best = Math.min(best, Math.hypot(x - (p[0] + dx * t), z - (p[1] + dz * t)));
        }
        return best;
      };
      for (const mesh of atlas.world.streets.group.children) {
        const tint = mesh.geometry.getAttribute("tint");
        const pos = mesh.geometry.getAttribute("position");
        const idx = mesh.geometry.getIndex();
        if (!tint || !pos || !idx) continue;
        for (let k = 0; k < idx.count; k += 3) {
          const ids = [idx.getX(k), idx.getX(k + 1), idx.getX(k + 2)];
          const sample = {
            x: ids.reduce((n, i) => n + mesh.position.x + pos.getX(i) / 100, 0) / 3,
            z: ids.reduce((n, i) => n + mesh.position.z + pos.getZ(i) / 100, 0) / 3,
            y: ids.reduce((n, i) => n + pos.getY(i) / 100, 0) / 3,
            vx: ids.map((i) => mesh.position.x + pos.getX(i) / 100),
            vz: ids.map((i) => mesh.position.z + pos.getZ(i) / 100),
          };
          streetTris.push(sample);
          if (driveTint(tint.getX(ids[0]), tint.getY(ids[0]), tint.getZ(ids[0]))) drives.push(sample);
          else if (roadTint(tint.getX(ids[0]), tint.getY(ids[0]), tint.getZ(ids[0]))) roads.push(sample);
        }
      }
      const houses = atlas.world.buildings.solids.filter((s) => {
        const area = s.area, n = s.part.n ?? 0, rise = (s.part.e ?? 0) - (s.part.y ?? 0);
        const cls = s.part.c || "yes";
        return ["house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes"].includes(cls) && area >= 70 && area < 700 && n < 3 && rise < 12;
      });
      const planned = houses.filter((s) => s.part.gx != null);
      const issues = { drive_short: 0, drive_overlap: 0, drive_no_garage: 0, flat_house: 0, buried: 0 };
      for (const house of houses) {
        if (!house.part.rf && (house.part.t === "flat" || house.part.t === "shed" || house.part.r - house.part.e < 0.7)) issues.flat_house++;
      }
      const keyOf = (x, z) => `${Math.round(x * 20)},${Math.round(z * 20)}`;
      const parent = drives.map((_, i) => i);
      const find = (i) => parent[i] === i ? i : (parent[i] = find(parent[i]));
      const join = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
      const owners = new Map();
      drives.forEach((drive, i) => {
        for (let k = 0; k < drive.vx.length; k++) {
          const key = keyOf(drive.vx[k], drive.vz[k]);
          if (owners.has(key)) join(i, owners.get(key));
          else owners.set(key, i);
        }
      });
      const nearRoad = (x, z) => roads.some((r) => Math.hypot(r.x - x, r.z - z) < 24 && distToTri(x, z, r) < 0.95);
      const comps = new Map();
      drives.forEach((drive, i) => {
        const root = find(i);
        if (!comps.has(root)) comps.set(root, []);
        comps.get(root).push(drive);
      });
      const claimed = new Map();
      for (const house of planned) {
        const touching = [...comps.entries()].filter(([, tris]) => tris.some((d) => d.vx.some((x, i) => Math.hypot(x - house.part.gx, d.vz[i] - house.part.gz) < 2.3)));
        const atGarage = touching.length > 0;
        if (!atGarage || house.part.gw == null || house.part.ga == null || house.part.da == null) issues.drive_no_garage++;
        const tris = touching.flatMap(([, list]) => list);
        const reaches = tris.some((d) => d.vx.some((x, i) => nearRoad(x, d.vz[i])));
        if (!reaches) issues.drive_short++;
        const buried = tris.some((d) => d.y + 0.02 < atlas.world.terrain.heightAt(d.x, d.z));
        if (buried) issues.buried++;
        for (const [root] of touching) {
          if (claimed.has(root) && claimed.get(root) !== house.part.id) issues.drive_overlap++;
          else claimed.set(root, house.part.id);
        }
      }
      const holes = { sky: 0, samples: 0 };
      const coverAt = (x, z) => {
        const t = atlas.world.terrain;
        const i = Math.round((x - t.meta.x0) / t.meta.step), j = Math.round((z - t.meta.z0) / t.meta.step);
        return t.cover ? t.cover[j * t.cols + i] : 0;
      };
      void coverAt;
      const t = atlas.world.terrain;
      const i0 = Math.round((atlas.walker.x - 18 - t.meta.x0) / t.meta.step), i1 = Math.round((atlas.walker.x + 18 - t.meta.x0) / t.meta.step);
      const j0 = Math.round((atlas.walker.z - 18 - t.meta.z0) / t.meta.step), j1 = Math.round((atlas.walker.z + 18 - t.meta.z0) / t.meta.step);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        holes.samples++;
        const x = t.meta.x0 + i * t.meta.step, z = t.meta.z0 + j * t.meta.step;
        const street = atlas.world.streets.heightAt(x, z, 1e6);
        const paved = Number.isFinite(street) || streetTris.some((tri) => distToTri(x, z, tri) < 0.8);
        // cover=1 hides terrain. A hidden cell with no pavement opens a sky hole.
        if (coverAt(x, z) === 1 && !paved) holes.sky++;
        if (!Number.isFinite(atlas.world.terrain.heightAt(x, z))) holes.sky++;
      }
      const runaway = [];
      for (const mesh of atlas.world.streets.group.children) {
        const pos = mesh.geometry.getAttribute("position");
        if (!pos) continue;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i) / 100;
          if (!Number.isFinite(y) || Math.abs(y) > 80) runaway.push(y);
        }
        const idx = mesh.geometry.getIndex();
        if (!idx) continue;
        for (let k = 0; k < idx.count; k += 3) {
          const ys = [0, 1, 2].map((n) => pos.getY(idx.getX(k + n)) / 100);
          if (Math.max(...ys) - Math.min(...ys) > 6.5) runaway.push(Math.max(...ys) - Math.min(...ys));
        }
      }
      const clips = atlas.world.trees.list.filter((t) => atlas.world.buildings.solids.some((s) => {
        const ring = s.ring;
        return ring.some((p, i) => {
          const q = ring[(i + 1) % ring.length];
          const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1;
          const u = Math.max(0, Math.min(1, ((t.x - p[0]) * dx + (t.z - p[1]) * dz) / L2));
          return Math.hypot(t.x - (p[0] + dx * u), t.z - (p[1] + dz * u)) < (t.r || 2) + 0.15;
        });
      })).length;
      let throat = 0, throatGap = 0;
      const bulb = { x: atlas.walker.x, z: atlas.walker.z };
      // The cul-de-sac camera looks across the bulb. Sample the throat just in front of the walker.
      const ahead = { x: atlas.walker.x + Math.sin(atlas.walker.heading) * 16, z: atlas.walker.z - Math.cos(atlas.walker.heading) * 16 };
      for (const mesh of atlas.world.streets.group.children) {
        const tint = mesh.geometry.getAttribute("tint");
        const pos = mesh.geometry.getAttribute("position");
        const idx = mesh.geometry.getIndex();
        if (!tint || !pos || !idx) continue;
        for (let k = 0; k < idx.count; k += 3) {
          const ids = [idx.getX(k), idx.getX(k + 1), idx.getX(k + 2)];
          const R = Math.round(tint.getX(ids[0]) * 255), G = Math.round(tint.getY(ids[0]) * 255), B = Math.round(tint.getZ(ids[0]) * 255);
          const curb = Math.abs(R - 172) < 10 && Math.abs(G - 168) < 10 && Math.abs(B - 157) < 10;
          if (!curb) continue;
          const cx = ids.reduce((n, id) => n + mesh.position.x + pos.getX(id) / 100, 0) / 3;
          const cz = ids.reduce((n, id) => n + mesh.position.z + pos.getZ(id) / 100, 0) / 3;
          const ys = ids.map((id) => pos.getY(id) / 100);
          if (Math.max(...ys) - Math.min(...ys) < 0.04) continue;
          if (Math.hypot(cx - ahead.x, cz - ahead.z) < 5.5 && Math.hypot(cx - bulb.x, cz - bulb.z) < 22) throat++;
        }
      }
      for (let s = 0; s <= 8; s++) {
        const x = atlas.walker.x + (ahead.x - atlas.walker.x) * (s / 8);
        const z = atlas.walker.z + (ahead.z - atlas.walker.z) * (s / 8);
        const paved = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([dx, dz]) => Number.isFinite(atlas.world.streets.heightAt(x + dx, z + dz, 1e6)));
        if (!paved) throatGap++;
      }
      return { houses: houses.length, drives: drives.length, planned: planned.length, issues, holes, runaway: runaway.length, clips, throat, throatGap };
    });
    ok("generated cul-de-sac tile has suburban houses and driveways", report.houses >= 4 && report.drives > 20, JSON.stringify({ houses: report.houses, drives: report.drives, issues: report.issues }));
    ok("generated driveways reach the road edge", report.issues.drive_short === 0, JSON.stringify(report.issues));
    ok("generated driveways do not overlap", report.issues.drive_overlap === 0, JSON.stringify(report.issues));
    ok("generated driveways meet a garage door", report.issues.drive_no_garage === 0, JSON.stringify(report.issues));
    ok("generated untagged suburban houses keep pitched roofs", report.issues.flat_house === 0, JSON.stringify(report.issues));
    ok("generated driveways stay above the yard", report.issues.buried === 0, JSON.stringify(report.issues));
    ok("generated cul-de-sac terrain stays closed beside the curb", report.holes.sky === 0, JSON.stringify(report.holes));
    ok("generated cul-de-sac curb stays out of the road throat", report.throat === 0 && report.throatGap === 0, JSON.stringify({ throat: report.throat, gap: report.throatGap }));
    ok("generated street meshes have no runaway elevation", report.runaway === 0, String(report.runaway));
    ok("generated trees stay outside building footprints", report.clips === 0, String(report.clips));
  } finally {
    await browser.close();
    srv.close();
  }
}

async function checkShopSigns() {
  const dist = path.join(root, "dist");
  if (!fs.existsSync(path.join(dist, "index.html"))) {
    ok("shop sign tiles are available", false, "run the production build first");
    return;
  }
  const { chromium } = await import("playwright");
  const http = await import("node:http");
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".bin": "application/octet-stream", ".json": "application/json" };
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.join(dist, url === "/" ? "/index.html" : url);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  }).listen(0);
  await new Promise((resolve) => srv.once("listening", resolve));
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const port = srv.address().port;
    for (const [label, url] of [
      ["baked Rancho", `http://127.0.0.1:${port}/?town=rancho&x=-54&z=-166&hour=14&still=1`],
      ["live shopping center", `http://127.0.0.1:${port}/?live=34.10854,-117.57545&hour=14&still=1`],
    ]) {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 180000 });
      await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 360000 });
      const report = await page.evaluate(async () => {
        const atlas = window.atlas;
        for (const [tx, tz] of [[-400, -400], [400, -400], [-400, 400], [400, 400], [0, 0]]) await atlas.world.ready(tx, tz);
        for (let i = 0; i < 160 && !atlas.world?.furniture; i++) { atlas.world.update(atlas.walker.x, atlas.walker.z); await new Promise((r) => setTimeout(r, 40)); }
        const shops = atlas.world.furniture?.shops ?? [];
        const walls = atlas.world.buildings.solids.map((s) => s.ring);
        const wallDist = (x, z) => {
          let best = 99;
          for (const ring of walls) for (let i = 0; i < ring.length; i++) {
            const a = ring[i], b = ring[(i + 1) % ring.length];
            const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
            const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
            best = Math.min(best, Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t)));
          }
          return best;
        };
        const issues = { shop_float: 0, shop_trunc: 0, missing: 0, retail_garage: 0, shop_bay: 0, shop_overlap: 0, retail_storey: 0, retail_grass: 0, sky_tri: 0, yellow_door: 0, canopy: 0 };
        const pavedTris = [];
        for (const mesh of atlas.world.streets.group.children) {
          const tint = mesh.geometry.getAttribute("tint");
          const pos = mesh.geometry.getAttribute("position");
          const idx = mesh.geometry.getIndex();
          if (!tint || !pos || !idx) continue;
          for (let k = 0; k < idx.count; k += 3) {
            const ids = [idx.getX(k), idx.getX(k + 1), idx.getX(k + 2)];
            const R = Math.round(tint.getX(ids[0]) * 255), G = Math.round(tint.getY(ids[0]) * 255);
            const concrete = R > 140 && G > 140 && Math.abs(R - G) < 30;
            const asphalt = Math.abs(R - G) < 12 && R > 70 && R < 140;
            if (!concrete && !asphalt) continue;
            pavedTris.push([
              ids.reduce((n, id) => n + mesh.position.x + pos.getX(id) / 100, 0) / 3,
              ids.reduce((n, id) => n + mesh.position.z + pos.getZ(id) / 100, 0) / 3,
            ]);
          }
        }
        for (const solid of atlas.world.buildings.solids) {
          const retail = solid.part.shop || solid.part.sf || ["retail", "commercial", "supermarket"].includes(solid.part.c || "");
          if (retail && solid.part.gw != null) issues.retail_garage++;
          if (retail && !(solid.part.sb && solid.part.sb.length)) issues.shop_bay++;
          const floor = solid.part.g ?? solid.part.y;
          const rise = solid.part.e - floor;
          if (/big 5/i.test(solid.part.name || solid.part.brand || "") && (solid.part.n ?? 0) < 2 && rise >= 7) issues.retail_storey++;
          if (!Number.isFinite(solid.part.e) || !Number.isFinite(solid.part.r) || solid.part.e - (solid.part.y ?? 0) > 90 || solid.part.r - solid.part.e > 18) issues.sky_tri++;
          if (["retail", "commercial", "supermarket"].includes(solid.part.c || "")) {
            const ring = solid.ring;
            let paved = 0, samples = 0;
            for (let i = 0; i < ring.length; i += Math.max(1, Math.floor(ring.length / 6))) {
              const a = ring[i], b = ring[(i + 1) % ring.length];
              const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
              const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
              const sx = mx + (dz / L) * 1.7, sz = mz - (dx / L) * 1.7;
              samples++;
              if (pavedTris.some(([cx, cz]) => Math.hypot(cx - sx, cz - sz) < 2.6)) paved++;
            }
            const sb = solid.part.sb || [];
            for (let b = 0; b + 1 < sb.length; b += 2) {
              const ring = solid.ring;
              let nx = 0, nz = 1;
              for (let i = 0; i < ring.length; i++) {
                const p = ring[i], q = ring[(i + 1) % ring.length];
                const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1;
                const t = Math.max(0, Math.min(1, ((sb[b] - p[0]) * dx + (sb[b + 1] - p[1]) * dz) / L2));
                if (Math.hypot(sb[b] - (p[0] + dx * t), sb[b + 1] - (p[1] + dz * t)) < 0.8) {
                  const L = Math.hypot(dx, dz) || 1;
                  nx = dz / L; nz = -dx / L;
                }
              }
              const nearBay = pavedTris.some(([cx, cz]) => Math.hypot(cx - sb[b], cz - sb[b + 1]) < 12)
                || [1, -1].some((side) => pavedTris.some(([cx, cz]) => Math.hypot(cx - (sb[b] + nx * side * 2.1), cz - (sb[b + 1] + nz * side * 2.1)) < 3.2));
              if (!nearBay) issues.retail_grass++;
            }
            if (samples && paved < Math.max(1, Math.floor(samples / 2))) issues.retail_grass++;
          }
        }
        const names = shops.map((s) => s.name);
        for (const need of ["Big 5 Sporting Goods", "CVS Pharmacy"]) if (!names.some((n) => n.toLowerCase() === need.toLowerCase()) && !atlas.world.buildings.solids.some((s) => (s.part.name || s.part.brand || "").toLowerCase() === need.toLowerCase())) issues.missing++;
        for (const shop of shops) {
          const shown = (shop.lines?.length ? shop.lines : [shop.name]).join(" ").toUpperCase();
          const want = shop.name.trim().replace(/\s+/g, " ").toUpperCase();
          if (shown !== want) issues.shop_trunc++;
          if (shop.mount === "wall") {
            if (shop.y == null || wallDist(shop.x, shop.z) > 0.7) issues.shop_float++;
            const host = atlas.world.buildings.solids.find((s) => wallDist(shop.x, shop.z) < 99 && s.ring.some((p, i) => {
              const q = s.ring[(i + 1) % s.ring.length];
              const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1;
              const t = Math.max(0, Math.min(1, ((shop.x - p[0]) * dx + (shop.z - p[1]) * dz) / L2));
              return Math.hypot(shop.x - (p[0] + dx * t), shop.z - (p[1] + dz * t)) < 0.8;
            }));
            if (host && shop.y != null) {
              const floor = host.part.g ?? host.part.y;
              const rise = host.part.e - floor;
              const two = (host.part.n ?? 0) >= 2 || rise >= 7;
              const first = two ? Math.min(3.8, rise * 0.48) : rise;
              if (shop.y > host.part.e - 0.08) issues.shop_overlap++;
              if (two && shop.y > floor + first + 0.4) issues.shop_overlap++;
              if (!two && shop.y > floor + Math.min(3.5, Math.max(2.2, rise - 0.28)) + 0.2) issues.shop_overlap++;
            }
            const bays = atlas.world.buildings.solids.flatMap((s) => {
              const sb = s.part.sb || [];
              const out = [];
              for (let i = 0; i + 1 < sb.length; i += 2) out.push([sb[i], sb[i + 1]]);
              return out;
            });
            if (!bays.some(([x, z]) => Math.hypot(x - shop.x, z - shop.z) < 1.4)) issues.shop_bay++;
            if (shops.some((other) => other !== shop && other.mount === "wall" && Math.hypot(other.x - shop.x, other.z - shop.z) < 1.2)) issues.shop_float++;
          } else if (shop.mount === "pole" && shop.post) {
            const grounded = atlas.world.furniture.posts.some((p) => Math.hypot(p.x - shop.x, p.z - shop.z) < 0.2);
            if (!grounded) issues.shop_float++;
          } else issues.shop_float++;
        }
        const big5 = shops.find((s) => /big 5/i.test(s.name));
        for (const mesh of atlas.world.streets.group.children) {
          const pos = mesh.geometry.getAttribute("position");
          const idx = mesh.geometry.getIndex();
          if (!pos || !idx) continue;
          for (let k = 0; k < idx.count; k += 3) {
            const ys = [0, 1, 2].map((n) => pos.getY(idx.getX(k + n)) / 100);
            const yspan = Math.max(...ys) - Math.min(...ys);
            if (ys.some((y) => !Number.isFinite(y) || Math.abs(y) > 80) || yspan > 6.5) issues.sky_tri++;
            const xs = [0, 1, 2].map((n) => pos.getX(idx.getX(k + n)) / 100);
            const zs = [0, 1, 2].map((n) => pos.getZ(idx.getX(k + n)) / 100);
            const span = Math.max(Math.hypot(xs[0] - xs[1], zs[0] - zs[1]), Math.hypot(xs[1] - xs[2], zs[1] - zs[2]), Math.hypot(xs[2] - xs[0], zs[2] - zs[0]));
            if (span > 24 && yspan > 4) issues.sky_tri++;
          }
        }
        atlas.world.buildings.group.traverse((obj) => {
          const pos = obj.geometry?.getAttribute("position");
          const idx = obj.geometry?.getIndex();
          if (!pos || !idx) return;
          for (let k = 0; k < idx.count; k += 3) {
            const pts = [0, 1, 2].map((n) => {
              const id = idx.getX(k + n);
              return [obj.position.x + pos.getX(id), obj.position.y + pos.getY(id), obj.position.z + pos.getZ(id)];
            });
            const ys = pts.map((p) => p[1]);
            if (ys.some((y) => !Number.isFinite(y) || Math.abs(y) > 120)) issues.sky_tri++;
            const yspan = Math.max(...ys) - Math.min(...ys);
            const xz = Math.max(
              Math.hypot(pts[0][0] - pts[1][0], pts[0][2] - pts[1][2]),
              Math.hypot(pts[1][0] - pts[2][0], pts[1][2] - pts[2][2]),
              Math.hypot(pts[2][0] - pts[0][0], pts[2][2] - pts[0][2]),
            );
            // A sloped canopy wider than one shop bay reads as a beige beam across the sky.
            const outside = pts.some(([x, , z]) => atlas.world.buildings.solids.every((s) => {
              const ring = s.ring;
              let inside = false;
              for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const zi = ring[i][1], zj = ring[j][1];
                if ((zi > z) !== (zj > z) && x < (ring[j][0] - ring[i][0]) * (z - zi) / ((zj - zi) || 1e-9) + ring[i][0]) inside = !inside;
              }
              if (inside) return false;
              return ring.every((p, i) => {
                const q = ring[(i + 1) % ring.length];
                const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1;
                const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / L2));
                return Math.hypot(x - (p[0] + dx * t), z - (p[1] + dz * t)) > 0.7;
              });
            }));
            if (outside && yspan > 0.25 && yspan < 1.05 && xz > 8.2 && Math.min(...ys) > 2.2) issues.canopy++;
          }
        });
        const yellow = (r, g, b) => {
          const R = Math.round(r * 255), G = Math.round(g * 255), B = Math.round(b * 255);
          return R > 170 && G > 120 && G < 200 && B < 90;
        };
        const yellowTris = [];
        for (const mesh of atlas.world.streets.group.children) {
          const tint = mesh.geometry.getAttribute("tint");
          const pos = mesh.geometry.getAttribute("position");
          const idx = mesh.geometry.getIndex();
          if (!tint || !pos || !idx) continue;
          for (let k = 0; k < idx.count; k += 3) {
            const ids = [idx.getX(k), idx.getX(k + 1), idx.getX(k + 2)];
            if (!yellow(tint.getX(ids[0]), tint.getY(ids[0]), tint.getZ(ids[0]))) continue;
            yellowTris.push([
              ids.reduce((n, id) => n + mesh.position.x + pos.getX(id) / 100, 0) / 3,
              ids.reduce((n, id) => n + mesh.position.z + pos.getZ(id) / 100, 0) / 3,
            ]);
          }
        }
        for (const solid of atlas.world.buildings.solids) {
          const retail = solid.part.shop || solid.part.sf || ["retail", "commercial", "supermarket"].includes(solid.part.c || "");
          if (!retail) continue;
          const sb = solid.part.sb || [];
          for (let i = 0; i + 1 < sb.length; i += 2) {
            if (yellowTris.some(([cx, cz]) => Math.hypot(cx - sb[i], cz - sb[i + 1]) < 4.2)) issues.yellow_door++;
          }
        }
        return { shops: shops.length, issues, big5 };
      });
      ok(`${label} shop signs stay mounted and untruncated`, report.shops > 0 && report.issues.shop_float === 0 && report.issues.shop_trunc === 0 && report.issues.missing === 0, JSON.stringify(report));
      ok(`${label} retail buildings use storefront bays and no garage doors`, report.issues.retail_garage === 0 && report.issues.shop_bay === 0, JSON.stringify(report.issues));
      ok(`${label} shop signs sit on the fascia clear of upper windows`, report.issues.shop_overlap === 0, JSON.stringify(report.issues));
      ok(`${label} retail storefronts sit on pavement`, report.issues.retail_grass === 0, JSON.stringify(report.issues));
      ok(`${label} untagged Big 5 stays a one-storey storefront`, report.issues.retail_storey === 0, JSON.stringify(report.issues));
      ok(`${label} street meshes have no sky-shooting triangles`, report.issues.sky_tri === 0, JSON.stringify(report.issues));
      ok(`${label} shop awnings stay on one storefront bay`, report.issues.canopy === 0, JSON.stringify(report.issues));
      ok(`${label} yellow paint stays off retail door aprons`, report.issues.yellow_door === 0, JSON.stringify(report.issues));
    }
  } finally {
    await browser.close();
    srv.close();
  }
}

async function checkStairs() {
  const dist = path.join(root, "dist");
  if (!fs.existsSync(path.join(dist, "index.html"))) {
    ok("stair tiles are available", false, "run the production build first");
    return;
  }
  const { chromium } = await import("playwright");
  const http = await import("node:http");
  const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".bin": "application/octet-stream", ".json": "application/json" };
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.join(dist, url === "/" ? "/index.html" : url);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  }).listen(0);
  await new Promise((resolve) => srv.once("listening", resolve));
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(`http://127.0.0.1:${srv.address().port}/?town=hyde&x=27&z=102&hour=14&still=1`, { waitUntil: "domcontentloaded", timeout: 180000 });
    await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 180000 });
    const report = await page.evaluate(async () => {
      const atlas = window.atlas;
      for (let i = 0; i < 160 && !atlas.world?.stairs; i++) { atlas.world.update(atlas.walker.x, atlas.walker.z); await new Promise((r) => setTimeout(r, 40)); }
      return { flights: atlas.world.stairs?.flights ?? 0, meshes: atlas.world.stairs?.group.children.length ?? 0 };
    });
    ok("Hyde Street mapped steps render as stair flights", report.flights > 0 && report.meshes > 0, JSON.stringify(report));
  } finally {
    await browser.close();
    srv.close();
  }
}
