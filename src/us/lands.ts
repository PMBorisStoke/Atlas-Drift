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
export function panels(w: Ways): Panel { if (!panelOf.has(WAYS.holy)) for (const k in WAYS) panelOf.set(WAYS[k], PANELS[k]); return panelOf.get(w)!; }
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
type Twist = Partial<Ways> & { pane?: Partial<Panel> };
const same = (...a: [string, string][]): Twist => ({ walls: a, tall: a });
const GREEN = ["#3f5a45", "#4a6350", "#36503f"], BROWNS = ["#5b4634", "#6d5a48", "#4d3b2c"], ORANGE = ["b8623f", "c06c46", "ab5838"], BLACK = ["#23282a", "#2c3230"];
/** Cities that look unlike the rest of their country: a centre, how far it reaches in kilometres, whose ways it starts from, and what differs. Colours are judged by eye from open photographs and common knowledge, not counted. */
const CITIES: [lat: number, lon: number, km: number, like: string, t: Twist][] = [
  // Italy and the Adriatic
  [41.895, 12.48, 9, "italy", { ...same(...of("stucco", "d29a62", "c98a58", "dcb07a", "c67f56", "e2bfa2", "dfb59a", "d8a672", "e9dabd")), slope: [0.8, 0.55], rise: [8, 14, 19], pane: { leaves: [0.85, ["#6d5a48", "#5b4634", "#7c8278", "#4a6350"]] } }],
  [43.77, 11.255, 6, "italy", { ...same(...of("stucco", "e4d3aa", "dcc797", "e9dcbe", "d9bf8a", "e0cba0", "d5c3a0"), ...of("stone", "bfae8d")), slope: [0.97, 0.95], rise: [8, 14, 18], pane: { leaves: [0.8, [...GREEN, "#5b4634"]] } }],
  [45.436, 12.333, 5, "italy", { ...same(...of("stucco", "bd6e4e", "c98660", "d6a878", "b9624a", "dcb994", "c77a56"), ...of("brick", "a4604a", "9b5844")), slope: [0.98, 0.97], rise: [9, 13, 15], pane: { h: 1.85, leaves: [0.7, [...GREEN, "#2f4a3c"]], rail: 0.2, deep: 0.5 } }],
  [44.494, 11.343, 6, "italy", { ...same(...of("stucco", "c4744c", "cf8a5a", "d9a468", "b9633f", "d58f5e", "e0b880"), ...of("brick", "a86547")), slope: [0.97, 0.92], rise: [8, 14, 17] }],
  [40.85, 14.26, 9, "italy", { ...same(...of("stucco", "e0bd84", "d9a78a", "c9785a", "e6d3a8", "d6b06c", "cfc3ae", "e2c4ae")), slope: [0.3, 0.2], rise: [8, 16, 21], pane: { rail: 0.8, deep: 0.8, leaves: [0.6, [...GREEN, "#7c8278"]] } }],
  [45.465, 9.19, 9, "italy", { ...same(...of("stucco", "dcc07e", "d6b48a", "cfc6b2", "e2d3ac", "c9a77c", "bfb8a8"), ...of("stone", "cdc6b6")), slope: [0.9, 0.8], rise: [9, 17, 22], pane: { rail: 0.55, deep: 0.8, leaves: [0.6, ["#7c8278", "#6d5a48", "#8b8d86"]] } }],
  [45.07, 7.685, 8, "italy", { ...same(...of("stucco", "e2d2a8", "d9c594", "d4c7ae", "e6dcc4", "c9b48c")), slope: [0.96, 0.92], rise: [9, 17, 21], pane: { rail: 0.6, deep: 0.8, leaves: [0.7, ["#8b8d86", "#a5a598", "#6d5a48"]] } }],
  [44.41, 8.935, 7, "italy", { ...same(...of("stucco", "e2b86c", "d99a72", "e6cf9c", "cf8168", "dcc0a0", "e0a884")), roofs: ["6d7072", "7a7d7e", "5f6365"], slope: [0.9, 0.85], rise: [10, 18, 22], pane: { h: 1.95, leaves: [0.95, ["#2f5a44", "#3a6650", "#36503f"]] } }],
  [43.318, 11.331, 3, "italy", { ...same(...of("brick", "a8694c", "b0745a", "9b5e46", "b98468"), ...of("stucco", "d9b98c")), slope: [0.98, 0.97], rise: [8, 14, 16] }],
  [40.35, 18.17, 6, "italy", { ...same(...of("stone", "e4d5ae", "dccb9f", "eadfc0")), slope: [0.05, 0.03], rise: [6, 9, 11], pane: { leaves: [0.5, GREEN] } }],
  [40.666, 16.606, 4, "italy", { ...same(...of("stone", "dccfae", "d2c29c", "e4d9bc")), slope: [0.7, 0.6], rise: [6, 8, 10], pane: { leaves: [0.3, BROWNS] } }],
  [42.6507, 18.094, 5, "italy", { ...same(...of("stone", "e2d8c2", "d9cdb4", "ebe3d2")), roofs: ORANGE, slope: [0.98, 0.98], rise: [7, 10, 13], pane: { leaves: [0.9, GREEN] } }],
  [43.51, 16.44, 5, "italy", { walls: of("stone", "e2d8c2", "d9cdb4", "ebe3d2"), roofs: ORANGE, pane: { leaves: [0.8, GREEN] } }],
  // Spain and Portugal
  [41.393, 2.165, 8, "spain", { ...same(...of("stucco", "d9c49c", "cfb088", "e0d2b4", "c9a27c", "d6b9a0", "c4b79c"), ...of("stone", "cdbf9f")), slope: [0.5, 0.05], rise: [8, 17, 22], pane: { h: 2.2, rail: 0.92, deep: 0.6, leaves: [0.55, ["#6d5a48", "#5b4634", "#4a6350", "#8b8d86"]] } }],
  [40.418, -3.7, 9, "spain", { ...same(...of("stucco", "dcc298", "d6ad84", "e2d0ac", "cf9f7a", "d9c9b0"), ...of("brick", "a96f4f", "b17a58")), slope: [0.85, 0.7], rise: [8, 16, 20], pane: { rail: 0.9, deep: 0.45, h: 2.2 } }],
  [37.388, -5.99, 7, "spain", { ...same(...of("stucco", "f0ebdf", "f2eee4", "e2c27c", "ece4d2", "d9a868", "efe8da")), slope: [0.5, 0.25], rise: [6.5, 9.5, 13], pane: { rail: 0.8, deep: 0.5, leaves: [0.15, GREEN] } }],
  [37.178, -3.597, 5, "spain", { ...same(...of("stucco", "f0ece2", "ece5d6", "f2efe8", "e4d2ac")), slope: [0.95, 0.75] }],
  [37.88, -4.78, 4, "spain", { ...same(...of("stucco", "f3f0e8", "efeae0", "f1ece2", "e6cf9a")), slope: [0.9, 0.7], rise: [6, 8, 11] }],
  [39.858, -4.024, 2.5, "spain", { ...same(...of("brick", "b08362", "a87656"), ...of("stone", "c4ae88"), ...of("stucco", "d9c6a0")), slope: [0.98, 0.95], rise: [7, 10, 12] }],
  [38.715, -9.14, 7, "spain", { ...same(...of("stucco", "e8d79f", "e6b9a8", "efe9dc", "b9cbd2", "e2a98c", "cfd6b8", "f0ebe0", "d98f76")), roofs: ORANGE, slope: [0.95, 0.88], rise: [8, 13, 17], pane: { rail: 0.7, deep: 0.35, h: 2.1, frame: ["#ece9e1"], leaves: [0, GREEN] } }],
  [41.146, -8.613, 6, "spain", { ...same(...of("stucco", "7f9fb5", "d9b25e", "c96f5a", "e9e4d8", "6f927c", "a9bcc4", "d8a07c", "e6d7a8")), roofs: ORANGE, slope: [0.98, 0.95], rise: [8, 13, 16], pane: { w: 1.05, h: 2.3, pitch: 2.1, rail: 0.75, deep: 0.35, frame: ["#ece9e1", "#36503f", "#7b2d26"], leaves: [0, GREEN] } }],
  // France
  [48.8566, 2.345, 6.5, "france", { walls: of("stone", "ddd5c2", "d5ccb8", "e4dccc", "cfc6b2"), tall: of("stone", "ddd5c2", "d5ccb8", "e4dccc", "cfc6b2", "d9d0bd"), roofs: ["6f787f", "7b848a", "646c73", "59616a"], tops: ["8d969b", "9aa3a7"], slope: [0.97, 0.94], rise: [9, 17, 20], pane: { rail: 0.95 } }],
  [45.764, 4.832, 7, "france", { ...same(...of("stucco", "d9a97c", "d6b98e", "c98d6a", "e0c9a0", "d9bfa4", "cfa086", "dccfb4")), roofs: TERRA, slope: [0.97, 0.94], pitch: 0.42, rise: [9, 17, 20], pane: { rail: 0.6, leaves: [0.45, ["#8b8d86", "#a5a598", "#7f8a86"]] } }],
  [44.838, -0.578, 6, "france", { ...same(...of("stone", "dfcda4", "d6c296", "e6d7b4", "cfb98c")), roofs: ["a5633f", "a9764f", "5f6064"], slope: [0.97, 0.94], pitch: 0.42, rise: [6, 10, 14], pane: { rail: 0.6, leaves: [0.45, ["#d9d6cd", "#8fa0a5"]] } }],
  [43.604, 1.444, 6, "italy", { ...same(...of("brick", "c08468", "b87a5e", "c99076", "ad6e54"), ...of("stucco", "e0b89a", "e6cdb0")), slope: [0.97, 0.92], rise: [7, 12, 15], pane: { h: 2, rail: 0.6, deep: 0.28, leaves: [0.7, ["#8fa0a5", "#b9bdb8", "#7f9aa6"]] } }],
  [43.7, 7.27, 6, "italy", { ...same(...of("stucco", "e2ae5e", "d98a5e", "e8cf92", "cf7452", "efdcb4", "e6b98a")), slope: [0.8, 0.6], rise: [8, 15, 19], pane: { rail: 0.5, leaves: [0.95, ["#5f8a78", "#7aa39a", "#3f6a55"]] } }],
  [43.296, 5.375, 8, "italy", { ...same(...of("stucco", "dfc79c", "d9b48a", "e6d6b6", "cfa884", "e2cdb0")), rise: [7, 13, 16], pane: { leaves: [0.8, ["#8fa0a5", "#b9bdb8", "#7c8278"]] } }],
  [48.583, 7.747, 5, "france", { ...same(...of("stucco", "ece4d2", "dfc7a4", "cfa28a", "e6d3a8", "c4c8b4", "d9b8a8", "d2d2cb")), roofs: BROWN, slope: [0.99, 0.98], pitch: 1.15, gable: true, rise: [8, 13, 16], pane: { rail: 0.05, leaves: [0.6, ["#6d4a3a", "#4a6350", "#5a7484"]] } }],
  [48.077, 7.357, 4, "france", { ...same(...of("stucco", "ece4d2", "dfa56e", "c97f64", "e6cf8c", "a9bfae", "8fb0bd", "d9a99a")), roofs: BROWN, slope: [1, 1], pitch: 1.15, gable: true, rise: [8, 11, 13], pane: { rail: 0.03, leaves: [0.6, ["#6d4a3a", "#4a6350", "#5a7484"]] } }],
  [50.633, 3.06, 7, "low", { ...same(...of("brick", "9a5642", "8a4b3a", "a86a50", "b5806a"), ...of("stucco", "e2d6bd")), rise: [8, 11, 14] }],
  [48.649, -2.007, 3, "france", { ...same(...of("stone", "a9a296", "b5ac9c", "9c968c")), roofs: SLATE, slope: [1, 1], pitch: 1.1, rise: [7, 14, 17], pane: { rail: 0.1, leaves: [0.1, WHITE] } }],
  // Britain and Ireland
  [51.497, -0.175, 2.6, "britain", { ...same(...of("stucco", "f0ece1", "ebe5d8", "f2efe6"), ...of("brick", "a2543f", "94513e", "a8865e")), slope: [0.7, 0.35], rise: [10, 15, 18], pane: { h: 2.05 } }],
  [51.512, -0.2, 2, "britain", { ...same(...of("stucco", "f0ece1", "e6c9b4", "bcd0d8", "ead9a4", "c9d6bc", "dcb8b4", "ebe5d8"), ...of("brick", "a8865e")), slope: [0.6, 0.35], rise: [9, 12, 15], pane: { h: 2 } }],
  [51.51, -0.12, 17, "britain", { walls: [...of("brick", "a8885f", "9c7c56", "b0926a", "94694c", "9b5a45", "a4694f"), ...of("stucco", "ebe5d8")], tall: [...of("brick", "a8885f", "9c7c56", "8f5543", "96563f"), ...of("stone", "d8d2c2", "cfc8b6")], slope: [0.97, 0.5], rise: [8, 10.5, 17] }],
  [55.95, -3.19, 7, "britain", { ...same(...of("stone", "a89a80", "9c8e76", "b5a88c", "8f8370", "bdb096")), roofs: SLATE, slope: [0.98, 0.95], rise: [8, 14, 17], pane: { h: 2 } }],
  [55.862, -4.26, 8, "britain", { ...same(...of("stone", "a86a54", "b5775e", "cbb68e", "c0a87e", "9c604c")), roofs: SLATE, slope: [0.98, 0.94], rise: [8, 14, 16], pane: { h: 1.95 } }],
  [57.148, -2.1, 5, "britain", { ...same(...of("stone", "a5a5a3", "b0b0ad", "989896")), roofs: SLATE, slope: [0.98, 0.94] }],
  [51.382, -2.36, 4, "britain", { ...same(...of("stone", "dcc592", "d3ba86", "e2cfa2", "c9b07e")), roofs: SLATE, slope: [0.98, 0.9], rise: [8, 12, 14], pane: { h: 2 } }],
  [51.753, -1.258, 3, "britain", { ...same(...of("stone", "d6bf8e", "ccb482", "ddc99c"), ...of("brick", "a5654c", "b0896a"), ...of("stucco", "ece0c8", "d9c2b0")), slope: [0.98, 0.85] }],
  [51.85, -1.8, 26, "britain", { ...same(...of("stone", "d3b982", "c9ad78", "dcc595", "c2a876")), roofs: ["8a7f6a", "7d735f", "968a74"], slope: [1, 0.98], pitch: 1 }],
  [53.345, -6.262, 6, "britain", { ...same(...of("brick", "8a5a4e", "946456", "7f5147", "a07264"), ...of("stucco", "e6e0d2", "c9d0cc")), slope: [0.97, 0.6], rise: [8, 11, 15], pane: { h: 2, rail: 0.15, deep: 0.3 } }],
  [53.47, -2.6, 45, "britain", { walls: of("brick", "9b4f3c", "8f4736", "a65b45", "94503e", "aa6a52"), tall: [...of("brick", "9b4f3c", "8a4635", "a65b45"), ...of("stone", "c9bfa8")] }],
  // The Low Countries
  [52.37, 4.895, 5, "low", { ...same(...of("brick", "6b4438", "7a4a3c", "5a3a32", "8a5341", "4f3832"), ...of("stucco", "ddd6c7")), roofs: ["8a4f3a", "4b4c50", "9a5a40"], rise: [10, 14, 16], pane: { w: 1.25, h: 2.1, pitch: 1.95 } }],
  [51.209, 3.225, 3, "low", { ...same(...of("brick", "a5654c", "b5785c", "9a5a45"), ...of("stucco", "ece4d2", "dfc79c", "d9a99a")), roofs: ["a5593d", "98533b"], slope: [1, 1], pitch: 1.2, rise: [8, 10, 12], pane: { w: 1, h: 1.7 } }],
  [50.846, 4.355, 7, "low", { ...same(...of("stucco", "ebe4d4", "e2d9c4", "efe9dc"), ...of("brick", "a5654c", "9a5a45", "b08a68"), ...of("stone", "cfc7b6")), slope: [0.95, 0.85], pitch: 0.8, gable: false, rise: [10, 13, 16], pane: { w: 1.15, h: 2.1, rail: 0.25, deep: 0.5 } }],
  // The middle of Europe
  [52.51, 13.4, 13, "middle", { tall: of("stucco", "e0d5b8", "d6cbb2", "cfc8b8", "d9c08c", "c9bfa9", "e6dfcf", "bfb7a6"), slope: [0.95, 0.6], rise: [8, 18, 21], pane: { h: 1.85, rail: 0.5, deep: 1.1 } }],
  [48.137, 11.575, 7, "middle", { ...same(...of("stucco", "ead9a4", "e6dcc4", "ddc58a", "efe8d8", "d9c0a0", "cfd4c4")), roofs: ["98533b", "a5603f", "8a4f3a"], rise: [8, 14, 19], pane: { h: 1.75 } }],
  [53.55, 9.995, 9, "middle", { ...same(...of("brick", "7a3f33", "6b382e", "8a4a3a", "954f3c"), ...of("stucco", "efe9dc", "e9e2d2")), slope: [0.95, 0.65], rise: [8, 14, 20], pane: { h: 1.8 } }],
  [48.208, 16.37, 7, "middle", { ...same(...of("stucco", "e6dfcc", "ddd3ba", "e2cf9c", "d2cbb8", "ebe6da", "d9c7a4")), slope: [0.95, 0.88], pitch: 0.75, rise: [8, 18, 22], pane: { h: 2.05, pitch: 2.4 } }],
  [47.8, 13.045, 4, "middle", { ...same(...of("stucco", "e6dcc0", "dfc48c", "d9b0a0", "c4cdb8", "efe8d8", "cfd4d6")), slope: [0.9, 0.5], rise: [8, 15, 17] }],
  [50.087, 14.42, 7, "middle", { ...same(...of("stucco", "e8d39c", "e2bfa0", "d6d9bc", "efe6d0", "dcae86", "d2c6cc", "e6cdb4")), roofs: ORANGE, slope: [0.98, 0.95], rise: [8, 16, 20], pane: { h: 1.9 } }],
  [47.5, 19.05, 7, "middle", { ...same(...of("stucco", "d9c08c", "cfb793", "c4b8a0", "e0d0a8", "b9ad98", "d6a882")), slope: [0.95, 0.9], rise: [7, 17, 21], pane: { h: 2, rail: 0.35, deep: 0.8 } }],
  [50.061, 19.937, 5, "middle", { ...same(...of("stucco", "e2cf9c", "d9b88a", "dcd2bc", "cfa888", "c9c7a8", "e6dcc8")), rise: [8, 14, 17] }],
  [46.948, 7.45, 3, "middle", { ...same(...of("stone", "b4b29c", "a9a893", "bdbaa6", "b0ab94")), roofs: ["7a4a38", "6e4334", "84513e"], slope: [1, 0.99], rise: [9, 15, 17], pane: { h: 1.8, leaves: [0.7, ["#5a6f5e", "#6b7d6c", "#7d8a80"]] } }],
  [47.37, 8.54, 5, "middle", { ...same(...of("stucco", "e9e2d0", "dcd0b0", "d9c9a0", "cfd0c4", "e2cdb4")), rise: [9, 15, 18], pane: { h: 1.7, leaves: [0.75, ["#5a6f5e", "#7d8a80", "#6d5a48", "#8b8d86"]] } }],
  [46.204, 6.145, 5, "france", { ...same(...of("stucco", "dcd2bc", "d2c6ac", "cfc9ba"), ...of("stone", "c4bca4")), roofs: BROWN, rise: [9, 17, 21], pane: { rail: 0.6, leaves: [0.6, ["#8b8d86", "#a5a598", "#7d8a80"]] } }],
  // The North and the East
  [59.325, 18.07, 7, "north", { ...same(...of("stucco", "d9a45e", "cf8a56", "e2c07c", "c9764e", "e6d3a4", "d6b48c", "dccab0")), roofs: ["3f4144", "4a4a4b", "55585a"], slope: [0.95, 0.9], rise: [8, 16, 20], pane: { h: 1.8 } }],
  [55.68, 12.575, 7, "north", { ...same(...of("brick", "a5604a", "b5785a", "c4a06c"), ...of("stucco", "dcae5e", "cf8a62", "e2cfa4", "a9b8bc", "c9d0c0")), roofs: ["98533b", "a5603f", "4a4a4b"], slope: [0.98, 0.95], pitch: 0.95, rise: [8, 15, 18], pane: { h: 1.75, pitch: 2.2 } }],
  [60.392, 5.324, 6, "north", { ...same(...of("wood", "efece2", "efece2", "e6d9ae", "b0523f", "d9a45e", "cfd8d6")), roofs: ["98533b", "5a4a43", "4a4a4b"], gable: true, rise: [7, 9, 13] }],
  [60.168, 24.945, 6, "north", { ...same(...of("stucco", "e6cf96", "dcc7a8", "d9d6c4", "e2b98a", "c9ccbc", "ebe3cf")), rise: [7, 16, 20], pane: { h: 1.8 } }],
  [64.146, -21.94, 7, "north", { ...same(...of("wood", "efece6", "b5483a", "3f6a86", "e2c26a", "5f8a6e", "d6d8d6", "8fa9b5"), ...of("concrete", "dcd8ce")), roofs: ["a5402f", "4a5a63", "3f6a55", "77787a", "2f3a40"], slope: [0.95, 0.6], rise: [6.5, 8, 12] }],
  [59.437, 24.745, 4, "north", { ...same(...of("stucco", "ebe0c4", "e2c48c", "dcb0a0", "c4d0c4", "efe8d8", "b9c6cf")), roofs: ORANGE, slope: [1, 0.98], pitch: 1.1, rise: [8, 11, 14] }],
  [59.935, 30.32, 9, "east", { ...same(...of("stucco", "e2c67c", "d9b48a", "e6d8b0", "cfa58a", "bfcfc4", "d6cfc0", "c4b79c")), roofs: ["5c6063", "6b6f71", "77593f"], slope: [0.95, 0.92], rise: [8, 17, 21], pane: { w: 1.2, h: 2, pitch: 2.4, rail: 0.1, bare: false } }],
  // Greece, Malta, Turkey
  [36.42, 25.43, 14, "greece", { ...same(...of("stucco", "f6f5f0", "f3f2ec", "f7f6f2", "f0eee6")), tops: ["f0efe9", "e9e8e2"], slope: [0.02, 0.02], rise: [4, 6, 8], pane: { w: 0.9, h: 1.3, frame: ["#2f5f9a", "#3a6fa8", "#ece9e1"], leaves: [0.45, ["#2f5f9a", "#3a6fa8"]], rail: 0.2 } }],
  [37.25, 25.3, 60, "greece", { ...same(...of("stucco", "f5f4ef", "f3f2ec", "f1efe8")), tops: ["efeee8", "e4e2da"], slope: [0.03, 0.03], rise: [4.5, 6.5, 8], pane: { w: 0.95, h: 1.4, frame: ["#3a6fa8", "#ece9e1", "#4f7a6a"], leaves: [0.6, ["#2f5f9a", "#3a6fa8", "#4f7a6a", "#7b3a30"]] } }],
  [37.98, 23.73, 14, "greece", { tall: of("concrete", "e4dfd2", "dad3c4", "ece8de", "d2cab9", "dfd6c2"), slope: [0.3, 0.05], rise: [7, 15, 20], pane: { w: 1.5, h: 2.1, rail: 0.95, deep: 1.4, leaves: [0.1, WHITE] } }],
  [35.9, 14.48, 14, "greece", { ...same(...of("stone", "e2cd98", "d9c28c", "e8d7aa", "d3b982")), slope: [0.02, 0.01], rise: [7, 11, 15], pane: { frame: ["#3f5a45", "#7b2d26", "#2f5f7a", "#5b4634"], rail: 0.6, deep: 0.8, leaves: [0.25, ["#3f5a45", "#7b2d26", "#2f5f7a"]] } }],
  [41.02, 28.975, 9, "turkey", { ...same(...of("stucco", "dcc090", "d9a98a", "cfd0bc", "e6dac0", "c9d2d4", "d0b4a0", "e2cf9c", "bfae98")), rise: [8, 14, 17], pane: { h: 1.75, pitch: 2.4 } }],
  // The Holy Land's coast, and North Africa
  [32.075, 34.775, 7, "coast", { ...same(...of("stucco", "f0ece2", "e9e4d8", "e2dac8", "efe6d4", "dcd3c0")), slope: [0.06, 0.02], rise: [7, 12, 15], pane: { rail: 0.8, deep: 1.5 } }],
  [32.922, 35.069, 2, "holy", {}], [32.0535, 34.753, 0.9, "holy", {}],
  [31.63, -7.99, 9, "arab", { ...same(...of("stucco", "c48a70", "bd8066", "cb9478", "b5785e", "d0a088")), tops: ["b98a72", "c4967c"], pane: { w: 0.95, h: 1.3, leaves: [0.3, BROWNS] } }],
  [35.169, -5.264, 3, "arab", { ...same(...of("stucco", "8fb4d6", "7aa5cf", "a9c6de", "6b98c6", "e9eef0", "b9d2e4")), roofs: TERRA, slope: [0.35, 0.3], rise: [6, 8, 9], pane: { frame: ["#3a6fa8", "#5b4634"], leaves: [0.4, ["#3a6fa8", "#2f5f9a"]] } }],
  [33.59, -7.61, 10, "arab", { ...same(...of("stucco", "f0ede4", "e9e5da", "e2ddd0", "ece4d4")), rise: [7, 14, 19], pane: { rail: 0.5, deep: 1.1 } }],
  [36.85, 10.3, 14, "arab", { ...same(...of("stucco", "f3f1ea", "efece3", "f0ebdf", "e6e0d0")), pane: { frame: ["#3a6fa8", "#5f8fb8"], leaves: [0.6, ["#3a6fa8", "#4f86b8"]] } }],
  // Asia
  [26.92, 75.825, 5, "india", { ...same(...of("stucco", "cb8d78", "c4836e", "d39b87", "bb7864", "d6a894")), pane: { frame: ["#ece4d8", "#5b4634"] } }],
  [26.297, 73.02, 4, "india", { ...same(...of("stucco", "7f9fd0", "93b0da", "6c8fc6", "d9c4a0", "e2d2b4", "a9c0e0")) }],
  [24.58, 73.683, 4, "india", { ...same(...of("stucco", "f0ebdf", "ebe4d4", "f2eee6", "e2d6bc")) }],
  [35.005, 135.765, 6, "japan", { walls: [...of("wood", "5f4a3a", "6b5442", "4f3f34", "7a6450"), ...of("stucco", "d9cfb8", "c9b99a", "e6e0d2")], roofs: ["3d4249", "4a4f55", "33373d"], slope: [0.95, 0.3], rise: [6, 7, 12], pane: { frame: ["#4a3a2e", "#5a4636", "#77797a"] } }],
  [39.915, 116.4, 6, "china", { walls: of("brick", "8a8b89", "7d7e7c", "969693", "858381"), roofs: ["5f6264", "6b6d6e", "55585a"], slope: [0.97, 0.12], rise: [4, 5, 14], pane: { frame: ["#7b2d26", "#36503f", "#77797a"] } }],
  [15.878, 108.328, 2.5, "tropic", { ...same(...of("stucco", "e2b04e", "dca544", "e8bf68", "d99a3c", "e6c67c")), roofs: ["7a4a38", "6e4334", "84513e"], slope: [1, 0.98], rise: [5, 6.5, 8], pane: { frame: ["#4a3a2e"], leaves: [0.6, ["#4a3a2e", "#5a7a6a"]] } }],
  [1.285, 103.845, 4, "tropic", { walls: of("stucco", "e8c9a4", "a9cdd0", "ecd98f", "d99a8c", "b9d2b0", "efe9da", "c9b4d0"), roofs: ORANGE, slope: [0.97, 0.3], rise: [7, 10, 18], pane: { h: 1.9, pitch: 1.8, leaves: [0.8, ["#3f6a55", "#4f86a0", "#ece9e1", "#7b3a30"]] } }],
  [5.417, 100.338, 3, "tropic", { ...same(...of("stucco", "ece4d2", "d9c49a", "a9c0c8", "e2b9a0", "b9c9a8", "8fa9bd")), roofs: ORANGE, slope: [0.97, 0.9], rise: [7, 8.5, 10], pane: { h: 1.9, pitch: 1.8, leaves: [0.8, ["#3f6a55", "#4f86a0", "#6d5a48"]] } }],
  // Latin America and the Caribbean
  [23.137, -82.36, 6, "latin", { ...same(...of("stucco", "e2cf9c", "d9a990", "a9c6c0", "e6dcc4", "c4b89c", "9fbacb", "dcb884", "d6cfc0")), slope: [0.06, 0.03], rise: [5.5, 10, 14], pane: { h: 2.2, rail: 0.85, deep: 0.9, leaves: [0.5, ["#4a7a8a", "#5b8a72", "#8a7a60"]] } }],
  [10.424, -75.55, 2.2, "latin", { ...same(...of("stucco", "e2a23e", "cf5f48", "4f86b0", "efe8d8", "e6c25a", "d98a72", "7fae9a")), roofs: TERRA, slope: [0.95, 0.9], rise: [6, 8, 10], pane: { h: 2.1, frame: ["#5a4636", "#ece9e1"], rail: 0.9, deep: 1 } }],
  [-13.517, -71.978, 3, "latin", { ...same(...of("stucco", "ece6d8", "e6ddc8", "efe9dc", "d9c09a"), ...of("stone", "8f8478")), roofs: TERRA, slope: [0.99, 0.95], rise: [6, 7, 9], pane: { frame: ["#3f6a86", "#5a4636"], rail: 0.5, deep: 0.7 } }],
  [14.557, -90.733, 3, "latin", { ...same(...of("stucco", "d99a3c", "c2583e", "e6c67c", "dcae5e", "ece4d2", "b9705a")), roofs: TERRA, slope: [0.95, 0.9], rise: [4.4, 5, 6.5], pane: { h: 1.7, rail: 0.05, frame: DARK } }],
  [20.914, -100.744, 4, "latin", { ...same(...of("stucco", "cf7a48", "b9563c", "dca05a", "e2bc80", "c98a62", "d9675a")), slope: [0.1, 0.05], rise: [5, 7, 9], pane: { rail: 0.5, frame: DARK } }],
  [21.018, -101.257, 4, "latin", { ...same(...of("stucco", "d9675a", "e2b04e", "5f9fb8", "cf7a48", "8fb87a", "e6c9a0", "c97fa0", "efe4c8")), slope: [0.06, 0.03], rise: [5.5, 7.5, 10], pane: { rail: 0.4 } }],
  [17.061, -96.725, 4, "latin", { ...same(...of("stucco", "d98a4a", "c25f48", "e2c26a", "6fa3b5", "cfd6a8", "ecdcc0"), ...of("stone", "b9c0a0")), slope: [0.08, 0.04], rise: [4.8, 6, 8], pane: { frame: DARK } }],
  [18.466, -66.117, 1.6, "latin", { ...same(...of("stucco", "7fb0c9", "e8c46a", "e29a8a", "a9cfb0", "efe6d0", "d98a5e", "b9a6d0")), slope: [0.03, 0.02], rise: [6, 8.5, 11], pane: { h: 2.2, frame: ["#ece9e1", "#5a4636"], rail: 0.85, deep: 0.8, leaves: [0.6, ["#ece9e1", "#6d5a48"]] } }],
  [-20.386, -43.504, 3, "latin", { ...same(...of("stucco", "f0ece2", "ece6d8", "f2efe8", "e6d9b8")), roofs: TERRA, slope: [1, 0.99], rise: [6, 7.5, 9], pane: { h: 1.9, frame: ["#ece9e1", "#3f5a85", "#7b2d26", "#3f6a55"], rail: 0.4, deep: 0.5 } }],
  // The South
  [-33.919, 18.415, 0.9, "south", { ...same(...of("stucco", "e2607a", "4fa3c4", "e8b83e", "6fb86a", "e2824a", "a878c0", "efe8d8")), slope: [0.1, 0.05], rise: [4.5, 5, 9] }],
  [-37.81, 144.965, 7, "south", { walls: [...of("brick", "9a5a45", "a86a50", "8a4f3e"), ...of("stucco", "e2d9c4", "d3c8b0", "ece6d8")], rise: [5, 7.5, 14] }],
  [-33.88, 151.2, 7, "south", { walls: [...of("brick", "9a4f3c", "a86a50", "8a4635"), ...of("stucco", "e6dcc4", "d9cdb4", "efeadd")], roofs: ["a5593d", "98533b", "7d8083"], rise: [5.5, 7.5, 14] }],
];
const made: [number, number, number, Ways][] = CITIES.map(([lat, lon, km, like, { pane, ...rest }]) => { const w: Ways = { ...WAYS[like], ...rest }; panelOf.set(w, { ...PANELS[like], ...pane }); return [lat, lon, km, w]; });
const LIKE: Record<string, string> = {};
for (const [w, l] of Object.entries({
  egypt: "EG SD", arab: "SA AE QA KW BH OM YE IQ SY JO LB LY TN DZ MA EH IR AF PK TM UZ", italy: "IT SM VA HR SI ME AL MC", spain: "ES PT AD GI", greece: "GR CY MT MK", france: "FR LU", britain: "GB IE JE GG IM", low: "NL BE", middle: "DE AT CH LI CZ SK PL HU",
  north: "SE NO FI DK IS FO EE LV LT AX SJ GL", east: "RU UA BY MD RO BG RS BA XK GE AM AZ KZ KG TJ MN", turkey: "TR", japan: "JP", china: "CN KR KP TW HK MO", tropic: "TH VN KH LA MM MY SG ID PH BN TL PG FJ SB VU NC PF WS TO GU MP PW FM MH KI NR TV LK MV MU SC RE YT",
  india: "IN BD NP BT", latin: "MX GT BZ SV HN NI CR PA CO VE EC PE BO CL AR UY PY BR GY SR GF CU DO HT JM PR BS BB TT GD LC VC AG KN DM GP MQ AW CW SX BQ MF BL VG VI KY TC AI MS", south: "AU NZ ZA NA",
})) for (const c of l.split(" ")) LIKE[c] = w;

export function waysOf(lat: number, lon: number): Ways | null {
  const c = countryAt(lat, lon);
  if (!c || c === "US" || c === "CA" || c === "PM" || c === "BM") return null;
  for (const [a, b, km, w] of made) if (Math.abs(lat - a) < km / 111 && Math.hypot((lat - a) * 111.3, (lon - b) * 111.3 * Math.cos((a * Math.PI) / 180)) < km) return w;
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
