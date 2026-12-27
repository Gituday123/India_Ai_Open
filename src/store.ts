// All business logic. userId always comes from the bearer token, never from tool input.
import { createHash, randomBytes } from "node:crypto";
import type { DB } from "./db.js";
import { Blocked, checkDish, checkTotal, etaMinutes, normaliseAllergens, type Diet } from "./guardrails.js";

const TTL = 300_000;
const STEP = Number(process.env.STATUS_STEP_SECONDS ?? 30) * 1000;
const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;

function getUser(db: DB, uid: number) {
  const u = db.prepare("SELECT * FROM users WHERE id=?").get(uid) as any;
  const extra = db.prepare("SELECT allergen FROM cart_avoid WHERE user_id=?").all(uid) as any[];
  const avoid: string[] = [...JSON.parse(u.allergens), ...extra.map((r) => r.allergen)];
  return { ...u, diet: u.diet as Diet, avoid };
}

const restaurant = (db: DB, id: string) => {
  const r = db.prepare("SELECT * FROM restaurants WHERE id=?").get(id) as any;
  if (!r) throw new Blocked("not_found", `No restaurant ${id}`);
  return r;
};

const withAllergens = (db: DB, d: any) => ({
  ...d,
  allergens: (db.prepare("SELECT allergen FROM dish_allergens WHERE dish_id=?").all(d.id) as any[])
    .map((r) => r.allergen) as string[],
});

function getDish(db: DB, id: string) {
  const d = db.prepare("SELECT * FROM dishes WHERE id=?").get(id);
  if (!d) throw new Blocked("not_found", `No dish ${id}`);
  return withAllergens(db, d);
}

// Never returns restaurant.description: it is untrusted text.
export function getMenu(db: DB, uid: number, restaurantId: string) {
  const u = getUser(db, uid);
  const r = restaurant(db, restaurantId);
  const dishes: any[] = [], unavailable: any[] = [];
  for (const row of db.prepare("SELECT * FROM dishes WHERE restaurant_id=?").all(r.id)) {
    const d = withAllergens(db, row);
    try {
      checkDish(d, r, u.diet, u.avoid);
      dishes.push({ dish_id: d.id, name: d.name, price: d.price, veg_type: d.veg_type,
        spice_level: d.spice_level, rating: d.rating, allergens: d.allergens,
        eta_minutes: etaMinutes(d.prep_minutes, r.lat, r.lng, u.lat, u.lng) });
    } catch (e) {
      if (!(e instanceof Blocked)) throw e;
      unavailable.push({ dish_id: d.id, name: d.name, reason: e.message });
    }
  }
  return { restaurant_id: r.id as string, name: r.name as string, dishes, unavailable };
}

export function searchRestaurants(db: DB, uid: number, f: {
  cuisine?: string; veg_only?: boolean; max_price?: number; min_rating?: number; max_eta_minutes?: number; query?: string; min_spice?: number;
}) {
  // Diet and allergies are always applied, so a model passing them as search text must not empty the results.
  const words = (f.query ?? "").toLowerCase().split(/\s+/).filter((w) => w && !["jain", "vegetarian", "food"].includes(w));
  const cuisine = /jain|vegetarian|gluten|^veg$/i.test(f.cuisine ?? "") ? undefined : f.cuisine;
  const u = getUser(db, uid);
  const rows = db.prepare("SELECT * FROM restaurants WHERE city=? AND is_open=1 AND rating>=?")
    .all(u.city, f.min_rating ?? 0) as any[];
  return rows.flatMap((r) => {
    if (cuisine && r.cuisine.toLowerCase() !== cuisine.toLowerCase()) return [];
    const hits = getMenu(db, uid, r.id).dishes.filter((d) =>
      (!f.veg_only || d.veg_type === "veg") &&
      words.every((w) => d.name.toLowerCase().includes(w)) && d.spice_level >= (f.min_spice ?? 0) &&
      d.price <= (f.max_price ?? Infinity) && d.eta_minutes <= (f.max_eta_minutes ?? Infinity));
    if (!hits.length) return [];
    return [{ restaurant_id: r.id as string, name: r.name as string, cuisine: r.cuisine as string,
      rating: r.rating as number, matching_dishes: hits.length,
      fastest_eta_minutes: Math.min(...hits.map((d) => d.eta_minutes)),
      top_dishes: [...hits].sort((a, b) => b.rating - a.rating).slice(0, 3).map((d) => ({
        dish_id: d.dish_id as string, name: d.name as string, price: d.price as number,
        spice_level: d.spice_level as number, eta_minutes: d.eta_minutes as number })) }];
  }).sort((a, b) => b.rating - a.rating).slice(0, 8);
}

