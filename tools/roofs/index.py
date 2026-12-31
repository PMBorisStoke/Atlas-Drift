"""Lists which of the U.S. Geological Survey's laser surveys covers which square of the map (depth 10), newest first.

    python3 tools/roofs/index.py     writes public/data/survey.json

Outlines of the surveys: github.com/hobuinc/usgs-lidar. The surveys themselves are public domain and read live by src/us/survey.ts.
"""
import concurrent.futures as cf, json, math, os, re, ssl, sys, urllib.request
from shapely.geometry import shape, box
from shapely.strtree import STRtree

LIST = "https://raw.githubusercontent.com/hobuinc/usgs-lidar/master/boundaries/resources.geojson"
Z, HALF = 10, 20037508.342789244
ctx = ssl.create_default_context(cafile=os.environ.get("SSL_CERT_FILE") or None)

def get(url):
    for go in range(3):
        try:
            with urllib.request.urlopen(url, timeout=60, context=ctx) as r: return json.load(r)
        except Exception as e: err = e
    print("no answer:", url, err, file=sys.stderr)

def year(name):
    # USGS_LPC names end in the year they were filed; the survey's own year comes first.
    y = [int(v) for v in re.findall(r"(?<!\d)(?:19|20)\d\d(?!\d)", name)]
    d = re.findall(r"_[A-Z](\d\d)(?!\d)", name)
    return min(y) if y else 2000 + int(d[-1]) if d else 2012

def merc(g):
    from shapely.ops import transform
    return transform(lambda x, y, z=None: (x * HALF / 180, math.log(math.tan(math.pi / 4 + y * math.pi / 360)) * 6378137), g)

feats = get(LIST)["features"]
with cf.ThreadPoolExecutor(16) as ex: heads = list(ex.map(get, [f["properties"]["url"] for f in feats]))
keep = []
for f, h in zip(feats, heads):
    if not h or h.get("dataType") != "laszip" or str(h["srs"].get("horizontal")) != "3857": continue
    g = merc(shape(f["geometry"]).buffer(0)).simplify(200)
    if g.is_empty: continue
    lat = math.degrees(2 * math.atan(math.exp(g.centroid.y / 6378137)) - math.pi / 2)
    dense = h["points"] / (g.area * math.cos(math.radians(lat)) ** 2)
    name, y = f["properties"]["name"], year(f["properties"]["name"])
    if dense < 1.2 or y < 2007 or re.search(r"scripps|bathy|topobat", name, re.I): continue
    keep.append((name, y, dense, h, g))
print(len(feats), "surveys,", len(keep), "kept")
tree, n, cells = STRtree([k[4] for k in keep]), 2 ** Z, {}
size = 2 * HALF / n
seen = set()
for _, _, _, _, g in keep:
    for p in getattr(g, "geoms", [g]):
        a, b, c, d = p.bounds
        for i in range(int((a + HALF) // size), int((c + HALF) // size) + 1):
            for j in range(int((HALF - d) // size), int((HALF - b) // size) + 1): seen.add((i % n, j))
for i, j in seen:
    q = box(i * size - HALF, HALF - (j + 1) * size, (i + 1) * size - HALF, HALF - j * size)
    hit = [k for k in tree.query(q) if keep[k][4].intersects(q)]
    if not hit: continue
    # Newest first, unless an older one is far denser; stop once the square is covered twice over.
    hit.sort(key=lambda k: -(keep[k][1] + min(4, keep[k][2]) * 1.5))
    out, left = [], q
    for k in hit:
        if left.is_empty or left.area < q.area * 0.001: break
        if left.intersects(keep[k][4]): out.append(k); left = left.difference(keep[k][4])
    cells[(i, j)] = out
used = sorted({k for v in cells.values() for k in v}); at = {k: i for i, k in enumerate(used)}
rows = [[keep[k][0], *[round(v) for v in keep[k][3]["bounds"][:2]], round(keep[k][3]["bounds"][3] - keep[k][3]["bounds"][0]), keep[k][3]["span"], keep[k][1]] for k in used]
by = {}
for (i, j), v in sorted(cells.items()): by.setdefault("-".join(str(at[k]) for k in v), []).append(j * n + i)
def runs(v):
    v.sort(); o, last = [], 0
    for x in v: o.append(x - last); last = x
    return o
json.dump({"surveys": rows, "cells": [[*map(int, k.split("-")), -1, *runs(v)] for k, v in by.items()]}, open("public/data/survey.json", "w"), separators=(",", ":"))
print(len(rows), "used,", len(cells), "squares,", os.path.getsize("public/data/survey.json"), "bytes")
