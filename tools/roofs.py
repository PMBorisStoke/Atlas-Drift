"""Raises roofs that the fit gave up on although the 2025 survey shows a clear flat one: python3 -I tools/roofs.py <data dir> public/data
Run after tiles.py. Only buildings around Lincoln Square are covered by that finer surface."""
import glob, json, struct, sys, zlib
import numpy as np, rasterio
from pyproj import CRS, Transformer
from rasterio.features import geometry_mask
from shapely.geometry import Polygon

DROP = 129.9                                   # survey height of the game's zero
L = CRS.from_proj4("+proj=tmerc +lat_0=39.8309 +lon_0=-77.2311 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs")
r = rasterio.open(f"{sys.argv[1]}/elevation/lincoln-square_top-surface_25cm_2025.tif"); T = Transformer.from_crs(L, r.crs, always_xy=True)
for path in glob.glob(f"{sys.argv[2]}/t/*.bin"):
    b = zlib.decompress(open(path, "rb").read(), -15); n = struct.unpack("<I", b[:4])[0]; head = json.loads(b[4:4 + n]); body = b[4 + n:]; done = 0
    for p in head["meta"]["buildings"]:
        g = Polygon(np.array(p["p"]).reshape(-1, 2) / 100).buffer(-1)
        if g.is_empty or g.geom_type != "Polygon": continue
        e, m = T.transform(*np.array([(x, -z) for x, z in g.exterior.coords]).T)
        if not (r.bounds.left < min(e) and max(e) < r.bounds.right and r.bounds.bottom < min(m) and max(m) < r.bounds.top): continue
        (i0, j0), (i1, j1) = r.index(min(e), max(m)), r.index(max(e), min(m)); w = rasterio.windows.Window(j0, i0, j1 - j0 + 1, i1 - i0 + 1)
        v = r.read(1, window=w)[geometry_mask([Polygon(zip(e, m)).__geo_interface__], (w.height, w.width), r.window_transform(w), invert=True)]; v = v[v > 50] - DROP
        if len(v) < 20: continue
        top = float(np.median(v)); was = p["e"] if p["t"] == "flat" else (p["e"] + p["r"]) / 2
        if top - was > 2.5 and np.mean(abs(v - top) < .7) > .85: print(p["id"], p["t"], was, "->", round(top, 2)); p.update(t="flat", e=round(top, 2), r=round(top, 2)); done += 1
    if not done: continue
    h = json.dumps(head, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4); c = zlib.compressobj(9, zlib.DEFLATED, -15)
    open(path, "wb").write(c.compress(struct.pack("<I", len(h)) + h + body) + c.flush())
