export type TimeOfDay = "sunrise" | "golden" | "midday" | "twilight" | "night";
export type Quality = "ultra" | "high" | "balanced";
export type CameraMode = "glider" | "drone" | "orbit" | "hover";
export type WorldMode = "atlas" | "google";

export interface Beacon {
  id: string;
  name: string;
  lng: number;
  lat: number;
  alt: number;
  fact: string;
}

export interface Destination {
  id: string;
  name: string;
  region: string;
  lng: number;
  lat: number;
  alt: number;
  heading: number;
  pitch: number;
  lookPitch: number;
  blurb: string;
  beacons: Beacon[];
}

export interface TimeLook {
  id: TimeOfDay;
  label: string;
  sky: string;
  horizon: string;
  fog: string;
  sun: string;
  sunElev: number;
  sunAzimuth: number;
  exposure: number;
  saturation: number;
  contrast: number;
  warmth: number;
  lift: number;
  bloom: number;
  haze: number;
  rasterBrightness: number;
  rasterContrast: number;
  rasterSaturation: number;
  buildingLow: string;
  buildingHigh: string;
  lightAzimuth: number;
  lightPolar: number;
}

export const TIMES: Record<TimeOfDay, TimeLook> = {
  sunrise: {
    id: "sunrise",
    label: "Sunrise",
    sky: "#6f8fb8",
    horizon: "#f2b48a",
    fog: "#e7c2a4",
    sun: "#ffd2a1",
    sunElev: 8,
    sunAzimuth: 82,
    exposure: 1.02,
    saturation: 1.08,
    contrast: 1.06,
    warmth: 0.07,
    lift: 0.008,
    bloom: 0.42,
    haze: 0.34,
    rasterBrightness: 0.0,
    rasterContrast: 0.08,
    rasterSaturation: 0.06,
    buildingLow: "#c4b09a",
    buildingHigh: "#e4d3c0",
    lightAzimuth: 82,
    lightPolar: 78,
  },
  golden: {
    id: "golden",
    label: "Golden Hour",
    sky: "#4d7eae",
    horizon: "#f0b56a",
    fog: "#e8c49a",
    sun: "#ffcc7a",
    sunElev: 12,
    sunAzimuth: 255,
    exposure: 1.02,
    saturation: 1.08,
    contrast: 1.06,
    warmth: 0.08,
    lift: 0.002,
    bloom: 0.34,
    haze: 0.22,
    rasterBrightness: 0.0,
    rasterContrast: 0.08,
    rasterSaturation: 0.04,
    buildingLow: "#cbb79f",
    buildingHigh: "#e7d7c4",
    lightAzimuth: 255,
    lightPolar: 72,
  },
  midday: {
    id: "midday",
    label: "Midday",
    sky: "#4f93d4",
    horizon: "#d7e7f5",
    fog: "#c9d8e6",
    sun: "#fff6de",
    sunElev: 62,
    sunAzimuth: 180,
    exposure: 1.0,
    saturation: 1.04,
    contrast: 1.05,
    warmth: 0.01,
    lift: 0.0,
    bloom: 0.26,
    haze: 0.22,
    rasterBrightness: 0.0,
    rasterContrast: 0.06,
    rasterSaturation: 0.02,
    buildingLow: "#c8c2b8",
    buildingHigh: "#e6e2da",
    lightAzimuth: 180,
    lightPolar: 28,
  },
  twilight: {
    id: "twilight",
    label: "Twilight",
    sky: "#1c2d55",
    horizon: "#d9786a",
    fog: "#8a6a78",
    sun: "#ff9b78",
    sunElev: 2,
    sunAzimuth: 278,
    exposure: 0.98,
    saturation: 1.08,
    contrast: 1.06,
    warmth: 0.05,
    lift: 0.006,
    bloom: 0.58,
    haze: 0.38,
    rasterBrightness: -0.12,
    rasterContrast: 0.14,
    rasterSaturation: 0.02,
    buildingLow: "#5c5360",
    buildingHigh: "#b08978",
    lightAzimuth: 278,
    lightPolar: 84,
  },
  night: {
    id: "night",
    label: "Night",
    sky: "#070b16",
    horizon: "#1a2744",
    fog: "#121a2c",
    sun: "#c9d7ff",
    sunElev: -8,
    sunAzimuth: 20,
    exposure: 0.94,
    saturation: 0.96,
    contrast: 1.08,
    warmth: -0.02,
    lift: 0.01,
    bloom: 0.62,
    haze: 0.28,
    rasterBrightness: -0.46,
    rasterContrast: 0.2,
    rasterSaturation: -0.22,
    buildingLow: "#16141a",
    buildingHigh: "#2a241c",
    lightAzimuth: 20,
    lightPolar: 100,
  },
};

