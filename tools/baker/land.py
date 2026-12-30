"""What the ground is made of, read from the aerial: asphalt, concrete, grass, bare soil.

The map knows a few car parks and paths; everything else used to be lawn. Each half-metre of the USGS NAIP aerial
(natural colour and near infrared) is sorted into a surface, trees are looked under with the laser survey, and the
result is traced into clean outlines. The photograph itself is never shown."""
from __future__ import annotations

import io, os

import numpy as np
import shapely
from PIL import Image
from rasterio import features
from rasterio.transform import Affine
from scipy import ndimage as ndi
from shapely.geometry import shape

import fetch, frame, grid

STEP = 0.6
OTHER, ASPHALT, CONCRETE, GREEN, SOIL = range(5)
SERVICE = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage"


def infrared(cache, west, south, east, north, size):
    path = os.path.join(cache, "naip-infrared.png")
    if not os.path.exists(path):
        r = fetch.get(SERVICE, params=dict(bbox=f"{west},{south},{east},{north}", bboxSR="4326", imageSR="4326", size=f"{size[0]},{size[1]}", format="png", bandIds="3,0,1", adjustAspectRatio="false", f="image"), timeout=90)
        open(path, "wb").write(r.content)
    return Image.open(path).convert("RGB")


def lattice():
    return np.meshgrid(np.arange(grid.X0, grid.X1, STEP) + STEP / 2, np.arange(grid.Z0, grid.Z1, STEP) + STEP / 2)


def mask(geoms, shp):
    geoms = [g for g in geoms if g is not None and not g.is_empty]
    if not geoms:
        return np.zeros(shp, bool)
    return features.rasterize(geoms, shp, transform=Affine(STEP, 0, grid.X0, 0, STEP, grid.Z0)).astype(bool)


found = [None, None, None, None]                                                 # greenness, pools, what crowns, roofs and shadows hide, brightness


def heights(P, x, z, H):
    """Highest laser return above the ground in each cell."""
    top = np.full(x.shape, -1e6, np.float32)
    i, j = ((P[:, 0] - grid.X0) / STEP).astype(int), ((P[:, 1] - grid.Z0) / STEP).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < x.shape[1]) & (j < x.shape[0])
    np.maximum.at(top, (j[ok], i[ok]), P[ok, 2].astype(np.float32))
    return top - grid.sample(H, x, z)


def surfaces(cache, bbox, rgb, buildings, P, H):
    """Surface class on a 0.6 m lattice."""
    west, south, east, north = bbox
    x, z = lattice()
    lon, lat = frame.local_to_ll(x, z)

    def look(img):
        a = np.asarray(img).astype(np.float32)
        a = np.stack([ndi.median_filter(a[..., i], 3) for i in range(3)], -1)
        u = np.clip(np.round((lon - west) / (east - west) * a.shape[1] - 0.5).astype(int), 0, a.shape[1] - 1)
        v = np.clip(np.round((north - lat) / (north - south) * a.shape[0] - 0.5).astype(int), 0, a.shape[0] - 1)
        return a[v, u]

    c = look(rgb)
    nir, red = look(infrared(cache, west, south, east, north, rgb.size))[..., :2].transpose(2, 0, 1)
    lum = c @ np.float32([0.3, 0.59, 0.11])
    warm = c[..., 0] - c[..., 2]
    veg = (nir - red) / (nir + red + 1)
    roof = mask([b.buffer(1.2) for b in buildings], x.shape)
    dark = lum < 45                                                  # shadow says nothing
    k = np.full(x.shape, OTHER, np.uint8)
    # Old asphalt is nearly as pale as new concrete, but greyer.
    tan = warm / (lum + 1)                                           # soil and dry grass are yellower than any paving
    k[:] = ASPHALT
    k[(lum >= 152) | (lum >= 126) & (warm > 12)] = CONCRETE
    k[(tan > 0.165) & (warm > 13)] = SOIL
    k[veg > 0.12] = GREEN
    # Swimming pools: bluer than anything else in a yard, and flat with the ground.
    pool = (c[..., 2] > c[..., 0] + 26) & (c[..., 1] > c[..., 0] + 20) & ~roof
    if len(P):
        pool &= heights(P, x, z, H) < 1.0
    lab, n = ndi.label(ndi.binary_closing(pool, iterations=1))
    size = ndi.sum_labels(np.ones_like(lab), lab, np.arange(n + 1)) * STEP * STEP
    found[1] = ((size > 9) & (size < 420))[lab] & (lab > 0)
    k[found[1]] = CONCRETE
    found[3] = np.where(roof, np.nan, lum)
    hide = roof | dark
    if len(P):                                                       # under tree crowns, take what surrounds them
        crown = ndi.binary_dilation(ndi.grey_dilation(heights(P, x, z, H), 3) > 2.2, iterations=1) & ~roof
        hide |= crown
    k = near(k, hide)
    # The commonest class within a car's length: vehicles, bay lines and cracks disappear, kerbed islands stay.
    votes = np.stack([ndi.uniform_filter((k == q).astype(np.float32), 5) + 0.6 * ndi.uniform_filter((k == q).astype(np.float32), 11) for q in range(5)])
    k = votes.argmax(0).astype(np.uint8)
    # A car is a bright blob in the asphalt, and a lone tree well is no lawn.
    for q, most in ((ASPHALT, 40), (CONCRETE, 30), (SOIL, 30), (GREEN, 9)):
        lab, n = ndi.label(k == q)
        if n:
            size = ndi.sum_labels(np.ones_like(lab), lab, np.arange(n + 1)) * STEP * STEP
            k = near(k, (size < most)[lab] & (lab > 0))
    found[0], found[2] = veg, hide
    return k, roof


