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


def _bulb_record(bulb, parsed):
    x, z, r = float(bulb[0]), float(bulb[1]), float(bulb[2])
    dx, dz = 0.0, -1.0
    best = 1e9
    for road in parsed.get("roads") or []:
        if road.get("kind") not in DRIVE or road.get("service") == "driveway":
            continue
        geom = road["geom"]
        d = geom.distance(Point(x, z))
        if d >= best:
            continue
        coords = list(geom.coords)
        if len(coords) < 2:
            continue
        # Point into the bulb from the street that approaches it, even if the way continues past the node.
        station = geom.project(Point(x, z))
        before = geom.interpolate(max(0.0, station - 8.0))
        after = geom.interpolate(min(geom.length, station + 8.0))
        outer = before if Point(x, z).distance(before) >= Point(x, z).distance(after) else after
        vx, vz = x - outer.x, z - outer.y
        span = (vx * vx + vz * vz) ** 0.5 or 1
        dx, dz = vx / span, vz / span
        best = d
    return {"x": round(x, 2), "z": round(z, 2), "r": round(r, 2), "dx": round(dx, 4), "dz": round(dz, 4)}


def bake(parsed, named, out_dir, town=None, walk=None, buildings=None):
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
                if placed is None or not clear_of_buildings(placed[0], placed[1], buildings):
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
        if placed is None or not clear_of_buildings(placed[0], placed[1], buildings):
            continue
        text = m.get("text")
        if m.get("kind") == "speed" and text:
            text = "".join(ch for ch in str(text) if ch.isdigit() or ch == ".") or text
        marks.append({**m, "x": round(placed[0], 2), "z": round(placed[1], 2), "heading": placed[2], **({"text": text} if text else {})})

    for r in roads:
        if r.get("maxspeed"):
            mid = r["geom"].interpolate(0.5, normalized=True)
            placed = place_off_road(mid.x, mid.y, roads, tree, drive, face_traffic=True)
            if placed and clear_of_buildings(placed[0], placed[1], buildings) and not any(m.get("kind") == "speed" and (m["x"] - placed[0]) ** 2 + (m["z"] - placed[1]) ** 2 < 28 ** 2 for m in marks):
                marks.append({"kind": "speed", "x": round(placed[0], 2), "z": round(placed[1], 2), "heading": placed[2], "text": "".join(ch for ch in str(r["maxspeed"]) if ch.isdigit() or ch == ".") or str(r["maxspeed"])})
        if r.get("ref") and r["kind"] in ("motorway", "trunk", "primary"):
            mid = r["geom"].interpolate(0.2, normalized=True)
            placed = place_off_road(mid.x, mid.y, roads, tree, drive, face_traffic=True)
            if placed:
                marks.append({"kind": "route", "x": round(placed[0], 2), "z": round(placed[1], 2), "heading": placed[2], "text": r["ref"]})

    landmarks = [{**lm, "x": round(lm["x"], 2), "z": round(lm["z"], 2)} for lm in parsed.get("landmarks") or []]
    shops = mount_shops(parsed.get("shops") or [], buildings or [], roads, tree, drive)
    if buildings:
        for entrance in parsed.get("entrances") or []:
            best, best_d = None, 8
            for b in buildings:
                ring = b.get("p") or []
                pts = [(ring[i] / 100.0, ring[i + 1] / 100.0) for i in range(0, len(ring), 2)]
                if len(pts) < 2:
                    continue
                d = min(seg_dist(entrance["x"], entrance["z"], pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts)))
                if d < best_d:
                    best, best_d = b, d
            if best is not None:
                best["es"] = [*(best.get("es") or []), round(entrance["x"], 2), round(entrance["z"], 2), int(entrance["count"])]
        open(f"{out_dir}/buildings.json", "w").write("[\n" + ",\n".join(json.dumps(o, separators=(",", ":")) for o in buildings) + "\n]")

    lamps = []
    for x, z in parsed["lamps"]:
        placed = place_off_road(x, z, roads, tree, drive)
        if placed is None or not clear_of_buildings(placed[0], placed[1], buildings):
            continue
        if any((placed[0] - j["x"]) ** 2 + (placed[1] - j["z"]) ** 2 < 2.2 ** 2 for j in junctions):
            continue
        lamps.append((round(placed[0], 2), round(placed[1], 2)))
    if len(lamps) < 3:
        for j in junctions:
            placed = place_off_road(j["x"] + 3.2, j["z"] + 1.4, roads, tree, drive)
            if placed and clear_of_buildings(placed[0], placed[1], buildings) and all((placed[0] - q["x"]) ** 2 + (placed[1] - q["z"]) ** 2 > 2.2 ** 2 for q in junctions):
                lamps.append((round(placed[0], 2), round(placed[1], 2)))

    benches = []
    for x, z in parsed["benches"]:
        placed = place_off_road(x, z, roads, tree, drive)
        if placed is None or not clear_of_buildings(placed[0], placed[1], buildings):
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
        "steps": step_ways(parsed),
        "drive": drive_rings, "walk": walk_rings,
        "home": [{"outer": np.round(np.array(g.exterior.coords), 2).tolist()} for raw in (parsed.get("home_drives") or []) for g in getattr(raw, "geoms", [raw]) if getattr(g, "geom_type", "") == "Polygon"],
        "bulbs": [_bulb_record(b, parsed) for b in (parsed.get("bulbs") or [])],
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


