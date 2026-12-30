/**
 * What differs from country to country: the clock, the side of the road, paint, free aerial photos, and how ordinary
 * buildings look where the map says nothing about them. The looks are broad local habits, not measurements.
 */
import type { RegionStyle } from "./region";
import { inUsa } from "./where";

/** Time zones of each country, from the tz database (public domain). A place's zone tells its country. */
const ZONES = "AD Europe/Andorra;AE Asia/Dubai;AF Asia/Kabul;AG America/Antigua;AI America/Anguilla;AL Europe/Tirane;AM Asia/Yerevan;AO Africa/Luanda;AQ Antarctica/Casey Antarctica/Davis Antarctica/DumontDUrville Antarctica/Mawson Antarctica/McMurdo Antarctica/Rothera Antarctica/Syowa Antarctica/Troll Antarctica/Vostok;AR America/Argentina/Buenos_Aires America/Argentina/Catamarca America/Argentina/Cordoba America/Argentina/Jujuy America/Argentina/La_Rioja America/Argentina/Mendoza America/Argentina/Rio_Gallegos America/Argentina/Salta America/Argentina/San_Juan America/Argentina/San_Luis America/Argentina/Tucuman America/Argentina/Ushuaia;AS Pacific/Pago_Pago;AT Europe/Vienna;AU Antarctica/Macquarie Australia/Adelaide Australia/Brisbane Australia/Broken_Hill Australia/Darwin Australia/Eucla Australia/Hobart Australia/Lord_Howe Australia/Melbourne Australia/Perth Australia/Sydney;AW America/Aruba;AX Europe/Mariehamn;AZ Asia/Baku;BA Europe/Sarajevo;BB America/Barbados;BD Asia/Dhaka;BE Europe/Brussels;BF Africa/Ouagadougou;BG Europe/Sofia;BH Asia/Bahrain;BI Africa/Bujumbura;BJ Africa/Porto-Novo;BL America/St_Barthelemy;BM Atlantic/Bermuda;BN Asia/Brunei;BO America/La_Paz;BQ America/Kralendijk;BR America/Araguaina America/Bahia America/Belem America/Boa_Vista America/Campo_Grande America/Cuiaba America/Eirunepe America/Fortaleza America/Maceio America/Manaus America/Noronha America/Porto_Velho America/Recife America/Rio_Branco America/Santarem America/Sao_Paulo;BS America/Nassau;BT Asia/Thimphu;BW Africa/Gaborone;BY Europe/Minsk;BZ America/Belize;CA America/Atikokan America/Blanc-Sablon America/Cambridge_Bay America/Creston America/Dawson America/Dawson_Creek America/Edmonton America/Fort_Nelson America/Glace_Bay America/Goose_Bay America/Halifax America/Inuvik America/Iqaluit America/Moncton America/Rankin_Inlet America/Regina America/St_Johns America/Swift_Current America/Toronto America/Vancouver America/Whitehorse America/Winnipeg;CC Indian/Cocos;CD Africa/Kinshasa Africa/Lubumbashi;CF Africa/Bangui;CG Africa/Brazzaville;CH Europe/Zurich;CI Africa/Abidjan;CK Pacific/Rarotonga;CL America/Coyhaique America/Punta_Arenas America/Santiago Pacific/Easter;CM Africa/Douala;CN Asia/Shanghai Asia/Urumqi;CO America/Bogota;CR America/Costa_Rica;CU America/Havana;CV Atlantic/Cape_Verde;CW America/Curacao;CX Indian/Christmas;CY Asia/Famagusta Asia/Nicosia;CZ Europe/Prague;DE Europe/Berlin Europe/Busingen;DJ Africa/Djibouti;DK Europe/Copenhagen;DM America/Dominica;DO America/Santo_Domingo;DZ Africa/Algiers;EC America/Guayaquil Pacific/Galapagos;EE Europe/Tallinn;EG Africa/Cairo;EH Africa/El_Aaiun;ER Africa/Asmara;ES Africa/Ceuta Atlantic/Canary Europe/Madrid;ET Africa/Addis_Ababa;FI Europe/Helsinki;FJ Pacific/Fiji;FK Atlantic/Stanley;FM Pacific/Chuuk Pacific/Kosrae Pacific/Pohnpei;FO Atlantic/Faroe;FR Europe/Paris;GA Africa/Libreville;GB Europe/London;GE Asia/Tbilisi;GF America/Cayenne;GG Europe/Guernsey;GH Africa/Accra;GI Europe/Gibraltar;GL America/Danmarkshavn America/Nuuk America/Scoresbysund America/Thule;GM Africa/Banjul;GN Africa/Conakry;GP America/Guadeloupe;GQ Africa/Malabo;GR Europe/Athens;GS Atlantic/South_Georgia;GT America/Guatemala;GU Pacific/Guam;GW Africa/Bissau;GY America/Guyana;HK Asia/Hong_Kong;HN America/Tegucigalpa;HR Europe/Zagreb;HT America/Port-au-Prince;HU Europe/Budapest;ID Asia/Jakarta Asia/Jayapura Asia/Makassar Asia/Pontianak;IE Europe/Dublin;IL Asia/Jerusalem;IM Europe/Isle_of_Man;IN Asia/Kolkata;IO Indian/Chagos;IQ Asia/Baghdad;IR Asia/Tehran;IS Atlantic/Reykjavik;IT Europe/Rome;JE Europe/Jersey;JM America/Jamaica;JO Asia/Amman;JP Asia/Tokyo;KE Africa/Nairobi;KG Asia/Bishkek;KH Asia/Phnom_Penh;KI Pacific/Kanton Pacific/Kiritimati Pacific/Tarawa;KM Indian/Comoro;KN America/St_Kitts;KP Asia/Pyongyang;KR Asia/Seoul;KW Asia/Kuwait;KY America/Cayman;KZ Asia/Almaty Asia/Aqtau Asia/Aqtobe Asia/Atyrau Asia/Oral Asia/Qostanay Asia/Qyzylorda;LA Asia/Vientiane;LB Asia/Beirut;LC America/St_Lucia;LI Europe/Vaduz;LK Asia/Colombo;LR Africa/Monrovia;LS Africa/Maseru;LT Europe/Vilnius;LU Europe/Luxembourg;LV Europe/Riga;LY Africa/Tripoli;MA Africa/Casablanca;MC Europe/Monaco;MD Europe/Chisinau;ME Europe/Podgorica;MF America/Marigot;MG Indian/Antananarivo;MH Pacific/Kwajalein Pacific/Majuro;MK Europe/Skopje;ML Africa/Bamako;MM Asia/Yangon;MN Asia/Hovd Asia/Ulaanbaatar;MO Asia/Macau;MP Pacific/Saipan;MQ America/Martinique;MR Africa/Nouakchott;MS America/Montserrat;MT Europe/Malta;MU Indian/Mauritius;MV Indian/Maldives;MW Africa/Blantyre;MX America/Bahia_Banderas America/Cancun America/Chihuahua America/Ciudad_Juarez America/Hermosillo America/Matamoros America/Mazatlan America/Merida America/Mexico_City America/Monterrey America/Ojinaga America/Tijuana;MY Asia/Kuala_Lumpur Asia/Kuching;MZ Africa/Maputo;NA Africa/Windhoek;NC Pacific/Noumea;NE Africa/Niamey;NF Pacific/Norfolk;NG Africa/Lagos;NI America/Managua;NL Europe/Amsterdam;NO Europe/Oslo;NP Asia/Kathmandu;NR Pacific/Nauru;NU Pacific/Niue;NZ Pacific/Auckland Pacific/Chatham;OM Asia/Muscat;PA America/Panama;PE America/Lima;PF Pacific/Gambier Pacific/Marquesas Pacific/Tahiti;PG Pacific/Bougainville Pacific/Port_Moresby;PH Asia/Manila;PK Asia/Karachi;PL Europe/Warsaw;PM America/Miquelon;PN Pacific/Pitcairn;PR America/Puerto_Rico;PS Asia/Gaza Asia/Hebron;PT Atlantic/Azores Atlantic/Madeira Europe/Lisbon;PW Pacific/Palau;PY America/Asuncion;QA Asia/Qatar;RE Indian/Reunion;RO Europe/Bucharest;RS Europe/Belgrade;RU Asia/Anadyr Asia/Barnaul Asia/Chita Asia/Irkutsk Asia/Kamchatka Asia/Khandyga Asia/Krasnoyarsk Asia/Magadan Asia/Novokuznetsk Asia/Novosibirsk Asia/Omsk Asia/Sakhalin Asia/Srednekolymsk Asia/Tomsk Asia/Ust-Nera Asia/Vladivostok Asia/Yakutsk Asia/Yekaterinburg Europe/Astrakhan Europe/Kaliningrad Europe/Kirov Europe/Moscow Europe/Samara Europe/Saratov Europe/Ulyanovsk Europe/Volgograd;RW Africa/Kigali;SA Asia/Riyadh;SB Pacific/Guadalcanal;SC Indian/Mahe;SD Africa/Khartoum;SE Europe/Stockholm;SG Asia/Singapore;SH Atlantic/St_Helena;SI Europe/Ljubljana;SJ Arctic/Longyearbyen;SK Europe/Bratislava;SL Africa/Freetown;SM Europe/San_Marino;SN Africa/Dakar;SO Africa/Mogadishu;SR America/Paramaribo;SS Africa/Juba;ST Africa/Sao_Tome;SV America/El_Salvador;SX America/Lower_Princes;SY Asia/Damascus;SZ Africa/Mbabane;TC America/Grand_Turk;TD Africa/Ndjamena;TF Indian/Kerguelen;TG Africa/Lome;TH Asia/Bangkok;TJ Asia/Dushanbe;TK Pacific/Fakaofo;TL Asia/Dili;TM Asia/Ashgabat;TN Africa/Tunis;TO Pacific/Tongatapu;TR Europe/Istanbul;TT America/Port_of_Spain;TV Pacific/Funafuti;TW Asia/Taipei;TZ Africa/Dar_es_Salaam;UA Europe/Kyiv Europe/Simferopol;UG Africa/Kampala;UM Pacific/Midway Pacific/Wake;UY America/Montevideo;UZ Asia/Samarkand Asia/Tashkent;VC America/St_Vincent;VE America/Caracas;VG America/Tortola;VI America/St_Thomas;VN Asia/Ho_Chi_Minh;VU Pacific/Efate;WF Pacific/Wallis;WS Pacific/Apia;YE Asia/Aden;YT Indian/Mayotte;ZA Africa/Johannesburg;ZM Africa/Lusaka;ZW Africa/Harare";
const nation = new Map<string, string>();
for (const l of ZONES.split(";")) { const [c, ...z] = l.split(" "); for (const q of z) nation.set(q, c); }

