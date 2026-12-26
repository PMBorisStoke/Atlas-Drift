"""Local walking frame: metres from the town origin, x east, z south, heights NAVD88 minus BASE."""
from __future__ import annotations

import numpy as np
from pyproj import CRS, Transformer

LAT0 = LON0 = BASE = 0.0
LOCAL = None
_ll = _ll_i = None


def configure(lat: float, lon: float, base: float) -> None:
    global LAT0, LON0, BASE, LOCAL, _ll, _ll_i
    LAT0, LON0, BASE = lat, lon, base
    LOCAL = CRS.from_proj4(f"+proj=tmerc +lat_0={lat} +lon_0={lon} +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs")
    _ll = Transformer.from_crs("EPSG:4326", LOCAL, always_xy=True)
    _ll_i = Transformer.from_crs(LOCAL, "EPSG:4326", always_xy=True)


def ll_to_local(lon, lat):
    x, y = _ll.transform(lon, lat)
    return np.asarray(x), -np.asarray(y)


def local_to_ll(x, z):
    lon, lat = _ll_i.transform(x, -np.asarray(z))
    return np.asarray(lon), np.asarray(lat)


def ll_series(x0, z0, x1, z1):
    """Latitude and longitude as short polynomials in x and z (km), matching Gettysburg's pack."""
    x, z = (v.ravel() for v in np.meshgrid(np.linspace(x0, x1, 40), np.linspace(z0, z1, 40)))
    lon, lat = _ll_i.transform(x, -z)
    u, v = x / 1000, z / 1000
    A = np.column_stack([u * 0 + 1, u, v, u * u, u * v, v * v])
    out = [np.linalg.lstsq(A, w, rcond=None)[0] for w in (lat, lon)]
    return [[float(f"{k:.12g}") for k in c] for c in out]
