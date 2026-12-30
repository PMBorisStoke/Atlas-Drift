"""Laser survey points straight from the public USGS copy on Amazon (Entwine Point Tiles).

Only the blocks over a town are read, so a square kilometre costs tens of megabytes instead of whole tiles,
and nothing has to be converted or hosted. Survey pages: s3-us-west-2.amazonaws.com/usgs-lidar-public/<name>/ept.json"""
from __future__ import annotations

import io, json, math, os, re
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import requests

ROOT = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public"
S = requests.Session()
S.headers["User-Agent"] = "Mozilla/5.0 (compatible; offline-map-baker/1.0)"
S.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=32, max_retries=3))
R = 6378137.0


def merc(lon, lat):
    return R * np.radians(lon), R * np.log(np.tan(np.pi / 4 + np.radians(lat) / 2))


def unmerc(x, y):
    return np.degrees(np.asarray(x) / R), np.degrees(2 * np.arctan(np.exp(np.asarray(y) / R)) - np.pi / 2)


def names(state: str) -> list[str]:
    out = []
    for prefix in (f"{state}_", f"USGS_LPC_{state}_", f"USGS_LPC_{state}"):
        r = S.get(f"{ROOT}/", params={"list-type": 2, "delimiter": "/", "prefix": prefix, "max-keys": 1000}, timeout=60)
        out += re.findall(r"<Prefix>([^<]+)/</Prefix>", r.text)
    return sorted(set(out))


def year(name: str) -> int:
    """The year flown. The end of a name such as _LAS_2019 is only when the files were made."""
    n = re.sub(r"_LAS_\d{4}$", "", name)
    y = [int(v) for v in re.findall(r"(?:19|20)\d\d", n)] + [2000 + int(v) for v in re.findall(r"_[A-D](\d\d)$", n)]
    return max(y) if y else 0


def info(name: str) -> dict | None:
    try:
        r = S.get(f"{ROOT}/{name}/ept.json", timeout=60)
        return r.json() | {"name": name} if r.ok else None
    except Exception:
        return None


def blocks(ept: dict, box, spacing: float) -> list[tuple[str, int]]:
    """Every block that touches `box` (web mercator), down to the level whose points are `spacing` metres apart."""
    b = ept["bounds"]; size = b[3] - b[0]
    deep = max(0, math.ceil(math.log2(size / ept["span"] / spacing)))
    pages, out = {}, []

    def page(key):
        r = S.get(f"{ROOT}/{ept['name']}/ept-hierarchy/{key}.json", timeout=60)
        return r.json() if r.ok else {}

    def near(key):
        d, i, j, _ = map(int, key.split("-")); w = size / 2 ** d
        x, y = b[0] + i * w, b[1] + j * w
        return x < box[2] and x + w > box[0] and y < box[3] and y + w > box[1]

    todo, seen = ["0-0-0-0"], set()
    while todo:
        with ThreadPoolExecutor(12) as pool:
            for p in pool.map(page, todo): pages.update({k: v for k, v in p.items() if v != -1 or k not in pages})
        seen.update(todo)
        todo = [k for k, v in pages.items() if v == -1 and k not in seen and near(k) and int(k.split("-")[0]) <= deep]
    for k, v in pages.items():
        if v > 0 and int(k.split("-")[0]) <= deep and near(k): out.append((k, v))
    return out


def read(ept: dict, box, spacing=0.35) -> np.ndarray:
    """x, y (web mercator), height, class, return number, returns, intensity."""
    import laspy

    want = blocks(ept, box, spacing)

    def one(k):
        r = S.get(f"{ROOT}/{ept['name']}/ept-data/{k[0]}.laz", timeout=120); r.raise_for_status()
        l = laspy.read(io.BytesIO(r.content)); x, y = np.asarray(l.x), np.asarray(l.y)
        m = (x > box[0]) & (x < box[2]) & (y > box[1]) & (y < box[3])
        return len(r.content), np.column_stack([x[m], y[m], np.asarray(l.z)[m], np.asarray(l.classification)[m], np.asarray(l.return_number)[m], np.asarray(l.number_of_returns)[m], np.asarray(l.intensity)[m]])

    with ThreadPoolExecutor(16) as pool: got = list(pool.map(one, want))
    print("lidar", ept["name"], len(want), "blocks", round(sum(n for n, _ in got) / 1e6, 1), "MB")
    return np.vstack([p for _, p in got]) if got else np.zeros((0, 7))


def state(west, south, east, north) -> str:
    """Two-letter state, from the Census geocoder."""
    r = S.get("https://geocoding.geo.census.gov/geocoder/geographies/coordinates", params={"x": (west + east) / 2, "y": (south + north) / 2, "benchmark": "Public_AR_Current", "vintage": "Current_Current", "layers": "States", "format": "json"}, timeout=60)
    return r.json()["result"]["geographies"]["States"][0]["STUSAB"]


def surveys(state: str, west, south, east, north, cache: str) -> list[dict]:
    """Surveys that reach the area, newest first."""
    path = os.path.join(cache, f"ept-{state}.json")
    if os.path.exists(path): every = json.load(open(path))
    else:
        with ThreadPoolExecutor(24) as pool: every = [e for e in pool.map(info, names(state)) if e]
        json.dump(every, open(path, "w"))
    x0, y0 = merc(west, south); x1, y1 = merc(east, north); out = []
    for e in every:
        c = e["boundsConforming"]
        if c[0] < x0 and c[1] < y0 and c[3] > x1 and c[4] > y1: out.append(e)
    return sorted(out, key=lambda e: -year(e["name"]))


if __name__ == "__main__":
    import sys, time
    st, w, s, e, n = sys.argv[1], *map(float, sys.argv[2:6]); box = (*merc(w, s), *merc(e, n)); t = time.time()
    for q in surveys(st, w, s, e, n, "/tmp"):
        b = blocks(q, box, 0.35); print(year(q["name"]), q["name"], q["points"], "blocks", len(b), "points", sum(v for _, v in b), round(time.time() - t, 1), "s")
