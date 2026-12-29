"""Street-name signs at named junctions, plus mapped stops, signals, hydrants and lamps.

Every pole is stood on the sidewalk or verge, never on the carriageway.
"""
from __future__ import annotations

import json
from collections import defaultdict

import numpy as np
from shapely.geometry import Point
from shapely.ops import unary_union
from shapely.strtree import STRtree

from osm import DRIVE


def bake(parsed, named, out_dir, town=None, walk=None):
    roads = [r for r in parsed["roads"] if r["kind"] in DRIVE and r["geom"].length > 4]
    tree = STRtree([r["geom"] for r in roads]) if roads else None
    drive = town
    if drive is None or getattr(drive, "is_empty", True):
        bufs = [r["geom"].buffer(r["width"] / 2, cap_style=2, join_style=1) for r in roads]
        drive = unary_union(bufs) if bufs else None
    if walk is not None and not getattr(walk, "is_empty", True) and drive is not None and not getattr(drive, "is_empty", True):
        walk = walk.difference(drive.buffer(0.03))

    junctions = []
    if tree is not None:
        seen = set()
        for i, r in enumerate(roads):
            for end in (r["geom"].coords[0], r["geom"].coords[-1]):
                p = Point(end)
                hits = [roads[j] for j in tree.query(p.buffer(1.2)) if roads[j]["geom"].distance(p) < 1.2]
                names = tuple(sorted({h["name"] for h in hits if h["name"]}))
                if len(hits) < 2 or len(names) < 1:
                    continue
                key = (round(p.x, 1), round(p.y, 1))
                if key in seen:
                    continue
                seen.add(key)
                blades = []
                for h in hits:
                    if h["name"] and h["name"] not in {b["name"] for b in blades}:
                        blades.append({"name": h["name"], "dir": road_dir(h["geom"], p)})
                    if len(blades) >= 2:
                        break
                placed = place_off_road(p.x, p.y, roads, tree, drive)
                if placed is None:
                    continue
                junctions.append({
                    "x": round(placed[0], 2), "z": round(placed[1], 2),
                    "names": list(names)[:2], "blades": blades,
                    "heading": placed[2],
                })

    marks = []
    for m in parsed["marks"]:
        if m["kind"] == "crossing":
            marks.append(m)
            continue
        placed = place_off_road(m["x"], m["z"], roads, tree, drive, face_traffic=m["kind"] in ("stop", "signal"))
        if placed is None:
            continue
        text = m.get("text")
        if m.get("kind") == "speed" and text:
            text = "".join(ch for ch in str(text) if ch.isdigit() or ch == ".") or text
        marks.append({**m, "x": round(placed[0], 2), "z": round(placed[1], 2), "heading": placed[2], **({"text": text} if text else {})})

    for r in roads:
        if r.get("maxspeed"):
            mid = r["geom"].interpolate(0.5, normalized=True)
            placed = place_off_road(mid.x, mid.y, roads, tree, drive, face_traffic=True)
            if placed and not any(m.get("kind") == "speed" and (m["x"] - placed[0]) ** 2 + (m["z"] - placed[1]) ** 2 < 28 ** 2 for m in marks):
                marks.append({"kind": "speed", "x": round(placed[0], 2), "z": round(placed[1], 2), "heading": placed[2], "text": "".join(ch for ch in str(r["maxspeed"]) if ch.isdigit() or ch == ".") or str(r["maxspeed"])})
        if r.get("ref") and r["kind"] in ("motorway", "trunk", "primary"):
            mid = r["geom"].interpolate(0.2, normalized=True)
            placed = place_off_road(mid.x, mid.y, roads, tree, drive, face_traffic=True)
            if placed:
                marks.append({"kind": "route", "x": round(placed[0], 2), "z": round(placed[1], 2), "heading": placed[2], "text": r["ref"]})

    landmarks = [{**lm, "x": round(lm["x"], 2), "z": round(lm["z"], 2)} for lm in parsed.get("landmarks") or []]
    shops = []
    named_buildings = [(b.get("name") or b.get("brand"), b["g"].centroid) for b in parsed.get("buildings") or [] if (b.get("name") or b.get("brand")) and b.get("g") is not None]
    for s in parsed.get("shops") or []:
        if any(name == s["name"] and (c.x - s["x"]) ** 2 + (c.y - s["z"]) ** 2 < 18 ** 2 for name, c in named_buildings):
            continue
        placed = place_off_road(s["x"], s["z"], roads, tree, drive)
        if placed:
            shops.append({"x": round(placed[0], 2), "z": round(placed[1], 2), "name": s["name"], "heading": placed[2]})

    lamps = []
    for x, z in parsed["lamps"]:
        placed = place_off_road(x, z, roads, tree, drive)
        if placed is None:
            continue
        if any((placed[0] - j["x"]) ** 2 + (placed[1] - j["z"]) ** 2 < 2.2 ** 2 for j in junctions):
            continue
        lamps.append((round(placed[0], 2), round(placed[1], 2)))
    if len(lamps) < 3:
        for j in junctions:
            placed = place_off_road(j["x"] + 3.2, j["z"] + 1.4, roads, tree, drive)
            if placed and all((placed[0] - q["x"]) ** 2 + (placed[1] - q["z"]) ** 2 > 2.2 ** 2 for q in junctions):
                lamps.append((round(placed[0], 2), round(placed[1], 2)))

    benches = []
    for x, z in parsed["benches"]:
        placed = place_off_road(x, z, roads, tree, drive)
        if placed is None:
            continue
        benches.append((round(placed[0], 2), round(placed[1], 2)))

    drive_rings = []
    if drive is not None and not drive.is_empty:
        for g in getattr(drive, "geoms", [drive]):
            if g.geom_type == "Polygon" and g.area > 4:
                drive_rings.append({
                    "outer": np.round(np.array(g.exterior.coords), 2).tolist(),
                    "holes": [np.round(np.array(h.coords), 2).tolist() for h in g.interiors],
                })

    walk_rings = []
    if walk is not None and not getattr(walk, "is_empty", True):
        for g in getattr(walk, "geoms", [walk]):
            if g.geom_type == "Polygon" and g.area > 1:
                walk_rings.append({
                    "outer": np.round(np.array(g.exterior.coords), 2).tolist(),
                    "holes": [np.round(np.array(h.coords), 2).tolist() for h in g.interiors],
                })

    thermal = []
    for s in parsed.get("springs") or []:
        thermal.append({
            "kind": s["kind"], "x": round(s["x"], 2), "z": round(s["z"], 2),
            "h": 8 if s["kind"] == "geyser" else 1.2, "name": s.get("name"),
            **({"r": round(s["r"], 2)} if s.get("r") else {}),
        })
    for f in parsed.get("falls") or []:
        thermal.append({"kind": "waterfall", "x": round(f["x"], 2), "z": round(f["z"], 2), "h": f.get("h") or 8, "name": f.get("name")})

    furniture = {
        "junctions": junctions, "marks": marks, "lamps": lamps, "benches": benches,
        "landmarks": landmarks, "shops": shops, "thermal": thermal,
        "drive": drive_rings, "walk": walk_rings,
        "home": [{"outer": np.round(np.array(g.exterior.coords), 2).tolist()} for raw in (parsed.get("home_drives") or []) for g in getattr(raw, "geoms", [raw]) if getattr(g, "geom_type", "") == "Polygon"],
        "bulbs": [{"x": round(b[0], 2), "z": round(b[1], 2), "r": round(b[2], 2)} for b in (parsed.get("bulbs") or [])],
    }
    json.dump(furniture, open(f"{out_dir}/furniture.json", "w"))
    print("junctions", len(junctions), "marks", len(marks), "lamps", len(lamps))
    return furniture


