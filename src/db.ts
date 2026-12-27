import Database from "better-sqlite3";
import { readFileSync } from "node:fs";

export type DB = Database.Database;
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

export function openDb(path = ":memory:"): DB {
  const db = new Database(path);
  db.exec(read("./schema.sql"));
  const insert = (table: string, row: Record<string, unknown>) => {
    const keys = Object.keys(row);
    db.prepare(`INSERT OR IGNORE INTO ${table}(${keys}) VALUES(${keys.map((k) => "@" + k)})`).run(row);
  };
  db.transaction(() => {
    for (const r of JSON.parse(read("../data/restaurants.json")))
      insert("restaurants", { ...r, is_open: Number(r.is_open) });
    for (const { allergens, ...d } of JSON.parse(read("../data/dishes.json"))) {
      insert("dishes", { ...d, jain_friendly: Number(d.jain_friendly) });
      for (const allergen of allergens) insert("dish_allergens", { dish_id: d.id, allergen });
    }
  })();
  return db;
}