def near(k, bad):
    if not bad.any() or bad.all():
        return k
    i = ndi.distance_transform_edt(bad, return_distances=False, return_indices=True)
    return k[tuple(i)]


def trace(m, least, smooth=0.7):
    """Outlines of a mask, with the pixel steps ironed out."""
    out = []
    for g, _ in features.shapes(m.astype(np.uint8), mask=m, transform=Affine(STEP, 0, grid.X0, 0, STEP, grid.Z0)):
        p = shape(g).simplify(smooth).buffer(0)
        p = p.buffer(-0.5, join_style=1).buffer(0.9, join_style=1).buffer(-0.4, join_style=1).simplify(0.12)
        for q in getattr(p, "geoms", [p]):
            if q.geom_type == "Polygon" and q.area > least:
                out.append(shapely.Polygon(q.exterior, [r for r in q.interiors if shapely.Polygon(r).area > 5]))
    return out


def apply(parsed, cache, bbox, rgb, P, H):
    if rgb is None:
        return
    try:
        k, roof = surfaces(cache, bbox, rgb, [b["g"] for b in parsed["buildings"]], P, H)
    except Exception as e:
        print("ground surfaces failed:", e)
        return
    # Tan paving is as yellow as soil; what is small and lies against walls or concrete is a plaza, not a field.
    lab, n = ndi.label(k == SOIL)
    if n:
        ids = np.arange(n + 1)
        size = ndi.sum_labels(np.ones_like(lab), lab, ids) * STEP * STEP
        built = ndi.sum_labels(ndi.binary_dilation(roof | (k == CONCRETE), iterations=3), lab, ids) / np.maximum(1, size / STEP**2)
        k[((size < 1500) & (built > 0.12))[lab] & (lab > 0)] = CONCRETE
    # Specks of concrete out in a car park are cars and faded patches.
    lab, n = ndi.label(k == CONCRETE)
    if n:
        ids = np.arange(n + 1)
        size = ndi.sum_labels(np.ones_like(lab), lab, ids) * STEP * STEP
        built = ndi.sum_labels(ndi.binary_dilation(roof, iterations=4), lab, ids)
        k = near(k, ((size < 160) & (built < 3))[lab] & (lab > 0))
    # Paving runs under the buildings so that nothing green shows along their walls.
    lots, slabs = trace(k == ASPHALT, 30), trace(k == CONCRETE, 14)
    parsed["slabs"] = slabs
    parsed["asphalt"] = lots
    parsed["surfaces"] = k
    parsed["veg"], parsed["hidden"], parsed["bright"] = found[0], found[2], found[3]
    parsed["soil"] = trace(k == SOIL, 25, 0.8)
    parsed["pools"] = trace(found[1], 8, 0.6)
    print("pools", len(parsed["pools"]))
    share = [round(100 * float((k == q).mean())) for q in range(5)]
    print("ground: asphalt", share[1], "% concrete", share[2], "% green", share[3], "% soil", share[4], "%;", len(lots), "asphalt and", len(slabs), "concrete outlines")


