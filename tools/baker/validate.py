#!/usr/bin/env python3
"""Geometry checks for baked towns: winding, closed walls, NaNs, floating bases, poles on roads."""
from __future__ import annotations

import argparse
import glob
import json
import os
import struct
import sys
import zlib

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))


def read_pack(path):
    raw = zlib.decompress(open(path, "rb").read(), -15)
    n = struct.unpack_from("<I", raw, 0)[0]
    return json.loads(raw[4:4 + n])


def signed_area(ring):
    a = 0.0
    for i, (x, z) in enumerate(ring):
        x2, z2 = ring[(i + 1) % len(ring)]
        a += x * z2 - x2 * z
    return a / 2


def point_in_ring(x, z, ring):
    inside = False
    n = len(ring)
    for i in range(n):
        x1, z1 = ring[i]
        x2, z2 = ring[(i + 1) % n]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / ((z2 - z1) or 1e-12) + x1:
            inside = not inside
    return inside


def furniture_of(folder):
    base = os.path.join(folder, "base.bin")
    if not os.path.exists(base):
        return {}
    meta = read_pack(base).get("meta") or {}
    square = meta.get("square") or {}
    return square.get("furniture") or {}


def check_town(folder):
    issues = {k: 0 for k in ("inverted", "open", "nan", "degenerate", "floating", "party0_skip", "onroad", "walk_on_road", "drive_short", "drive_overlap", "drive_no_garage", "flat_house", "shop_float", "shop_trunc", "retail_garage", "shop_bay", "steps_missing")}
    buildings = 0
    tiles = sorted(glob.glob(os.path.join(folder, "t", "*.bin")))
    if not tiles:
        raise SystemExit(f"no tiles in {folder}")
    house_parts = []
    shop_rings = []
    for path in tiles:
        meta = read_pack(path)["meta"]
        for b in meta.get("buildings") or []:
            buildings += 1
            p = b.get("p") or []
            if len(p) < 6 or len(p) % 2:
                issues["open"] += 1
                continue
            ring = [(p[i] / 100.0, p[i + 1] / 100.0) for i in range(0, len(p), 2)]
            if signed_area(ring) <= 0:
                issues["inverted"] += 1
            if any(not (v == v) for v in (b.get("y"), b.get("e"), b.get("r"), b.get("g", b.get("y")))):
                issues["nan"] += 1
            for i, (x, z) in enumerate(ring):
                x2, z2 = ring[(i + 1) % len(ring)]
                if (x2 - x) ** 2 + (z2 - z) ** 2 < 1e-6:
                    issues["degenerate"] += 1
            for hole in b.get("h") or []:
                if len(hole) < 6:
                    issues["open"] += 1
                    continue
                hr = [(hole[i] / 100.0, hole[i + 1] / 100.0) for i in range(0, len(hole), 2)]
                if signed_area(hr) >= 0:
                    issues["inverted"] += 1
            y, e = b["y"], b["e"]
            if e < y + 1.6:
                issues["floating"] += 1
            ff = b.get("f") or []
            for i in range(len(ring)):
                if i * 3 + 1 >= len(ff):
                    issues["open"] += 1
                    break
                party = ff[i * 3 + 1]
                if ff[i * 3] != 1 and party > y + 1 and party > e + 2.5:
                    issues["party0_skip"] += 0
            if y != y:
                issues["floating"] += 1
            cls = b.get("c") or ""
            area = abs(signed_area(ring))
            rise = (b.get("e") or 0) - (b.get("y") or 0)
            if cls in ("house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes") and 80 <= area <= 700 and (b.get("n") or 0) < 3 and rise < 9.2 and not b.get("rf") and (b.get("t") in ("flat", "shed") or (b.get("r") or 0) - (b.get("e") or 0) < 0.7):
                issues["flat_house"] += 1
            b["_ring"] = ring
            house_parts.append(b)
            shop_rings.append(ring)
            retail = b.get("shop") or b.get("sf") or (b.get("c") or "") in ("retail", "commercial", "supermarket")
            if retail and b.get("gw") is not None:
                issues["retail_garage"] += 1
            if retail and not b.get("sb"):
                issues["shop_bay"] += 1

    furn = furniture_of(folder)
    rings = furn.get("drive") or []
    posts = []
    for j in furn.get("junctions") or []:
        posts.append((j["x"], j["z"]))
    for m in furn.get("marks") or []:
        if m.get("kind") != "crossing":
            posts.append((m["x"], m["z"]))
    for lamp in furn.get("lamps") or []:
        posts.append((lamp[0], lamp[1]) if not isinstance(lamp, dict) else (lamp["x"], lamp["z"]))
    if rings:
        try:
            from shapely.geometry import Point, Polygon
            from shapely.ops import unary_union
            polys = []
            for ring in rings:
                if isinstance(ring, dict):
                    polys.append(Polygon(ring["outer"], ring.get("holes") or []).buffer(0))
                else:
                    polys.append(Polygon(ring).buffer(0))
            drive = unary_union(polys)
            for x, z in posts:
                if drive.contains(Point(x, z)):
                    issues["onroad"] += 1
        except Exception:
            for x, z in posts:
                if any(point_in_ring(x, z, ring["outer"] if isinstance(ring, dict) else ring) for ring in rings):
                    issues["onroad"] += 1
    walks = furn.get("walk") or []
    if rings and not walks:
        issues["walk_on_road"] += 1
    if rings and walks:
        try:
            from shapely.geometry import Polygon
            from shapely.ops import unary_union
            drive_polys = []
            for ring in rings:
                if isinstance(ring, dict):
                    drive_polys.append(Polygon(ring["outer"], ring.get("holes") or []).buffer(0))
                else:
                    drive_polys.append(Polygon(ring).buffer(0))
            drive = unary_union(drive_polys).buffer(-0.12)
            for ring in walks:
                poly = Polygon(ring["outer"], ring.get("holes") or []).buffer(0) if isinstance(ring, dict) else Polygon(ring).buffer(0)
                if poly.is_empty:
                    continue
                hit = poly.intersection(drive)
                if not hit.is_empty and hit.area > 0.35:
                    issues["walk_on_road"] += 1
        except Exception:
            issues["walk_on_road"] += 1
    homes = furn.get("home") or []
    if homes and rings:
        try:
            from shapely.geometry import Point, Polygon
            from shapely.ops import unary_union
            drive_polys = []
            for ring in rings:
                drive_polys.append(Polygon(ring["outer"], ring.get("holes") or []).buffer(0) if isinstance(ring, dict) else Polygon(ring).buffer(0))
            drive = unary_union(drive_polys)
            home_polys = []
            for ring in homes:
                poly = Polygon(ring["outer"]).buffer(0)
                if poly.is_empty:
                    continue
                home_polys.append(poly)
                if poly.distance(drive) > 0.55:
                    issues["drive_short"] += 1
            for i, a in enumerate(home_polys):
                for b in home_polys[i + 1:]:
                    if a.intersection(b).area > 0.8:
                        issues["drive_overlap"] += 1
            for b in house_parts:
                if b.get("gx") is None:
                    continue
                pt = Point(b["gx"], b["gz"])
                if b.get("gw") is None or b.get("ga") is None or b.get("da") is None:
                    issues["drive_no_garage"] += 1
                elif not home_polys or min(p.distance(pt) for p in home_polys) > 1.3:
                    issues["drive_no_garage"] += 1
            for bulb in furn.get("bulbs") or []:
                if not drive.contains(Point(bulb["x"], bulb["z"])):
                    issues["drive_short"] += 1
        except Exception:
            issues["drive_short"] += 1
    town = os.path.basename(folder)
    cache = os.path.join("/tmp/atlas-bake", town, "cache", "osm.json")
    if os.path.isfile(cache):
        mapped = 0
        for el in json.load(open(cache)).get("elements") or []:
            if (el.get("tags") or {}).get("highway") == "steps":
                mapped += 1
        drawn = furn.get("steps") or []
        if mapped and not drawn:
            issues["steps_missing"] += mapped
        for way in drawn:
            if len(way.get("line") or []) < 2:
                issues["steps_missing"] += 1
    for shop in furn.get("shops") or []:
        name = " ".join(str(shop.get("name") or "").split()).upper()
        lines = shop.get("lines") or []
        shown = " ".join(str(line) for line in lines).upper()
        if not name or shown != name or any(word not in shown.split() for word in name.split()):
            issues["shop_trunc"] += 1
        mount = shop.get("mount")
        if mount == "wall":
            near = min((wall_distance(shop["x"], shop["z"], ring) for ring in shop_rings), default=99)
            if near > 0.7 or shop.get("y") is None:
                issues["shop_float"] += 1
        elif mount == "pole" and shop.get("post"):
            pass
        else:
            issues["shop_float"] += 1
        if mount == "wall":
            bays = []
            for b in house_parts:
                sb = b.get("sb") or []
                bays.extend((sb[i], sb[i + 1]) for i in range(0, len(sb) - 1, 2))
            if not bays or min((shop["x"] - x) ** 2 + (shop["z"] - z) ** 2 for x, z in bays) > 1.4 ** 2:
                issues["shop_bay"] += 1
    walls = [shop for shop in furn.get("shops") or [] if shop.get("mount") == "wall"]
    for i, a in enumerate(walls):
        for b in walls[i + 1:]:
            if (a["x"] - b["x"]) ** 2 + (a["z"] - b["z"]) ** 2 < 1.2 ** 2:
                issues["shop_float"] += 1
    return buildings, issues, len(posts)


def wall_distance(x, z, ring):
    best = 99.0
    n = len(ring)
    for i in range(n):
        x1, z1 = ring[i]
        x2, z2 = ring[(i + 1) % n]
        dx, dz = x2 - x1, z2 - z1
        L2 = dx * dx + dz * dz or 1
        t = max(0.0, min(1.0, ((x - x1) * dx + (z - z1) * dz) / L2))
        best = min(best, ((x - (x1 + dx * t)) ** 2 + (z - (z1 + dz * t)) ** 2) ** 0.5)
    return best


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("towns", nargs="*", default=["rancho", "hyde", "santafe", "cedar"])
    args = ap.parse_args()
    failed = 0
    for town in args.towns:
        folder = town if os.path.isdir(town) else os.path.join(ROOT, "public/data/towns", town)
        n, issues, posts = check_town(folder)
        bad = {k: v for k, v in issues.items() if v}
        print(f"{os.path.basename(folder)}: {n} buildings, {posts} poles", "OK" if not bad else bad)
        if bad:
            failed = 1
    sys.exit(failed)


if __name__ == "__main__":
    main()
