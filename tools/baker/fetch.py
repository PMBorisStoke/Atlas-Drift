"""Download open survey sources for one bounding box. Everything is cached on disk."""
from __future__ import annotations

import json
import os
import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import requests

UA = "Mozilla/5.0 (compatible; offline-map-baker/1.0)"
SESSION = requests.Session()
SESSION.headers["User-Agent"] = UA

OVERPASS = [
    "https://overpass.osm.ch/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]
TNM = "https://tnmaccess.nationalmap.gov/api/v1/products"
IMAGE = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
FEMA = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query"
MICROSOFT = "https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/MSBFP2/FeatureServer/0/query"
EPT = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public"
EPT_INDEX = "https://raw.githubusercontent.com/hobuinc/usgs-lidar/master/boundaries/resources.geojson"


def get(url: str, **kw) -> requests.Response:
    timeout = kw.pop("timeout", 90)
    last = None
    for i in range(kw.pop("tries", 5)):
        try:
            r = SESSION.get(url, timeout=timeout, **kw)
            if r.status_code in (429, 500, 502, 503, 504):
                last = RuntimeError(f"{url} -> {r.status_code}")
                time.sleep(1.5 * 2**i)
                continue
            r.raise_for_status()
            return r
        except Exception as e:
            last = e
            time.sleep(1.5 * 2**i)
    raise RuntimeError(f"GET failed {url}: {last}")


def post(url: str, **kw) -> requests.Response:
    timeout = kw.pop("timeout", 90)
    last = None
    for i in range(4):
        try:
            r = SESSION.post(url, timeout=timeout, **kw)
            if r.status_code in (429, 500, 502, 503, 504):
                last = RuntimeError(f"{url} -> {r.status_code}")
                time.sleep(1.5 * 2**i)
                continue
            r.raise_for_status()
            return r
        except Exception as e:
            last = e
            time.sleep(1.5 * 2**i)
    raise RuntimeError(f"POST failed {url}: {last}")


def save_json(path: str, obj: Any) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(obj, f)


def load_json(path: str) -> Any:
    with open(path) as f:
        return json.load(f)


def cached(path: str, build):
    if os.path.exists(path) and os.path.getsize(path) > 2:
        return load_json(path) if path.endswith(".json") else path
    val = build()
    if path.endswith(".json"):
        save_json(path, val)
        return val
    return path


def download(url: str, path: str) -> str:
    if os.path.exists(path) and os.path.getsize(path) > 100:
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    size = 0
    if "rockyweb.usgs.gov" in url:
        head = SESSION.head(url, timeout=60)
        if head.ok and head.headers.get("Accept-Ranges") == "bytes":
            size = int(head.headers.get("Content-Length") or 0)
    if size > 4 << 20:
        return download_parts(url, path, size)
    tmp = path + ".part"
    r = get(url, timeout=180, stream=True)
    with open(tmp, "wb") as f:
        for chunk in r.iter_content(1 << 16):
            f.write(chunk)
    os.replace(tmp, path)
    return path


def download_parts(url: str, path: str, size: int, step=4 << 20, workers=8) -> str:
    """rockyweb is slow per connection, so fetch the file in pieces. Pieces survive a restart."""
    folder = path + ".parts"
    os.makedirs(folder, exist_ok=True)

    def piece(a: int) -> str:
        b = min(size, a + step) - 1
        p = os.path.join(folder, str(a))
        if not (os.path.exists(p) and os.path.getsize(p) == b - a + 1):
            r = get(url, timeout=180, headers={"Range": f"bytes={a}-{b}"})
            if r.status_code != 206 or len(r.content) != b - a + 1:
                raise RuntimeError(f"bad piece {a} of {url}: {r.status_code}, {len(r.content)} bytes")
            with open(p + ".tmp", "wb") as f:
                f.write(r.content)
            os.replace(p + ".tmp", p)
        return p

    with ThreadPoolExecutor(workers) as pool:
        pieces = list(pool.map(piece, range(0, size, step)))
    with open(path + ".part", "wb") as out:
        for p in pieces:
            with open(p, "rb") as f:
                shutil.copyfileobj(f, out)
    os.replace(path + ".part", path)
    shutil.rmtree(folder)
    return path


def pick_lidar(items: list, west: float, south: float, east: float, north: float) -> list:
    """Every tile of the newest survey that covers the whole area (or, failing that, the most of it)."""
    n = 40
    surveys: dict[str, dict] = {}
    for it in items:
        url = it.get("downloadLazURL") or it.get("downloadURL") or ""
        bb = it.get("boundingBox") or {}
        if not url.lower().endswith((".laz", ".las")) or not bb:
            continue
        x0, y0, x1, y1 = (float(bb[k]) for k in ("minX", "minY", "maxX", "maxY"))
        if x0 >= east or x1 <= west or y0 >= north or y1 <= south:
            continue
        s = surveys.setdefault(url.rsplit("/", 1)[0], {"date": "", "tiles": {}, "seen": set()})
        s["date"] = max(s["date"], it.get("publicationDate") or "")
        s["tiles"][url] = it
        for i in range(n):
            lon = west + (east - west) * (i + 0.5) / n
            for j in range(n):
                lat = south + (north - south) * (j + 0.5) / n
                if x0 <= lon <= x1 and y0 <= lat <= y1:
                    s["seen"].add((i, j))
    if not surveys:
        return []
    best = max(surveys.values(), key=lambda s: (min(len(s["seen"]) / n**2, 0.97), s["date"]))
    print("lidar survey", best["date"], len(best["tiles"]), "tiles, covers", round(100 * len(best["seen"]) / n**2), "%")
    return list(best["tiles"])


def overpass(south: float, west: float, north: float, east: float, cache: str) -> dict:
    path = os.path.join(cache, "osm.json")
    if os.path.exists(path) and os.path.getsize(path) > 20:
        return load_json(path)
    q = f"""
    [out:json][timeout:90];
    (
      way["highway"]({south},{west},{north},{east});
      way["building"]({south},{west},{north},{east});
      relation["building"]({south},{west},{north},{east});
      way["building:part"]({south},{west},{north},{east});
      relation["building:part"]({south},{west},{north},{east});
      way["barrier"]({south},{west},{north},{east});
      way["amenity"="parking"]({south},{west},{north},{east});
      way["amenity"="fuel"]({south},{west},{north},{east});
      way["leisure"~"park|garden|pitch"]({south},{west},{north},{east});
      way["natural"]({south},{west},{north},{east});
      node["natural"="tree"]({south},{west},{north},{east});
      way["landuse"]({south},{west},{north},{east});
      node["highway"~"crossing|stop|traffic_signals|street_lamp|give_way|turning_circle|turning_loop"]({south},{west},{north},{east});
      node["traffic_sign"]({south},{west},{north},{east});
      node["amenity"~"bench"]({south},{west},{north},{east});
      node["emergency"="fire_hydrant"]({south},{west},{north},{east});
      node["amenity"=" post_box"]({south},{west},{north},{east});
      node["amenity"="post_box"]({south},{west},{north},{east});
      node["addr:housenumber"]({south},{west},{north},{east});
      way["addr:housenumber"]({south},{west},{north},{east});
      nwr["tourism"="artwork"]({south},{west},{north},{east});
      nwr["historic"~"memorial|monument"]({south},{west},{north},{east});
      nwr["amenity"="fountain"]({south},{west},{north},{east});
      way["waterway"~"river|stream|canal|waterfall"]({south},{west},{north},{east});
      node["waterway"="waterfall"]({south},{west},{north},{east});
      nwr["natural"~"hot_spring|geyser"]({south},{west},{north},{east});
    );
    out body;
    >;
    out skel qt;
    """
    # The OSM map API is the most reliable source for a town-sized box.
    try:
        r = get(f"https://api.openstreetmap.org/api/0.6/map?bbox={west},{south},{east},{north}", timeout=90)
        data = osm_xml_to_overpass(r.text)
        if data.get("elements"):
            save_json(path, data)
            print(f"osm from map API: {len(data.get('elements', []))} elements")
            return data
    except Exception as e:
        print("OSM map API failed:", e)
    last = None
    for url in OVERPASS:
        try:
            r = post(url, data={"data": q}, timeout=120)
            data = r.json()
            if not data.get("elements"):
                print(f"overpass {url} returned no elements")
                continue
            save_json(path, data)
            print(f"osm from {url}: {len(data.get('elements', []))} elements")
            return data
        except Exception as e:
            last = e
            print(f"overpass {url} failed: {e}")
    raise RuntimeError(f"OpenStreetMap download failed: {last}")


def osm_xml_to_overpass(xml: str) -> dict:
    import xml.etree.ElementTree as ET

    root = ET.fromstring(xml)
    els = []
    for n in root.findall("node"):
        tags = {t.get("k"): t.get("v") for t in n.findall("tag")}
        el = {"type": "node", "id": int(n.get("id")), "lat": float(n.get("lat")), "lon": float(n.get("lon"))}
        if tags:
            el["tags"] = tags
        els.append(el)
    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        els.append({"type": "way", "id": int(w.get("id")), "nodes": [int(nd.get("ref")) for nd in w.findall("nd")], "tags": tags})
    for rel in root.findall("relation"):
        tags = {t.get("k"): t.get("v") for t in rel.findall("tag")}
        members = [{"type": m.get("type"), "ref": int(m.get("ref")), "role": m.get("role")} for m in rel.findall("member")]
        els.append({"type": "relation", "id": int(rel.get("id")), "members": members, "tags": tags})
    return {"elements": els}


def tnm_products(dataset: str, west: float, south: float, east: float, north: float) -> list[dict]:
    items, offset = [], 0
    while True:
        r = get(TNM, params={"datasets": dataset, "bbox": f"{west},{south},{east},{north}", "max": 50, "offset": offset, "outputFormat": "JSON"}, timeout=120)
        js = r.json()
        batch = js.get("items") or []
        items.extend(batch)
        offset += len(batch)
        if not batch or offset >= int(js.get("total") or 0):
            break
    return items


def fetch_dem_1m(west: float, south: float, east: float, north: float, cache: str) -> list[str]:
    folder = os.path.join(cache, "dem")
    os.makedirs(folder, exist_ok=True)
    try:
        items = tnm_products("Digital Elevation Model (DEM) 1 meter", west, south, east, north)
    except Exception as e:
        print("TNM 1 m DEM lookup failed:", e)
        items = []
    paths, seen = [], set()
    for it in items:
        url = it.get("downloadURL") or ""
        if not url.lower().endswith((".tif", ".tiff")):
            continue
        path = os.path.join(folder, os.path.basename(url))
        if path in seen:
            continue
        seen.add(path)
        try:
            download(url, path)
            paths.append(path)
            print("dem", os.path.basename(path), os.path.getsize(path) // 1024, "KB")
        except Exception as e:
            print("dem download failed", url, e)
    return paths


def fetch_imageserver_dem(west: float, south: float, east: float, north: float, cache: str, cols: int, rows: int) -> str:
    path = os.path.join(cache, "dem_imageserver.tif")
    if os.path.exists(path) and os.path.getsize(path) > 100:
        return path
    r = get(IMAGE, params={
        "bbox": f"{west},{south},{east},{north}", "bboxSR": "4326", "imageSR": "4326",
        "size": f"{cols},{rows}", "format": "tiff", "pixelType": "F32",
        "interpolation": "RSP_BilinearInterpolation", "adjustAspectRatio": "false", "f": "image",
    }, timeout=120)
    os.makedirs(cache, exist_ok=True)
    open(path, "wb").write(r.content)
    print("imageserver dem", cols, "x", rows, os.path.getsize(path) // 1024, "KB")
    return path


def fetch_lidar(west: float, south: float, east: float, north: float, cache: str) -> list[str]:
    folder = os.path.join(cache, "lidar")
    os.makedirs(folder, exist_ok=True)
    paths: list[str] = []
    try:
        items = tnm_products("Lidar Point Cloud (LPC)", west, south, east, north)
    except Exception as e:
        print("TNM LPC lookup failed:", e)
        items = []
    for url in pick_lidar(items, west, south, east, north):
        path = os.path.join(folder, os.path.basename(url))
        try:
            download(url, path)
            paths.append(path)
            print("lidar", os.path.basename(path), os.path.getsize(path) // 1024, "KB")
        except Exception as e:
            print("lidar download failed", url, e)
    if paths:
        return paths
    # Entwine fallback: download ept.json only; the baker samples nodes later if needed.
    try:
        idx_path = os.path.join(cache, "ept_index.geojson")
        if not os.path.exists(idx_path):
            download(EPT_INDEX, idx_path)
        idx = load_json(idx_path)
        cx, cy = (west + east) / 2, (south + north) / 2
        hits = []
        for f in idx.get("features", []):
            b = f.get("bbox") or []
            if len(b) >= 4 and b[0] <= cx <= b[2] and b[1] <= cy <= b[3]:
                hits.append(f)
        hits.sort(key=lambda f: (f["bbox"][2] - f["bbox"][0]) * (f["bbox"][3] - f["bbox"][1]))
        if hits:
            name = hits[0]["properties"].get("name") or hits[0].get("id")
            meta = get(f"{EPT}/{name}/ept.json", timeout=60).json()
            save_json(os.path.join(folder, "ept.json"), {"name": name, "meta": meta})
            print("ept project", name)
    except Exception as e:
        print("EPT lookup failed:", e)
    return paths


def arcgis_rings(west: float, south: float, east: float, north: float, url: str, fields: str) -> list[dict]:
    out = []
    for page in range(8):
        r = get(url, params={
            "where": "1=1", "f": "geojson", "returnGeometry": "true",
            "geometry": json.dumps({"xmin": west, "ymin": south, "xmax": east, "ymax": north, "spatialReference": {"wkid": 4326}}),
            "geometryType": "esriGeometryEnvelope", "inSR": "4326", "outSR": "4326",
            "outFields": fields, "resultOffset": str(page * 2000),
        }, timeout=120)
        js = r.json()
        feats = js.get("features") or []
        out.extend(feats)
        if len(feats) < 2000:
            break
    return out


def fetch_footprints(west: float, south: float, east: float, north: float, cache: str) -> dict:
    path = os.path.join(cache, "footprints.json")
    if os.path.exists(path) and os.path.getsize(path) > 20:
        return load_json(path)
    data = {"source": None, "features": []}
    try:
        feats = arcgis_rings(west, south, east, north, FEMA, "HEIGHT,OCC_CLS,PRIM_OCC")
        data = {"source": "fema", "features": feats}
        print("FEMA structures", len(feats))
    except Exception as e:
        print("FEMA failed:", e)
        try:
            feats = arcgis_rings(west, south, east, north, MICROSOFT, "OBJECTID")
            data = {"source": "microsoft", "features": feats}
            print("Microsoft footprints", len(feats))
        except Exception as e2:
            print("Microsoft failed:", e2)
    save_json(path, data)
    return data
