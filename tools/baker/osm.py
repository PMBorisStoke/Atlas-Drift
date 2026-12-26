"""Turn an Overpass dump into local roads, buildings, fences, land and street furniture."""
from __future__ import annotations

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box

from frame import ll_to_local

WIDTH = dict(motorway=14, trunk=12, primary=11, secondary=10, tertiary=9, residential=8.2, unclassified=6.6,
             living_street=6, service=4.4, pedestrian=6.5, footway=1.8, path=1.6, cycleway=2.2, track=3,
             steps=1.8, bridleway=1.8, corridor=2)
WALKS = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "pedestrian"}
DRIVE = {"motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"}


def parse(osm: dict, world) -> dict:
    nodes = {el["id"]: el for el in osm["elements"] if el["type"] == "node"}
    ways = [el for el in osm["elements"] if el["type"] == "way"]
    rels = [el for el in osm["elements"] if el["type"] == "relation"]

    def ring_ll(w):
        pts = []
        for nid in w.get("nodes") or []:
            n = nodes.get(nid)
            if n:
                pts.append((n["lon"], n["lat"]))
        return pts

    def to_line(pts):
        if len(pts) < 2:
            return None
        lon, lat = zip(*pts)
        x, z = ll_to_local(np.array(lon), np.array(lat))
        return LineString(np.column_stack([x, z]))

    def to_poly(pts):
        if len(pts) < 4:
            return None
        lon, lat = zip(*pts)
        x, z = ll_to_local(np.array(lon), np.array(lat))
        g = Polygon(np.column_stack([x, z])).buffer(0)
        return g if not g.is_empty else None

    roads, buildings, fences, lots, parks, water, woods = [], [], [], [], [], [], []
    marks, lamps, benches, addresses = [], [], [], []

    for w in ways:
        t = w.get("tags") or {}
        pts = ring_ll(w)
        if t.get("highway"):
            g = to_line(pts)
            if g is None or not g.intersects(world):
                continue
            kind = t["highway"]
            width = float(t["width"].split()[0]) if t.get("width", "").replace(".", "", 1).replace("-", "", 1).isdigit() else WIDTH.get(kind, 5)
            if t.get("lanes") and str(t["lanes"]).isdigit():
                width = max(width, int(t["lanes"]) * 3.2)
            layer_s = str(t.get("layer", "0"))
            roads.append({
                "id": f"w{w['id']}", "kind": kind, "name": t.get("name") or "", "width": width,
                "walk": kind in WALKS or t.get("sidewalk") in ("both", "left", "right", "yes"),
                "bridge": t.get("bridge") in ("yes", "true", "1") or t.get("man_made") == "bridge",
                "layer": int(layer_s) if layer_s.lstrip("-").isdigit() else 0,
                "geom": g, "oneway": t.get("oneway") in ("yes", "true", "1"),
            })
        if t.get("building") and t.get("building") != "no":
            g = to_poly(pts)
            if g is None or not g.intersects(world):
                continue
            h = None
            if t.get("height"):
                try:
                    h = float(str(t["height"]).split()[0].replace("m", ""))
                except ValueError:
                    h = None
            n = int(t["building:levels"]) if str(t.get("building:levels", "")).isdigit() else None
            buildings.append({"id": f"w{w['id']}", "g": g, "h": h, "n": n, "cls": t.get("building") or "yes",
                              "name": t.get("name"), "colour": t.get("building:colour") or t.get("roof:colour")})
            if t.get("addr:housenumber") and t.get("addr:street"):
                addresses.append((t["addr:street"], t["addr:housenumber"], g.centroid.x, g.centroid.y))
        if t.get("barrier") in ("fence", "wall", "retaining_wall", "city_wall") or t.get("barrier") == "hedge":
            g = to_line(pts)
            if g is None:
                continue
            kind = "stone" if t.get("barrier") in ("wall", "retaining_wall", "city_wall") or t.get("wall") else "iron" if t.get("material") in ("metal", "iron") else "rail"
            fences.append((kind, g))
        if t.get("amenity") == "parking" or t.get("leisure") in ("park", "garden", "pitch") or t.get("landuse") or t.get("natural") in ("water", "wood"):
            g = to_poly(pts)
            if g is None:
                continue
            if t.get("amenity") == "parking":
                lots.append(g)
            elif t.get("natural") == "water" or t.get("water"):
                water.append(g)
            elif t.get("natural") == "wood" or t.get("landuse") in ("forest",):
                woods.append(g)
            else:
                parks.append(g)
        if t.get("addr:housenumber") and t.get("addr:street") and not t.get("building"):
            g = to_poly(pts) or to_line(pts)
            if g is not None:
                c = g.centroid
                addresses.append((t["addr:street"], t["addr:housenumber"], c.x, c.y))

    for rel in rels:
        t = rel.get("tags") or {}
        if not t.get("building") or t.get("type") not in ("multipolygon", "building"):
            continue
        outers = []
        for m in rel.get("members") or []:
            if m.get("type") != "way" or m.get("role") not in ("outer", ""):
                continue
            w = next((x for x in ways if x["id"] == m["ref"]), None)
            if not w:
                continue
            g = to_poly(ring_ll(w))
            if g is not None:
                outers.append(g)
        if not outers:
            continue
        g = shapely.unary_union(outers).buffer(0)
        if g.is_empty or not g.intersects(world):
            continue
        for q in getattr(g, "geoms", [g]):
            if q.geom_type == "Polygon":
                buildings.append({"id": f"r{rel['id']}", "g": q, "h": None, "n": None, "cls": t.get("building") or "yes", "name": t.get("name"), "colour": None})

    for n in nodes.values():
        t = n.get("tags") or {}
        if not t:
            continue
        x, z = ll_to_local(n["lon"], n["lat"])
        x, z = float(x), float(z)
        if not world.contains(Point(x, z)):
            continue
        hw = t.get("highway")
        if hw == "crossing" or t.get("crossing"):
            marks.append({"kind": "crossing", "x": x, "z": z})
        elif hw == "stop":
            marks.append({"kind": "stop", "x": x, "z": z})
        elif hw == "traffic_signals":
            marks.append({"kind": "signal", "x": x, "z": z})
        elif hw == "street_lamp":
            lamps.append((x, z))
        if t.get("emergency") == "fire_hydrant":
            marks.append({"kind": "hydrant", "x": x, "z": z})
        if t.get("amenity") == "post_box":
            marks.append({"kind": "mailbox", "x": x, "z": z})
        if t.get("amenity") == "bench":
            benches.append((x, z))
        if t.get("addr:housenumber") and t.get("addr:street"):
            addresses.append((t["addr:street"], t["addr:housenumber"], x, z))

    return dict(roads=roads, buildings=buildings, fences=fences, lots=lots, parks=parks, water=water, woods=woods,
                marks=marks, lamps=lamps, benches=benches, addresses=addresses)


