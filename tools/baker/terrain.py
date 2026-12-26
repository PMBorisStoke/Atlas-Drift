"""Bare-earth heights on the 2 m grid, from 1 m 3DEP where it exists, else the 3DEP ImageServer."""
from __future__ import annotations

import os

import numpy as np
import rasterio
from rasterio.merge import merge
from rasterio.warp import Resampling, reproject, calculate_default_transform
from scipy import ndimage as ndi

import fetch, frame, grid


def load(cache: str, west: float, south: float, east: float, north: float) -> tuple[np.ndarray, str]:
    gx, gz = grid.mesh()
    lon, lat = frame.local_to_ll(gx, gz)
    paths = fetch.fetch_dem_1m(west, south, east, north, cache)
    src_name = "3DEP 1 m"
    if paths:
        h = sample_rasters(paths, lon, lat)
    else:
        cols = max(32, int((east - west) * 111320 * np.cos(np.radians((south + north) / 2))))
        rows = max(32, int((north - south) * 110540))
        cols, rows = min(cols, 1200), min(rows, 1200)
        path = fetch.fetch_imageserver_dem(west, south, east, north, cache, cols, rows)
        h = sample_rasters([path], lon, lat, imageserver_bounds=(west, south, east, north))
        src_name = "3DEP ImageServer"
    bad = ~np.isfinite(h) | (h < -400) | (h > 9000)
    if bad.all():
        raise RuntimeError("no usable elevation samples")
    fill = float(np.nanmean(h[~bad]))
    h = np.where(bad, fill, h)
    h = grid.fill_voids(h, bad)
    h = ndi.gaussian_filter(h.astype(np.float64), 0.6)
    return h - frame.BASE, src_name


def sample_rasters(paths, lon, lat, imageserver_bounds=None):
    acc = np.full(lon.shape, np.nan, np.float64)
    for path in paths:
        with rasterio.open(path) as r:
            a = r.read(1).astype(np.float64)
            nodata = r.nodata
            if nodata is not None:
                a = np.where(a == nodata, np.nan, a)
            if r.crs and str(r.crs) not in ("EPSG:4326", "OGC:CRS84"):
                from pyproj import Transformer
                t = Transformer.from_crs("EPSG:4326", r.crs, always_xy=True)
                xs, ys = t.transform(lon, lat)
            elif imageserver_bounds and (r.crs is None or str(r.crs) in ("EPSG:4326", "OGC:CRS84") or r.transform.a == 1):
                # ImageServer GeoTIFF sometimes lacks a proper transform; place by request bbox.
                west, south, east, north = imageserver_bounds
                xs = (lon - west) / (east - west) * (r.width - 1)
                ys = (north - lat) / (north - south) * (r.height - 1)
                vals = ndi.map_coordinates(np.nan_to_num(a, nan=np.nanmean(a)), [ys, xs], order=1, mode="nearest")
                take = np.isnan(acc)
                acc[take] = vals[take]
                continue
            else:
                xs, ys = lon, lat
            inv = ~r.transform
            c, w = inv * (xs, ys)
            # Leave nodata as NaN so a neighbouring county tile cannot paint this town flat.
            finite = np.isfinite(a)
            filled = np.where(finite, a, 0)
            vals = ndi.map_coordinates(filled, [w - 0.5, c - 0.5], order=1, mode="nearest")
            ok = ndi.map_coordinates(finite.astype(np.float64), [w - 0.5, c - 0.5], order=0, mode="nearest") > 0.5
            inside = (c >= 0) & (w >= 0) & (c < r.width) & (w < r.height)
            good = inside & ok & np.isfinite(vals) & (vals > -400) & (vals < 9000)
            if good.mean() < 0.2:
                print("skip dem with little coverage", path)
                continue
            take = good & np.isnan(acc)
            acc[take] = vals[take]
    return acc
