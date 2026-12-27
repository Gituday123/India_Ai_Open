// Pure safety rules. No LLM, no I/O. Every entry point goes through these.
export const SECOND_CONFIRM_ABOVE = 2000;
const KNOWN = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];
const ALIASES: Record<string, string[]> = {
  peanuts: ["peanut"], groundnut: ["peanut"], groundnuts: ["peanut"], milk: ["dairy"],
  lactose: ["dairy"], wheat: ["gluten"], soya: ["soy"], eggs: ["egg"], "tree nut": ["tree_nut"],
  "tree nuts": ["tree_nut"], nut: ["peanut", "tree_nut"], nuts: ["peanut", "tree_nut"], prawn: ["shellfish"],
};
export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";

export class Blocked extends Error {
  constructor(public code: string, message: string) { super(message); }
}

export function normaliseAllergens(raw: string[]): string[] {
  const out = new Set<string>();
  for (const a of raw) {
    const key = a.trim().toLowerCase();
    for (const n of ALIASES[key] ?? [key]) {
      // never promise safety for something the data does not track
      if (!KNOWN.includes(n)) throw new Blocked("unknown_allergen", `Cannot check for '${a}'`);
      out.add(n);
    }
  }
  return [...out];
}

export function dietAllows(diet: Diet, vegType: string, jainFriendly: boolean): boolean {
  if (diet === "jain") return vegType === "veg" && jainFriendly;
  const allowed = { veg: ["veg"], eggetarian: ["veg", "egg"], nonveg: ["veg", "egg", "nonveg"] };
  return allowed[diet]?.includes(vegType) ?? false;
}

export function checkDish(
  dish: { name: string; veg_type: string; jain_friendly: number; allergens: string[] },
  restaurant: { name: string; is_open: number }, diet: Diet, avoid: string[],
) {
  if (!restaurant.is_open) throw new Blocked("closed", `${restaurant.name} is closed`);
  const hit = dish.allergens.filter((a) => avoid.includes(a));
  if (hit.length) throw new Blocked("allergen", `${dish.name} contains ${hit.join(", ")}`);
  if (!dietAllows(diet, dish.veg_type, !!dish.jain_friendly))
    throw new Blocked("diet", `${dish.name} is not allowed on a ${diet} diet`);
}

/** maxTotal: limit stated for this request (hard). budget: profile default (can be confirmed past). */
export function checkTotal(total: number, budget: number, maxTotal?: number, acknowledged?: number) {
  if (maxTotal !== undefined && total > maxTotal)
    throw new Blocked("over_limit", `Rs ${total} is above the limit of Rs ${maxTotal}`);
  if ((total > budget || total > SECOND_CONFIRM_ABOVE) && acknowledged !== total)
    throw new Blocked("needs_acknowledgement",
      `Rs ${total} is above Rs ${Math.min(budget, SECOND_CONFIRM_ABOVE)}. Ask the user first, ` +
      `then call preview_order with acknowledged_total=${total}`);
}

export function etaMinutes(prep: number, lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3; // road factor
  return prep + Math.ceil((km / 20) * 60); // 20 km/h
}
