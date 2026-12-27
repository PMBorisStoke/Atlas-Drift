"""Street-name signs at named junctions, plus mapped stops, signals, hydrants and lamps."""
from __future__ import annotations

import json
from collections import defaultdict

import numpy as np
from shapely.geometry import Point
from shapely.strtree import STRtree

from osm import DRIVE


def bake(parsed, named, out_dir):
    roads = [r for r in parsed["roads"] if r["kind"] in DRIVE and r["geom"].length > 4]
    tree = STRtree([r["geom"] for r in roads]) if roads else None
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
                junctions.append({"x": round(p.x, 2), "z": round(p.y, 2), "names": list(names)[:2]})

    marks = parsed["marks"][:]
    lamps = parsed["lamps"][:]
    # If OSM has no lamps, put a simple lamp at named junctions so night streets read.
    if len(lamps) < 3:
        for j in junctions:
            lamps.append((j["x"] + 2.4, j["z"] + 2.4))

    furniture = {"junctions": junctions, "marks": marks, "lamps": lamps, "benches": parsed["benches"]}
    json.dump(furniture, open(f"{out_dir}/furniture.json", "w"))
    print("junctions", len(junctions), "marks", len(marks), "lamps", len(lamps))
    return furniture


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
