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
        print("NAIP sampled", src, img.size)
    else:
        print("NAIP unavailable; using OSM / regional palettes")
    heights = load_overture_heights(cache, west, south, east, north)
    if heights:
        apply_heights(parsed, heights)
        print("Overture heights", len(heights))
    facades = sample_facades(cache, west, south, east, north)
    if facades:
        apply_facades(parsed, facades)
        print("street-level facade cues", len(facades))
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
        r = fetch.get(NAIP, params={
            "bbox": f"{west},{south},{east},{north}", "bboxSR": "4326", "imageSR": "4326",
            "size": f"{cols},{rows}", "format": "jpg", "f": "image",
        }, timeout=90)
        if r.content[:3] != b"\xff\xd8\xff" and r.content[:8] != b"\x89PNG\r\n\x1a\n":
            print("NAIP response was not an image")
            return None, None
        os.makedirs(cache, exist_ok=True)
        open(path, "wb").write(r.content)
        json.dump({"west": west, "south": south, "east": east, "north": north, "cols": cols, "rows": rows}, open(meta, "w"))
        return Image.open(io.BytesIO(r.content)).convert("RGB"), "USGS NAIP"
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


def load_overture_heights(cache, west, south, east, north):
    path = os.path.join(cache, "overture_heights.json")
    if os.path.exists(path) and os.path.getsize(path) > 2:
        return json.load(open(path))
    # Public GeoJSON extracts are not hosted as a simple bbox API; try the Overture Maps API if present.
    urls = [
        f"https://api.overturemaps.org/collections/building/items?bbox={west},{south},{east},{north}&limit=2000",
    ]
    feats = []
    for url in urls:
        try:
            r = fetch.SESSION.get(url, timeout=12)
            if r.status_code != 200:
                print("Overture lookup failed:", r.status_code)
                continue
            js = r.json()
            feats = js.get("features") or js.get("buildings") or []
            if feats:
                break
        except Exception as e:
            print("Overture lookup failed:", e)
    out = []
    for f in feats:
        props = f.get("properties") or f
        h = props.get("height") or props.get("num_floors")
        geom = f.get("geometry") or {}
        coords = None
        if geom.get("type") == "Polygon":
            ring = geom["coordinates"][0]
            coords = (sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring))
        if coords and isinstance(h, (int, float)) and h > 1:
            height = float(h) if h > 4 else float(h) * 3.1
            out.append({"lon": coords[0], "lat": coords[1], "h": height})
    json.dump(out, open(path, "w"))
    return out


def apply_heights(parsed, heights):
    if not heights:
        return
    for b in parsed["buildings"]:
        if b.get("h"):
            continue
        c = b["g"].centroid
        lon, lat = frame.local_to_ll(c.x, c.y)
        best, dist = None, 18
        for h in heights:
            d = math.hypot((h["lon"] - float(lon)) * 85000, (h["lat"] - float(lat)) * 111000)
            if d < dist:
                best, dist = h, d
        if best:
            b["h"] = best["h"]


def sample_facades(cache, west, south, east, north):
    path = os.path.join(cache, "facades.json")
    if os.path.exists(path) and os.path.getsize(path) > 2:
        return json.load(open(path))
    photos = kartaview_photos(south, west, north, east) or commons_photos((south + north) / 2, (west + east) / 2)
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
        arr = np.asarray(im)
        h, w = arr.shape[:2]
        # Facades sit in the middle band of a street-level frame; sky and road are ignored.
        band = arr[int(h * 0.28):int(h * 0.72), int(w * 0.18):int(w * 0.82)]
        if band.size == 0:
            continue
        rgb = np.median(band.reshape(-1, 3), axis=0)
        if float(np.asarray(rgb) @ [0.3, 0.59, 0.11]) < 70:
            continue
        cues.append({"lat": ph["lat"], "lon": ph["lon"], "hex": quantize(rgb), "src": ph.get("src")})
    json.dump(cues, open(path, "w"))
    return cues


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


def commons_photos(lat, lon):
    try:
        r = fetch.get(COMMONS, params={
            "action": "query", "format": "json", "generator": "geosearch",
            "ggscoord": f"{lat}|{lon}", "ggsradius": 800, "ggslimit": 12, "ggsnamespace": 6,
            "prop": "imageinfo", "iiprop": "url", "iiurlwidth": 320,
        }, timeout=30)
        pages = (r.json().get("query") or {}).get("pages") or {}
        out = []
        for p in pages.values():
            info = (p.get("imageinfo") or [{}])[0]
            url = info.get("thumburl") or info.get("url")
            if url:
                out.append({"lat": lat, "lon": lon, "thumb": url, "src": "wikimedia"})
        if out:
            print("Wikimedia Commons photos", len(out))
        return out
    except Exception as e:
        print("Wikimedia Commons failed:", e)
        return []


def apply_facades(parsed, cues):
    for b in parsed["buildings"]:
        if b.get("wall_colour") and b.get("colour"):
            continue
        c = b["g"].centroid
        lon, lat = frame.local_to_ll(c.x, c.y)
        best, dist = None, 55
        for cue in cues:
            d = math.hypot((cue["lon"] - float(lon)) * 85000, (cue["lat"] - float(lat)) * 111000)
            if d < dist:
                best, dist = cue, d
        if best and not b.get("colour"):
            b["wall_colour"] = best["hex"]
            b["colour"] = best["hex"]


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
            if "brick" in mat:
                b["wall_colour"] = "8a5546"
                b["material"] = b.get("material") or "brick"
            elif "wood" in mat:
                b["wall_colour"] = "d9d2bd"
            elif look == "adobe" or "adobe" in mat or "stucco" in mat:
                b["wall_colour"] = walls["adobe"]
                b["material"] = b.get("material") or "stucco"
            else:
                b["wall_colour"] = walls.get(look, walls["mixed"])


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
    # Keep the game's illustrated palette: pull photo samples toward lawn / dirt, never paste the photo.
    lawn = np.array([92, 118, 62], np.float32)
    mix = rgb * 0.35 + lawn * 0.65
    return mix
