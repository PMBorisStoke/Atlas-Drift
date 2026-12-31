"""How old the houses are in every U.S. census tract, for the fronts of houses.

python -I tools/ages/ages.py cb_2023_us_tract_500k.zip acsdt5y2023-b25034.dat public/data/age
Census Bureau, American Community Survey 2019-2023, table B25034, and cartographic boundaries (public domain).
Each file covers 4 by 4 degrees: six bytes a tract, u16 x, u16 y within it (from the north-west), then the shares of
homes built before 1940 and from 1940 to 1979, out of 255.
"""
import collections, os, struct, sys, zipfile

shapes, table, out = sys.argv[1:]
z = zipfile.ZipFile(shapes)
name = next(n for n in z.namelist() if n.endswith(".shp"))[:-4]
shp, dbf = z.read(name + ".shp"), z.read(name + ".dbf")
count, head, size = struct.unpack("<IHH", dbf[4:12])
at, col, o = 32, {}, 1
while dbf[at] != 13:
    col[dbf[at:at + 11].split(b"\0")[0].decode()] = (o, dbf[at + 16]); o += dbf[at + 16]; at += 32
a, l = col["GEOID"]
ids = [dbf[head + i * size + a: head + i * size + a + l].decode().strip() for i in range(count)]
where, at, i = {}, 100, 0
while at < len(shp):
    n = struct.unpack(">I", shp[at + 4:at + 8])[0] * 2
    parts, points = struct.unpack("<II", shp[at + 8 + 36:at + 8 + 44])
    starts = list(struct.unpack(f"<{parts}I", shp[at + 52:at + 52 + 4 * parts])) + [points]
    p = struct.unpack(f"<{points * 2}d", shp[at + 52 + 4 * parts:at + 52 + 4 * parts + 16 * points])
    best = (0, 0, 0)
    for s, e in zip(starts, starts[1:]):
        A = X = Y = 0
        x0, y0 = p[2 * s], p[2 * s + 1]
        for k in range(s, e - 1):
            x1, y1, x2, y2 = p[2 * k] - x0, p[2 * k + 1] - y0, p[2 * k + 2] - x0, p[2 * k + 3] - y0
            c = x1 * y2 - x2 * y1; A += c; X += (x1 + x2) * c; Y += (y1 + y2) * c
        if A and abs(A) > best[0]: best = (abs(A), x0 + X / 3 / A, y0 + Y / 3 / A)
    where[ids[i]] = best[1:]; i += 1; at += 8 + n
cells = collections.defaultdict(list)
for line in open(table):
    if not line.startswith("1400000US"): continue
    f = line.rstrip("\n").split("|"); e = [int(v or 0) for v in f[1::2]]
    if e[0] < 30 or f[0][9:] not in where: continue
    x, y = where[f[0][9:]]
    if y < 15: continue
    old, mid = e[10], sum(e[6:10])
    cx, cy = int((x + 180) // 4), int((90 - y) // 4)
    cells[cx, cy].append(struct.pack("<HHBB", int(((x + 180) / 4 - cx) * 65535), int(((90 - y) / 4 - cy) * 65535), round(old / e[0] * 255), round(mid / e[0] * 255)))
os.makedirs(out, exist_ok=True)
for (x, y), l in cells.items(): open(f"{out}/{x}_{y}.bin", "wb").write(b"".join(sorted(l)))
print(len(cells), "files", sum(map(len, cells.values())), "tracts")
