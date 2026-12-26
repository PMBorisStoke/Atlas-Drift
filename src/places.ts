import type { Place } from "./ui/menu";

/** Stand at x, z and look toward a target. */
const at = (id: string, name: string, note: string, x: number, z: number, tx: number, tz: number, pitch = 3): Place =>
  ({ id, name, note, x, z, heading: ((Math.atan2(tx - x, z - tz) * 180) / Math.PI + 360) % 360, pitch });

export const PLACES: [area: string, places: Place[]][] = [
  ["Town", [
    { id: "square", name: "Lincoln Square", note: "The center of town", x: -18.5, z: 29, heading: 36, pitch: 4 },
    at("wills", "David Wills House", "Where Lincoln finished the Gettysburg Address", 24, 2, 42, 17, 8),
    at("station", "Lincoln Railroad Station", "Where Lincoln arrived in 1863", -5, -133, 16, -124, 8),
    at("college", "Pennsylvania Hall", "Gettysburg College, a hospital in the battle", -258, -410, -275, -441, 14),
    at("shriver", "Shriver House", "A family home on the front line", 4, 478, -14, 482, 6),
    at("farnsworth", "Farnsworth House", "Still marked by bullets", 2, 572, -18, 584, 6),
    at("jennie", "Jennie Wade House", "Home of the only civilian killed", 4, 836, 27, 842, 5),
    at("dobbin", "Dobbin House", "The oldest house in town, 1776", -128, 926, -143, 906, 5),
  ]],
  ["First day", [
    at("mcpherson", "McPherson Barn", "Where the battle opened", -1711, -703, -1731, -671, 4),
    at("reynolds", "General Reynolds", "Near where he fell", -1742, -790, -1728.5, -774.6, 14),
    at("peace", "Eternal Light Peace Memorial", "Dedicated at the last great reunion, 1938", -1086, -1908, -1057, -1949, 10),
    at("oaktower", "Oak Ridge Tower", "Climb it for a view of the first day's fields", -906, -1447, -923, -1462.7, 6),
    at("seminary", "Seminary Ridge Museum", "Buford watched from its cupola", -1170, -146, -1137, -136, 14),
    at("lee", "Lee's Headquarters", "Mary Thompson's stone house", -1212, -428, -1197, -447, 5),
  ]],
  ["Cemetery Hill and Culp's Hill", [
    { id: "cemetery", name: "Soldiers' National Monument", note: "The cemetery Lincoln dedicated", x: -29.5, z: 1220.5, heading: 125, pitch: 11 },
    at("newyork", "New York Memorial", "Over the state's 867 graves", 24, 1093, 45.3, 1117.2, 24),
    at("gatehouse", "Evergreen Cemetery Gatehouse", "The gate that gave the hill its name", 163, 1117, 145.4, 1125.5, 8),
    at("eastcemetery", "East Cemetery Hill", "Stormed at dusk on the second day", 204, 1048, 190.9, 1064.3, 8),
    at("culp", "Culp's Hill Tower", "Climb it for a view over the woods", 890, 1215, 907, 1196.4, 14),
    at("spangler", "Spangler's Spring", "Both armies drank here", 1199, 1808, 1182, 1818, 0),
  ]],
  ["Pickett's Charge", [
    at("virginia", "Virginia Memorial", "Where the charge set out", -1622, 1870, -1645.8, 1861.5, 14),
    at("charge", "Field of Pickett's Charge", "The mile they had to cross", -1612, 1858, -402, 2032, 1),
    at("carolina", "North Carolina Memorial", "Borglum's five charging men", -1368, 1401, -1380, 1395, 9),
    at("codori", "Codori Farm", "In the path of the charge", -764, 2195, -790, 2221, 4),
    at("angle", "The Angle", "Where the charge broke", -398, 2012, -444, 2016, -3),
    at("highwater", "High Water Mark", "The book that lists who fought here", -374, 2034.5, -386.5, 2033.5, 3),
    at("meade", "Meade's Headquarters", "Lydia Leister's farmhouse", -66, 1816, -85, 1822, 2),
    { id: "penn", name: "Pennsylvania State Memorial", note: "The largest monument on the field", x: -391, z: 2587, heading: 86, pitch: 13 },
    at("visitor", "Museum and Visitor Center", "Home of the Cyclorama painting", 506, 2196, 470, 2178, 7),
  ]],
  ["Second day", [
    { id: "lrt", name: "Little Round Top", note: "The view over the battlefield", x: -473.2, z: 4266.4, heading: 304, pitch: 3 },
    at("maine", "20th Maine", "Chamberlain's bayonet charge", -446, 4618, -436.7, 4606.8, 6),
    at("den", "Devil's Den", "The sharpshooters' boulders", -1010, 4412, -955, 4372, 5),
    at("wheatfield", "The Wheatfield", "It changed hands six times", -1010, 3800, -1110, 3860, 0),
    at("irish", "Irish Brigade", "The wolfhound and the cross", -1188, 3757, -1198.3, 3759.5, 8),
    at("orchard", "The Peach Orchard", "Sickles's forward line", -1580, 3305, -1500, 3190, 1),
    at("trostle", "Trostle Farm", "The barn still has its cannonball hole", -1010, 3212, -982, 3188, 4),
    at("bigtop", "Big Round Top", "The highest ground on the field", -702, 4938, -712.6, 4906.9, 2),
    at("longstreet", "Longstreet Tower", "Climb it to see both ridges", -2147, 3424, -2133.8, 3438.9, 18),
    at("longstreetstatue", "General Longstreet", "On horseback among the trees", -2172, 2791, -2179.3, 2794.8, 4),
    at("louisiana", "Louisiana Memorial", "The Spirit Triumphant", -2130, 3098, -2118.5, 3101.4, 8),
    at("mississippi", "Mississippi Memorial", "A last stand with a clubbed rifle", -2133, 3160, -2121.4, 3163.5, 9),
  ]],
  ["Across the United States", [
    { id: "chicago", name: "Downtown Chicago", note: "A city block on South Dearborn Street", x: 0, z: 0, heading: 0, pitch: 4, lat: 41.87855, lon: -87.62955 },
    { id: "santafe", name: "Santa Fe Plaza", note: "A historic town square in New Mexico", x: 0, z: 0, heading: 0, pitch: 5, lat: 35.68655, lon: -105.9378 },
    { id: "oakpark", name: "Oak Park", note: "A suburban street west of Chicago", x: 0, z: 0, heading: 0, pitch: 3, lat: 41.88715, lon: -87.80055 },
    { id: "hyde", name: "Hyde Street, San Francisco", note: "A steep hill above the bay", x: 0, z: 0, heading: 8, pitch: 8, lat: 37.79915, lon: -122.41855 },
  ]],
];
