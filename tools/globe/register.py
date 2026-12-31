"""National Register of Historic Places, cut into squares of one degree for the lists of sights.

Input: answers of the National Park Service's map server (public domain), layers 0 (points) and 1 (outlines), as JSON pages:
https://mapservices.nps.gov/arcgis/rest/services/cultural_resources/nrhp_locations/MapServer
    python3 -I tools/globe/register.py <points and names dir> <outlines dir> public/data/register
A line reads: name, kind (b building, d district, s site, t structure, o object; capital for a National Historic Landmark), latitude, longitude.
"""
import collections, glob, json, os, re, sys
src, shapes, out = sys.argv[1:4]
KIND = {"building": "b", "district": "d", "site": "s", "structure": "t", "object": "o"}
where = {}
for p in glob.glob(shapes + "/*.json"):
    for f in json.load(open(p)).get("features", []):
        r = [q for l in f.get("geometry", {}).get("rings", []) for q in l]
        if r: where[f["attributes"]["NRIS_Refnum"]] = (sum(q[0] for q in r) / len(r), sum(q[1] for q in r) / len(r))
def tidy(n):
    n = re.sub(r"\s+", " ", n.replace("--", ", ")).strip()
    n = re.sub(r"\s*\((boundary|additional).*?\)", "", n, flags=re.I)
    # The register files houses under the surname: "Rains, John, House".
    m = re.match(r"^([^,]+), ([^,]+(?:, (?:Sr|Jr|II|III|IV)\.?)?), ((?:[\w.'&-]+ ){0,4}(?:House|Houses|Home|Farm|Farmstead|Mansion|Building|Estate|Cottage|Residence|Homestead|Ranch|Mill|Store|Block|Barn|Studio|Office|Cabin|Plantation|Complex|Bungalow|Inn|Tavern|Place|Site|Library|School|Memorial|Hall|Hotel|Bridge)\b.*)$", n)
    m = m or re.match(r"^([A-Z][\w'’-]+(?: [A-Z][\w'’-]+)?), ((?:(?:Dr|Gen|Col|Capt|Gov|Rev|Judge)\. )?[A-Z][\w.]*(?: (?:and|&|[A-Z][\w.]*))*), ((?:[A-Z][\w.'&-]* ?){1,4})$", n)
    return f"{m[2]} {m[1]} {m[3]}" if m else re.sub(r"^(.+), (The|Old)$", r"\2 \1", n)
seen, cells = {}, collections.defaultdict(list)
for layer in "01":
    for p in sorted(glob.glob(f"{src}/{layer}_*.json")):
        for f in json.load(open(p)).get("features", []):
            a = f["attributes"]; ref, g = a["NRIS_Refnum"], f.get("geometry") or {}
            if a["STATUS"] != "Listed" or a["IS_EXTANT"] == "False" or not a["RESNAME"]: continue
            if re.search(r"restricted", a["Address"] or "", re.I): continue
            q = where.get(ref) or ((g["x"], g["y"]) if isinstance(g.get("x"), (int, float)) else None)
            if not q or not (-180 <= q[0] <= 180 and 12 < q[1] < 72) or ref in seen: continue
            n = tidy(a["RESNAME"])
            if re.search(r"boundary (increase|decrease)|\bMPS\b|thematic", n, re.I): continue
            k = KIND.get((a["ResType"] or "").lower(), "b"); seen[ref] = 1
            cells[f"{int(q[1] // 1)}_{int(q[0] // 1)}"].append((n, k.upper() if a["Is_NHL"] else k, round(q[1], 4), round(q[0], 4)))
os.makedirs(out, exist_ok=True); size = 0
for c, l in cells.items():
    t = "\n".join(f"{n}\t{k}\t{y}\t{x}" for n, k, y, x in sorted(set(l), key=lambda v: (v[1].islower(), v[1] != "d", v[0])))
    open(f"{out}/{c}.txt", "w").write(t); size += len(t.encode())
print(len(seen), "places in", len(cells), "squares,", round(size / 1e6, 2), "MB")
