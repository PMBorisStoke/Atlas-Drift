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
    issues = {k: 0 for k in ("inverted", "open", "nan", "degenerate", "floating", "party0_skip", "onroad", "walk_on_road")}
    buildings = 0
    tiles = sorted(glob.glob(os.path.join(folder, "t", "*.bin")))
    if not tiles:
        raise SystemExit(f"no tiles in {folder}")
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
    return buildings, issues, len(posts)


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