export const DESTINATIONS: Destination[] = [
  {
    id: "gettysburg",
    name: "Gettysburg",
    region: "Pennsylvania, USA",
    lng: -77.2367,
    lat: 39.8112,
    alt: 480,
    heading: 8,
    pitch: 64,
    lookPitch: -9,
    blurb: "National Military Park fields, Little Round Top, and downtown Gettysburg around Lincoln Square.",
    beacons: [
      { id: "gb-lrt", name: "Little Round Top", lng: -77.2365, lat: 39.7918, alt: 203, fact: "Little Round Top anchors the Union left on the battle’s second day, with the valley of Devil’s Den below." },
      { id: "gb-memorial", name: "Pennsylvania State Memorial", lng: -77.2353, lat: 39.8077, alt: 168, fact: "The Pennsylvania State Memorial stands on Cemetery Ridge, the largest monument on the Gettysburg battlefield." },
      { id: "gb-square", name: "Lincoln Square", lng: -77.2311, lat: 39.8309, alt: 158, fact: "Lincoln Square is the heart of downtown Gettysburg, where Baltimore, Carlisle, Chambersburg, and York streets meet." },
      { id: "gb-cemetery", name: "Soldiers’ National Monument", lng: -77.2314, lat: 39.8197, alt: 165, fact: "Soldiers’ National Monument rises in Gettysburg National Cemetery, dedicated on the same day as the Gettysburg Address." },
      { id: "gb-devils", name: "Devil’s Den", lng: -77.2422, lat: 39.7914, alt: 168, fact: "Devil’s Den is a jumble of diabase boulders below Little Round Top, fought over on July 2, 1863." },
    ],
  },
  {
    id: "grand-canyon",
    name: "Grand Canyon",
    region: "Arizona, USA",
    lng: -112.1188,
    lat: 36.0542,
    alt: 2920,
    heading: 8,
    pitch: 62,
    lookPitch: -8,
    blurb: "A mile-deep cut of the Colorado River, layered in two billion years of stone.",
    beacons: [
      { id: "gc-mather", name: "Mather Point", lng: -112.1077, lat: 36.0616, alt: 2160, fact: "Mather Point is the classic first overlook — the canyon drops away almost immediately from the rim trail." },
      { id: "gc-yavapai", name: "Yavapai Geology Museum", lng: -112.1184, lat: 36.0661, alt: 2150, fact: "Yavapai sits on a limestone promontory with a near-complete view of the canyon’s rock layers." },
      { id: "gc-hopi", name: "Hopi Point", lng: -112.1554, lat: 36.0742, alt: 2140, fact: "Hopi Point juts farther into the canyon than most South Rim overlooks, opening long views up and down the river." },
      { id: "gc-plateau", name: "Bright Angel Canyon", lng: -112.088, lat: 36.1, alt: 1750, fact: "Bright Angel Canyon is a side gorge that trails have followed from the rim toward the Colorado for more than a century." },
    ],
  },
  {
    id: "tokyo",
    name: "Tokyo",
    region: "Shibuya & Tokyo Tower, Japan",
    lng: 139.7454,
    lat: 35.6748,
    alt: 430,
    heading: 180,
    pitch: 62,
    lookPitch: -8,
    blurb: "Neon canyons, rail lines, and two icons — Shibuya Crossing and Tokyo Tower.",
    beacons: [
      { id: "ty-shibuya", name: "Shibuya Crossing", lng: 139.7006, lat: 35.6595, alt: 40, fact: "Shibuya Crossing can send thousands of people through the intersection in a single light cycle." },
      { id: "ty-tower", name: "Tokyo Tower", lng: 139.7454, lat: 35.6586, alt: 180, fact: "Tokyo Tower was completed in 1958 and modeled after the Eiffel Tower, painted white and international orange for aviation safety." },
      { id: "ty-skytree", name: "Tokyo Skytree", lng: 139.8107, lat: 35.7101, alt: 320, fact: "Tokyo Skytree rises 634 meters — a height chosen because 634 can be read as ‘Musashi,’ an old name for the region." },
      { id: "ty-sensoji", name: "Sensō-ji", lng: 139.7967, lat: 35.7148, alt: 40, fact: "Sensō-ji is Tokyo’s oldest temple, approached through the Kaminarimon gate and Nakamise shopping street." },
    ],
  },
  {
    id: "paris",
    name: "Paris",
    region: "Eiffel Tower, France",
    lng: 2.2818,
    lat: 48.8662,
    alt: 420,
    heading: 128,
    pitch: 62,
    lookPitch: -7,
    blurb: "Iron lattice, Haussmann rooftops, and the Seine bending through the city.",
    beacons: [
      { id: "pa-eiffel", name: "Eiffel Tower", lng: 2.2945, lat: 48.8584, alt: 180, fact: "Gustave Eiffel’s tower opened for the 1889 Exposition Universelle and was meant to stand for only 20 years." },
      { id: "pa-trocadero", name: "Trocadéro", lng: 2.2886, lat: 48.862, alt: 70, fact: "The Trocadéro terrace is the classic postcard frame: fountains in front, the tower across the river." },
      { id: "pa-seine", name: "Pont d’Iéna", lng: 2.2926, lat: 48.8602, alt: 40, fact: "Pont d’Iéna links the tower gardens to Trocadéro and is one of the Seine’s most photographed crossings." },
      { id: "pa-champ", name: "Champ de Mars", lng: 2.2986, lat: 48.8556, alt: 45, fact: "The Champ de Mars lawn runs southeast from the tower, a long green axis through the 7th arrondissement." },
    ],
  },
  {
    id: "matterhorn",
    name: "Swiss Alps",
    region: "Matterhorn, Switzerland",
    lng: 7.6584,
    lat: 46.0128,
    alt: 4680,
    heading: 180,
    pitch: 60,
    lookPitch: -6,
    blurb: "A near-perfect pyramid of gneiss on the Swiss–Italian border.",
    beacons: [
      { id: "mh-summit", name: "Matterhorn Summit", lng: 7.6586, lat: 45.9763, alt: 4478, fact: "The Matterhorn’s summit is 4,478 meters; the first ascent was in 1865, ending in a fatal descent for four climbers." },
      { id: "mh-hornli", name: "Hörnli Ridge", lng: 7.668, lat: 45.983, alt: 3600, fact: "The Hörnli Ridge is the standard Swiss route, a knife-edge of rock rising toward the summit." },
      { id: "mh-zermatt", name: "Zermatt", lng: 7.7491, lat: 46.0207, alt: 1680, fact: "Zermatt sits in the valley below, a car-free village that has drawn alpinists since the 19th century." },
      { id: "mh-glacier", name: "Matterhorn Glacier", lng: 7.67, lat: 45.96, alt: 3200, fact: "Glacier ice still clings to the mountain’s flanks, feeding streams that run toward the Mattertal." },
    ],
  },
  {
    id: "machu-picchu",
    name: "Machu Picchu",
    region: "Cusco Region, Peru",
    lng: -72.545,
    lat: -13.1631,
    alt: 2920,
    heading: 150,
    pitch: 70,
    lookPitch: -10,
    blurb: "An Inca citadel on a ridge above the Urubamba River.",
    beacons: [
      { id: "mp-citadel", name: "The Citadel", lng: -72.545, lat: -13.1631, alt: 2430, fact: "Machu Picchu was built in the 15th century and remained little known outside the region until 1911." },
      { id: "mp-huayna", name: "Huayna Picchu", lng: -72.5467, lat: -13.156, alt: 2720, fact: "Huayna Picchu is the steep peak behind the citadel, with terraces and a narrow trail to the summit." },
      { id: "mp-sundial", name: "Intihuatana", lng: -72.5456, lat: -13.1626, alt: 2460, fact: "The Intihuatana stone is a carved ritual hitching post for the sun, aligned with solstice light." },
      { id: "mp-river", name: "Urubamba River", lng: -72.54, lat: -13.168, alt: 2100, fact: "The Urubamba wraps around the mountain in a tight bend, isolating the ridge from the valley floor." },
    ],
  },
  {
    id: "giza",
    name: "Great Pyramids",
    region: "Giza, Egypt",
    lng: 31.1342,
    lat: 29.9792,
    alt: 280,
    heading: 220,
    pitch: 66,
    lookPitch: -8,
    blurb: "Khufu, Khafre, and Menkaure on the desert edge of Cairo.",
    beacons: [
      { id: "gz-khufu", name: "Great Pyramid of Khufu", lng: 31.1342, lat: 29.9792, alt: 140, fact: "The Great Pyramid stood as the tallest human-made structure for more than 3,800 years." },
      { id: "gz-khafre", name: "Pyramid of Khafre", lng: 31.1309, lat: 29.9761, alt: 140, fact: "Khafre’s pyramid still keeps some of its original casing stones near the apex." },
      { id: "gz-menkaure", name: "Pyramid of Menkaure", lng: 31.1284, lat: 29.9725, alt: 110, fact: "Menkaure is the smallest of the three main Giza pyramids, with a granite lower course." },
      { id: "gz-sphinx", name: "Great Sphinx", lng: 31.1376, lat: 29.9753, alt: 80, fact: "The Sphinx is carved from a limestone knoll, with a lion’s body and a pharaoh’s head facing east." },
    ],
  },
  {
    id: "new-york",
    name: "New York",
    region: "Manhattan & Central Park, USA",
    lng: -73.9654,
    lat: 40.7829,
    alt: 420,
    heading: 200,
    pitch: 68,
    lookPitch: -8,
    blurb: "A green rectangle of park set inside the Manhattan skyline.",
    beacons: [
      { id: "ny-sheep", name: "Sheep Meadow", lng: -73.974, lat: 40.771, alt: 40, fact: "Sheep Meadow is Central Park’s great lawn, once an actual sheep pasture in the 19th century." },
      { id: "ny-bethesda", name: "Bethesda Terrace", lng: -73.9712, lat: 40.7736, alt: 40, fact: "Bethesda Terrace overlooks the Lake and is one of the park’s most ornate architectural set pieces." },
      { id: "ny-reservoir", name: "Jacqueline Kennedy Onassis Reservoir", lng: -73.96, lat: 40.785, alt: 45, fact: "The reservoir is a 106-acre oval of water with a running track circling the skyline." },
      { id: "ny-midtown", name: "Midtown Skyline", lng: -73.9855, lat: 40.758, alt: 220, fact: "Midtown’s towers rise just south of the park, a dense wall of limestone, glass, and steel." },
    ],
  },
  {
    id: "yosemite",
    name: "Yosemite Valley",
    region: "Half Dome, California, USA",
    lng: -119.5332,
    lat: 37.7459,
    alt: 3180,
    heading: 80,
    pitch: 72,
    lookPitch: -12,
    blurb: "Granite walls, waterfalls, and Half Dome’s sheer northwest face.",
    beacons: [
      { id: "yo-half", name: "Half Dome", lng: -119.5332, lat: 37.7459, alt: 2694, fact: "Half Dome’s northwest face is nearly vertical; the rounded back is a long granite slope." },
      { id: "yo-valley", name: "Yosemite Valley Floor", lng: -119.59, lat: 37.745, alt: 1220, fact: "The valley is a glacier-carved trough, about a mile deep from rim to Merced River." },
      { id: "yo-falls", name: "Yosemite Falls", lng: -119.597, lat: 37.756, alt: 1600, fact: "Yosemite Falls drops 739 meters in three sections, one of the tallest waterfalls in North America." },
      { id: "yo-elcap", name: "El Capitan", lng: -119.637, lat: 37.734, alt: 1800, fact: "El Capitan is a 900-meter granite monolith and one of the world’s most famous big-wall climbs." },
    ],
  },
  {
    id: "santorini",
    name: "Santorini",
    region: "Cyclades, Greece",
    lng: 25.431,
    lat: 36.4618,
    alt: 520,
    heading: 250,
    pitch: 68,
    lookPitch: -8,
    blurb: "White villages on the rim of a drowned volcanic caldera.",
    beacons: [
      { id: "sa-oia", name: "Oia", lng: 25.3753, lat: 36.4618, alt: 140, fact: "Oia sits on the northern caldera rim, famous for sunset views over the volcanic islands." },
      { id: "sa-fira", name: "Fira", lng: 25.431, lat: 36.4166, alt: 260, fact: "Fira is the island capital, stacked on cliffs hundreds of meters above the caldera water." },
      { id: "sa-nea", name: "Nea Kameni", lng: 25.396, lat: 36.404, alt: 80, fact: "Nea Kameni is the still-active volcanic islet in the middle of the caldera." },
      { id: "sa-skaros", name: "Skaros Rock", lng: 25.425, lat: 36.433, alt: 120, fact: "Skaros is a rocky headland below Imerovigli, once the site of a medieval fortress." },
    ],
  },
  {
    id: "venice",
    name: "Venice",
    region: "Veneto, Italy",
    lng: 12.3155,
    lat: 45.4408,
    alt: 280,
    heading: 40,
    pitch: 66,
    lookPitch: -8,
    blurb: "A lagoon city of canals, stone bridges, and marble palazzi.",
    beacons: [
      { id: "ve-marco", name: "Piazza San Marco", lng: 12.338, lat: 45.434, alt: 20, fact: "Piazza San Marco is Venice’s ceremonial heart, facing the basilica and the Doge’s Palace." },
      { id: "ve-rialto", name: "Rialto Bridge", lng: 12.3359, lat: 45.438, alt: 20, fact: "The Rialto Bridge has crossed the Grand Canal since the late 16th century." },
      { id: "ve-salute", name: "Santa Maria della Salute", lng: 12.3345, lat: 45.4306, alt: 40, fact: "The Salute church was built as a votive offering after the plague of 1630." },
      { id: "ve-canal", name: "Grand Canal Bend", lng: 12.328, lat: 45.4385, alt: 30, fact: "The Grand Canal is Venice’s main waterway, an inverted S through the historic center." },
    ],
  },
  {
    id: "rio",
    name: "Rio de Janeiro",
    region: "Christ the Redeemer, Brazil",
    lng: -43.2105,
    lat: -22.9519,
    alt: 980,
    heading: 160,
    pitch: 70,
    lookPitch: -10,
    blurb: "Granite peaks, Atlantic beaches, and the statue above Tijuca Forest.",
    beacons: [
      { id: "rio-christ", name: "Christ the Redeemer", lng: -43.2105, lat: -22.9519, alt: 710, fact: "Christ the Redeemer stands 30 meters tall on Corcovado, completed in 1931." },
      { id: "rio-sugar", name: "Sugarloaf Mountain", lng: -43.157, lat: -22.949, alt: 396, fact: "Sugarloaf rises from the harbor mouth and is reached by a two-stage cable car." },
      { id: "rio-copa", name: "Copacabana", lng: -43.182, lat: -22.971, alt: 20, fact: "Copacabana’s beach arc runs about four kilometers along the Atlantic." },
      { id: "rio-lagoa", name: "Lagoa Rodrigo de Freitas", lng: -43.21, lat: -22.971, alt: 20, fact: "The lagoon sits between Ipanema and the mountains, ringed by a popular path." },
    ],
  },
  {
    id: "fuji",
    name: "Mount Fuji",
    region: "Honshu, Japan",
    lng: 138.7274,
    lat: 35.3606,
    alt: 4480,
    heading: 30,
    pitch: 72,
    lookPitch: -8,
    blurb: "Japan’s highest peak, a near-symmetric stratovolcano.",
    beacons: [
      { id: "fj-summit", name: "Kengamine Summit", lng: 138.7274, lat: 35.3606, alt: 3776, fact: "Fuji’s summit crater is about 780 meters across; the mountain last erupted in 1707." },
      { id: "fj-kawaguchi", name: "Lake Kawaguchi", lng: 138.756, lat: 35.517, alt: 850, fact: "Lake Kawaguchi is the most visited of the Fuji Five Lakes, with classic north-side views." },
      { id: "fj-chureito", name: "Chureito Pagoda", lng: 138.801, lat: 35.501, alt: 450, fact: "The five-story Chureito Pagoda is a famous foreground for photographs of Fuji." },
      { id: "fj-hoeizan", name: "Hōei Crater", lng: 138.74, lat: 35.348, alt: 2700, fact: "The Hōei crater was blasted into Fuji’s southeast flank during the 1707 eruption." },
    ],
  },
  {
    id: "rome",
    name: "Rome",
    region: "Colosseum, Italy",
    lng: 12.4922,
    lat: 41.8902,
    alt: 260,
    heading: 300,
    pitch: 66,
    lookPitch: -8,
    blurb: "The Flavian Amphitheatre and the layered stone of ancient Rome.",
    beacons: [
      { id: "rm-colosseum", name: "Colosseum", lng: 12.4922, lat: 41.8902, alt: 50, fact: "The Colosseum opened in 80 CE and could hold tens of thousands of spectators." },
      { id: "rm-forum", name: "Roman Forum", lng: 12.4853, lat: 41.8925, alt: 30, fact: "The Forum was the civic center of ancient Rome, packed with temples, arches, and basilicas." },
      { id: "rm-palatine", name: "Palatine Hill", lng: 12.487, lat: 41.889, alt: 50, fact: "Palatine Hill is one of Rome’s seven hills and the legendary founding site of the city." },
      { id: "rm-constantine", name: "Arch of Constantine", lng: 12.4907, lat: 41.8898, alt: 30, fact: "The Arch of Constantine was dedicated in 315 CE beside the Colosseum." },
    ],
  },
  {
    id: "golden-gate",
    name: "San Francisco",
    region: "Golden Gate Bridge, USA",
    lng: -122.4786,
    lat: 37.8088,
    alt: 460,
    heading: 8,
    pitch: 68,
    lookPitch: -8,
    blurb: "International Orange steel spanning the mouth of the bay.",
    beacons: [
      { id: "gg-mid", name: "Golden Gate Span", lng: -122.4783, lat: 37.8199, alt: 80, fact: "The Golden Gate Bridge opened in 1937; its main span is 1,280 meters." },
      { id: "gg-south", name: "South Tower", lng: -122.4786, lat: 37.8105, alt: 230, fact: "The south tower rises about 227 meters above the water, facing the Presidio." },
      { id: "gg-north", name: "North Tower", lng: -122.477, lat: 37.829, alt: 230, fact: "The north tower stands on the Marin side, often wrapped in summer fog." },
      { id: "gg-point", name: "Battery Spencer", lng: -122.483, lat: 37.827, alt: 80, fact: "Battery Spencer on the Marin Headlands is a classic overlook of the bridge and city." },
    ],
  },
  {
    id: "baldy",
    name: "Mount Baldy",
    region: "Rancho Cucamonga, California, USA",
    lng: -117.62,
    lat: 34.2,
    alt: 3280,
    heading: 10,
    pitch: 70,
    lookPitch: -10,
    blurb: "San Gabriel peaks rising straight out of the Inland Empire.",
    beacons: [
      { id: "mb-summit", name: "Mount San Antonio", lng: -117.6467, lat: 34.2889, alt: 3068, fact: "Mount San Antonio, called Mount Baldy, is the highest peak in the San Gabriel Mountains at 3,068 meters." },
      { id: "mb-cucamonga", name: "Cucamonga Peak", lng: -117.585, lat: 34.23, alt: 2700, fact: "Cucamonga Peak stands above Rancho Cucamonga, a steep wall of chaparral and granite." },
      { id: "mb-rancho", name: "Rancho Cucamonga", lng: -117.5931, lat: 34.1064, alt: 380, fact: "Rancho Cucamonga sits on the alluvial fan below the mountains, looking straight up at the front range." },
      { id: "mb-village", name: "Mount Baldy Village", lng: -117.633, lat: 34.236, alt: 1300, fact: "Mount Baldy Village is the small canyon community at the foot of the peak’s south slopes." },
    ],
  },
];

export function defaultQuality(): Quality {
  const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 820;
  if (mobile) return "balanced";
  const cores = navigator.hardwareConcurrency || 4;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl");
  const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
  const renderer = dbg ? String(gl?.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "") : "";
  if (/swiftshader|llvmpipe|softpipe|software/i.test(renderer)) return "balanced";
  return cores >= 8 ? "ultra" : "high";
}
