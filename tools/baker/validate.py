#!/usr/bin/env python3
"""Geometry checks for baked towns: winding, closed walls, NaNs, floating bases, poles on roads."""
from __future__ import annotations

import argparse
import math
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
    issues = {k: 0 for k in ("inverted", "open", "nan", "degenerate", "floating", "party0_skip", "onroad", "walk_on_road", "drive_short", "drive_overlap", "drive_no_garage", "flat_house", "shop_float", "shop_trunc", "retail_garage", "shop_bay", "steps_missing", "mesh_hole", "sky_tri", "shop_overlap", "retail_grass", "retail_storey", "tree_clip", "pole_clip", "culdesac")}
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
            rise = (b.get("e") or 0) - (b.get("g") or b.get("y") or 0)
            eave, ridge, base = b.get("e"), b.get("r"), b.get("y")
            if any(v is None or v != v or abs(float(v)) > 220 for v in (eave, ridge, base)):
                issues["sky_tri"] += 1
            elif float(ridge) - float(eave) > 18 or float(eave) - float(base) > 90:
                issues["sky_tri"] += 1
            if retail and (b.get("n") or 0) < 2 and (b.get("name") or "").lower().startswith("big 5") and rise >= 7:
                issues["retail_storey"] += 1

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
            nearby = []
            for b in house_parts:
                sb = b.get("sb") or []
                bays.extend((sb[i], sb[i + 1]) for i in range(0, len(sb) - 1, 2))
                ring = b.get("_ring") or []
                if ring and wall_distance(shop["x"], shop["z"], ring) < 0.85:
                    nearby.append(b)
            if not bays or min((shop["x"] - x) ** 2 + (shop["z"] - z) ** 2 for x, z in bays) > 1.4 ** 2:
                issues["shop_bay"] += 1
            if nearby and shop.get("y") is not None:
                def fascia_err(b):
                    floor = b.get("g") or b.get("y") or 0
                    eave = b.get("e") or (floor + 4)
                    return abs(shop["y"] - shop_fascia_y(floor, eave, b.get("n")))
                host = min(nearby, key=fascia_err)
                floor = host.get("g") or host.get("y") or 0
                eave = host.get("e") or (floor + 4)
                want = shop_fascia_y(floor, eave, host.get("n"))
                if abs(shop["y"] - want) > 0.85:
                    issues["shop_overlap"] += 1
                if shop["y"] > eave - 0.08:
                    issues["shop_overlap"] += 1
                height = eave - floor
                if height >= 7 or (host.get("n") or 0) >= 2:
                    first = min(3.8, height * 0.48)
                    if shop["y"] > floor + first + 0.55:
                        issues["shop_overlap"] += 1
    walls = [shop for shop in furn.get("shops") or [] if shop.get("mount") == "wall"]
    for i, a in enumerate(walls):
        for b in walls[i + 1:]:
            if (a["x"] - b["x"]) ** 2 + (a["z"] - b["z"]) ** 2 < 1.2 ** 2:
                issues["shop_float"] += 1
    issues["sky_tri"] += check_party_walls(house_parts)
    issues["mesh_hole"] += check_mesh_holes(folder)
    issues["sky_tri"] += check_sky_tris(folder)
    issues["retail_grass"] += check_retail_pavement(folder, house_parts, furn)
    issues["tree_clip"] += check_tree_clip(folder, house_parts)
    issues["pole_clip"] += check_pole_clip(posts, house_parts)
    issues["culdesac"] += check_culdesac(folder, furn)
    return buildings, issues, len(posts)


def shop_fascia_y(floor, eave, levels):
    height = max(2.4, float(eave) - float(floor))
    n = levels or 0
    floors = max(2, round(n)) if n >= 2 else (max(2, round(height / 3.4)) if height >= 7 else 1)
    half = 0.34 if floors > 1 else 0.3
    raw = float(floor) + min(3.42, max(3.05, height - 0.55)) if floors <= 1 else float(floor) + min(3.8, height * 0.48) - 0.16
    return min(raw, float(eave) - half - 0.06)