def road_dir(geom, p):
    s = geom.project(p)
    a = geom.interpolate(max(0, s - 1.2))
    b = geom.interpolate(min(geom.length, s + 1.2))
    dx, dz = b.x - a.x, b.y - a.y
    L = float(np.hypot(dx, dz) or 1)
    return [round(dx / L, 4), round(dz / L, 4)]


def place_off_road(x, z, roads, tree, drive, face_traffic=False):
    """Stand a pole beyond the curb, then keep pushing until it leaves every carriageway."""
    if not roads or tree is None:
        return (x, z, 0)
    p = Point(x, z)
    hits = tree.query(p.buffer(18))
    if len(hits) == 0:
        if drive is not None and drive.contains(p):
            return None
        return (x, z, 0)
    near = min((roads[int(i)] for i in hits), key=lambda r: r["geom"].distance(p))
    g = near["geom"]
    s = g.project(p)
    foot = g.interpolate(s)
    a = g.interpolate(max(0, s - 1.2))
    b = g.interpolate(min(g.length, s + 1.2))
    dx, dz = b.x - a.x, b.y - a.y
    L = float(np.hypot(dx, dz) or 1)
    tx, tz = dx / L, dz / L
    nx, nz = -tz, tx  # left of travel
    half = near["width"] / 2
    sw = float(near.get("sidewalk") or 1.8)
    lo, hi = half + 0.35, half + max(sw, 1.6) - 0.3
    dist = min(max(half + 0.9, lo), max(lo, hi))
    # Keep the mapped side when the node already sits off the centreline; otherwise use the right-hand verge.
    side_dot = (x - foot.x) * nx + (z - foot.y) * nz
    side = 1 if side_dot > 0.35 else -1 if side_dot < -0.35 else -1
    heading = heading_of(-tx, -tz) if face_traffic else heading_of(tx, tz)
    for extra in (0, 0.4, 0.8, 1.3, 1.9, 2.6, 3.4):
        px, pz = foot.x + nx * side * (dist + extra), foot.y + nz * side * (dist + extra)
        if clear_of_roads(px, pz, drive, roads):
            return (px, pz, heading)
        px, pz = foot.x - nx * side * (dist + extra), foot.y - nz * side * (dist + extra)
        if clear_of_roads(px, pz, drive, roads):
            return (px, pz, heading)
    return None


