/** Map Overture Places categories onto storefront kinds. OSM tags stay in front. */

export interface PlaceKind {
  shop?: string;
  amenity?: string;
  office?: string;
  cls: string;
  storefront: boolean;
}

const MIN_CONF = 0.6;
const FOOD = /restaurant|cafe|coffee|bakery|bar$|pub$|fast_food|food_truck|ice_cream|sushi|pizza|taco|burger|diner|bistro|steakhouse|barbecue/;
const SHOP = /store|shop|market|mall|boutique|pharmacy|florist|bakery|grocery|supermarket|clothing|shoe|jewelry|electronics|furniture|hardware|bookstore|convenience|department/;

export function placeKind(category: string, basic?: string): PlaceKind | null {
  const c = `${category || ""} ${basic || ""}`.toLowerCase();
  if (!c.trim()) return { cls: "commercial", storefront: true };
  if (/parking|landmark|park$|trail|campground|cemetery|bridge|intersection|city_hall|courthouse|police|fire_station|post_office|school|university|church|mosque|temple|synagogue|hospital/.test(c) && !/pharmacy|clinic/.test(c)) {
    return { cls: "commercial", storefront: false };
  }
  if (/bank|credit_union|atm/.test(c)) return { amenity: "bank", cls: "commercial", storefront: true };
  if (/pharmacy|drugstore/.test(c)) return { amenity: "pharmacy", shop: "chemist", cls: "retail", storefront: true };
  if (/cafe|coffee/.test(c)) return { amenity: "cafe", cls: "commercial", storefront: true };
  if (/fast_food|burger|taco|pizza/.test(c)) return { amenity: "fast_food", cls: "commercial", storefront: true };
  if (/bakery/.test(c)) return { shop: "bakery", cls: "retail", storefront: true };
  if (FOOD.test(c) || /food_and_drink|restaurant/.test(c)) return { amenity: "restaurant", cls: "commercial", storefront: true };
  if (/bar$|pub$|night_club|brewery/.test(c)) return { amenity: "bar", cls: "commercial", storefront: true };
  if (/real_estate|insurance|lawyer|accountant|financial|advertis|consult|travel_agency|employment/.test(c)) {
    return { office: category || "yes", cls: "office", storefront: false };
  }
  if (/dentist|dental|doctor|clinic|chiropract|optometr|veterinar|beauty|salon|spa|nail|hair|barber|gym|fitness|laundry|dry_clean/.test(c)) {
    return { shop: category || "yes", cls: "retail", storefront: true };
  }
  if (SHOP.test(c) || /retail|shopping|fashion|apparel/.test(c)) return { shop: category || "yes", cls: "retail", storefront: true };
  if (/hotel|motel|lodging/.test(c)) return { cls: "hotel", storefront: false };
  if (/automotive_repair|car_wash|gas_station|fuel/.test(c)) return { amenity: /fuel|gas/.test(c) ? "fuel" : undefined, shop: /repair/.test(c) ? "car_repair" : undefined, cls: "commercial", storefront: true };
  return { shop: category || undefined, cls: "commercial", storefront: true };
}

export function highConfidencePlace(hit: { name?: string; confidence?: number; status?: string | null }): boolean {
  const name = (hit.name || "").trim();
  if (name.length < 2) return false;
  if ((hit.confidence ?? 0) < MIN_CONF) return false;
  const status = (hit.status || "").toLowerCase();
  if (status.includes("closed")) return false;
  return true;
}
