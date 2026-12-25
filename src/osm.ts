export interface OsmBuilding {
  id: number;
  pts: [number, number][];
  kind: string;
  name: string;
  levels: number;
  height: number;
  material: string;
}

export interface OsmRoad {
  id: number;
  pts: [number, number][];
  kind: string;
  name: string;
}

export interface OsmArea {
  id: number;
  pts: [number, number][];
  kind: string;
}

export interface OsmWall {
  id: number;
  pts: [number, number][];
}

export interface OsmWorld {
  buildings: OsmBuilding[];
  roads: OsmRoad[];
  areas: OsmArea[];
  trees: [number, number][];
  walls: OsmWall[];
}

const AREA_KINDS = new Set([
  "water",
  "wood",
  "scrub",
  "grass",
  "park",
  "cemetery",
  "farmland",
  "meadow",
  "forest",
  "residential",
  "recreation_ground",
  "riverbank",
]);

export function inGettysburg(lng: number, lat: number): boolean {
  return lng > -77.255 && lng < -77.21 && lat > 39.782 && lat < 39.845;
}

export async function loadOsmAround(lng: number, lat: number, radiusM = 850): Promise<OsmWorld> {
  if (inGettysburg(lng, lat)) {
    const bundled = await fetch("/gettysburg.json");
    if (bundled.ok) {
      const data = (await bundled.json()) as OsmWorld & { areas: OsmArea[] };
      data.walls = data.walls ?? data.areas.filter((a) => a.kind === "wall").map((a) => ({ id: a.id, pts: a.pts }));
      data.areas = data.areas.filter((a) => a.kind !== "wall" && a.kind !== "memorial");
      return data;
    }
  }
  return fetchOsm(lng, lat, radiusM);
}

async function fetchOsm(lng: number, lat: number, radiusM: number): Promise<OsmWorld> {
  const dLat = radiusM / 111320;
  const dLng = radiusM / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const bbox = `${lng - dLng},${lat - dLat},${lng + dLng},${lat + dLat}`;
  const res = await fetch(`https://api.openstreetmap.org/api/0.6/map?bbox=${bbox}`, {
    signal: AbortSignal.timeout(18000),
  });
  if (!res.ok) throw new Error("OpenStreetMap data could not be loaded");
  return parseOsmXml(await res.text());
}

export function parseOsmXml(xml: string): OsmWorld {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const nodes = new Map<string, [number, number]>();
  const trees: [number, number][] = [];
  for (const node of Array.from(doc.getElementsByTagName("node"))) {
    const id = node.getAttribute("id");
    const lon = Number(node.getAttribute("lon"));
    const lat = Number(node.getAttribute("lat"));
    if (!id || !Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    nodes.set(id, [lon, lat]);
    if (tagMap(node).natural === "tree") trees.push([lon, lat]);
  }

  const buildings: OsmBuilding[] = [];
  const roads: OsmRoad[] = [];
  const areas: OsmArea[] = [];
  const walls: OsmWall[] = [];
  for (const way of Array.from(doc.getElementsByTagName("way"))) {
    const tags = tagMap(way);
    const pts: [number, number][] = [];
    for (const nd of Array.from(way.getElementsByTagName("nd"))) {
      const p = nodes.get(nd.getAttribute("ref") || "");
      if (p) pts.push(p);
    }
    if (pts.length < 2) continue;
    const id = Number(way.getAttribute("id") || 0);
    if (tags.building && pts.length >= 4) {
      buildings.push({
        id,
        pts,
        kind: tags.building,
        name: tags.name || "",
        levels: Number(tags["building:levels"] || 0) || 0,
        height: parseFloat(tags.height || "0") || 0,
        material: tags["building:material"] || tags.material || "",
      });
    } else if (tags.highway) {
      roads.push({ id, pts, kind: tags.highway, name: tags.name || "" });
    } else if (tags.barrier === "wall" || tags.barrier === "city_wall") {
      walls.push({ id, pts });
    } else {
      const kind = tags.natural || tags.landuse || tags.leisure || tags.waterway || "";
      if ((AREA_KINDS.has(kind) || tags.natural === "water") && pts.length >= 3) {
        areas.push({ id, pts, kind: kind || "area" });
      }
    }
  }
  return { buildings, roads, areas, trees, walls };
}

function tagMap(el: Element): Record<string, string> {
  const tags: Record<string, string> = {};
  for (const tag of Array.from(el.getElementsByTagName("tag"))) {
    const k = tag.getAttribute("k");
    const v = tag.getAttribute("v");
    if (k && v) tags[k] = v;
  }
  return tags;
}
