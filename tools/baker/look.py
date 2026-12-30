"""Bake-time appearance from open / public-domain sources. Never writes photo textures."""
from __future__ import annotations

import io
import json
import math
import os

import numpy as np
from PIL import Image

import fetch, frame

NAIP = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage"
USDA_NAIP = "https://apps.geo.fpac.usda.gov/geo-imagery/rest/services/naip/conus_naip/ImageServer/exportImage"
USGS_IMAGERY = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/export"
NLCD_WMS = "https://www.mrlc.gov/geoserver/mrlc_display/NLCD_2021_Land_Cover_L48/wms"
CANOPY_WMS = "https://www.mrlc.gov/geoserver/ows"
KARTA = [
    "https://api.kartaview.org/2.0/photo/",
]
COMMONS = "https://commons.wikimedia.org/w/api.php"
OVERTURE = "https://overturemaps-us-west-2.s3.amazonaws.com/release/2025-01-22.0/theme=buildings/type=building"


def enrich(parsed, cache, west, south, east, north, look="mixed"):
    """Attach wall/roof hex colours and any reachable height cues. Missing sources fall back quietly."""
    img, src = load_naip(cache, west, south, east, north)
    if img is not None:
        sample_roofs(parsed, img, west, south, east, north)
        parsed["_naip"] = src
        parsed["_naip_img"] = img
        parsed["_naip_bbox"] = (west, south, east, north)
        print("NAIP sampled", src, img.size)
    else:
        print("NAIP unavailable; using OSM / regional palettes")
    overture = load_overture(cache, west, south, east, north)
    if overture:
        apply_overture(parsed, overture, look)
        print("Overture buildings", len(overture.get("buildings") or []), "parts", len(overture.get("parts") or []))
    try:
        fps = fetch.fetch_footprints(west, south, east, north, cache)
        apply_fema_heights(parsed, fps)
    except Exception as e:
        print("FEMA height match skipped:", e)
    places = load_places(cache, west, south, east, north)
    if places:
        added = apply_places(parsed, places)
        print("Overture places", len(places), "storefronts", added)
    facades = sample_facades(cache, west, south, east, north)
    if facades:
        apply_facades(parsed, facades, look)
        print("street-level facade cues", len(facades))
    mapillary = sample_mapillary(cache, west, south, east, north)
    if mapillary:
        apply_mapillary(parsed, mapillary, look)
        print("Mapillary cues", len(mapillary.get("cues") or []), "features", len(mapillary.get("marks") or []) + len(mapillary.get("lamps") or []) + len(mapillary.get("benches") or []))
    neighbour_defaults(parsed)
    regional_defaults(parsed, look)
    return parsed


def load_naip(cache, west, south, east, north):
    path = os.path.join(cache, "naip.jpg")
    meta = os.path.join(cache, "naip.json")
    if os.path.exists(path) and os.path.getsize(path) > 200:
        return Image.open(path).convert("RGB"), "cached NAIP"
    cols = max(64, min(1400, int((east - west) * 111320 * math.cos(math.radians((south + north) / 2)) / 0.6)))
    rows = max(64, min(1400, int((north - south) * 110540 / 0.6)))
    try:
        params = {
            "bbox": f"{west},{south},{east},{north}", "bboxSR": "4326", "imageSR": "4326",
            "size": f"{cols},{rows}", "format": "jpg", "f": "image",
        }
        try:
            r = fetch.get(USDA_NAIP, params=params, timeout=25)
        except Exception:
            try:
                r = fetch.get(NAIP, params=params, timeout=40)
            except Exception:
                r = fetch.get(USGS_IMAGERY, params=params, timeout=40)
        if r.content[:3] != b"\xff\xd8\xff" and r.content[:8] != b"\x89PNG\r\n\x1a\n":
            print("NAIP response was not an image")
            return None, None
        os.makedirs(cache, exist_ok=True)
        open(path, "wb").write(r.content)
        json.dump({"west": west, "south": south, "east": east, "north": north, "cols": cols, "rows": rows}, open(meta, "w"))
        return Image.open(io.BytesIO(r.content)).convert("RGB"), "USGS NAIP/Imagery"
    except Exception as e:
        print("NAIP fetch failed:", e)
        return None, None


def sample_roofs(parsed, img, west, south, east, north):
    px = np.asarray(img)
    h, w = px.shape[:2]

    def xy(lon, lat):
        u = (lon - west) / max(east - west, 1e-9) * (w - 1)
        v = (north - lat) / max(north - south, 1e-9) * (h - 1)
        return u, v

    for b in parsed["buildings"]:
        g = b["g"]
        if g.is_empty:
            continue
        # Sample the inner roof, away from walls and shadow at the eaves.
        inner = g.buffer(-1.1)
        if inner.is_empty:
            inner = g
        minx, minz, maxx, maxz = inner.bounds
        cols, rows = [], []
        for x in np.linspace(minx, maxx, 7):
            for z in np.linspace(minz, maxz, 7):
                if not inner.contains(shapely_point(x, z)):
                    continue
                lon, lat = frame.local_to_ll(x, z)
                u, v = xy(float(lon), float(lat))
                iu, iv = int(round(u)), int(round(v))
                if 0 <= iu < w and 0 <= iv < h:
                    cols.append(px[iv, iu])
        if len(cols) < 4:
            continue
        rgb = np.median(np.asarray(cols), axis=0)
        # Drop the darkest samples: they are usually shade, not the roof itself.
        arr = np.asarray(cols, float)
        lum = arr @ [0.3, 0.59, 0.11]
        keep = arr[lum >= np.percentile(lum, 35)]
        if len(keep):
            rgb = np.median(keep, axis=0)
        hexc = quantize(rgb)
        if not b.get("roof_colour"):
            b["roof_colour"] = hexc
        if not b.get("colour"):
            # Walls are rarely the roof colour; keep a lifted, desaturated cousin and reject near-black samples.
            wall = np.clip(rgb * 0.35 + np.array([168, 154, 136]) * 0.65, 0, 255)
            if float(wall @ [0.3, 0.59, 0.11]) >= 70:
                b["wall_colour"] = quantize(wall)


