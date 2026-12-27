import { createHash, randomBytes } from "node:crypto";
import express from "express";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import * as z from "zod";
import type { DB } from "./db.js";
import { Blocked, normaliseAllergens } from "./guardrails.js";
import { buildServer } from "./mcp.js";
import { mountGenie } from "./genie.js";

const sha = (t: string) => createHash("sha256").update(t).digest("hex");
const Profile = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
  city: z.string(),
  budget: z.number().int().positive().default(500),
});

export function createApp(db: DB) {
  const app = express();
  app.use(express.json({ limit: "100kb" }));

  app.use(express.static("public"));
  mountGenie(app, db);

  app.post("/api/eval/token", (req, res) => {
    const p = Profile.safeParse(req.body);
    if (!p.success) return void res.status(400).json({ error: z.prettifyError(p.error) });
    // No address in the test profile: use the centre of the city's restaurants.
    const c = db.prepare("SELECT city, AVG(lat) lat, AVG(lng) lng FROM restaurants WHERE lower(city)=lower(?) GROUP BY city")
      .get(p.data.city.trim()) as { city: string; lat: number; lng: number } | undefined;
    if (!c) return void res.status(400).json({ error: "Unknown city" });
    let allergens: string[];
    try { allergens = normaliseAllergens(p.data.allergens); }
    catch (e) { if (!(e instanceof Blocked)) throw e; return void res.status(400).json({ error: e.message }); }
    const token = randomBytes(32).toString("base64url");
    const uid = db.prepare("INSERT INTO users(diet,allergens,city,lat,lng,budget) VALUES(?,?,?,?,?,?)")
      .run(p.data.diet, JSON.stringify(allergens), c.city, c.lat, c.lng, p.data.budget).lastInsertRowid;
    db.prepare("INSERT INTO tokens VALUES(?,?,?)").run(sha(token), uid, Date.now() + 86_400_000);
    res.json({ token });
  });

  const mcp = toNodeHandler(createMcpHandler((ctx) => buildServer(db, ctx.authInfo!.extra!.userId as number)));
  app.all("/mcp", (req, res) => {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
    const row = token && (db.prepare("SELECT user_id FROM tokens WHERE token_hash=? AND expires_at>?")
      .get(sha(token), Date.now()) as { user_id: number } | undefined);
    if (!token || !row) return void res.status(401).set("WWW-Authenticate", "Bearer").json({ error: "unauthorized" });
    Object.assign(req, { auth: { token, clientId: "twiggy", scopes: [], extra: { userId: row.user_id } } });
    void mcp(req, res, req.body);
  });
  return app;
}