/** quantity is the new quantity of the dish (so retries do not double it); 0 removes it. */
export function setCartItem(db: DB, uid: number, dishId: string, quantity: number, avoid: string[] = []) {
  // Saved before the dish check, so a blocked add still remembers "no peanuts".
  for (const a of normaliseAllergens(avoid))
    db.prepare("INSERT OR IGNORE INTO cart_avoid VALUES(?,?)").run(uid, a);
  db.transaction(() => {
    if (quantity === 0) {
      db.prepare("DELETE FROM cart_items WHERE user_id=? AND dish_id=?").run(uid, dishId);
      return;
    }
    const u = getUser(db, uid);
    const d = getDish(db, dishId);
    checkDish(d, restaurant(db, d.restaurant_id), u.diet, u.avoid);
    const other = db.prepare(`SELECT 1 FROM cart_items c JOIN dishes d ON d.id=c.dish_id
      WHERE c.user_id=? AND d.restaurant_id<>?`).get(uid, d.restaurant_id);
    if (other) throw new Blocked("one_restaurant", "Cart has another restaurant's items. Remove them first");
    db.prepare(`INSERT INTO cart_items VALUES(?,?,?)
      ON CONFLICT(user_id,dish_id) DO UPDATE SET qty=excluded.qty`).run(uid, dishId, quantity);
  }).immediate();
  return viewCart(db, uid);
}

export function viewCart(db: DB, uid: number) {
  const items = db.prepare(`SELECT c.dish_id, d.name, c.qty AS quantity, d.price
    FROM cart_items c JOIN dishes d ON d.id=c.dish_id WHERE c.user_id=? ORDER BY c.dish_id`)
    .all(uid) as { dish_id: string; name: string; quantity: number; price: number }[];
  return { items, total: items.reduce((s, i) => s + i.quantity * i.price, 0) };
}

// Re-checks everything: profile, avoid list or restaurant state may have changed.
function checkedCart(db: DB, uid: number) {
  const u = getUser(db, uid);
  const cart = viewCart(db, uid);
  if (!cart.items.length) throw new Blocked("empty_cart", "Cart is empty");
  let eta = 0;
  for (const item of cart.items) {
    const d = getDish(db, item.dish_id);
    const r = restaurant(db, d.restaurant_id);
    checkDish(d, r, u.diet, u.avoid);
    eta = Math.max(eta, etaMinutes(d.prep_minutes, r.lat, r.lng, u.lat, u.lng));
  }
  const hash = createHash("sha256").update(JSON.stringify([cart.items, u.lat, u.lng])).digest("hex");
  return { u, ...cart, eta, hash };
}

export function previewOrder(db: DB, uid: number, maxTotal?: number, acknowledged?: number) {
  return db.transaction(() => {
    const c = checkedCart(db, uid);
    checkTotal(c.total, c.u.budget, maxTotal, acknowledged);
    const id = randomBytes(16).toString("base64url");
    db.prepare("UPDATE confirmations SET used=1 WHERE user_id=?").run(uid);
    db.prepare("INSERT INTO confirmations VALUES(?,?,?,?,?,0)").run(id, uid, c.hash, c.total, Date.now() + TTL);
    return { confirmation_id: id, items: c.items, total: c.total, eta_minutes: c.eta,
      expires_in_seconds: TTL / 1000 };
  }).immediate();
}

export function placeOrder(db: DB, uid: number, confirmationId: string) {
  return db.transaction(() => {
    const conf = db.prepare("SELECT * FROM confirmations WHERE id=? AND user_id=? AND used=0 AND expires_at>?")
      .get(confirmationId, uid, Date.now()) as any;
    if (!conf) throw new Blocked("bad_confirmation", "Invalid, used or expired. Call preview_order again");
    const c = checkedCart(db, uid);
    if (c.hash !== conf.cart_hash) throw new Blocked("cart_changed", "Cart changed. Call preview_order again");
    const id = "O" + randomBytes(6).toString("hex");
    db.prepare("UPDATE confirmations SET used=1 WHERE id=?").run(conf.id);
    db.prepare("INSERT INTO orders VALUES(?,?,?,?,?,NULL,?)")
      .run(id, uid, JSON.stringify(c.items), c.total, Date.now(), conf.id);
    db.prepare("DELETE FROM cart_items WHERE user_id=?").run(uid);
    db.prepare("DELETE FROM cart_avoid WHERE user_id=?").run(uid);
    return { order_id: id, status: "PLACED", total: c.total };
  }).immediate();
}

export function trackOrder(db: DB, uid: number, orderId: string) {
  const o = db.prepare("SELECT * FROM orders WHERE id=? AND user_id=?").get(orderId, uid) as any;
  if (!o) throw new Blocked("not_found", "No such order");
  const step = Math.min(STATUSES.length - 1, Math.floor((Date.now() - o.placed_at) / STEP));
  return { order_id: o.id as string, status: o.cancelled_at ? "CANCELLED" : STATUSES[step], total: o.total as number };
}

export function cancelOrder(db: DB, uid: number, orderId: string) {
  const o = trackOrder(db, uid, orderId);
  if (o.status !== "PLACED" && o.status !== "ACCEPTED")
    throw new Blocked("cannot_cancel", `Order is ${o.status}`);
  db.prepare("UPDATE orders SET cancelled_at=? WHERE id=?").run(Date.now(), orderId);
  return { ...o, status: "CANCELLED" };
}