def shapely_point(x, z):
    from shapely.geometry import Point
    return Point(x, z)


def load_overture(cache, west, south, east, north):
    path = os.path.join(cache, "overture_attrs.json")
    if os.path.exists(path) and os.path.getsize(path) > 2:
        return json.load(open(path))
    script = os.path.join(os.path.dirname(__file__), "overture.mjs")
    try:
        import subprocess
        subprocess.run(["node", script, str(west), str(south), str(east), str(north), path], check=True, timeout=90)
        if os.path.exists(path):
            return json.load(open(path))
    except Exception as e:
        print("Overture lookup failed:", e)
    return None


HOUSE = {"house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "cabin", "hut", "farm"}
SKIP_HOST = {"church", "cathedral", "chapel", "school", "university", "kindergarten", "industrial", "warehouse", "apartments", "shed", "garage", "garages", "roof"}


def load_places(cache, west, south, east, north):
    path = os.path.join(cache, "overture_places.json")
    if os.path.exists(path) and os.path.getsize(path) > 2:
        data = json.load(open(path))
        return data.get("places") or []
    script = os.path.join(os.path.dirname(__file__), "places.mjs")
    try:
        import subprocess
        subprocess.run(["node", script, str(west), str(south), str(east), str(north), path], check=True, timeout=90)
        if os.path.exists(path):
            return json.load(open(path)).get("places") or []
    except Exception as e:
        print("Overture places lookup failed:", e)
    return []


def place_kind(category, basic=None):
    c = f"{category or ''} {basic or ''}".lower()
    if not c.strip():
        return {"cls": "commercial", "storefront": True}
    if any(word in c for word in ("parking", "landmark", "cemetery", "city_hall", "school", "university", "church", "hospital")) and "pharmacy" not in c and "clinic" not in c:
        return {"cls": "commercial", "storefront": False}
    if any(word in c for word in ("bank", "credit_union")):
        return {"amenity": "bank", "cls": "commercial", "storefront": True}
    if "pharmacy" in c or "drugstore" in c:
        return {"amenity": "pharmacy", "shop": "chemist", "cls": "retail", "storefront": True}
    if "cafe" in c or "coffee" in c:
        return {"amenity": "cafe", "cls": "commercial", "storefront": True}
    if any(word in c for word in ("fast_food", "burger", "taco", "pizza")):
        return {"amenity": "fast_food", "cls": "commercial", "storefront": True}
    if "bakery" in c:
        return {"shop": "bakery", "cls": "retail", "storefront": True}
    if any(word in c for word in ("restaurant", "sushi", "diner", "bistro", "food_and_drink")):
        return {"amenity": "restaurant", "cls": "commercial", "storefront": True}
    if any(word in c for word in ("real_estate", "insurance", "lawyer", "financial", "accountant")):
        return {"office": category or "yes", "cls": "office", "storefront": False}
    if any(word in c for word in ("store", "shop", "market", "retail", "clothing", "beauty", "salon", "spa", "nail", "grocery", "supermarket")):
        return {"shop": category or "yes", "cls": "retail", "storefront": True}
    return {"shop": category or None, "cls": "commercial", "storefront": True}


def apply_places(parsed, places):
    from shapely.geometry import Point
    buildings = parsed.get("buildings") or []
    shops = parsed.setdefault("shops", [])
    osm_hosts = set()
    for shop in shops:
        host = host_place_building(shop["x"], shop["z"], buildings)
        if host:
            osm_hosts.add(host.get("id"))
    for b in buildings:
        if str(b.get("name") or b.get("brand") or "").strip():
            osm_hosts.add(b.get("id"))
    grouped = {}
    for hit in places:
        kind = place_kind(hit.get("category"), hit.get("basic"))
        if not kind or not kind.get("storefront"):
            continue
        x, z = frame.ll_to_local(hit["lon"], hit["lat"])
        host = host_place_building(float(x), float(z), buildings)
        if not host or host.get("id") in osm_hosts:
            continue
        grouped.setdefault(host.get("id"), {"b": host, "places": []})["places"].append({**hit, "x": float(x), "z": float(z)})
    added = 0
    for group in grouped.values():
        b = group["b"]
        rows = sorted(group["places"], key=lambda h: -(h.get("confidence") or 0))
        used = {str(s.get("name") or "").strip().lower() for s in shops}
        for hit in rows:
            key = str(hit.get("name") or "").strip().lower()
            if not key or key in used:
                continue
            if str(b.get("name") or b.get("brand") or "").strip().lower() == key:
                continue
            shops.append({"x": hit["x"], "z": hit["z"], "name": hit["name"]})
            used.add(key)
            added += 1
        best = rows[0]
        kind = place_kind(best.get("category"), best.get("basic"))
        if not kind:
            continue
        if kind.get("shop") and not b.get("shop"):
            b["shop"] = kind["shop"]
        if kind.get("amenity") and not b.get("amenity"):
            b["amenity"] = kind["amenity"]
        if kind.get("office") and not b.get("office"):
            b["office"] = kind["office"]
        if kind.get("cls") and b.get("cls") in (None, "yes"):
            b["cls"] = kind["cls"]
        if kind.get("storefront") and not b.get("storefront"):
            b["storefront"] = True
        if not b.get("name") and len(rows) == 1:
            b["name"] = best.get("name")
        if not b.get("brand") and best.get("brand") and len(rows) == 1:
            b["brand"] = best.get("brand")
    return added


def host_place_building(x, z, buildings):
    from shapely.geometry import Point
    best, best_d = None, 22
    pt = Point(x, z)
    for b in buildings:
        if b.get("part"):
            continue
        cls = b.get("cls") or "yes"
        if cls in HOUSE or (cls in SKIP_HOST and not b.get("shop") and not b.get("storefront")):
            continue
        area = float(b["g"].area)
        commercial = bool(b.get("shop") or b.get("storefront") or cls in ("retail", "commercial", "supermarket", "office") or (b.get("amenity") or "") in ("restaurant", "cafe", "fast_food", "bank", "pharmacy"))
        if not commercial and not (cls == "yes" and area >= 180):
            continue
        inside = b["g"].contains(pt) or b["g"].distance(pt) < 1.2
        d = 0 if inside else b["g"].centroid.distance(pt)
        if not inside and d > (18 if commercial else 12):
            continue
        if d < best_d:
            best, best_d = b, d
    return best


def mapillary_token():
    return (os.environ.get("MAPILLARY_TOKEN") or "").strip()


def sample_mapillary(cache, west, south, east, north):
    token = mapillary_token()
    if not token:
        return None
    path = os.path.join(cache, "mapillary.json")
    if os.path.exists(path) and os.path.getsize(path) > 2:
        return json.load(open(path))
    bbox = clamp_mapillary_bbox(west, south, east, north)
    cues, marks, lamps, benches = [], [], [], []
    try:
        images = mapillary_get(token, "images", {
            "fields": "id,thumb_256_url,computed_geometry,compass_angle",
            "bbox": bbox, "limit": 18,
        })
        for row in (images.get("data") or [])[:12]:
            url = row.get("thumb_256_url")
            coords = ((row.get("computed_geometry") or {}).get("coordinates") or [])
            if not url or len(coords) < 2:
                continue
            try:
                r = fetch.get(url, timeout=20)
                im = Image.open(io.BytesIO(r.content)).convert("RGB")
            except Exception:
                continue
            cue = read_facade(im)
            if not cue:
                continue
            cues.append({"lat": float(coords[1]), "lon": float(coords[0]), "src": "mapillary", **cue})
            if len(cues) >= 10:
                break
    except Exception as e:
        print("Mapillary images skipped:", e)
    try:
        feats = mapillary_get(token, "map_features", {
            "fields": "id,object_value,geometry",
            "bbox": bbox, "limit": 180,
            "object_values": "regulatory--stop,regulatory--maximum-speed-limit*,object--street-light,object--fire-hydrant,object--bench",
        })
        for row in feats.get("data") or []:
            coords = ((row.get("geometry") or {}).get("coordinates") or [])
            if len(coords) < 2:
                continue
            x, z = frame.ll_to_local(float(coords[0]), float(coords[1]))
            value = str(row.get("object_value") or "").lower()
            if "stop" in value and "regulatory" in value:
                marks.append({"kind": "stop", "x": float(x), "z": float(z)})
            elif "speed-limit" in value or "maximum-speed-limit" in value:
                digits = "".join(ch for ch in value if ch.isdigit())
                marks.append({"kind": "speed", "x": float(x), "z": float(z), "text": digits or None})
            elif "street-light" in value or "street_light" in value:
                lamps.append((float(x), float(z)))
            elif "hydrant" in value:
                marks.append({"kind": "hydrant", "x": float(x), "z": float(z)})
            elif "bench" in value:
                benches.append((float(x), float(z)))
    except Exception as e:
        print("Mapillary features skipped:", e)
    data = {"cues": cues, "marks": marks, "lamps": lamps, "benches": benches}
    os.makedirs(cache, exist_ok=True)
    json.dump(data, open(path, "w"))
    return data


def apply_mapillary(parsed, hit, look="mixed"):
    apply_facades(parsed, hit.get("cues") or [], look)
    for mark in hit.get("marks") or []:
        if any(m.get("kind") == mark.get("kind") and (m["x"] - mark["x"]) ** 2 + (m["z"] - mark["z"]) ** 2 < 12 ** 2 for m in parsed.get("marks") or []):
            continue
        parsed.setdefault("marks", []).append(mark)
    for x, z in hit.get("lamps") or []:
        if any((lx - x) ** 2 + (lz - z) ** 2 < 10 ** 2 for lx, lz in parsed.get("lamps") or []):
            continue
        parsed.setdefault("lamps", []).append((x, z))
    for x, z in hit.get("benches") or []:
        if any((bx - x) ** 2 + (bz - z) ** 2 < 8 ** 2 for bx, bz in parsed.get("benches") or []):
            continue
        parsed.setdefault("benches", []).append((x, z))


def mapillary_get(token, path, params):
    q = dict(params)
    r = fetch.SESSION.get(f"https://graph.mapillary.com/{path}", params=q, headers={"Authorization": f"OAuth {token}"}, timeout=20)
    if r.status_code != 200:
        return {}
    return r.json()


def clamp_mapillary_bbox(west, south, east, north):
    w, s, e, n = west, south, east, north
    while max(0, e - w) * max(0, n - s) >= 0.0095:
        cx, cy = (w + e) / 2, (s + n) / 2
        w, e = cx - (cx - w) * 0.85, cx + (e - cx) * 0.85
        s, n = cy - (cy - s) * 0.85, cy + (n - cy) * 0.85
    return f"{w},{s},{e},{n}"


def apply_overture(parsed, overture, look="mixed"):
    hits = overture.get("buildings") or []
    parts = overture.get("parts") or []
    for b in parsed["buildings"]:
        best = nearest_hit(b, hits)
        if not best:
            continue
        if not b.get("h") and isinstance(best.get("h"), (int, float)) and best["h"] > 2:
            b["h"] = float(best["h"])
        if not b.get("n") and best.get("n"):
            b["n"] = best["n"]
        for src, dst in (("roof_shape", "roof_shape"), ("roof_material", "roof_material"), ("material", "material"), ("cls", "cls"), ("subtype", "subtype")):
            if best.get(src) and (not b.get(dst) or (dst == "cls" and b.get("cls") in (None, "yes"))):
                if dst == "material" and look == "adobe" and "glass" in str(best.get("material") or "").lower() and not b.get("material"):
                    continue
                b[dst] = best[src] if dst != "cls" else overture_class(best.get("cls"), best.get("subtype")) or b.get("cls")
                if dst == "roof_shape":
                    b["roof_tagged"] = True
        if best.get("colour") and not b.get("colour"):
            b["colour"] = best["colour"]
            b["wall_colour"] = str(best["colour"]).lstrip("#")
        if best.get("roof_colour") and not b.get("roof_colour"):
            b["roof_colour"] = str(best["roof_colour"]).lstrip("#")
        if best.get("roof_height") and not b.get("roof_height"):
            b["roof_height"] = best["roof_height"]
        if best.get("min_h") and not b.get("min_h"):
            b["min_h"] = best["min_h"]
    if parts:
        apply_overture_parts(parsed, parts)


def nearest_hit(b, hits):
    c = b["g"].centroid
    lon, lat = frame.local_to_ll(c.x, c.y)
    best, dist = None, 16
    for h in hits:
        d = math.hypot((h["lon"] - float(lon)) * 85000, (h["lat"] - float(lat)) * 111000)
        if d < dist:
            best, dist = h, d
    return best


def overture_class(cls, subtype):
    c = (cls or "").lower()
    s = (subtype or "").lower()
    if c in ("house", "detached", "bungalow"):
        return "house"
    if c in ("apartments", "dormitory"):
        return "apartments"
    if c in ("retail", "supermarket"):
        return "retail"
    if c in ("office", "commercial", "hotel", "warehouse", "industrial", "school"):
        return c
    if s == "residential":
        return "house"
    if s in ("commercial", "industrial", "education"):
        return "school" if s == "education" else s
    return c or None


def apply_overture_parts(parsed, parts):
    from shapely.geometry import Polygon
    extra = []
    drop = set()
    for b in parsed["buildings"]:
        if b.get("part"):
            continue
        kids = []
        for p in parts:
            ring = p.get("ring") or []
            if len(ring) < 3:
                continue
            lon = [q[0] for q in ring]
            lat = [q[1] for q in ring]
            x, z = frame.ll_to_local(np.array(lon), np.array(lat))
            g = Polygon(np.column_stack([x, z])).buffer(0)
            if g.is_empty:
                continue
            if b["g"].contains(g.centroid) or g.contains(b["g"].centroid):
                kids.append((p, g))
        if not kids:
            continue
        cover = sum(g.area for _, g in kids)
        if cover < b["g"].area * 0.35 and len(kids) < 2:
            continue
        drop.add(id(b))
        for i, (p, g) in enumerate(kids):
            extra.append({
                **{k: b.get(k) for k in ("cls", "name", "brand", "colour", "roof_colour", "roof_shape", "material", "roof_material", "shop", "amenity", "office", "cuisine", "storefront", "n")},
                "id": f"{b['id']}p{i}", "g": g, "h": p.get("h") or b.get("h"), "part": True,
                "min_h": p.get("min_h") or 0, "material": p.get("material") or b.get("material"),
                "colour": p.get("colour") or b.get("colour"), "roof_shape": p.get("roof_shape") or b.get("roof_shape"),
                "roof_colour": (str(p.get("roof_colour")).lstrip("#") if p.get("roof_colour") else b.get("roof_colour")),
                "roof_material": p.get("roof_material") or b.get("roof_material"),
            })
    if drop:
        parsed["buildings"] = [b for b in parsed["buildings"] if id(b) not in drop] + extra


def apply_fema_heights(parsed, footprints):
    """Copy FEMA HEIGHT onto overlapping OSM buildings that have no height yet."""
    feats = footprints.get("features") or []
    if not feats:
        return
    pts = []
    for f in feats:
        props = f.get("properties") or {}
        h = props.get("HEIGHT")
        geom = f.get("geometry") or {}
        if not isinstance(h, (int, float)) or h <= 2:
            continue
        coords = None
        if geom.get("type") == "Polygon" and geom.get("coordinates"):
            ring = geom["coordinates"][0]
            coords = (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
        if coords:
            pts.append((coords[0], coords[1], float(h) if h < 80 else float(h) * 0.3048))
    for b in parsed["buildings"]:
        if b.get("h"):
            continue
        c = b["g"].centroid
        lon, lat = frame.local_to_ll(c.x, c.y)
        best, dist = None, 16
        for plon, plat, ht in pts:
            d = math.hypot((plon - float(lon)) * 85000, (plat - float(lat)) * 111000)
            if d < dist:
                best, dist = ht, d
        if best:
            b["h"] = best


def sample_facades(cache, west, south, east, north):
    path = os.path.join(cache, "facades.json")
    if os.path.exists(path) and os.path.getsize(path) > 2:
        return json.load(open(path))
    photos = panoramax_photos(south, west, north, east) or kartaview_photos(south, west, north, east) or commons_photos((south + north) / 2, (west + east) / 2) or opentrailview_photos((south + north) / 2, (west + east) / 2)
    cues = []
    for ph in photos[:40]:
        url = ph.get("thumb") or ph.get("url") or ph.get("fileurlTh") or ph.get("imageThUrl")
        if not url:
            continue
        try:
            r = fetch.get(url, timeout=30)
            im = Image.open(io.BytesIO(r.content)).convert("RGB")
        except Exception:
            continue
        cue = read_facade(im)
        if not cue:
            continue
        cues.append({"lat": ph["lat"], "lon": ph["lon"], "src": ph.get("src"), **cue})
    json.dump(cues, open(path, "w"))
    return cues


def panoramax_photos(south, west, north, east):
    for api in ("https://api.panoramax.xyz/api", "https://panoramax.openstreetmap.fr/api"):
        try:
            r = fetch.SESSION.get(f"{api}/search", params={"bbox": f"{west},{south},{east},{north}", "limit": 18}, timeout=20)
            if r.status_code != 200:
                print("Panoramax failed:", r.status_code, api)
                continue
            out = []
            for f in (r.json().get("features") or [])[:16]:
                coords = (f.get("geometry") or {}).get("coordinates") or []
                assets = f.get("assets") or {}
                url = (assets.get("sd") or {}).get("href") or (assets.get("thumb") or {}).get("href")
                if len(coords) >= 2 and url:
                    out.append({"lat": float(coords[1]), "lon": float(coords[0]), "thumb": url, "src": "panoramax"})
            if out:
                print("Panoramax photos", len(out))
                return out
        except Exception as e:
            print("Panoramax failed:", e)
    return []


def read_facade(im):
    arr = np.asarray(im)
    h, w = arr.shape[:2]
    band = arr[int(h * 0.28):int(h * 0.72), int(w * 0.18):int(w * 0.82)]
    if band.size == 0:
        return None
    pix = band.reshape(-1, 3).astype(np.float32)
    lum = pix @ [0.3, 0.59, 0.11]
    keep = pix[(lum >= 55) & (lum <= 220) & ~((pix[:, 2] > pix[:, 0] + 18) & (pix[:, 2] > pix[:, 1] + 8)) & ~((pix[:, 1] > pix[:, 0] + 16) & (pix[:, 1] > pix[:, 2] + 10))]
    if len(keep) < 12:
        return None
    rgb = np.median(keep, axis=0)
    if float(np.asarray(rgb) @ [0.3, 0.59, 0.11]) < 55:
        return None
    brick = np.mean((keep[:, 0] > keep[:, 1] + 12) & (keep[:, 0] > keep[:, 2] + 8) & (lum[:len(keep)] < 170)) if len(keep) else 0
    # Use the kept pixels directly for material shares.
    kl = keep @ [0.3, 0.59, 0.11]
    brick = float(np.mean((keep[:, 0] > keep[:, 1] + 12) & (keep[:, 0] > keep[:, 2] + 8) & (kl < 170)))
    glass = float(np.mean((keep[:, 2] > keep[:, 0] + 6) & (np.abs(keep[:, 1] - keep[:, 2]) < 18) & (kl > 90) & (kl < 190)))
    wood = float(np.mean((keep[:, 0] > keep[:, 2] + 10) & (keep[:, 1] > keep[:, 2]) & (kl > 70) & (kl < 160)))
    metal = float(np.mean((np.abs(keep[:, 0] - keep[:, 1]) < 10) & (np.abs(keep[:, 1] - keep[:, 2]) < 10) & (kl > 100) & (kl < 190)))
    material = "brick" if brick > 0.28 else "glass" if glass > 0.34 else "wood" if wood > 0.30 else "metal" if metal > 0.42 else "stucco"
    mid = arr[int(h * 0.34):int(h * 0.58), int(w * 0.18):int(w * 0.82)]
    dark = 0
    cols = 0
    if mid.size:
        ml = mid.astype(np.float32) @ [0.3, 0.59, 0.11]
        for x in range(0, ml.shape[1], 4):
            cols += 1
            if float(np.mean(ml[:, x] < 70)) > 0.28:
                dark += 1
    rhythm = dark / cols if cols else 0
    win = "curtain" if material == "glass" or rhythm > 0.42 else "ribbon" if rhythm > 0.22 else "sash"
    ground = arr[int(h * 0.58):int(h * 0.78), int(w * 0.2):int(w * 0.8)]
    storefront = False
    if ground.size:
        gp = ground.reshape(-1, 3).astype(np.float32)
        gl = gp @ [0.3, 0.59, 0.11]
        storefront = float(np.mean((gl > 70) & (gl < 170) & (gp[:, 2] + 4 >= gp[:, 0]))) > 0.28
    return {"hex": quantize(rgb), "material": material, "win": win, "storefront": storefront}


def kartaview_photos(south, west, north, east):
    lat, lon = (south + north) / 2, (west + east) / 2
    for base in KARTA:
        try:
            r = fetch.SESSION.get(base, params={"lat": lat, "lng": lon, "zoomLevel": 16}, timeout=20)
            if r.status_code != 200:
                print("KartaView failed:", r.status_code, base)
                continue
            js = r.json()
            data = (((js.get("result") or {}).get("data")) or js.get("data") or [])
            out = []
            for p in data:
                plat = float(p.get("lat") or p.get("latitude") or 0)
                plon = float(p.get("lng") or p.get("lon") or p.get("longitude") or 0)
                thumb = p.get("imageThumbs") or {}
                url = None
                if isinstance(thumb, dict):
                    url = thumb.get("large") or thumb.get("medium") or p.get("fileurl")
                url = url or p.get("fileurlTh") or p.get("imageThUrl") or p.get("fileurl") or p.get("imageUrl")
                if plat and plon and url:
                    out.append({"lat": plat, "lon": plon, "thumb": url, "src": "kartaview"})
            if out:
                print("KartaView photos", len(out))
                return out
        except Exception as e:
            print("KartaView failed:", e)
    return []


def opentrailview_photos(lat, lon):
    try:
        r = fetch.SESSION.get(f"https://www.opentrailview.org/panorama/nearby/{lon}/{lat}/8", timeout=12)
        if r.status_code != 200:
            print("OpenTrailView failed:", r.status_code)
            return []
        out = []
        for p in (r.json() or [])[:6]:
            plat = float(p.get("lat") or 0)
            plon = float(p.get("lon") or 0)
            ident = p.get("id")
            if not ident or not plat or not plon:
                continue
            if math.hypot((plon - lon) * 85000, (plat - lat) * 111000) > 450:
                continue
            out.append({"lat": plat, "lon": plon, "thumb": f"https://www.opentrailview.org/panorama/{ident}.r320.jpg", "src": "opentrailview"})
        if out:
            print("OpenTrailView photos", len(out))
        return out
    except Exception as e:
        print("OpenTrailView failed:", e)
        return []


def commons_photos(lat, lon):
    try:
        r = fetch.get(COMMONS, params={
            "action": "query", "format": "json", "generator": "geosearch",
            "ggscoord": f"{lat}|{lon}", "ggsradius": 1000, "ggslimit": 20, "ggsnamespace": 6,
            "prop": "imageinfo|coordinates", "iiprop": "url", "iiurlwidth": 320,
        }, timeout=30)
        pages = (r.json().get("query") or {}).get("pages") or {}
        out = []
        for p in pages.values():
            info = (p.get("imageinfo") or [{}])[0]
            url = info.get("thumburl") or info.get("url")
            c = (p.get("coordinates") or [{}])[0]
            if url:
                out.append({"lat": float(c.get("lat") or lat), "lon": float(c.get("lon") or lon), "thumb": url, "src": "wikimedia"})
        if out:
            print("Wikimedia Commons photos", len(out))
        return out
    except Exception as e:
        print("Wikimedia Commons failed:", e)
        return []


def apply_facades(parsed, cues, look="mixed"):
    taken = set()
    for cue in cues:
        best, dist, best_i = None, 32, -1
        for i, b in enumerate(parsed["buildings"]):
            if i in taken or (b.get("wall_colour") and b.get("colour")):
                continue
            c = b["g"].centroid
            lon, lat = frame.local_to_ll(c.x, c.y)
            d = math.hypot((cue["lon"] - float(lon)) * 85000, (cue["lat"] - float(lat)) * 111000)
            if d < dist:
                best, dist, best_i = b, d, i
        if best is None:
            continue
        taken.add(best_i)
        if not best.get("colour"):
            best["wall_colour"] = cue["hex"]
            best["colour"] = cue["hex"]
        if cue.get("material") and not best.get("material"):
            if not (look == "adobe" and cue.get("material") == "glass"):
                best["material"] = cue["material"]
        if cue.get("win") and not best.get("win"):
            if not (look == "adobe" and cue.get("win") == "curtain" and cue.get("material") != "glass"):
                best["win"] = cue["win"]
        if cue.get("storefront") and not best.get("storefront") and not best.get("shop"):
            best["storefront"] = True


def neighbour_defaults(parsed):
    """Copy missing colour, roof, and height from the nearest building that already has them."""
    buildings = parsed.get("buildings") or []
    cents = []
    for b in buildings:
        g = b.get("g")
        cents.append((g.centroid.x, g.centroid.y) if g is not None and not g.is_empty else (0.0, 0.0))
    filled = 0
    for i, b in enumerate(buildings):
        for key in ("roof_colour", "wall_colour", "colour", "material", "roof_shape", "h"):
            if b.get(key):
                continue
            best, dist = None, 86
            for j, o in enumerate(buildings):
                if i == j or not o.get(key):
                    continue
                d = math.hypot(cents[j][0] - cents[i][0], cents[j][1] - cents[i][1])
                if d < dist:
                    best, dist = o, d
            if best:
                b[key] = best.get(key)
                filled += 1
    return filled


def regional_defaults(parsed, look):
    roofs = {
        "adobe": "b08968",
        "clapboard": "5c534c",
        "brick": "6a4038",
        "mixed": "6b5a4c",
    }
    walls = {
        "adobe": "c4a882",
        "clapboard": "d9d2bd",
        "brick": "8a5546",
        "mixed": "cbbfa8",
    }
    for b in parsed["buildings"]:
        infer_building(b, look)
        tagged = str(b.get("osm_material") or "").lower()
        if look == "adobe" and "glass" in str(b.get("material") or "").lower() and "glass" not in tagged:
            b["material"] = "adobe"
            if b.get("win") in ("curtain", "ribbon"):
                b["win"] = "sash"
        if not b.get("roof_colour"):
            mat = (b.get("roof_material") or "").lower()
            if "tile" in mat or "clay" in mat:
                b["roof_colour"] = "a3533a"
            elif "metal" in mat:
                b["roof_colour"] = "8a8d8c"
            elif look == "adobe":
                b["roof_colour"] = roofs["adobe"]
            else:
                b["roof_colour"] = roofs.get(look, roofs["mixed"])
        if not b.get("wall_colour") and not b.get("colour"):
            mat = (b.get("material") or "").lower()
            palettes = {
                "adobe": ["c4a882", "d2b48c", "cbb892", "b8956a", "d8c4a0"],
                "clapboard": ["e4e0d4", "d9d2bd", "c3cbc8", "cbbfa8", "efece2"],
                "brick": ["8a5546", "7d4f43", "945f4c", "d9d2bd"],
                "mixed": ["efe6d4", "e4d3b4", "d9c4a0", "cbb892", "c5c0a8", "d8cfc0", "d2b8a0", "e8dcc8"],
            }
            pick = palettes.get(look, palettes["mixed"])
            tone = pick[stable_index(b.get("id"), len(pick))]
            if "brick" in mat:
                b["wall_colour"] = "8a5546"
                b["material"] = b.get("material") or "brick"
            elif "wood" in mat:
                b["wall_colour"] = "d9d2bd"
            elif look == "adobe" or "adobe" in mat or "stucco" in mat:
                b["wall_colour"] = palettes["adobe"][stable_index(b.get("id"), len(palettes["adobe"]))]
                b["material"] = b.get("material") or "stucco"
            else:
                b["wall_colour"] = tone


def infer_building(b, look):
    area = float(b["g"].area) if b.get("g") is not None else 0
    h = b.get("h") or ((b.get("n") or 0) * 3.1) or 0
    cls = b.get("cls") or "yes"
    if cls in (None, "yes"):
        if b.get("shop") or b.get("amenity") or b.get("office"):
            cls = "office" if b.get("office") else "retail" if b.get("shop") else "commercial"
        elif (b.get("n") or 0) >= 4 or h >= 13 or ((b.get("n") or 0) >= 3 and area > 320):
            cls = "apartments"
        elif area >= 700 and h >= 7:
            cls = "commercial"
        elif area < 70:
            cls = "shed"
        else:
            cls = "house"
        b["cls"] = cls
    if not b.get("material"):
        if cls in ("industrial", "warehouse"):
            b["material"] = "metal" if h >= 8 or area > 600 else "concrete"
        elif look == "adobe":
            b["material"] = "metal" if cls in ("shed", "garage", "garages", "roof") else "adobe"
        elif cls in ("office", "hotel") or (h >= 18 and cls not in ("house", "residential")):
            b["material"] = "glass"
        elif cls in ("commercial", "retail"):
            b["material"] = "glass" if h >= 12 else "stucco" if look in ("adobe", "mixed") else "brick"
        elif cls == "apartments":
            b["material"] = "concrete" if h >= 16 else ("brick" if look == "brick" else "stucco" if look == "adobe" else "wood")
        elif cls in ("church", "school"):
            b["material"] = "stucco" if look == "adobe" else "brick"
        elif cls in ("shed", "garage", "garages", "roof"):
            b["material"] = "metal"
        else:
            b["material"] = "stucco" if look == "adobe" else "wood" if look == "clapboard" else "brick" if look == "brick" else "stucco"
    if not b.get("roof_shape"):
        house = cls in ("house", "detached", "residential", "bungalow", "semidetached_house", "terrace", "yes") and area < 700 and h < 12 and (b.get("n") or 0) < 3
        b["roof_shape"] = "flat" if (not house) and (cls in ("commercial", "retail", "apartments", "industrial", "warehouse", "office", "hotel", "school") or (b.get("n") or 0) >= 3 or h >= 9.5) else "gabled" if cls == "church" else "hip" if look == "adobe" else "gable"
    if not b.get("win"):
        mat = (b.get("material") or "").lower()
        if look == "adobe" and "glass" not in mat:
            b["win"] = "shop" if b.get("shop") or b.get("storefront") else "sparse" if cls in ("industrial", "warehouse") else "sash"
        else:
            b["win"] = "curtain" if "glass" in mat or cls == "office" or h >= 18 else "ribbon" if cls in ("apartments", "hotel") or h >= 11 else "shop" if b.get("shop") or b.get("storefront") else "sparse" if cls in ("industrial", "warehouse") else "sash"


def stable_index(ident, n):
    h = 0
    for c in str(ident or ""):
        h = (h * 31 + ord(c)) & 0xFFFFFFFF
    return h % max(1, n)


def quantize(rgb, step=12):
    v = [int(max(0, min(255, round(float(c) / step) * step))) for c in rgb]
    return "{:02x}{:02x}{:02x}".format(*v)


def ground_tint(cache, west, south, east, north, xs, zs):
    """Optional  ground tint from NAIP, quantized; returns None if imagery is missing."""
    img, _ = load_naip(cache, west, south, east, north)
    if img is None:
        return None
    px = np.asarray(img)
    h, w = px.shape[:2]
    lon, lat = frame.local_to_ll(xs, zs)
    u = np.clip(((lon - west) / max(east - west, 1e-9) * (w - 1)).astype(int), 0, w - 1)
    v = np.clip(((north - lat) / max(north - south, 1e-9) * (h - 1)).astype(int), 0, h - 1)
    rgb = px[v, u].astype(np.float32)
    cover = load_nlcd(cache, west, south, east, north)
    if cover is not None:
        classified = classify_nlcd(cover, west, south, east, north, lon, lat)
        lum = rgb[..., 0] * 0.3 + rgb[..., 1] * 0.59 + rgb[..., 2] * 0.11
        asphalt = (lum < 118) & (np.abs(rgb[..., 0] - rgb[..., 1]) < 16) & (np.abs(rgb[..., 1] - rgb[..., 2]) < 16)
        photo = np.where(asphalt[..., None], classified, rgb)
        mix = photo * 0.28 + classified * 0.72
        return mix
    # If NLCD is missing, keep a stylized cousin of the sample, not a photo texture.
    return stylized_ground(rgb)


def stylized_ground(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lum = r * 0.3 + g * 0.59 + b * 0.11
    out = np.stack([r, g, b], axis=-1).astype(np.float32)
    paved = (np.abs(r - g) < 16) & (np.abs(g - b) < 16) & (lum < 120)
    lawn = (g > r + 8) & (g > b + 4) & (lum > 55)
    dry = (g > r + 2) & (lum > 90) & (lum < 160) & ~lawn
    dirt = (r > g + 6) & (r > b) & (lum > 70) & (lum < 175)
    out[paved] = (118, 118, 114)
    out[lawn & (lum > 120)] = (92, 128, 58)
    out[lawn & (lum <= 120)] = (62, 104, 42)
    out[dry] = (132, 128, 72)
    out[dirt] = (138, 112, 72)
    return out


NLCD_LEGEND = [
    ((70, 107, 159), (48, 78, 92)),
    ((209, 222, 248), (220, 224, 228)),
    ((221, 201, 201), (118, 128, 78)),
    ((216, 147, 130), (112, 122, 74)),
    ((237, 0, 0), (118, 122, 82)),
    ((170, 0, 0), (146, 140, 116)),
    ((179, 172, 159), (168, 150, 118)),
    ((104, 171, 99), (52, 78, 42)),
    ((28, 99, 48), (46, 72, 40)),
    ((181, 201, 142), (62, 86, 48)),
    ((204, 186, 124), (138, 124, 78)),
    ((226, 226, 193), (132, 138, 86)),
    ((219, 216, 61), (142, 148, 72)),
    ((171, 112, 40), (138, 112, 62)),
    ((186, 216, 234), (62, 86, 70)),
    ((112, 163, 186), (70, 96, 88)),
]


def load_nlcd(cache, west, south, east, north):
    path = os.path.join(cache, "nlcd.png")
    if os.path.exists(path) and os.path.getsize(path) > 80:
        return np.asarray(Image.open(path).convert("RGB"))
    try:
        r = fetch.get(NLCD_WMS, params={
            "service": "WMS", "version": "1.1.1", "request": "GetMap",
            "layers": "NLCD_2021_Land_Cover_L48", "styles": "",
            "bbox": f"{west},{south},{east},{north}", "width": 192, "height": 192,
            "srs": "EPSG:4326", "format": "image/png",
        }, timeout=40)
        os.makedirs(cache, exist_ok=True)
        open(path, "wb").write(r.content)
        return np.asarray(Image.open(io.BytesIO(r.content)).convert("RGB"))
    except Exception as e:
        print("NLCD fetch failed:", e)
        return None


def classify_nlcd(img, west, south, east, north, lon, lat):
    h, w = img.shape[:2]
    u = np.clip(((lon - west) / max(east - west, 1e-9) * (w - 1)).astype(int), 0, w - 1)
    v = np.clip(((north - lat) / max(north - south, 1e-9) * (h - 1)).astype(int), 0, h - 1)
    src = img[v, u].astype(np.float32)
    out = np.zeros_like(src)
    legend = np.array([c[0] for c in NLCD_LEGEND], np.float32)
    ground = np.array([c[1] for c in NLCD_LEGEND], np.float32)
    flat = src.reshape(-1, 3)
    d = ((flat[:, None, :] - legend[None, :, :]) ** 2).sum(-1)
    idx = d.argmin(1)
    out = ground[idx].reshape(src.shape)
    return out


def load_canopy(cache, west, south, east, north):
    path = os.path.join(cache, "canopy.png")
    if os.path.exists(path) and os.path.getsize(path) > 80:
        im = Image.open(path)
        return np.asarray(im)
    try:
        r = fetch.get(CANOPY_WMS, params={
            "service": "WMS", "version": "1.1.1", "request": "GetMap",
            "layers": "mrlc_display:nlcd_tcc_conus_2021_v2021-4", "styles": "",
            "bbox": f"{west},{south},{east},{north}", "width": 192, "height": 192,
            "srs": "EPSG:4326", "format": "image/png",
        }, timeout=40)
        os.makedirs(cache, exist_ok=True)
        open(path, "wb").write(r.content)
        return np.asarray(Image.open(io.BytesIO(r.content)))
    except Exception as e:
        print("canopy fetch failed:", e)
        return None