def step_ways(parsed):
    ways = []
    for r in parsed.get("roads") or []:
        if r.get("kind") != "steps" or r.get("geom") is None:
            continue
        line = [[round(x, 2), round(z, 2)] for x, z in r["geom"].coords]
        if len(line) < 2:
            continue
        ways.append({"line": line, "width": round(float(r.get("width") or 1.8), 2), "count": r.get("step_count"), "handrail": bool(r.get("handrail"))})
    return ways


def shop_fascia_y(part):
    floor = float(part.get("g") or part.get("y") or 0)
    eave = float(part.get("e") or (floor + 4))
    height = max(2.4, eave - floor)
    levels = part.get("n") or 0
    floors = max(2, round(levels)) if levels >= 2 else (max(2, round(height / 3.4)) if height >= 7 else 1)
    half = 0.34 if floors > 1 else 0.3
    raw = floor + min(3.42, max(3.05, height - 0.55)) if floors <= 1 else floor + min(3.8, height * 0.48) - 0.16
    return min(raw, eave - half - 0.06)


def shop_sign_lines(name):
    text = " ".join(str(name or "").split()).upper()
    if not text:
        return []
    words = text.split(" ")
    if len(text) <= 18 or len(words) == 1:
        return [text]
    best, best_score = [text], len(text)
    for i in range(1, len(words)):
        a, b = " ".join(words[:i]), " ".join(words[i:])
        score = max(len(a), len(b)) + abs(len(a) - len(b)) * 0.2
        if score < best_score:
            best, best_score = [a, b], score
    return best


def mount_shops(shops, buildings, roads, tree, drive):
    hosts = []
    for b in buildings or []:
        ring = b.get("p") or []
        if len(ring) < 6:
            continue
        pts = [(ring[i] / 100.0, ring[i + 1] / 100.0) for i in range(0, len(ring), 2)]
        hosts.append((b, pts))
    placed = []
    groups = {}
    for shop in shops:
        host = host_building(shop["x"], shop["z"], hosts)
        label = ((host[0].get("brand") or host[0].get("name") or "") if host else "").strip()
        if host and label and label.lower() == str(shop["name"]).strip().lower():
            continue
        lines = shop_sign_lines(shop["name"])
        if not host:
            spot = place_off_road(shop["x"], shop["z"], roads, tree, drive) or (shop["x"], shop["z"], 0)
            placed.append({"x": round(spot[0], 2), "z": round(spot[1], 2), "name": shop["name"], "heading": spot[2], "mount": "pole", "lines": lines, "post": 1})
            continue
        groups.setdefault(host[0].get("id"), {"host": host, "shops": []})["shops"].append((shop, lines))
    for group in groups.values():
        host = group["host"]
        walls = street_walls(host[1], host[0], roads)
        used, bays = {}, []
        host[0]["shop"] = 1
        host[0]["sf"] = 1
        label = (host[0].get("brand") or host[0].get("name") or "").strip()
        tenants = list(group["shops"])
        if label:
            tenants.append(({"x": host[1][0][0], "z": host[1][0][1], "name": label, "host": True}, []))
        for shop, lines in tenants:
            mounted = False
            ordered = sorted(walls, key=lambda wall: wall_dist(shop["x"], shop["z"], wall[1], wall[2]))
            for wall in ordered:
                i, p, q, length, nx, nz = wall
                along = length * 0.5 if shop.get("host") else project_along(shop["x"], shop["z"], p, q, length)
                taken = used.setdefault(i, [])
                at = separate_along(along, taken, length)
                if any(abs(at - other) < 1.6 for other in taken):
                    continue
                px = p[0] + (q[0] - p[0]) * (at / length)
                pz = p[1] + (q[1] - p[1]) * (at / length)
                if any((bays[k] - px) ** 2 + (bays[k + 1] - pz) ** 2 < 1.6 ** 2 for k in range(0, len(bays), 2)):
                    continue
                sx, sz = px + nx * 0.14, pz + nz * 0.14
                if any(other.get("mount") == "wall" and (other["x"] - sx) ** 2 + (other["z"] - sz) ** 2 < 1.5 ** 2 for other in placed):
                    continue
                taken.append(at)
                bays.extend([round(px, 2), round(pz, 2)])
                if shop.get("host"):
                    host[0]["sx"] = round(px, 2)
                    host[0]["sz"] = round(pz, 2)
                    mounted = True
                    break
                y = shop_fascia_y(host[0])
                heading = int(round(math_heading(nx, nz))) % 360
                placed.append({"x": round(px + nx * 0.14, 2), "z": round(pz + nz * 0.14, 2), "name": shop["name"], "heading": heading, "mount": "wall", "y": round(y, 2), "lines": lines, "post": 0})
                mounted = True
                break
            if not mounted and not shop.get("host"):
                spot = place_off_road(shop["x"], shop["z"], roads, tree, drive) or (shop["x"], shop["z"], 0)
                placed.append({"x": round(spot[0], 2), "z": round(spot[1], 2), "name": shop["name"], "heading": spot[2], "mount": "pole", "lines": lines, "post": 1})
        host[0]["sb"] = bays
        for key in ("gw", "ga", "da", "gx", "gz", "gs", "dw"):
            host[0].pop(key, None)
    for b, ring in hosts:
        if b.get("sb") or not (b.get("shop") or b.get("sf") or (b.get("c") or "") in ("retail", "commercial", "supermarket")):
            continue
        walls = street_walls(ring, b, roads)
        if walls:
            _i, p, q, _length, _nx, _nz = walls[0]
        else:
            best = None
            for i in range(len(ring)):
                p0, q0 = ring[i], ring[(i + 1) % len(ring)]
                length = ((q0[0] - p0[0]) ** 2 + (q0[1] - p0[1]) ** 2) ** 0.5
                if best is None or length > best[0]:
                    best = (length, p0, q0)
            if not best:
                continue
            p, q = best[1], best[2]
        b["sb"] = [round((p[0] + q[0]) / 2, 2), round((p[1] + q[1]) / 2, 2)]
        b["shop"] = 1
        b["sf"] = 1
        b.pop("gw", None)
        b.pop("ga", None)
        b.pop("da", None)
        b.pop("gx", None)
        b.pop("gz", None)
        b.pop("dw", None)
    return placed


