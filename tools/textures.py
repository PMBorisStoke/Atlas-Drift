"""Builds the two texture arrays the renderer uses, from CC0 Poly Haven scans plus a few drawn patterns.

public/tex/a_<n>.webp  albedo ratio: linear colour divided by the layer's mean, stored as sqrt(ratio/4).
                       The mesh tint is therefore the true average colour of the surface.
public/tex/n_<n>.webp  R,G = tangent normal xy, B = roughness.

usage: textures.py <cache dir> <out dir>
"""
import sys, os, subprocess, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

CACHE, OUT = sys.argv[1], sys.argv[2]
N = 512
rng = np.random.default_rng(7)

def fetch(name, kind):
    p = f"{CACHE}/{name}_{kind}.jpg"
    if not os.path.exists(p):
        subprocess.run(["curl", "-sf", "-m", "90", "-o", p,
            f"https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{name}/{name}_{kind}_1k.jpg"], check=True)
    return np.asarray(Image.open(p).convert("RGB").resize((N, N), Image.LANCZOS), np.float32) / 255

def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

def noise(sig, seed=None):
    r = np.random.default_rng(seed) if seed is not None else rng
    n = ndi.gaussian_filter(r.standard_normal((N, N)).astype(np.float32), sig, mode="wrap")
    return n / n.std()

def from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(h)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)

def scan(name, sat=1.0, contrast=1.0, flat=0.0, ao=0.6):
    d = lin(fetch(name, "diff")); nor = fetch(name, "nor_gl") * 2 - 1
    arm = fetch(name, "arm")
    if flat:  # remove large blotches that would make the tiling obvious
        low = np.dstack([ndi.gaussian_filter(d[..., i], N / 8, mode="wrap") for i in range(3)])
        d = d * (1 - flat + flat * d.mean((0, 1)) / np.maximum(low, 1e-3))
    g = d.mean(2, keepdims=True); d = g + (d - g) * sat
    m = d.mean((0, 1)); d = np.maximum(m + (d - m) * contrast, 0.002)
    d = d * (1 - ao + ao * arm[..., :1])
    return d, nor, arm[..., 1]

def smooth_step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def blocks(rows, cols, joint, offset=0.5, bev=2.5, var=.08, hue=.03, grain=.05, relief=.6):
    """Coursed masonry: rows x cols per tile with staggered joints."""
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    rh, cw = N / rows, N / cols
    r = np.floor(y / rh).astype(int)
    xs = (x + (r % 2) * offset * cw) % N
    c = np.floor(xs / cw).astype(int)
    fx, fy = xs - c * cw, y - r * rh
    edge = np.minimum(np.minimum(fx, cw - fx), np.minimum(fy, rh - fy))
    body = smooth_step(joint / 2, joint / 2 + bev, edge)
    v = rng.normal(0, var, (rows, cols))[r, c % cols]; hv = rng.normal(0, hue, (rows, cols))[r, c % cols]
    g = noise(1.0) * grain + noise(6) * grain * .5
    col = np.dstack([1 + v + g + hv, 1 + v + g, 1 + v + g - hv])
    h = body * 3 * relief + (noise(1.2) * .12 + noise(5) * .3) * relief
    return col, body, h

def pavers():
    col, body, h = blocks(16, 8, 2.2, bev=2, var=.13, hue=.05, grain=.06)
    d = col * body[..., None] + np.array([.62, .68, .72]) * (1 - body[..., None])
    return d, from_height(h, .55), .82 + .1 * (1 - body)

def ashlar():
    col, body, h = blocks(4, 2, 3, bev=3, var=.05, hue=.012, grain=.07)
    speck = (noise(.6) > 1.7).astype(np.float32) * .22
    d = (col - speck[..., None]) * (.62 + .38 * body[..., None])
    return np.maximum(d, .05), from_height(h, .35), .78 + noise(2) * .03

def clapboard():
    rows = 8; y, x = np.mgrid[0:N, 0:N].astype(np.float32); f = (y % (N / rows)) / (N / rows)
    h = f * 5                               # each board leans out toward its lower edge
    lap = smooth_step(0, .10, f)            # shadow line under the board above
    g = ndi.gaussian_filter(rng.standard_normal((N, N)), (.7, 14), mode="wrap"); g /= g.std()
    d = (1 + g * .015 + noise(20) * .02) * (.5 + .5 * lap)
    return np.repeat(d[..., None], 3, 2), from_height(h + g * .08, .35), .6 + 0 * h

def seam():
    y, x = np.mgrid[0:N, 0:N].astype(np.float32); w = N / 2; f = np.abs((x % w) - w / 2)
    h = 6 * (1 - smooth_step(3, 7, f)); d = 1 + noise(14) * .03 - .25 * smooth_step(5, 8, f) * (1 - smooth_step(8, 14, f))
    return np.repeat(d[..., None], 3, 2), from_height(h, .4), .48 + noise(10) * .04

def plain():
    d = 1 + noise(1.5) * .012 + noise(24) * .02
    return np.repeat(d[..., None], 3, 2), from_height(noise(2) * .06, .5), .55 + noise(12) * .03

LAYERS = [  # name, metres per tile, builder  (order is the layer index used in src/render/materials.ts)
    ("brick", 1.05, lambda: scan("red_brick", flat=.8, contrast=1.05)),
    ("paintedBrick", 1.4, lambda: scan("painted_brick", sat=0.0, contrast=.45, flat=.6)),
    ("clapboard", 1.02, clapboard),
    ("plaster", 2.0, lambda: scan("painted_plaster_wall", sat=.5, flat=.8)),
    ("ashlar", 2.4, ashlar),
    ("fieldstone", 1.7, lambda: scan("stone_wall_04", flat=.5)),
    ("concrete", 2.5, lambda: scan("brushed_concrete", sat=.6, flat=.9, contrast=.8)),
    ("pavers", 1.63, pavers),
    ("asphalt", 3.0, lambda: scan("asphalt_04", flat=.9)),
    ("slate", 3.0, lambda: scan("roof_slates_02", sat=.5, flat=.8, contrast=.8)),
    ("seam", 0.9, seam),
    ("grass", 2.0, lambda: scan("leafy_grass", sat=.45, flat=.9, contrast=.85)),
    ("leaves", 2.4, lambda: scan("forest_leaves_03", flat=.8)),
    ("wood", 1.6, lambda: scan("weathered_plank_siding", flat=.7)),
    ("gravel", 2.2, lambda: scan("gravel_floor", sat=.6, flat=.8)),
    ("rock", 2.6, lambda: scan("rock_boulder_dry", sat=.6, flat=.7)),
    ("plain", 2.0, plain),
    ("bark", 1.0, lambda: scan("bark_brown_02", sat=.6, flat=.7)),
]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
    for i, (name, size, fn) in enumerate(LAYERS):
        d, n, r = fn()
        ratio = np.clip(d / d.mean((0, 1)), 0, 4)
        a = np.sqrt(ratio / 4)
        nn = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.broadcast_to(r, (N, N))])
        for pre, im, q in (("a", a, 82), ("n", nn, 88)):
            Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(f"{OUT}/{pre}_{i}.webp", quality=q, method=6)
    json.dump([[n, s] for n, s, _ in LAYERS], open(f"{OUT}/layers.json", "w"))
