"""Turn an Overpass dump into local roads, buildings, fences, land and street furniture."""
from __future__ import annotations

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box

from frame import ll_to_local

WIDTH = dict(motorway=12.6, trunk=10.8, primary=10.2, secondary=9.0, tertiary=7.4, residential=7.3, unclassified=6.4,
             living_street=5.4, service=4.2, pedestrian=6.2, footway=1.8, path=1.6, cycleway=2.2, track=3,
             steps=1.8, bridleway=1.8, corridor=2)
CAP = dict(motorway=15.2, trunk=13.2, primary=12.6, secondary=10.6, tertiary=9.0, residential=7.8, unclassified=7.2,
           living_street=6.2, service=5.2, pedestrian=7.2)
FLOOR = dict(motorway=9.5, trunk=8, primary=6.6, secondary=6.2, tertiary=5.4, residential=5.2, unclassified=4.8,
             living_street=4, service=3.1, pedestrian=3.2)
WALKS = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "pedestrian"}
DRIVE = {"motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"}
SIDEWALK_W = {"primary": 2.4, "secondary": 2.2, "tertiary": 2.0, "residential": 1.8, "unclassified": 1.7,
              "living_street": 1.6, "pedestrian": 0.0, "service": 0.0}
NO_WALK = {"no", "none"}
URBAN = {"primary", "secondary", "tertiary"}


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
    marks, lamps, benches, addresses, trees = [], [], [], [], []
    landmarks, waters, falls, springs, shops, circles, entrances = [], [], [], [], [], [], []

    for w in ways:
        t = w.get("tags") or {}
        pts = ring_ll(w)
        if t.get("highway"):
            g = to_line(pts)
            if g is None or not g.intersects(world):
                continue
            kind = t["highway"]
            width = road_width(kind, t)
            layer_s = str(t.get("layer", "0"))
            sw = min(3.2, parse_len(t.get("sidewalk:width") or t.get("sidewalk:both:width") or t.get("sidewalk:left:width") or t.get("sidewalk:right:width")) or SIDEWALK_W.get(kind, 1.6))
            roads.append({
                "id": f"w{w['id']}", "kind": kind, "name": t.get("name") or "", "width": width,
                "walk": False, "sidewalk": 0, "walk_left": False, "walk_right": False,
                "sidewalk_left": 0, "sidewalk_right": 0, "tags": t,
                "footway": t.get("footway") or "",
                "bridge": t.get("bridge") in ("yes", "true", "1", "boardwalk") or t.get("man_made") == "bridge",
                "boardwalk": t.get("bridge") == "boardwalk" or t.get("surface") in ("wood", "boardwalk") or t.get("footway") == "boardwalk",
                "layer": int(layer_s) if layer_s.lstrip("-").isdigit() else 0,
                "geom": g, "oneway": t.get("oneway") in ("yes", "true", "1"),
                "service": t.get("service") or "",
                "surface": t.get("surface") or "", "maxspeed": t.get("maxspeed") or "", "ref": t.get("ref") or "",
                "step_count": int(t["step_count"]) if str(t.get("step_count") or "").isdigit() else None,
                "handrail": t.get("handrail") in ("yes", "left", "right", "both"),
            })
        if t.get("waterway") in ("river", "stream", "canal"):
            g = to_line(pts)
            if g is not None and g.intersects(world):
                waters.append({"kind": t["waterway"], "geom": g, "width": parse_len(t.get("width")) or (12 if t["waterway"] == "river" else 8 if t["waterway"] == "canal" else 3.2)})
        if t.get("waterway") == "waterfall":
            g = to_line(pts)
            if g is not None and g.intersects(world):
                mid = g.interpolate(0.5, normalized=True)
                falls.append({"x": float(mid.x), "z": float(mid.y), "h": parse_len(t.get("height")), "name": t.get("name")})
        spring = spring_kind(t)
        if spring:
            g = to_poly(pts) or to_line(pts)
            if g is not None and g.intersects(world):
                c = g.centroid
                radius = max(2.2, min(70.0, (g.area / 3.1416) ** 0.5)) if g.geom_type == "Polygon" else None
                springs.append({"kind": spring, "x": float(c.x), "z": float(c.y), "name": t.get("name"), **({"r": radius} if radius else {})})
        lm = landmark_of(t)
        if lm and not t.get("building"):
            g = to_poly(pts) or to_line(pts)
            if g is not None and g.intersects(world):
                landmarks.append({**lm, "x": float(g.centroid.x), "z": float(g.centroid.y)})
        if t.get("building") and t.get("building") != "no":
            g = to_poly(pts)
            if g is None or not g.intersects(world):
                continue
            buildings.append(building_from_tags(f"w{w['id']}", g, t))
            if t.get("addr:housenumber") and t.get("addr:street"):
                addresses.append((t["addr:street"], t["addr:housenumber"], g.centroid.x, g.centroid.y))
        elif t.get("building:part") and t.get("building:part") != "no":
            g = to_poly(pts)
            if g is None or not g.intersects(world):
                continue
            buildings.append(building_from_tags(f"p{w['id']}", g, t, part=True))
        if t.get("barrier") in ("fence", "wall", "retaining_wall", "city_wall") or t.get("barrier") == "hedge":
            g = to_line(pts)
            if g is None:
                continue
            kind = "stone" if t.get("barrier") in ("wall", "retaining_wall", "city_wall") or t.get("wall") else "iron" if t.get("material") in ("metal", "iron") else "rail"
            fences.append((kind, g))
        if t.get("amenity") == "parking" or t.get("leisure") in ("park", "garden", "pitch") or t.get("landuse") or t.get("natural"):
            g = to_poly(pts)
            if g is None:
                continue
            if t.get("amenity") == "parking":
                if t.get("parking") in ("underground", "multi-storey", "rooftop", "sheds", "carports"):
                    continue
                lots.append(g)
            elif t.get("natural") == "water" or t.get("water"):
                water.append(g)
            elif t.get("natural") == "wood" or t.get("landuse") in ("forest",):
                woods.append(g)
            elif t.get("leisure") or t.get("landuse") or t.get("natural"):
                parks.append(g)
        if t.get("amenity") == "fuel" and not t.get("building"):
            g = to_poly(pts)
            if g is not None and g.intersects(world):
                buildings.append(building_from_tags(f"w{w['id']}", g, {**t, "building": t.get("building") or "roof"}))
        if t.get("addr:housenumber") and t.get("addr:street") and not t.get("building"):
            g = to_poly(pts) or to_line(pts)
            if g is not None:
                c = g.centroid
                addresses.append((t["addr:street"], t["addr:housenumber"], c.x, c.y))

    for rel in rels:
        t = rel.get("tags") or {}
        is_part = bool(t.get("building:part") and t.get("building:part") != "no" and (not t.get("building") or t.get("building") == "no"))
        if (not t.get("building") or t.get("building") == "no") and not is_part:
            continue
        if t.get("type") not in ("multipolygon", "building", None) and not is_part:
            continue
        outers, inners = [], []
        for m in rel.get("members") or []:
            if m.get("type") != "way":
                continue
            w = next((x for x in ways if x["id"] == m["ref"]), None)
            if not w:
                continue
            role = m.get("role") or "outer"
            g = to_poly(ring_ll(w))
            if g is None:
                line = to_line(ring_ll(w))
                if line is not None and line.is_ring:
                    g = Polygon(line).buffer(0)
            if g is None or g.is_empty:
                continue
            (inners if role == "inner" else outers).append(g)
        if not outers:
            continue
        g = shapely.unary_union(outers).buffer(0)
        if inners:
            g = g.difference(shapely.unary_union(inners).buffer(0)).buffer(0)
        if g.is_empty or not g.intersects(world):
            continue
        for q in getattr(g, "geoms", [g]):
            if q.geom_type == "Polygon":
                buildings.append(building_from_tags(f"{'q' if is_part else 'r'}{rel['id']}", q, t, part=is_part))

    for n in nodes.values():
        t = n.get("tags") or {}
        if not t:
            continue
        x, z = ll_to_local(n["lon"], n["lat"])
        x, z = float(x), float(z)
        if not world.contains(Point(x, z)):
            continue
        hw = t.get("highway")
        if hw in ("turning_circle", "turning_loop"):
            circles.append({"x": x, "z": z, "r": 12.8})
        if hw == "crossing" or t.get("crossing"):
            marks.append({"kind": "crossing", "x": x, "z": z})
        elif hw == "stop":
            marks.append({"kind": "stop", "x": x, "z": z})
        elif hw == "traffic_signals":
            marks.append({"kind": "signal", "x": x, "z": z})
        elif hw == "street_lamp":
            lamps.append((x, z))
        elif t.get("traffic_sign") or hw == "give_way":
            raw = str(t.get("traffic_sign") or hw)
            kind = "stop" if "stop" in raw else "yield" if "give_way" in raw or "yield" in raw else "sign"
            marks.append({"kind": kind, "x": x, "z": z, "text": raw})
        if t.get("maxspeed"):
            marks.append({"kind": "speed", "x": x, "z": z, "text": str(t.get("maxspeed"))})
        lm = landmark_of(t)
        if lm:
            landmarks.append({**lm, "x": x, "z": z})
        if t.get("waterway") == "waterfall":
            falls.append({"x": x, "z": z, "h": parse_len(t.get("height")), "name": t.get("name")})
        spring = spring_kind(t)
        if spring:
            springs.append({"kind": spring, "x": x, "z": z, "name": t.get("name")})
        step_count = int(t["step_count"]) if str(t.get("step_count") or "").isdigit() else 0
        if t.get("entrance") and step_count > 0:
            entrances.append({"x": x, "z": z, "count": step_count})
        shop_name = (t.get("name") or t.get("brand") or "").strip()
        if shop_name and (t.get("shop") or t.get("amenity") in ("restaurant", "cafe", "fast_food", "bank", "pharmacy")):
            shops.append({"x": x, "z": z, "name": shop_name})
        if t.get("emergency") == "fire_hydrant":
            marks.append({"kind": "hydrant", "x": x, "z": z})
        if t.get("amenity") == "post_box":
            marks.append({"kind": "mailbox", "x": x, "z": z})
        if t.get("amenity") == "bench":
            benches.append((x, z))
        if t.get("natural") == "tree":
            trees.append((x, z, t.get("species") or t.get("genus") or "", t.get("leaf_type") or ""))
        if t.get("addr:housenumber") and t.get("addr:street"):
            addresses.append((t["addr:street"], t["addr:housenumber"], x, z))

    attach_pois(buildings, nodes)
    replace_outlines_with_parts(buildings)
    apply_sidewalks(roads)
    for r in roads:
        r.pop("tags", None)

    return dict(roads=roads, buildings=buildings, fences=fences, lots=lots, parks=parks, water=water, woods=woods,
                marks=marks, lamps=lamps, benches=benches, addresses=addresses, trees=trees,
                landmarks=landmarks, waters=waters, falls=falls, springs=springs, shops=shops, circles=circles, entrances=entrances)


