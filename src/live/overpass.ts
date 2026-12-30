/** OpenStreetMap via public Overpass mirrors, with timeout and retry. */

const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.osm.ch/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

export interface OsmDump { elements: OsmEl[] }
export interface OsmEl {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
  members?: { type: string; ref: number; role: string }[];
  geometry?: { lat: number; lon: number }[];
}

export async function fetchOsm(south: number, west: number, north: number, east: number, onTry?: (msg: string) => void): Promise<OsmDump> {
  const q = `[out:json][timeout:40];
(
  way["highway"](${south},${west},${north},${east});
  way["building"](${south},${west},${north},${east});
  relation["building"](${south},${west},${north},${east});
  way["building:part"](${south},${west},${north},${east});
  relation["building:part"](${south},${west},${north},${east});
  way["amenity"="parking"](${south},${west},${north},${east});
  way["amenity"="fuel"](${south},${west},${north},${east});
  way["leisure"~"park|garden|pitch"](${south},${west},${north},${east});
  way["landuse"](${south},${west},${north},${east});
  way["natural"](${south},${west},${north},${east});
  way["barrier"](${south},${west},${north},${east});
  node["highway"~"crossing|stop|traffic_signals|street_lamp|give_way|turning_circle|turning_loop"](${south},${west},${north},${east});
  node["traffic_sign"](${south},${west},${north},${east});
  node["natural"="tree"](${south},${west},${north},${east});
  node["amenity"="bench"](${south},${west},${north},${east});
  node["emergency"="fire_hydrant"](${south},${west},${north},${east});
  nwr["tourism"="artwork"](${south},${west},${north},${east});
  nwr["historic"~"memorial|monument"](${south},${west},${north},${east});
  nwr["amenity"="fountain"](${south},${west},${north},${east});
  nwr["man_made"="obelisk"](${south},${west},${north},${east});
  way["waterway"~"river|stream|canal|waterfall"](${south},${west},${north},${east});
  node["waterway"="waterfall"](${south},${west},${north},${east});
  nwr["natural"~"hot_spring|geyser"](${south},${west},${north},${east});
  node["shop"](${south},${west},${north},${east});
  node["amenity"~"restaurant|cafe|fast_food|bank|pharmacy"](${south},${west},${north},${east});
);
out body;
>;
out skel qt;`;

  let last: unknown;
  try {
    onTry?.("Fetching map data (OpenStreetMap)");
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 28000);
    const r = await fetch(`https://api.openstreetmap.org/api/0.6/map?bbox=${west},${south},${east},${north}`, { signal: ctrl.signal });
    clearTimeout(t);
    if (r.ok) {
      const data = xmlToDump(await r.text());
      if (data.elements.length) return data;
    }
  } catch (e) {
    last = e;
  }
  for (let round = 0; round < 2; round++) {
    for (const url of MIRRORS) {
      onTry?.(`Fetching map data (${new URL(url).host})`);
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 28000);
        const r = await fetch(url, { method: "POST", body: `data=${encodeURIComponent(q)}`, signal: ctrl.signal, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
        clearTimeout(t);
        if (!r.ok) { last = new Error(`${url} ${r.status}`); continue; }
        const data = await r.json() as OsmDump;
        if (data.elements?.length) return data;
        last = new Error(`${url} empty`);
      } catch (e) {
        last = e;
      }
    }
  }
  throw last instanceof Error ? last : new Error("OpenStreetMap download failed");
}

function xmlToDump(xml: string): OsmDump {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const elements: OsmEl[] = [];
  for (const n of doc.querySelectorAll("node")) {
    const tags: Record<string, string> = {};
    n.querySelectorAll("tag").forEach((t) => { tags[t.getAttribute("k") || ""] = t.getAttribute("v") || ""; });
    const el: OsmEl = { type: "node", id: Number(n.getAttribute("id")), lat: Number(n.getAttribute("lat")), lon: Number(n.getAttribute("lon")) };
    if (Object.keys(tags).length) el.tags = tags;
    elements.push(el);
  }
  for (const w of doc.querySelectorAll("way")) {
    const tags: Record<string, string> = {};
    w.querySelectorAll("tag").forEach((t) => { tags[t.getAttribute("k") || ""] = t.getAttribute("v") || ""; });
    elements.push({ type: "way", id: Number(w.getAttribute("id")), nodes: [...w.querySelectorAll("nd")].map((nd) => Number(nd.getAttribute("ref"))), tags });
  }
  for (const rel of doc.querySelectorAll("relation")) {
    const tags: Record<string, string> = {};
    rel.querySelectorAll("tag").forEach((t) => { tags[t.getAttribute("k") || ""] = t.getAttribute("v") || ""; });
    elements.push({
      type: "relation", id: Number(rel.getAttribute("id")), tags,
      members: [...rel.querySelectorAll("member")].map((m) => ({ type: m.getAttribute("type") || "", ref: Number(m.getAttribute("ref")), role: m.getAttribute("role") || "" })),
    });
  }
  return { elements };
}
