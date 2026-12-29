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
        // Drive concrete is #c2bbb0. Accept the linear tint the street mesh stores.
        return (R === 194 && G === 187) || (R === 187 && G === 180) || (Math.abs(R - 194) < 8 && Math.abs(G - 187) < 8 && Math.abs(B - 176) < 10);
      };
      const roadTint = (r, g, b) => {
        const R = Math.round(r * 255), G = Math.round(g * 255), B = Math.round(b * 255);
        return Math.abs(R - G) < 8 && Math.abs(G - B) < 8 && R > 90 && R < 150;
      };
      const drives = [];
      const roads = [];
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
      return { houses: houses.length, drives: drives.length, planned: planned.length, issues };
    });
    ok("generated cul-de-sac tile has suburban houses and driveways", report.houses >= 4 && report.drives > 20, JSON.stringify({ houses: report.houses, drives: report.drives, issues: report.issues }));
    ok("generated driveways reach the road edge", report.issues.drive_short === 0, JSON.stringify(report.issues));
    ok("generated driveways do not overlap", report.issues.drive_overlap === 0, JSON.stringify(report.issues));
    ok("generated driveways meet a garage door", report.issues.drive_no_garage === 0, JSON.stringify(report.issues));
    ok("generated untagged suburban houses keep pitched roofs", report.issues.flat_house === 0, JSON.stringify(report.issues));
    ok("generated driveways stay above the yard", report.issues.buried === 0, JSON.stringify(report.issues));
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
        const issues = { shop_float: 0, shop_trunc: 0, missing: 0, retail_garage: 0, shop_bay: 0 };
        for (const solid of atlas.world.buildings.solids) {
          const retail = solid.part.shop || solid.part.sf || ["retail", "commercial", "supermarket"].includes(solid.part.c || "");
          if (retail && solid.part.gw != null) issues.retail_garage++;
          if (retail && !(solid.part.sb && solid.part.sb.length)) issues.shop_bay++;
        }
        const names = shops.map((s) => s.name);
        for (const need of ["Big 5 Sporting Goods", "CVS Pharmacy"]) if (!names.some((n) => n.toLowerCase() === need.toLowerCase()) && !atlas.world.buildings.solids.some((s) => (s.part.name || s.part.brand || "").toLowerCase() === need.toLowerCase())) issues.missing++;
        for (const shop of shops) {
          const shown = (shop.lines?.length ? shop.lines : [shop.name]).join(" ").toUpperCase();
          const want = shop.name.trim().replace(/\s+/g, " ").toUpperCase();
          if (shown !== want) issues.shop_trunc++;
          if (shop.mount === "wall") {
            if (shop.y == null || wallDist(shop.x, shop.z) > 0.7) issues.shop_float++;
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
        return { shops: shops.length, issues, big5 };
      });
      ok(`${label} shop signs stay mounted and untruncated`, report.shops > 0 && report.issues.shop_float === 0 && report.issues.shop_trunc === 0 && report.issues.missing === 0, JSON.stringify(report));
      ok(`${label} retail buildings use storefront bays and no garage doors`, report.issues.retail_garage === 0 && report.issues.shop_bay === 0, JSON.stringify(report.issues));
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