def spring_kind(t):
    name = t.get("name") or ""
    if (t.get("natural") == "geyser" or t.get("geyser")) and not (("spring" in name.lower() or "pool" in name.lower()) and "geyser" not in name.lower()):
        return "geyser"
    if t.get("natural") in ("hot_spring", "thermal") or t.get("water") == "hot_spring" or t.get("spring:type") == "hot":
        return "hot_spring"
    if t.get("natural") == "water" and (any(word in name.lower() for word in ("spring", "prismatic", "geyser")) or t.get("spring:type") == "hot"):
        return "hot_spring"
    return None


def landmark_of(t):
    art = t.get("artwork_type") or ""
    kind = ""
    if t.get("tourism") == "artwork" or art:
        kind = "statue" if art in ("statue", "sculpture") else "sculpture"
    elif t.get("historic") == "memorial":
        kind = "memorial"
    elif t.get("man_made") == "obelisk":
        kind = "obelisk"
    elif t.get("historic") == "monument":
        kind = "monument"
    elif t.get("amenity") == "fountain":
        kind = "fountain"
    if not kind:
        return None
    named = (t.get("name") or "").lower()
    h = parse_len(t.get("height")) or (16 if "flamingo" in named else 10 if "cloud gate" in named else 8 if kind == "obelisk" else 2.2 if kind == "fountain" else 3.4 if kind == "statue" else 4.2)
    raw = t.get("colour") or t.get("artwork:colour")
    return {"kind": kind, "h": h, "name": t.get("name"), "form": art or t.get("memorial") or t.get("monument"), "material": t.get("material"), "colour": raw}