def merge_footprints(parsed: dict, footprints: dict, world) -> None:
    """Add FEMA / Microsoft outlines wherever OpenStreetMap has no building."""
    from shapely.strtree import STRtree
    have = [b["g"] for b in parsed["buildings"]]
    tree = STRtree(have) if have else None
    roads = [r["geom"].buffer(r["width"] / 2) for r in parsed["roads"] if r["kind"] in DRIVE]
    road_u = shapely.unary_union(roads) if roads else None
    added = 0
    for i, f in enumerate(footprints.get("features") or []):
        geom = f.get("geometry") or {}
        rings = []
        if geom.get("type") == "Polygon":
            rings = [geom["coordinates"][0]]
        elif geom.get("type") == "MultiPolygon":
            rings = [p[0] for p in geom["coordinates"]]
        props = f.get("properties") or {}
        height = props.get("HEIGHT")
        kind = kind_of(str(props.get("OCC_CLS") or ""), str(props.get("PRIM_OCC") or ""))
        for ring in rings:
            if len(ring) < 4:
                continue
            lon = [p[0] for p in ring]
            lat = [p[1] for p in ring]
            x, z = ll_to_local(np.array(lon), np.array(lat))
            g = Polygon(np.column_stack([x, z])).buffer(0)
            if g.is_empty or g.area < 12 or not world.intersects(g):
                continue
            c = g.centroid
            if tree is not None:
                hits = tree.query(g)
                if any(have[j].intersection(g).area > 0.35 * min(have[j].area, g.area) or have[j].contains(c) for j in hits):
                    continue
            if road_u is not None and road_u.contains(c):
                continue
            h = float(height) if isinstance(height, (int, float)) and height > 2 else None
            parsed["buildings"].append({"id": f"f{i}", "g": g, "h": h, "n": None, "cls": kind, "name": None, "colour": None})
            have.append(g)
            added += 1
        if tree is not None and added and added % 40 == 0:
            tree = STRtree(have)
    if have:
        parsed["_btree"] = STRtree([b["g"] for b in parsed["buildings"]])
    print("footprints added", added, "from", footprints.get("source"))


def kind_of(occ: str, prim: str) -> str:
    t = f"{occ} {prim}".lower()
    if any(k in t for k in ("industrial", "warehouse")):
        return "industrial"
    if any(k in t for k in ("commercial", "retail", "office")):
        return "commercial"
    if "school" in t or "education" in t:
        return "school"
    if "church" in t or "assembly" in t:
        return "church"
    if "apartment" in t or "multi" in t:
        return "apartments"
    if any(k in t for k in ("residential", "dwelling", "mobile")):
        return "house"
    return "yes"