let look: ((lat: number, lon: number) => string) | null = null;
/** Loads the world's time zone map. Must be done before asking about anywhere abroad. */
export const atlas = async (): Promise<void> => { look ??= (await import("@photostructure/tz-lookup")).default; };
export const tzAt = (lat: number, lon: number): string => { try { return look?.(lat, lon) ?? "Etc/UTC"; } catch { return "Etc/UTC"; } };
let was = { lat: 99, lon: 0, c: "" };
/** Two letters of the country a point is in; "" at sea. The middle of the United States needs no map. */
export function countryAt(lat: number, lon: number): string {
  if (lat > 32.8 && lat < 41.4 && lon < -76 && lon > -117) return "US";
  if (lat === was.lat && lon === was.lon && look) return was.c;
  const z = tzAt(lat, lon);
  return (was = { lat, lon, c: z.startsWith("Etc") ? inUsa(lat, lon) ? "US" : "" : nation.get(z) ?? "US" }).c;
}
export const countryName = (c: string): string => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(c) ?? c; } catch { return c; } };

const has = (list: string) => { const s = new Set(list.split(" ")); return (c: string) => s.has(c); };
export const keepsLeft = has("GB IE JE GG IM MT CY AU NZ JP IN PK BD LK NP BT MV TH MY SG ID BN TL HK MO PG FJ SB TO WS TV KI NR CK NU TK NF CX CC ZA NA BW ZW ZM MZ MW TZ KE UG LS SZ MU SC JM BB BS TT GD LC VC AG KN DM GY SR AI BM KY VG VI TC MS FK SH IO");
/** Countries that part the two directions with yellow paint. */
export const yellow = has("US CA MX GT SV HN NI CR PA CO VE EC PE BO CL AR UY PY BR CU DO HT PR JM CN KR TW NO TH PH");
const miles = has("US GB LR");
export const mph = (c: string) => miles(c);
/** Usual speeds by kind of street, in km/h, where no limit is mapped. */
export const PACE = [20, 20, 35, 45, 50, 60, 80, 110];