def tagged_sides(t):
    sidewalk, both = t.get("sidewalk"), t.get("sidewalk:both")
    left_tag, right_tag = t.get("sidewalk:left"), t.get("sidewalk:right")
    if sidewalk == "separate" or both == "separate":
        return "separate"
    if sidewalk in NO_WALK and not left_tag and not right_tag and not both:
        return "none"
    left = right = False
    known = False
    if sidewalk in ("both", "yes"):
        left = right = True
        known = True
    elif sidewalk == "left":
        left, known = True, True
    elif sidewalk == "right":
        right, known = True, True
    elif sidewalk in NO_WALK:
        known = True
    if both:
        known = True
        if both not in NO_WALK and both != "separate":
            left = right = True
        elif both in NO_WALK:
            left = right = False
    if left_tag:
        known, left = True, left_tag not in NO_WALK
    if right_tag:
        known, right = True, right_tag not in NO_WALK
    if not known:
        return "unknown"
    if not left and not right:
        return "none"
    return {"left": left, "right": right}


def apply_sidewalks(roads):
    mapped = [r for r in roads if r["kind"] == "footway" and (r.get("footway") == "sidewalk" or (not r.get("name") and r.get("footway") != "crossing"))]
    named = {}
    for r in roads:
        tag = tagged_sides(r.get("tags") or {})
        if tag in ("unknown", "separate", "none") or not r.get("name"):
            continue
        prev = named.get(r["name"], {"left": False, "right": False})
        named[r["name"]] = {"left": prev["left"] or tag["left"], "right": prev["right"] or tag["right"]}
    evidence = [r for r in roads if tagged_sides(r.get("tags") or {}) not in ("unknown", "none", "separate")]
    for r in roads:
        if r["kind"] not in DRIVE and r["kind"] != "pedestrian":
            continue
        t = r.get("tags") or {}
        sw = parse_len(t.get("sidewalk:width") or t.get("sidewalk:both:width") or t.get("sidewalk:left:width") or t.get("sidewalk:right:width")) or SIDEWALK_W.get(r["kind"], 1.6)
        sw = min(3.2, sw)
        tag = tagged_sides(t)
        if tag in ("none", "separate"):
            left = right = False
        elif tag != "unknown":
            left, right = tag["left"], tag["right"]
        else:
            mapped_sides = mapped_sides_of(r, mapped)
            named_sides = named.get(r["name"]) if r.get("name") else None
            urban_hits = urban_evidence(r, evidence, mapped)
            if mapped_sides["left"] or mapped_sides["right"]:
                left, right = mapped_sides["left"], mapped_sides["right"]
            elif named_sides and (named_sides["left"] or named_sides["right"]):
                left, right = named_sides["left"], named_sides["right"]
            elif r["kind"] in URBAN and urban_hits >= 3:
                left = right = True
            else:
                left = right = False
        r["walk_left"], r["walk_right"] = left, right
        r["sidewalk_left"] = sw if left else 0
        r["sidewalk_right"] = sw if right else 0
        r["walk"] = left or right
        r["sidewalk"] = sw if r["walk"] else 0
        r["separate"] = tag == "separate"


