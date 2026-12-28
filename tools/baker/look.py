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
        print("NAIP sampled", src, img.size)
    else:
        print("NAIP unavailable; using OSM / regional palettes")
    heights = load_overture_heights(cache, west, south, east, north)
    if heights:
        apply_heights(parsed, heights)
        print("Overture heights", len(heights))
    try:
        fps = fetch.fetch_footprints(west, south, east, north, cache)
        apply_fema_heights(parsed, fps)
    except Exception as e:
        print("FEMA height match skipped:", e)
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
        try:
            r = fetch.get(NAIP, params={
                "bbox": f"{west},{south},{east},{north}", "bboxSR": "4326", "imageSR": "4326",
                "size": f"{cols},{rows}", "format": "jpg", "f": "image",
            }, timeout=40)
        except Exception:
            r = fetch.get(USGS_IMAGERY, params={
                "bbox": f"{west},{south},{east},{north}", "bboxSR": "4326", "imageSR": "4326",
                "size": f"{cols},{rows}", "format": "jpg", "f": "image",
            }, timeout=40)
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
        pix = band.reshape(-1, 3).astype(np.float32)
        lum = pix @ [0.3, 0.59, 0.11]
        keep = pix[(lum >= 55) & (lum <= 220) & ~((pix[:, 2] > pix[:, 0] + 18) & (pix[:, 2] > pix[:, 1] + 8)) & ~((pix[:, 1] > pix[:, 0] + 16) & (pix[:, 1] > pix[:, 2] + 10))]
        if len(keep) < 12:
            continue
        rgb = np.median(keep, axis=0)
        if float(np.asarray(rgb) @ [0.3, 0.59, 0.11]) < 55:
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


def apply_facades(parsed, cues):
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
        if best is not None and not best.get("colour"):
            best["wall_colour"] = cue["hex"]
            best["colour"] = cue["hex"]
            taken.add(best_i)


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
    # If NLCD is missing, keep photo colour pulled toward the sampled ground, not a universal lawn.
    return rgb * 0.55 + np.array([110, 112, 78], np.float32) * 0.45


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
