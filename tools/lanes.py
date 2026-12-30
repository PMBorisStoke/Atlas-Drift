"""Centre lines of the streets in Gettysburg for the car and the street names: python3 -I tools/lanes.py <data dir> public/data"""
import json, sys
from pyproj import CRS, Transformer

L = CRS.from_proj4("+proj=tmerc +lat_0=39.8309 +lon_0=-77.2311 +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs")
T = Transformer.from_crs(4326, L, always_xy=True)
W, S, E, N = -77.2655, 39.7795, -77.2078, 39.8565   # a little more than the built ground
KIND = {"motorway": (5.5, 7, 65), "trunk": (5.5, 6, 45), "primary": (5.5, 5, 25), "secondary": (5, 4, 25), "tertiary": (4.6, 3, 25), "residential": (4.2, 2, 25), "unclassified": (3.6, 2, 25), "living_street": (3, 1, 15), "service": (2.6, 0, 10)}
out = []
for f in json.load(open(f"{sys.argv[1]}/battlefield/vectors/segment.geojson"))["features"]:
    p = f["properties"]; k = KIND.get(p.get("class"))
    if p.get("subtype") != "road" or not k or p.get("subclass") in ("driveway", "parking_aisle"): continue
    c = f["geometry"]["coordinates"]
    if not any(W < x < E and S < y < N for x, y in c): continue
    half, rank, mph = k; name = (p.get("names") or {}).get("primary") or ""; oneway = False; turn = False
    for a in p.get("access_restrictions") or []:
        h = (a.get("when") or {}).get("heading")
        if a.get("access_type") == "denied" and h and not (a["when"].get("mode")): oneway = True; turn = turn or h == "forward"
    for s in p.get("speed_limits") or []:
        m = s.get("max_speed")
        if m: mph = m["value"] if m["unit"] == "mph" else round(m["value"] / 1.609)
    if turn: c = c[::-1]
    if oneway: half = min(half, 4)
    line = []
    for x, y in c: e, n = T.transform(x, y); line += [round(e * 10), round(-n * 10)]
    out.append([name, half, rank, int(oneway), mph, line])
json.dump(out, open(f"{sys.argv[2]}/lanes.json", "w"), separators=(",", ":"), ensure_ascii=False); print(len(out), "streets")