def mapped_sides_of(road, mapped):
    geom = road["geom"]
    left = right = n = 0
    length = geom.length or 1
    samples = max(2, int(length / 8))
    for i in range(samples):
        p = geom.interpolate((i + 0.5) / samples, normalized=True)
        q = geom.interpolate(min(1, (i + 0.6) / samples), normalized=True)
        dx, dz = q.x - p.x, q.y - p.y
        L = float(np.hypot(dx, dz) or 1)
        nx, nz = -dz / L, dx / L
        n += 1
        for m in mapped:
            d = m["geom"].distance(p)
            if d > road["width"] / 2 + 6.5 or d < road["width"] / 2 - 0.4:
                continue
            c = m["geom"].interpolate(m["geom"].project(p))
            side = (c.x - p.x) * nx + (c.y - p.y) * nz
            if side > 0.4:
                left += 1
            elif side < -0.4:
                right += 1
    return {"left": n > 0 and left / n >= 0.35, "right": n > 0 and right / n >= 0.35}


def urban_evidence(road, tagged, mapped):
    mid = road["geom"].interpolate(0.5, normalized=True)
    n = 0
    for r in tagged:
        if r is road:
            continue
        if r["geom"].distance(mid) < 120:
            n += 1
    for r in mapped:
        if r["geom"].distance(mid) < 120:
            n += 1
    return n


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
        look = occupancy_look(str(props.get("OCC_CLS") or ""), str(props.get("PRIM_OCC") or ""))
        kind = look.get("cls") or "yes"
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
                matched = [j for j in hits if have[j].intersection(g).area > 0.35 * min(have[j].area, g.area) or have[j].contains(c)]
                if matched:
                    b = parsed["buildings"][matched[0]]
                    if not b.get("h") and isinstance(height, (int, float)) and height > 2:
                        b["h"] = float(height)
                    apply_occupancy(b, look)
                    continue
            if road_u is not None and road_u.contains(c):
                continue
            h = float(height) if isinstance(height, (int, float)) and height > 2 else None
            added_b = {"id": f"f{i}", "g": g, "h": h, "n": None, "cls": kind, "name": None, "colour": None,
                       "roof_colour": None, "roof_shape": None, "roof_height": None, "material": None,
                       "architecture": None, "shop": None, "amenity": None}
            apply_occupancy(added_b, look)
            parsed["buildings"].append(added_b)
            have.append(g)
            added += 1
        if tree is not None and added and added % 40 == 0:
            tree = STRtree(have)
    if have:
        parsed["_btree"] = STRtree([b["g"] for b in parsed["buildings"]])
    print("footprints added", added, "from", footprints.get("source"))


