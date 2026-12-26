"""Small container for baked arrays: u32 header length, JSON header, then the arrays, all deflated.
Integer arrays are stored as residuals with the bytes split, which deflates far better:
  grid   2D heights or colours, predicted from the left, upper and diagonal neighbours
  delta  each row as differences from the previous value
  index  triangle indices as the distance below the highest one used so far"""
import json, zlib, struct
import numpy as np

TYPES = {"f4": "Float32Array", "u4": "Uint32Array", "i2": "Int16Array", "u2": "Uint16Array", "u1": "Uint8Array", "i1": "Int8Array", "i4": "Int32Array"}

def _split(p):
    p = p.astype(np.int16).view(np.uint16).ravel()
    return (p & 255).astype(np.uint8).tobytes() + (p >> 8).astype(np.uint8).tobytes()

def _grid(a):
    p = a.copy(); p[1:, 1:] -= a[1:, :-1] + a[:-1, 1:] - a[:-1, :-1]
    p[0, 1:] -= a[0, :-1]; p[1:, 0] -= a[:-1, 0]; return p

def _index(a):
    top = np.maximum.accumulate(np.concatenate([[-1], a[:-1]])) + 1     # the next unused vertex
    return top - a

def write(path, meta, arrays):
    """arrays: name -> ndarray, or (ndarray, encoding)."""
    head, body, off = {"meta": meta, "arrays": {}}, [], 0
    for name, a in arrays.items():
        enc = "raw"
        if isinstance(a, tuple): a, enc = a
        a = np.asarray(a); t = TYPES[a.dtype.str[1:]] if enc == "raw" else "Int16Array"
        if enc == "raw": b = a.tobytes()
        else:
            a = np.atleast_2d(a.astype(np.int64)); p = _grid(a) if enc == "grid" else np.diff(a, axis=1, prepend=0) if enc == "delta" else _index(a[0])
            assert enc != "index" or p.max() < 32768, name
            b = _split(p)
        pad = -off % 4; body.append(b"\0" * pad); off += pad
        head["arrays"][name] = {"type": t, "enc": enc, "shape": list(a.shape), "off": off, "len": len(b)}
        body.append(b); off += len(b)
    h = json.dumps(head, separators=(",", ":")).encode(); h += b" " * (-len(h) % 4)
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    out = c.compress(struct.pack("<I", len(h)) + h + b"".join(body)) + c.flush()
    open(path, "wb").write(out); return len(out)