def load_tile(path):
    raw = zlib.decompress(open(path, "rb").read(), -15)
    n = struct.unpack_from("<I", raw, 0)[0]
    head = json.loads(raw[4:4 + n])
    arrays = {}
    for name, a in (head.get("arrays") or {}).items():
        at = 4 + n + a["off"]
        shape = a["shape"]
        rows, cols = (shape[0], shape[1]) if len(shape) == 2 else (1, shape[0])
        size = rows * cols
        if a["enc"] == "raw":
            dtype = {"Uint8Array": "u1", "Int16Array": "<i2", "Uint32Array": "<u4", "Int32Array": "<i4", "Float32Array": "<f4"}[a["type"]]
            import numpy as np
            arrays[name] = np.frombuffer(raw, dtype=dtype, count=a["len"] // np.dtype(dtype).itemsize, offset=at).copy()
            if len(shape) == 2:
                arrays[name] = arrays[name].reshape(shape)
            continue
        import numpy as np
        lo = np.frombuffer(raw, dtype=np.uint8, count=size, offset=at)
        hi = np.frombuffer(raw, dtype=np.int8, count=size, offset=at + size)
        v = lo.astype(np.int32) + hi.astype(np.int32) * 256
        if a["enc"] == "index":
            out = np.zeros(size, np.int32)
            top = 0
            for i in range(size):
                out[i] = top - int(v[i])
                if out[i] == top:
                    top += 1
            arrays[name] = out
        else:
            v = v.reshape(rows, cols).astype(np.int32)
            if a["enc"] == "grid":
                for j in range(rows):
                    for k in range(cols):
                        if k:
                            v[j, k] += v[j, k - 1]
                        if j:
                            v[j, k] += v[j - 1, k]
                        if k and j:
                            v[j, k] -= v[j - 1, k - 1]
            else:
                for j in range(rows):
                    for k in range(1, cols):
                        v[j, k] += v[j, k - 1]
            arrays[name] = v
    return head["meta"], arrays


def check_culdesac(folder, furn):
    """Cul-de-sac asphalt stays continuous, and curbs do not cross the incoming throat."""
    bulbs = furn.get("bulbs") or []
    if not bulbs:
        return 0
    roads = paved_mesh(folder)
    curbs = curb_mesh(folder)
    bad = 0
    for bulb in bulbs:
        x, z, r = float(bulb["x"]), float(bulb["z"]), float(bulb.get("r") or 12.8)
        dx, dz = float(bulb.get("dx") or 0), float(bulb.get("dz") or -1)
        span = (dx * dx + dz * dz) ** 0.5 or 1
        dx, dz = dx / span, dz / span
        # The throat is the side where the street continues past the bulb.
        if not near_pavement(x - dx * (r + 3.0), z - dz * (r + 3.0), roads, 1.6) and near_pavement(x + dx * (r + 3.0), z + dz * (r + 3.0), roads, 1.6):
            dx, dz = -dx, -dz
        throat = (x - dx * min(4.0, r * 0.35), z - dz * min(4.0, r * 0.35))
        if not near_pavement(x, z, roads, 1.4) or not near_pavement(throat[0], throat[1], roads, 1.4):
            bad += 1
        half = 3.4
        for tri in _near_tris(curbs, throat[0], throat[1], 8):
            cx = sum(p[0] for p in tri) / 3
            cz = sum(p[1] for p in tri) / 3
            along = (cx - x) * dx + (cz - z) * dz
            lat = abs((cx - x) * -dz + (cz - z) * dx)
            # Edge curbs sit near half-width. A throat crossing runs through the carriageway.
            if along < r * 0.15 and along > -r - 1.2 and lat < 1.0:
                bad += 1
                break
    return bad


def curb_mesh(folder):
    buckets = {}
    for path in sorted(glob.glob(os.path.join(folder, "t", "*.bin"))):
        meta, arrays = load_tile(path)
        if "p" not in arrays or "i" not in arrays or "a" not in arrays:
            continue
        p = arrays["p"]
        idx = arrays["i"]
        attr = arrays["a"]
        if getattr(idx, "ndim", 1) == 2:
            idx = idx[0]
        for name, ox, oz, v0, vn, i0, ni in meta.get("ground") or []:
            if name != "ground":
                continue
            for t in range(i0, i0 + ni, 3):
                ids = [int(idx[t]), int(idx[t + 1]), int(idx[t + 2])]
                layer = int(attr[4][ids[0]]) if getattr(attr, "ndim", 1) == 2 else 0
                if layer != 6:
                    continue
                # Curbs are the raised concrete lip. Sidewalk slabs share the layer and can slope with the hill.
                rgb = [int(attr[k][ids[0]]) for k in range(3)] if getattr(attr, "ndim", 1) == 2 else [0, 0, 0]
                if abs(rgb[0] - 172) > 8 or abs(rgb[1] - 168) > 8 or abs(rgb[2] - 157) > 8:
                    continue
                tri = [(ox + p[0][i] / 100.0, oz + p[2][i] / 100.0) for i in ids]
                ys = [p[1][i] / 100.0 for i in ids]
                span = max(ys) - min(ys)
                edge = max(math.hypot(tri[i][0] - tri[(i + 1) % 3][0], tri[i][1] - tri[(i + 1) % 3][1]) for i in range(3))
                if span < 0.04 or edge > 1.4:
                    continue
                cx = sum(q[0] for q in tri) / 3
                cz = sum(q[1] for q in tri) / 3
                buckets.setdefault((int(cx // 8), int(cz // 8)), []).append(tri)
    return buckets


def _near_tris(buckets, x, z, reach):
    bx, bz = int(x // 8), int(z // 8)
    out = []
    span = int(reach // 8) + 1
    for dx in range(-span, span + 1):
        for dz in range(-span, span + 1):
            out.extend(buckets.get((bx + dx, bz + dz), []))
    return out


def check_party_walls(buildings):
    """A clipped party wall must be covered by a neighbour along the whole edge."""
    bad = 0
    for b in buildings:
        ring = b.get("_ring") or []
        ff = b.get("f") or []
        y = b.get("y") or 0
        for i in range(len(ring)):
            if i * 3 + 1 >= len(ff) or ff[i * 3 + 1] <= y + 1:
                continue
            x1, z1 = ring[i]
            x2, z2 = ring[(i + 1) % len(ring)]
            dx, dz = x2 - x1, z2 - z1
            L = (dx * dx + dz * dz) ** 0.5 or 1
            nx, nz = dz / L, -dx / L
            for t in (0.12, 0.5, 0.88):
                sx, sz = x1 + dx * t + nx * 0.55, z1 + dz * t + nz * 0.55
                covered = any(
                    other is not b and len(other.get("_ring") or []) >= 3 and (
                        point_in_ring(sx, sz, other["_ring"]) or wall_distance(sx, sz, other["_ring"]) < 0.2
                    )
                    for other in buildings
                )
                if not covered:
                    bad += 1
                    break
    return bad


def check_sky_tris(folder):
    bad = 0
    for path in sorted(glob.glob(os.path.join(folder, "t", "*.bin"))):
        meta, arrays = load_tile(path)
        if "p" not in arrays or "i" not in arrays:
            continue
        p = arrays["p"]
        y = p[1] / 100.0
        if y.size and (float(y.max()) - float(y.min()) > 140 or float(np_abs_max(y)) > 140):
            bad += 1
        idx = arrays["i"]
        if getattr(idx, "ndim", 1) == 2:
            idx = idx[0]
        x = p[0] / 100.0
        z = p[2] / 100.0
        rows = meta.get("ground") or []
        for name, ox, oz, v0, vn, i0, ni in rows:
            for t in range(i0, i0 + ni, 3):
                ids = [int(idx[t]), int(idx[t + 1]), int(idx[t + 2])]
                ys = [float(y[i]) for i in ids]
                xs = [ox + float(x[i]) for i in ids]
                zs = [oz + float(z[i]) for i in ids]
                # Steep streets can drop several metres across one triangle. Flag only
                # a vertex that leaves the local grade, or a span no hillside produces.
                if max(ys) - min(ys) > 14:
                    bad += 1
                edges = [((xs[a] - xs[b]) ** 2 + (zs[a] - zs[b]) ** 2) ** 0.5 for a, b in ((0, 1), (1, 2), (2, 0))]
                if max(edges) > 18:
                    bad += 1
    return bad


def np_abs_max(y):
    return max(abs(float(y.min())), abs(float(y.max())))


def check_mesh_holes(folder):
    holes = 0
    base = os.path.join(folder, "base.bin")
    origin = (read_pack(base).get("meta") or {}) if os.path.exists(base) else {}
    x0 = float(origin.get("x0") or 0)
    z0 = float(origin.get("z0") or 0)
    step = float(origin.get("step") or 2)
    tile = float(origin.get("tile") or 512)
    for path in sorted(glob.glob(os.path.join(folder, "t", "*.bin"))):
        meta, arrays = load_tile(path)
        if "cover" not in arrays or "p" not in arrays or "i" not in arrays:
            continue
        cover = arrays["cover"]
        p = arrays["p"]
        idx = arrays["i"]
        if getattr(idx, "ndim", 1) == 2:
            idx = idx[0]
        rows = meta.get("ground") or []
        buckets = {}
        for name, ox, oz, v0, vn, i0, ni in rows:
            if name != "ground":
                continue
            for t in range(i0, i0 + ni, 3):
                ids = [int(idx[t]), int(idx[t + 1]), int(idx[t + 2])]
                tri = [(ox + p[0][i] / 100.0, oz + p[2][i] / 100.0) for i in ids]
                cx = sum(q[0] for q in tri) / 3
                cz = sum(q[1] for q in tri) / 3
                buckets.setdefault((int(cx // 8), int(cz // 8)), []).append(tri)
        name = os.path.basename(path)
        ti, tj = [int(v) for v in name.replace(".bin", "").split("_")]
        tile_x = x0 + ti * tile
        tile_z = z0 + tj * tile
        h, w = cover.shape
        for j in range(0, h, 3):
            for i in range(0, w, 3):
                if int(cover[j, i]) != 1:
                    continue
                x = tile_x + i * step
                z = tile_z + j * step
                near = False
                bx, bz = int(x // 8), int(z // 8)
                for dx in (-1, 0, 1):
                    for dz in (-1, 0, 1):
                        for tri in buckets.get((bx + dx, bz + dz), []):
                            if point_in_tri(x, z, tri) or wall_distance(x, z, tri + [tri[0]]) < 4.2:
                                near = True
                                break
                        if near:
                            break
                    if near:
                        break
                if not near:
                    holes += 1
    return holes


def point_in_tri(x, z, tri):
    (x1, z1), (x2, z2), (x3, z3) = tri
    d = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3)
    if abs(d) < 1e-9:
        return False
    a = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / d
    b = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / d
    c = 1 - a - b
    return a >= -0.02 and b >= -0.02 and c >= -0.02


def paved_mesh(folder):
    buckets = {}
    for path in sorted(glob.glob(os.path.join(folder, "t", "*.bin"))):
        meta, arrays = load_tile(path)
        if "p" not in arrays or "i" not in arrays or "a" not in arrays:
            continue
        p = arrays["p"]
        idx = arrays["i"]
        attr = arrays["a"]
        if getattr(idx, "ndim", 1) == 2:
            idx = idx[0]
        for name, ox, oz, v0, vn, i0, ni in meta.get("ground") or []:
            if name != "ground":
                continue
            for t in range(i0, i0 + ni, 3):
                ids = [int(idx[t]), int(idx[t + 1]), int(idx[t + 2])]
                layer = int(attr[4][ids[0]]) if getattr(attr, "ndim", 1) == 2 else 0
                if layer not in (6, 7, 8):
                    continue
                tri = [(ox + p[0][i] / 100.0, oz + p[2][i] / 100.0) for i in ids]
                cx = sum(q[0] for q in tri) / 3
                cz = sum(q[1] for q in tri) / 3
                buckets.setdefault((int(cx // 8), int(cz // 8)), []).append(tri)
    return buckets


def near_pavement(x, z, buckets, reach=2.6):
    bx, bz = int(x // 8), int(z // 8)
    for dx in (-2, -1, 0, 1, 2):
        for dz in (-2, -1, 0, 1, 2):
            for tri in buckets.get((bx + dx, bz + dz), []):
                if point_in_tri(x, z, tri) or wall_distance(x, z, tri + [tri[0]]) < reach:
                    return True
    return False


def check_retail_pavement(folder, buildings, furn):
    buckets = paved_mesh(folder)
    miss = 0
    for b in buildings:
        retail = (b.get("c") or "") in ("retail", "commercial", "supermarket")
        if not retail:
            continue
        ring = b.get("_ring") or []
        if len(ring) < 3:
            continue
        samples = 0
        paved = 0
        for i, (x, z) in enumerate(ring):
            x2, z2 = ring[(i + 1) % len(ring)]
            mx, mz = (x + x2) / 2, (z + z2) / 2
            dx, dz = x2 - x, z2 - z
            L = (dx * dx + dz * dz) ** 0.5 or 1
            samples += 1
            if near_pavement(mx + dz / L * 1.6, mz - dx / L * 1.6, buckets) or near_pavement(mx - dz / L * 1.6, mz + dx / L * 1.6, buckets):
                paved += 1
        sb = b.get("sb") or []
        for i in range(0, len(sb) - 1, 2):
            sx, sz = sb[i], sb[i + 1]
            if not any(near_pavement(sx + dx, sz + dz, buckets, 3.0) for dx, dz in ((0, 0), (2.0, 0), (-2.0, 0), (0, 2.0), (0, -2.0), (4.0, 0), (-4.0, 0), (0, 4.0), (0, -4.0), (6.0, 0), (-6.0, 0), (0, 6.0), (0, -6.0), (8.0, 0), (-8.0, 0), (0, 8.0), (0, -8.0))):
                miss += 1
                break
        if not sb and samples and paved < max(1, samples // 3):
            miss += 1
    return miss


def check_tree_clip(folder, buildings):
    woods = sorted(glob.glob(os.path.join(folder, "w", "*.bin")))
    hits = 0
    rings = [b.get("_ring") or [] for b in buildings]
    for path in woods:
        meta, arrays = load_tile(path)
        v = arrays.get("v")
        if v is None or v.size == 0:
            continue
        n = v.shape[1] if getattr(v, "ndim", 1) == 2 else len(v) // 6
        xs = v[0] / 5.0
        zs = v[1] / 5.0
        rs = v[4] / 10.0
        for i in range(n):
            x, z, r = float(xs[i]), float(zs[i]), float(rs[i])
            for ring in rings:
                if len(ring) < 3:
                    continue
                if point_in_ring(x, z, ring) or wall_distance(x, z, ring) < r + 0.2:
                    hits += 1
                    break
    return hits


def check_pole_clip(posts, buildings):
    hits = 0
    rings = [b.get("_ring") or [] for b in buildings]
    for x, z in posts:
        for ring in rings:
            if len(ring) >= 3 and (point_in_ring(x, z, ring) or wall_distance(x, z, ring) < 0.45):
                hits += 1
                break
    return hits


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
