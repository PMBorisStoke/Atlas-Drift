"""The game's world frame: metres from the centre of Lincoln Square, x east, z south, heights NAVD88 minus BASE."""
from pyproj import CRS, Transformer
import numpy as np

LAT0, LON0 = 39.8309, -77.2311
BASE = 130.0   # subtracted from every elevation so heights stay small
LOCAL = CRS.from_proj4(f"+proj=tmerc +lat_0={LAT0} +lon_0={LON0} +k=1 +x_0=0 +y_0=0 +ellps=GRS80 +units=m +no_defs")
_utm = Transformer.from_crs("EPSG:26918", LOCAL, always_xy=True)
_utm_i = Transformer.from_crs(LOCAL, "EPSG:26918", always_xy=True)
_ll = Transformer.from_crs("EPSG:4326", LOCAL, always_xy=True)

def utm_to_local(e, n):
    x, y = _utm.transform(e, n); return np.asarray(x), -np.asarray(y)

def local_to_utm(x, z):
    e, n = _utm_i.transform(x, -np.asarray(z)); return np.asarray(e), np.asarray(n)

def ll_to_local(lon, lat):
    x, y = _ll.transform(lon, lat); return np.asarray(x), -np.asarray(y)

_ll_i = Transformer.from_crs(LOCAL, "EPSG:4326", always_xy=True)

def ll_series(x0, z0, x1, z1):
    """Latitude and longitude as short polynomials in x and z (km), good to a few centimetres over the area, so the game needs no map library."""
    x, z = (v.ravel() for v in np.meshgrid(np.linspace(x0, x1, 40), np.linspace(z0, z1, 40))); lon, lat = _ll_i.transform(x, -z); u, v = x / 1000, z / 1000
    A = np.column_stack([u * 0 + 1, u, v, u * u, u * v, v * v]); out = [np.linalg.lstsq(A, w, rcond=None)[0] for w in (lat, lon)]
    assert all(np.abs(A @ c - w).max() < 1e-6 for c, w in zip(out, (lat, lon))); return [[float(f"{k:.12g}") for k in c] for c in out]
