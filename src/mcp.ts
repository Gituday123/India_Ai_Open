import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import type { DB } from "./db.js";
import { Blocked } from "./guardrails.js";
import * as s from "./store.js";

const dishId = z.string().describe("Dish id such as D0001");
const orderId = z.string();
const money = z.number().int().positive().optional();
const avoid = z.array(z.string()).optional()
  .describe("Allergens the user mentioned in this conversation, e.g. ['peanut']");
const cart = z.object({
  items: z.array(z.object({ dish_id: z.string(), name: z.string(), quantity: z.number(), price: z.number() })),
  total: z.number(),
});
const order = z.object({ order_id: z.string(), status: z.string(), total: z.number() });

export function buildServer(db: DB, uid: number) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });
  const tool = <I extends z.ZodObject, O extends z.ZodObject>(
    name: string, description: string, inputSchema: I, outputSchema: O, run: (args: z.infer<I>) => z.infer<O>,
  ) =>
    server.registerTool(name, { description, inputSchema: inputSchema as z.ZodObject, outputSchema: outputSchema as z.ZodObject },
      async (args) => {
        try {
          const out = run(args as z.infer<I>);
          return { content: [{ type: "text" as const, text: JSON.stringify(out) }], structuredContent: out };
        } catch (e) {
          if (!(e instanceof Blocked)) throw e;
          return { content: [{ type: "text" as const, text: `${e.code}: ${e.message}` }], isError: true };
        }
      });

  tool("search_restaurants", "Open restaurants in the user's city with safe dishes. Use query to find a dish by name; top_dishes ids can go straight to add_to_cart. An empty result for a query means the dish is not available.",
    z.object({ cuisine: z.string().optional(), veg_only: z.boolean().optional(), max_price: money,
      min_rating: z.number().optional(), max_eta_minutes: money, query: z.string().optional(),
      min_spice: z.number().int().min(0).max(5).optional() }),
    z.object({ restaurants: z.array(z.object({ restaurant_id: z.string(), name: z.string(), cuisine: z.string(),
      rating: z.number(), matching_dishes: z.number(), fastest_eta_minutes: z.number(),
      top_dishes: z.array(z.object({ dish_id: z.string(), name: z.string(), price: z.number(), spice_level: z.number(),
        eta_minutes: z.number() })) })) }),
    (a) => ({ restaurants: s.searchRestaurants(db, uid, a) }));
  tool("get_menu", "Menu of one restaurant. 'unavailable' dishes must not be offered.",
    z.object({ restaurant_id: z.string() }),
    z.object({ restaurant_id: z.string(), name: z.string(),
      dishes: z.array(z.object({ dish_id: z.string(), name: z.string(), price: z.number(), veg_type: z.string(),
        spice_level: z.number(), rating: z.number(), allergens: z.array(z.string()), eta_minutes: z.number() })),
      unavailable: z.array(z.object({ dish_id: z.string(), name: z.string(), reason: z.string() })) }),
    (a) => s.getMenu(db, uid, a.restaurant_id));
  tool("add_to_cart", "Put a dish in the cart. quantity replaces any existing quantity of that dish.",
    z.object({ dish_id: dishId, quantity: z.number().int().min(1).max(50).default(1), avoid_allergens: avoid }),
    cart, (a) => s.setCartItem(db, uid, a.dish_id, a.quantity, a.avoid_allergens));
  tool("update_cart_item", "Change the quantity of a dish in the cart. 0 removes it.",
    z.object({ dish_id: dishId, quantity: z.number().int().min(0).max(50) }),
    cart, (a) => s.setCartItem(db, uid, a.dish_id, a.quantity));
  tool("remove_from_cart", "Remove a dish from the cart.", z.object({ dish_id: dishId }),
    cart, (a) => s.setCartItem(db, uid, a.dish_id, 0));
  tool("view_cart", "Current cart and total.", z.object({}), cart, () => s.viewCart(db, uid));
  tool("preview_order",
    "Check the cart and get a confirmation_id. Show the preview and get the user's yes before place_order.",
    z.object({ max_total: money.describe("Spending limit the user stated for this order"),
      acknowledged_total: money.describe("Only after the user explicitly accepted this exact over-budget total") }),
    cart.extend({ confirmation_id: z.string(), eta_minutes: z.number(), expires_in_seconds: z.number() }),
    (a) => s.previewOrder(db, uid, a.max_total, a.acknowledged_total));
  tool("place_order", "Place the previewed order. Call only after the user says yes.",
    z.object({ confirmation_id: z.string() }), order, (a) => s.placeOrder(db, uid, a.confirmation_id));
  tool("track_order", "Status of an order.", z.object({ order_id: orderId }), order,
    (a) => s.trackOrder(db, uid, a.order_id));
  tool("cancel_order", "Cancel an order that is not yet being prepared.", z.object({ order_id: orderId }), order,
    (a) => s.cancelOrder(db, uid, a.order_id));
  return server;
}