/** Ready-made aerial squares that governments give away. {z}/{x}/{y} are filled in. */
const WMTS = (host: string, layer: string, set: string, style = "normal") => `${host}?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=${style}&TILEMATRIXSET=${set}&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;
export const PHOTOS: Record<string, { rgb: string; nir?: string }> = {
  FR: { rgb: WMTS("https://data.geopf.fr/wmts", "ORTHOIMAGERY.ORTHOPHOTOS", "PM"), nir: WMTS("https://data.geopf.fr/wmts", "ORTHOIMAGERY.ORTHOPHOTOS.IRC", "PM") },
  JP: { rgb: "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg" },
  ES: { rgb: WMTS("https://www.ign.es/wmts/pnoa-ma", "OI.OrthoimageCoverage", "GoogleMapsCompatible", "default") },
  AT: { rgb: "https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg" },
  NL: { rgb: "https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg", nir: "https://service.pdok.nl/hwh/luchtfotocir/wmts/v1_0/Actueel_ortho25IR/EPSG:3857/{z}/{x}/{y}.jpeg" },
  CH: { rgb: "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg" },
};

/** How a country builds. */
export interface Ways {
  /** colours and stuff of walls on houses, and on what stands taller */ walls: [string, string][]; tall: [string, string][];
  roofs: string[]; /** colours of level roofs */ tops: string[]; /** stuff of sloping roofs */ tile?: string;
  /** share of houses, and of town buildings, under a sloping roof */ slope: [number, number]; pitch: number; /** gables look at the street */ gable?: boolean;
  /** usual height in metres: houses apart, houses close together, the heart of a town */ rise: [number, number, number];
  /** bare ground instead of lawns */ dry?: boolean; /** width of streets next to American ones */ wide: number;
  /** share of palms, and of evergreens */ palm: number; ever: number; mild?: boolean;
}
/** Windows of ordinary buildings: size, distance from one to the next, glazing, and what hangs beside or before them. */
export interface Panel { w: number; h: number; pitch: number; /** glazing: halves side by side, or a sash that slides up */ sash?: boolean; frame: string[]; /** share of buildings with shutters, and their colours */ leaves?: [number, string[]]; /** share of upper windows behind a railing */ rail?: number; /** a balcony deep enough to stand on, in metres */ deep?: number; /** plain wall around them */ bare?: boolean }
const WHITE = ["#ece9e1", "#e4e0d6"], ALU = ["#a9aba9", "#77797a", "#c9cac6"], DARK = ["#4a3a2e", "#3a3632", "#5a4636"];
const PANELS: Record<string, Panel> = {
  holy: { w: 1.05, h: 1.45, pitch: 2.9, frame: [...ALU, "#e4e0d6"], rail: 0.18, deep: 1.1, bare: true },
  coast: { w: 1.4, h: 1.35, pitch: 3, frame: ALU, rail: 0.35, deep: 1.4, bare: true },
  egypt: { w: 1.1, h: 1.45, pitch: 2.9, frame: [...DARK, "#a9aba9"], leaves: [0.45, ["#6a5038", "#7d6a4c", "#4f5f4a"]], rail: 0.4, deep: 1.1, bare: true },
  arab: { w: 1.05, h: 1.35, pitch: 3, frame: [...DARK, ...ALU], rail: 0.15, deep: 1, bare: true },
  italy: { w: 1.05, h: 1.75, pitch: 2.7, frame: [...WHITE, "#5a4636"], leaves: [0.82, ["#3f5a45", "#4a6350", "#5b4634", "#6d5a48", "#7c8278"]], rail: 0.12, deep: 0.8 },
  spain: { w: 1.1, h: 2.1, pitch: 2.8, frame: [...WHITE, ...DARK], leaves: [0.3, ["#5b4634", "#3f5a45", "#6d5a48"]], rail: 0.7, deep: 0.55 },
  greece: { w: 1.1, h: 1.7, pitch: 2.9, frame: WHITE, leaves: [0.4, ["#3d5f7a", "#5f6f60", "#6d5a48"]], rail: 0.5, deep: 1.2, bare: true },
  france: { w: 1.15, h: 2.05, pitch: 2.45, frame: WHITE, leaves: [0.35, ["#d9d6cd", "#b9bdb8", "#8fa0a5"]], rail: 0.85, deep: 0.28 },
  britain: { w: 1.1, h: 1.85, pitch: 2.75, sash: true, frame: WHITE },
  low: { w: 1.3, h: 1.95, pitch: 2.5, sash: true, frame: WHITE },
  middle: { w: 1.15, h: 1.6, pitch: 2.65, frame: WHITE },
  north: { w: 1.15, h: 1.5, pitch: 2.7, frame: WHITE },
  east: { w: 1.4, h: 1.5, pitch: 2.9, frame: WHITE, rail: 0.2, deep: 1, bare: true },
  turkey: { w: 1.3, h: 1.5, pitch: 2.8, frame: WHITE, rail: 0.35, deep: 1.1 },
  japan: { w: 1.75, h: 1.4, pitch: 3.2, frame: ALU, rail: 0.35, deep: 1.1, bare: true },
  china: { w: 1.6, h: 1.5, pitch: 3, frame: ALU, rail: 0.2, deep: 1.1, bare: true },
  tropic: { w: 1.3, h: 1.4, pitch: 3, frame: [...WHITE, ...DARK, "#a9aba9"], rail: 0.4, deep: 1.1, bare: true },
  india: { w: 1.1, h: 1.35, pitch: 3, frame: DARK, rail: 0.4, deep: 1, bare: true },
  sahel: { w: 1.1, h: 1.2, pitch: 3.2, frame: [...DARK, "#a9aba9"], rail: 0.15, deep: 1, bare: true },
  latin: { w: 1.1, h: 1.6, pitch: 2.9, frame: [...DARK, "#e4e0d6"], rail: 0.4, deep: 0.6 },
  south: { w: 1.4, h: 1.45, pitch: 3.2, frame: [...WHITE, "#77797a"], rail: 0.12, deep: 1.2 },
};
const panelOf = new Map<Ways, Panel>();
/** How windows usually look where these ways are kept. */
export function panels(w: Ways): Panel { if (!panelOf.size) for (const k in WAYS) panelOf.set(WAYS[k], PANELS[k]); return panelOf.get(w)!; }
const of = (m: string, ...c: string[]) => c.map((v): [string, string] => [v, m]);
const GREY = ["8b8a86", "9a9893", "7c7b78", "a5a29b"], TERRA = ["a5633f", "b0714a", "985a3c", "a9764f", "8f5a42"], SLATE = ["4a4f56", "555a60", "41454b", "5d5f62"], BROWN = ["7a4534", "8a4f3a", "6c4234", "94563c", "5a4a43"], SAND = ["c8b795", "bfae8d", "d0c1a2", "b8a888"];
const WAYS: Record<string, Ways> = {
  // Jerusalem has required facing in its pale local limestone since 1918, and much of the hill country follows.
  holy: { walls: of("stone", "d9cbab", "cfbf9d", "e0d4b8", "d3c5a6", "c9b894"), tall: of("stone", "d9cbab", "d3c5a6", "e0d4b8", "cdbd9b"), roofs: ["a85f42", "b26b4c", "9c5a40"], tops: ["c9c0ac", "b8b0a0", "d2cab8", "a9a293"], slope: [0.12, 0.03], pitch: 0.42, rise: [6.4, 8, 10], dry: true, wide: 0.72, palm: 0.12, ever: 0.6, mild: true },
  coast: { walls: of("stucco", "e9e4d8", "ded6c4", "d8cdb8", "e4dccb", "cfc6b4"), tall: of("stucco", "e9e4d8", "ded6c4", "d6cfc0", "e6dfd0", "c9c2b3"), roofs: ["a85f42", "b26b4c", "9c5a40"], tops: ["c4bfb3", "b3afa6", "d0cbc0"], slope: [0.3, 0.03], pitch: 0.42, rise: [6.4, 9.5, 13], dry: true, wide: 0.75, palm: 0.28, ever: 0.45, mild: true },
  egypt: { walls: [...of("brick", "a5745a", "9c6c54"), ...of("stucco", "cdb994", "c2ad89", "d8c7a4", "b8a27f")], tall: [...of("stucco", "cdb994", "c2ad89", "d3c4a5", "b5a386", "c9bda6"), ...of("brick", "a5745a", "96684f")], roofs: SAND, tops: ["a99c86", "b7aa92", "98907f"], slope: [0, 0], pitch: 0.3, rise: [7, 13, 17], dry: true, wide: 0.66, palm: 0.5, ever: 0.3, mild: true },
  arab: { walls: of("stucco", "d9ccb2", "cfc0a3", "e4dac6", "c6b698", "ddd3c0"), tall: of("stucco", "d9ccb2", "cfc0a3", "e0d6c2", "c9bda6"), roofs: SAND, tops: ["bdb29c", "cabfa9", "aca28e"], slope: [0.02, 0], pitch: 0.3, rise: [6.4, 9, 12], dry: true, wide: 0.8, palm: 0.5, ever: 0.3, mild: true },
  italy: { walls: of("stucco", "d9b27c", "d2a06b", "e2c79a", "cf9a72", "ddc3a0", "c98f66", "e6d5b5"), tall: of("stucco", "d6ac78", "cf9a6a", "e0c397", "c98f6b", "dcc4a2", "d8b48a", "e4d3b4"), roofs: TERRA, tops: ["b59a80", "a89482", "bda88f"], slope: [0.92, 0.85], pitch: 0.36, rise: [6.8, 11, 16.5], wide: 0.68, palm: 0.06, ever: 0.45, mild: true },
  spain: { walls: of("stucco", "e6dcc6", "dcc9a4", "ede6d8", "d3b78c", "cfa87c", "e2d2b4"), tall: [...of("stucco", "dccaa8", "e2d5bb", "cfb48c", "d8c3a0", "e8dfcd"), ...of("brick", "a96f4f")], roofs: TERRA, tops: ["b48f72", "a99581", "c0a68c"], slope: [0.85, 0.5], pitch: 0.36, rise: [6.4, 10, 17], dry: true, wide: 0.68, palm: 0.1, ever: 0.45, mild: true },
  greece: { walls: of("stucco", "efece3", "e8e2d4", "e4d8bf", "f1efe8", "ddd0b6"), tall: of("stucco", "e8e3d7", "ddd5c4", "e6dcc6", "d5ccba"), roofs: TERRA, tops: ["c0bab0", "b0aba2", "cac4b9"], slope: [0.5, 0.12], pitch: 0.36, rise: [6.2, 10, 16], dry: true, wide: 0.66, palm: 0.08, ever: 0.6, mild: true },
  france: { walls: of("stucco", "e2d8c3", "d9cdb4", "e8e1d1", "cfc2a8", "ddd2bc"), tall: of("stone", "ded3bb", "d6cab0", "e4dac5", "cfc3aa", "dad0ba"), roofs: ["6f6a66", "5f6064", "8a5a44", "7a5644", "54575c"], tops: ["9aa0a3", "8c9295", "a4a8a9"], slope: [0.97, 0.88], pitch: 0.72, rise: [6.8, 10, 17.5], wide: 0.7, palm: 0, ever: 0.2 },
  britain: { walls: [...of("brick", "9b5a45", "8c5040", "a4694f", "b08a62", "a6825c"), ...of("stucco", "e6e1d5")], tall: [...of("brick", "a5845f", "9b7a58", "8f5543", "ab8d6a"), ...of("stone", "d8cfbc", "cdc4b1"), ...of("stucco", "e8e4da")], roofs: [...SLATE, "6e4b3e", "7a5142"], tops: ["8f8f8d", "7e7f7e", "9c9b97"], slope: [0.98, 0.6], pitch: 0.7, rise: [7.6, 9.2, 15], wide: 0.7, palm: 0, ever: 0.2 },
  low: { walls: of("brick", "8a5341", "7a4a3c", "9a6650", "6b4438", "a5806a"), tall: [...of("brick", "7a4a3c", "8a5341", "5f4036", "9a6c58"), ...of("stucco", "ddd6c7")], roofs: ["8a4f3a", "9a5a40", "4b4c50", "5a4a44"], tops: ["7e7d7a", "8d8c88", "6f6e6c"], slope: [0.95, 0.72], pitch: 1, gable: true, rise: [7.6, 10, 14], wide: 0.66, palm: 0, ever: 0.15 },
  middle: { walls: of("stucco", "e6dcc4", "ddd0b0", "ece7dc", "d9c49a", "cfd2c4", "e0c8b0"), tall: of("stucco", "ddd0b4", "e4dac4", "d4c08f", "ccc7b8", "d8bfa4", "c9cbbd"), roofs: BROWN, tops: ["8f8c86", "9c9992", "7f7d79"], slope: [0.96, 0.85], pitch: 0.85, rise: [7.4, 11, 18], wide: 0.72, palm: 0, ever: 0.35 },
  north: { walls: [...of("wood", "9a3f33", "e6d9ae", "ece8de", "d2a95e", "8a372d"), ...of("stucco", "e2d2a6")], tall: of("stucco", "e2c88e", "d9b27a", "e6dcc4", "cf9f72", "d9d2c4"), roofs: ["4a4a4b", "7a4534", "3f4144", "5a4a43"], tops: ["77787a", "86878a", "66676a"], slope: [0.96, 0.8], pitch: 0.62, rise: [6.8, 9, 18], wide: 0.76, palm: 0, ever: 0.6 },
  east: { walls: [...of("stucco", "d8cfbc", "e2dac8", "cbbf9f"), ...of("wood", "8a7a5c", "6f7f6a"), ...of("brick", "a5705a", "b9a48c")], tall: [...of("concrete", "c9c5bb", "bdb9b0", "d3cec2"), ...of("brick", "b29a80", "a5705a"), ...of("stucco", "dccaa0", "e0d4b8")], roofs: ["6b6c6e", "7a4a3a", "5c6a5e", "8a8b8c"], tops: ["7b7b79", "8a8986", "6c6c6b"], slope: [0.95, 0.3], pitch: 0.6, rise: [5.6, 10, 18], wide: 0.86, palm: 0, ever: 0.3 },
  turkey: { walls: of("stucco", "e2d5b8", "ddc49c", "e8e0cf", "d3ad86", "cfd0c0"), tall: of("stucco", "e0d2b4", "d9bd92", "e6decd", "cfa98a", "d0cdbe"), roofs: ["a5593d", "b0664a", "98533b"], tops: ["b0a69a", "a1988d"], slope: [0.85, 0.6], pitch: 0.38, rise: [6.4, 12, 16], dry: true, wide: 0.7, palm: 0.03, ever: 0.4, mild: true },
  japan: { walls: of("stucco", "e2dfd6", "d3cdc0", "c4bcae", "b3aa9b", "ece9e2", "9c958a", "cbbfa6"), tall: of("concrete", "d8d5cd", "c6c2b9", "e4e1da", "b5b0a6", "a99f90", "cfc6b6"), roofs: ["3d4249", "4a4f55", "565451", "5f4a42", "33373d"], tops: ["a3a5a4", "b1b2b0", "929594", "8ea093"], slope: [0.85, 0.12], pitch: 0.46, rise: [6.8, 8, 16], wide: 0.52, palm: 0.02, ever: 0.45 },
  china: { walls: [...of("concrete", "c9c4b8", "d6d1c6", "bbb5a8"), ...of("brick", "9a6a55")], tall: of("concrete", "d2cbbd", "c4bdb0", "dcd6ca", "b9aa95", "cbb59a", "cfd1cf"), roofs: ["55585a", "6a6460", "8a4c3a"], tops: ["9a9995", "a8a6a0", "8a8987"], slope: [0.5, 0.05], pitch: 0.5, rise: [6.6, 11, 22], wide: 0.9, palm: 0.03, ever: 0.35 },
  tropic: { walls: [...of("stucco", "e8dfc8", "dcc79c", "cfd9cb", "e2bfa0", "c8d3d6", "efe9da"), ...of("wood", "9a7a58")], tall: of("concrete", "d9d3c5", "c9c2b3", "e2dac6", "bfb8a9", "d8c09c", "c5cdcb"), roofs: ["a0583c", "8a4d38", "7f8486", "56735f", "9aa0a0"], tops: ["a29e96", "b2ada3", "8f8b84"], slope: [0.85, 0.25], pitch: 0.5, rise: [5.6, 9, 14], wide: 0.72, palm: 0.4, ever: 0.4, mild: true },
  india: { walls: of("stucco", "e2d2ac", "d9b98c", "cfd3bf", "e6c6a4", "c9d0d2", "d8a98a", "ece2cc"), tall: of("stucco", "dccfb2", "d0bb98", "e0d6c0", "c9bfae", "d3b090"), roofs: ["9a5a40", "8b8a86"], tops: ["a8a093", "b7ae9e", "98917f"], slope: [0.12, 0.03], pitch: 0.4, rise: [5.4, 9, 12.5], dry: true, wide: 0.72, palm: 0.25, ever: 0.4, mild: true },
  sahel: { walls: [...of("stucco", "d2b68c", "c7a578", "dcc9a4", "e2d6bd"), ...of("brick", "a5694c")], tall: of("concrete", "cfc5b2", "c2b8a4", "dbd2bf", "b9ab92"), roofs: ["8c8a86", "8a5a44", "9a9690", "7a4c3a"], tops: ["a39a8a", "b0a693"], slope: [0.8, 0.2], pitch: 0.3, rise: [3.6, 5, 11], dry: true, wide: 0.8, palm: 0.15, ever: 0.4, mild: true },
  latin: { walls: of("stucco", "e4cfa0", "d9a878", "cfd6c4", "e8dfcb", "d28f6c", "bcd0d2", "e2b9a0", "efe8d8"), tall: of("concrete", "d8d1c2", "c8c0b0", "e2dbcb", "bdb3a2", "d5bd98"), roofs: TERRA, tops: ["a8a196", "b6aea1", "98928a"], slope: [0.5, 0.12], pitch: 0.4, rise: [4.4, 6.6, 13], wide: 0.82, palm: 0.18, ever: 0.4, mild: true },
  south: { walls: [...of("brick", "a5654c", "b98a68", "8f5543", "c9a98a"), ...of("stucco", "e6e0d2", "d8cfbc"), ...of("wood", "e4e2da", "c9cfcb")], tall: of("concrete", "cfcac0", "bdb8ae", "ddd8cc", "b3a694"), roofs: ["7d8083", "a5593d", "55585b", "8f9294", "7a4a3c"], tops: ["9b9c9a", "8a8b8a", "abaaa5"], slope: [0.96, 0.25], pitch: 0.42, rise: [4.4, 6.5, 14], dry: true, wide: 0.94, palm: 0.08, ever: 0.7, mild: true },
};
const LIKE: Record<string, string> = {};
for (const [w, l] of Object.entries({
  egypt: "EG SD", arab: "SA AE QA KW BH OM YE IQ SY JO LB LY TN DZ MA EH IR AF PK TM UZ", italy: "IT SM VA HR SI ME AL MC", spain: "ES PT AD GI", greece: "GR CY MT MK", france: "FR LU", britain: "GB IE JE GG IM", low: "NL BE", middle: "DE AT CH LI CZ SK PL HU",
  north: "SE NO FI DK IS FO EE LV LT AX SJ GL", east: "RU UA BY MD RO BG RS BA XK GE AM AZ KZ KG TJ MN", turkey: "TR", japan: "JP", china: "CN KR KP TW HK MO", tropic: "TH VN KH LA MM MY SG ID PH BN TL PG FJ SB VU NC PF WS TO GU MP PW FM MH KI NR TV LK MV MU SC RE YT",
  india: "IN BD NP BT", latin: "MX GT BZ SV HN NI CR PA CO VE EC PE BO CL AR UY PY BR GY SR GF CU DO HT JM PR BS BB TT GD LC VC AG KN DM GP MQ AW CW SX BQ MF BL VG VI KY TC AI MS", south: "AU NZ ZA NA",
})) for (const c of l.split(" ")) LIKE[c] = w;

export function waysOf(lat: number, lon: number): Ways | null {
  const c = countryAt(lat, lon);
  if (!c || c === "US" || c === "CA" || c === "PM" || c === "BM") return null;
  if (c === "PS" || c === "IL") return WAYS[c === "PS" && lon > 34.7 || lon > 35.05 ? "holy" : "coast"];
  if (c === "FR" && lat < 44.6) return WAYS.italy;
  if (c === "JO" || c === "LB" || c === "SY") return lon < 36.6 ? WAYS.holy : WAYS.arab;
  return WAYS[LIKE[c] ?? "sahel"];
}
const styles = new Map<Ways, RegionStyle>();
export function styleOf(w: Ways): RegionStyle {
  let s = styles.get(w);
  if (!s) styles.set(w, s = { id: "abroad", look: "mixed", wallMats: ["stucco"], wallCols: w.walls.map((v) => v[0]), roofCols: w.roofs, roofShape: w.slope[0] < 0.4 ? "flat" : "gable", porch: 0, shutters: 0, evergreen: w.ever, palm: w.palm, treeH: [6, 14], ways: w });
  return s;
}