def measure_streets(parsed, kinds):
    """How wide each street really is and whether a sidewalk runs along it, read off the sorted ground."""
    k, hid = parsed.get("surfaces"), parsed.get("hidden")
    if k is None:
        return
    # Vehicles at the kerb and faded patches are still street.
    street = ndi.binary_closing(k == ASPHALT, iterations=2)
    off = np.arange(0.3, 16, 0.3)
    wide = walks = 0
    for r in parsed["roads"]:
        g = r["geom"]
        if r["kind"] not in kinds or r.get("bridge") or g.length < 18:
            continue
        s = np.arange(6, g.length - 5, 2.0)
        if len(s) < 4:
            continue
        a, b = shapely.get_coordinates(shapely.line_interpolate_point(g, s - 1)), shapely.get_coordinates(shapely.line_interpolate_point(g, s + 1))
        d = (b - a) / np.maximum(1e-6, np.hypot(*(b - a).T))[:, None]
        m = (a + b) / 2
        reach, seen = {}, {}
        for side, n in (("left", np.stack([d[:, 1], -d[:, 0]], 1)), ("right", np.stack([-d[:, 1], d[:, 0]], 1))):
            p = m[:, None] + n[:, None] * off[None, :, None]
            i, j = ((p[..., 0] - grid.X0) / STEP).astype(int), ((p[..., 1] - grid.Z0) / STEP).astype(int)
            ok = ((i >= 0) & (j >= 0) & (i < k.shape[1]) & (j < k.shape[0])).all(1)
            if ok.sum() < 4:
                break
            i, j = i[ok], j[ok]
            on = street[j, i]
            edge = np.where((~on).any(1), (~on).argmax(1), len(off))
            reach[side] = float(np.median(off[np.minimum(edge, len(off) - 1)]))
            seen[side] = (parsed["bright"][j, i], k[j, i] == CONCRETE, ~hid[j, i] if hid is not None else np.ones(on.shape, bool))
        if len(reach) < 2:
            continue
        t = r.get("tags") or {}
        full = reach["left"] + reach["right"] + 0.5                       # the gutter is concrete
        if not t.get("width") and 5.5 <= full <= 32 and abs(reach["left"] - reach["right"]) < 5:
            r["width"] = round(full, 1)
            lean = (reach["left"] - reach["right"]) / 2                       # the map's line is often a step off the middle
            if 0.4 < abs(lean) < 2.5:
                moved = g.offset_curve(lean)                                  # positive is to the left
                if moved.geom_type == "LineString" and abs(moved.length - g.length) < 4:
                    r["geom"] = moved
            wide += 1
        if r.get("separate") or any(q.startswith("sidewalk") for q in t):
            continue
        half = r["width"] / 2
        r["measured"] = True
        r["walk"], found_ = False, {}
        for side in ("left", "right"):
            lum, paved, open_ = seen[side]
            # A drive is paved all the way to the house. Between drives a walk is a pale line with darker lawn beyond it.
            kerb = reach[side]
            at = lambda lo, hi: (off > kerb + lo) & (off < kerb + hi)
            deep = at(3.6, 6.5)
            yard = (paved[:, deep].mean(1) < 0.35) & (open_[:, at(0.3, 6.5)].mean(1) > 0.8)
            found_[side] = (0, 0.0)
            if yard.sum() >= 5:
                line = np.nanmedian(lum[yard], 0)[at(0, 6.5)]
                if len(line) < 18 or np.isnan(line).any():
                    continue
                four = np.convolve(line, np.ones(4) / 4, "valid")
                g0 = int(four[:11].argmax())
                rise = four[g0] - line[g0 + 7:g0 + 12].mean()
                ridge = int((line > four[g0] - rise / 2)[max(0, g0 - 4):g0 + 9].sum())
                found_[side] = (0 if g0 < 3 and ridge < 5 else 2 if rise > 18 and ridge <= 8 else 1 if rise > 18 else 0, round(g0 * 0.3, 1))
        # One clear side settles a side that is only likely; walks come in pairs along a tract.
        sure = max((v for v in found_.values()), default=(0, 0))
        for side in ("left", "right"):
            score, gap = found_.get(side, (0, 0))
            yes = score == 2 or score == 1 and sure[0] == 2
            gap = (sure[1] if score == 1 else gap) if yes else 0
            r[f"walk_{side}"], r[f"sidewalk_{side}"], r[f"gap_{side}"] = yes, 1.3 if yes else 0, gap + 0.3 if gap > 0.7 else 0
            r["walk"] = r["walk"] or yes
            walks += yes
        r["sidewalk"] = 1.3 if r["walk"] else 0
        if r.get("name"):
            print("street", r["name"], round(g.length), "m, wide", r["width"], "walks", r["walk_left"], r["walk_right"], r["gap_left"], r["gap_right"])
    print("streets measured", wide, "sides with a walk", walks)