def wall_dist(x, z, p, q):
    dx, dz = q[0] - p[0], q[1] - p[1]
    L2 = dx * dx + dz * dz or 1
    t = max(0, min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / L2))
    return ((x - (p[0] + dx * t)) ** 2 + (z - (p[1] + dz * t)) ** 2) ** 0.5


def math_heading(dx, dz):
    import math
    return round((math.degrees(math.atan2(dx, -dz)) + 360) % 360)


def host_building(x, z, hosts):
    best = None
    for host in hosts:
        b, ring = host
        inside = point_in_ring(x, z, ring)
        d = 0 if inside else min(seg_dist(x, z, ring[i], ring[(i + 1) % len(ring)]) for i in range(len(ring)))
        commercial = bool(b.get("shop")) or (b.get("c") or "") in ("retail", "commercial", "yes") or (b.get("amenity") or "") in ("restaurant", "cafe", "fast_food", "bank", "pharmacy")
        limit = 0 if inside else (28 if commercial else 14)
        if d > limit:
            continue
        if best is None or d < best[0]:
            best = (d, host)
    return best[1] if best else None


def street_walls(ring, part, roads):
    walls = []
    n = len(ring)
    flags = part.get("f") or []
    for i in range(n):
        p, q = ring[i], ring[(i + 1) % n]
        length = ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2) ** 0.5
        if length < 4:
            continue
        nx, nz = (q[1] - p[1]) / length, -(q[0] - p[0]) / length
        mx, mz = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
        road_d = 99
        for road in roads:
            road_d = min(road_d, road["geom"].distance(Point(mx, mz)))
        front = 8 if i * 3 < len(flags) and flags[i * 3] == 1 else 0
        if not front and road_d > 28:
            continue
        walls.append((front * 4 + length * 0.15 - road_d, i, p, q, length, nx, nz))
    walls.sort(key=lambda row: -row[0])
    return [row[1:] for row in walls]


def project_along(x, z, p, q, length):
    dx, dz = q[0] - p[0], q[1] - p[1]
    return max(0, min(length, ((x - p[0]) * dx + (z - p[1]) * dz) / (length or 1)))


def separate_along(along, used, length):
    def clamp(v):
        return max(1.4, min(length - 1.4, v))
    def free(v):
        return all(abs(v - other) >= 2.8 for other in used)
    start = clamp(along)
    if free(start):
        return start
    for step in range(1, 24):
        for cand in (clamp(start + step * 2.8), clamp(start - step * 2.8)):
            if free(cand):
                return cand
    return start


def point_in_ring(x, z, ring):
    inside = False
    n = len(ring)
    for i in range(n):
        x1, z1 = ring[i]
        x2, z2 = ring[(i + 1) % n]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / ((z2 - z1) or 1e-12) + x1:
            inside = not inside
    return inside


def seg_dist(x, z, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dz * dz or 1
    t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2))
    return ((x - (a[0] + dx * t)) ** 2 + (z - (a[1] + dz * t)) ** 2) ** 0.5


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


def clear_of_buildings(x, z, buildings, pad=0.7):
    if not buildings:
        return True
    for b in buildings:
        ring = b.get("p") or []
        if len(ring) < 6:
            continue
        pts = [(ring[i] / 100.0, ring[i + 1] / 100.0) for i in range(0, len(ring), 2)]
        if point_in_ring(x, z, pts):
            return False
        if min(seg_dist(x, z, pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts))) < pad:
            return False
    return True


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