def clear_of_roads(x, z, drive, roads):
    p = Point(x, z)
    if drive is not None and not drive.is_empty and drive.buffer(0.12).contains(p):
        return False
    for r in roads:
        if r["geom"].distance(p) < r["width"] / 2 + 0.18:
            return False
    return True


def heading_of(dx, dz):
    return round(float(np.degrees(np.arctan2(dx, -dz))) % 360)


def addresses(parsed, buildings, out_path):
    """OSM addresses, stood on the street facing the building."""
    roads = defaultdict(list)
    every = []
    for r in parsed["roads"]:
        if r["kind"] not in DRIVE:
            continue
        every.append(r["geom"])
        if r["name"]:
            roads[r["name"]].append(r["geom"])
    rows = {}
    for street, num, x, z in parsed["addresses"]:
        try:
            n = int("".join(ch for ch in str(num) if ch.isdigit()) or "0")
        except ValueError:
            continue
        if n == 0:
            continue
        lines = roads.get(street) or every
        if not lines:
            continue
        at = Point(x, z)
        near = min(lines, key=lambda l: l.distance(at))
        s = near.interpolate(near.project(at))
        d = np.hypot(at.x - s.x, at.y - s.y) or 1
        k = 4.2
        px, pz = s.x - (at.x - s.x) / d * k, s.y - (at.y - s.y) / d * k
        heading = round(np.degrees(np.arctan2(at.x - px, -(at.y - pz)))) % 360
        rows.setdefault((street, n), (round(px), round(pz), heading))
    out = defaultdict(list)
    for (st, n), v in sorted(rows.items()):
        out[st] += [n, *v]
    json.dump(out, open(out_path, "w"), separators=(",", ":"))
    print(len(rows), "addresses on", len(out), "streets")
    return out
