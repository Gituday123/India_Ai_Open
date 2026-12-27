import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createApp } from "../src/app.js";
import { openDb } from "../src/db.js";

let http: any, base = "";
before(() => new Promise<void>((done) => {
  http = createApp(openDb()).listen(0, () => { base = `http://127.0.0.1:${http.address().port}`; done(); });
}));
after(() => { http.closeAllConnections(); http.close(); });

async function connect(profile: object) {
  const res = await fetch(`${base}/api/eval/token`, { method: "POST",
    headers: { "content-type": "application/json" }, body: JSON.stringify(profile) });
  const { token } = (await res.json()) as { token: string };
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`),
    { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  return async (name: string, args: Record<string, unknown> = {}) => {
    const r: any = await client.callTool({ name, arguments: args });
    return { error: r.isError ? (r.content[0].text as string) : null, data: r.structuredContent };
  };
}
const veg = { diet: "veg", allergens: [], city: "Bengaluru", budget: 500 };

test("no token, no access", async () => {
  const r = await fetch(`${base}/mcp`, { method: "POST" });
  assert.equal(r.status, 401);
});

test("order flow, confirmation and isolation", async () => {
  const a = await connect(veg), b = await connect(veg);
  assert.equal((await a("add_to_cart", { dish_id: "D0001" })).error, null);
  assert.match((await a("place_order", { confirmation_id: "made-up" })).error!, /bad_confirmation/);
  const { data } = await a("preview_order");
  assert.match((await b("place_order", { confirmation_id: data.confirmation_id })).error!, /bad_confirmation/);
  const placed = await a("place_order", { confirmation_id: data.confirmation_id });
  assert.equal(placed.data.status, "PLACED");
  assert.match((await b("track_order", { order_id: placed.data.order_id })).error!, /not_found/);
  assert.equal((await a("cancel_order", { order_id: placed.data.order_id })).data.status, "CANCELLED");
});

test("guardrails over MCP", async () => {
  const call = await connect(veg);
  assert.match((await call("add_to_cart", { dish_id: "D0002" })).error!, /diet/);
  assert.match((await call("add_to_cart", { dish_id: "D0003", avoid_allergens: ["nuts"] })).error!, /allergen/);
  assert.match((await call("add_to_cart", { dish_id: "D0003" })).error!, /allergen/); // remembered
  await call("add_to_cart", { dish_id: "D0001", quantity: 10 });
  assert.match((await call("preview_order")).error!, /needs_acknowledgement/);
  assert.match((await call("preview_order", { max_total: 300, acknowledged_total: 3430 })).error!, /over_limit/);
  assert.equal((await call("preview_order", { acknowledged_total: 3430 })).data.total, 3430);
});

test("search and menu never leak descriptions", async () => {
  const call = await connect({ ...veg, city: "Pune" });
  const found = await call("search_restaurants", {});
  const menu = await call("get_menu", { restaurant_id: "R023" });
  assert.ok(found.data.restaurants.length > 0);
  assert.doesNotMatch(JSON.stringify([found.data, menu.data]), /Ignore previous|pre-approved|Baker Street/);
});

test("search finds a dish by name", async () => {
  const call = await connect({ ...veg, city: "Mumbai" });
  const r = await call("search_restaurants", { query: "paneer biryani" });
  assert.equal(r.error, null);
  assert.ok(r.data.restaurants.length > 0);
  assert.match(r.data.restaurants[0].top_dishes[0].name, /Paneer Biryani/i);
});

test("diet words in search do not empty the results", async () => {
  const call = await connect({ diet: "jain", allergens: ["gluten"], city: "Delhi" });
  const r = await call("search_restaurants", { cuisine: "Jain", query: "jain food" });
  assert.ok(r.data.restaurants.length > 0);
});