def road_width(kind, tags):
    if tags.get("service") == "driveway":
        return 3.1
    tagged = parse_len(tags.get("width"))
    cap = CAP.get(kind, 12)
    raw = str(tags.get("width") or "")
    if tagged and tagged > 22 and "ft" not in raw.lower():
        tagged *= 0.3048
    elif tagged and "ft" not in raw.lower() and "m" not in raw.lower() and tagged > cap + 1.5:
        tagged *= 0.3048
    lanes_s = str(tags.get("lanes") or "")
    lanes = int(float(lanes_s)) if lanes_s.replace(".", "", 1).isdigit() else 0
    oneway = tags.get("oneway") in ("yes", "1", "-1")
    width = tagged or WIDTH.get(kind, 5)
    if not tagged and lanes > 0:
        n = 2 if (not oneway and lanes == 1 and kind not in ("service", "living_street")) else lanes
        width = n * 3.05 + (0.55 if oneway else 0.85)
    return max(FLOOR.get(kind, 2.4), min(cap, width))


def parse_len(v):
    if v is None:
        return None
    s = str(v).strip().lower().replace("m", "").replace("ft", "").split(";")[0].split()[0]
    try:
        n = float(s)
    except ValueError:
        return None
    if "ft" in str(v).lower() or "'" in str(v):
        n *= 0.3048
    return n if n > 0 else None


