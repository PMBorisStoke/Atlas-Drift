"""Small container for baked arrays: u32 header length, JSON header, then the arrays, all deflated.
2D integer grids are stored as plane-predicted residuals with the bytes split, which deflates far better."""
import json, zlib, struct
import numpy as np

def _grid(a):
    a = a.astype(np.int32); p = a.copy()
    p[1:, 1:] -= a[1:, :-1] + a[:-1, 1:] - a[:-1, :-1]
    p[0, 1:] -= a[0, :-1]; p[1:, 0] -= a[:-1, 0]
    return p

def write(path, meta, arrays):
    """arrays: name -> ndarray, or (ndarray, 'grid') for predicted int16 grids."""
    head, body, off = {"meta": meta, "arrays": {}}, [], 0
    for name, a in arrays.items():
        enc = "raw"
        if isinstance(a, tuple): a, enc = a
        a = np.asarray(a)
        if enc == "grid":
            p = _grid(a).astype(np.int16).view(np.uint16).ravel()
            b = (p & 255).astype(np.uint8).tobytes() + (p >> 8).astype(np.uint8).tobytes(); t = "Uint16Array"
        else:
            t = {"f4": "Float32Array", "u4": "Uint32Array", "i2": "Int16Array", "u2": "Uint16Array", "u1": "Uint8Array", "i1": "Int8Array", "i4": "Int32Array"}[a.dtype.str[1:]]
            b = a.tobytes()
        pad = -off % 4; body.append(b"\0" * pad); off += pad
        head["arrays"][name] = {"type": t, "enc": enc, "shape": list(a.shape), "off": off, "len": len(b)}
        body.append(b); off += len(b)
    h = json.dumps(head, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4)
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    out = c.compress(struct.pack("<I", len(h)) + h + b"".join(body)) + c.flush()
    open(path, "wb").write(out); print(path, len(out) // 1024, "KB")