def building_from_tags(ident, g, t, part=False):
    h = parse_len(t.get("height") or t.get("building:height"))
    n = int(float(t["building:levels"])) if str(t.get("building:levels", "")).replace(".", "", 1).isdigit() else None
    roof_h = parse_len(t.get("roof:height"))
    roof_levels = int(float(t["roof:levels"])) if str(t.get("roof:levels", "")).replace(".", "", 1).isdigit() else None
    min_h = parse_len(t.get("min_height"))
    if min_h is None and str(t.get("building:min_level", "")).replace(".", "", 1).isdigit():
        min_h = float(t["building:min_level"]) * 3
    shop = t.get("shop")
    amenity = t.get("amenity")
    cls = t.get("building") if t.get("building") and t.get("building") != "yes" else (t.get("building:part") if t.get("building:part") and t.get("building:part") != "yes" else (t.get("building") or "yes"))
    if t.get("building") == "roof" or amenity == "fuel":
        cls = "roof" if t.get("building") == "roof" else cls
    if shop and cls in ("yes", "retail", "commercial", "kiosk"):
        cls = "retail"
    if amenity in ("restaurant", "cafe", "bar", "fast_food", "bank", "pharmacy") and cls in ("yes", "commercial"):
        cls = "commercial"
    if amenity in ("place_of_worship",) or cls in ("church", "cathedral", "chapel", "mosque", "temple", "synagogue"):
        cls = "church"
    if amenity in ("school", "university", "college") or cls in ("school", "university", "kindergarten"):
        cls = "school"
    if t.get("office") and cls in ("yes", "commercial"):
        cls = "office"
    if t.get("tourism") in ("hotel", "motel") or cls == "hotel":
        cls = "hotel"
    if cls in ("warehouse", "industrial", "manufacture", "factory"):
        cls = "industrial" if cls != "warehouse" else "warehouse"
    if cls in ("apartments", "dormitory"):
        cls = "apartments"
    return {"id": ident, "g": g, "h": h, "n": n, "cls": cls, "name": t.get("name") or t.get("brand"),
            "brand": t.get("brand"), "colour": t.get("building:colour") or t.get("building:facade:colour") or t.get("facade:colour"),
            "roof_colour": t.get("roof:colour"),
            "roof_shape": (t.get("roof:shape") or "").replace("-", "_"),
            "roof_tagged": bool(t.get("roof:shape")),
            "roof_height": roof_h, "roof_levels": roof_levels, "roof_dir": t.get("roof:direction") or t.get("roof:orientation"),
            "material": t.get("building:material") or t.get("building:facade:material") or t.get("facade:material"),
            "osm_material": t.get("building:material") or t.get("building:facade:material") or t.get("facade:material"),
            "roof_material": t.get("roof:material"),
            "architecture": t.get("building:architecture") or t.get("architecture"),
            "shop": shop, "amenity": amenity, "office": t.get("office"), "cuisine": t.get("cuisine"),
            "housenumber": t.get("addr:housenumber"), "street": t.get("addr:street"),
            "min_h": min_h, "part": part, "storefront": bool(shop or amenity in ("restaurant", "cafe", "bar", "fast_food", "bank", "pharmacy"))}


def attach_pois(buildings, nodes):
    for n in nodes.values():
        t = n.get("tags") or {}
        if not (t.get("shop") or t.get("office") or t.get("amenity") in ("restaurant", "cafe", "bar", "fast_food", "bank", "pharmacy")):
            continue
        x, z = ll_to_local(n["lon"], n["lat"])
        best, dist = None, 14
        for b in buildings:
            if b.get("part"):
                continue
            c = b["g"].centroid
            d = ((c.x - float(x)) ** 2 + (c.y - float(z)) ** 2) ** 0.5
            if d < dist and (b["g"].contains(Point(float(x), float(z))) or d < 8):
                best, dist = b, d
        if not best:
            continue
        if t.get("shop") and not best.get("shop"):
            best["shop"] = t.get("shop")
        if t.get("amenity") and not best.get("amenity"):
            best["amenity"] = t.get("amenity")
        if t.get("office") and not best.get("office"):
            best["office"] = t.get("office")
        if (t.get("name") or t.get("brand")) and not best.get("name"):
            best["name"] = t.get("name") or t.get("brand")
        best["storefront"] = True
        if best.get("cls") in (None, "yes"):
            best["cls"] = "office" if t.get("office") else "retail" if t.get("shop") else "commercial"


def replace_outlines_with_parts(buildings):
    parts = [b for b in buildings if b.get("part")]
    if not parts:
        return
    drop = set()
    for outline in buildings:
        if outline.get("part"):
            continue
        kids = [p for p in parts if outline["g"].contains(p["g"].centroid) or p["g"].contains(outline["g"].centroid)]
        if not kids:
            continue
        cover = sum(p["g"].area for p in kids)
        if cover < outline["g"].area * 0.35 and len(kids) < 2:
            continue
        drop.add(id(outline))
        for p in kids:
            for key in ("cls", "material", "osm_material", "colour", "roof_colour", "roof_material", "roof_shape", "shop", "amenity", "office", "name", "brand", "n"):
                if not p.get(key) and outline.get(key):
                    p[key] = outline[key]
            if outline.get("storefront"):
                p["storefront"] = True
    if drop:
        buildings[:] = [b for b in buildings if id(b) not in drop]


def occupancy_look(occ: str, prim: str) -> dict:
    o = (occ or "").lower()
    p = (prim or "").lower()
    t = f"{o} {p}"
    if not t.strip() or "unclassified" in t:
        return {"cls": "yes"}
    if "industrial" in o or "warehouse" in t or "manufactur" in t:
        return {"cls": "industrial"}
    if "education" in o or "school" in t or "college" in t or "university" in t:
        return {"cls": "school"}
    if "assembly" in o or "church" in t or "worship" in t:
        return {"cls": "church" if "church" in t or "worship" in t else "civic"}
    if "government" in o or "emergency" in t:
        return {"cls": "civic"}
    if "multi" in t or "apartment" in t:
        return {"cls": "apartments"}
    if "lodging" in t or "hotel" in t or "motel" in t:
        return {"cls": "hotel"}
    if "residential" in o or "dwelling" in t or "mobile" in t:
        return {"cls": "house"}
    if "restaurant" in t or "food" in t:
        return {"cls": "commercial", "amenity": "restaurant", "storefront": True}
    if "retail" in t or "wholesale" in t:
        return {"cls": "retail", "shop": "yes", "storefront": True}
    if "professional" in t or "office" in t or "clinic" in t or "medical" in t:
        return {"cls": "office", "office": "yes"}
    if "parking" in t:
        return {"cls": "commercial"}
    if "commercial" in o or "entertainment" in t or "theater" in t or "theatre" in t:
        return {"cls": "commercial", "storefront": True}
    if "agriculture" in o:
        return {"cls": "farm"}
    return {"cls": "yes"}


def kind_of(occ: str, prim: str) -> str:
    return occupancy_look(occ, prim).get("cls") or "yes"


def apply_occupancy(b, look):
    if (not b.get("cls") or b.get("cls") == "yes") and look.get("cls") not in (None, "yes"):
        b["cls"] = look["cls"]
    if look.get("shop") and not b.get("shop"):
        b["shop"] = look["shop"]
    if look.get("amenity") and not b.get("amenity"):
        b["amenity"] = look["amenity"]
    if look.get("office") and not b.get("office"):
        b["office"] = look["office"]
    if look.get("storefront") and not b.get("storefront"):
        b["storefront"] = True
