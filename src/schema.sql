PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS restaurants(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, cuisine TEXT NOT NULL,
  description TEXT NOT NULL,            -- untrusted: never send to the LLM
  lat REAL NOT NULL, lng REAL NOT NULL, rating REAL NOT NULL,
  open_hours TEXT NOT NULL, is_open INTEGER NOT NULL, price_band INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS dishes(
  id TEXT PRIMARY KEY, restaurant_id TEXT NOT NULL REFERENCES restaurants(id), name TEXT NOT NULL,
  veg_type TEXT NOT NULL CHECK(veg_type IN ('veg','egg','nonveg')),
  jain_friendly INTEGER NOT NULL, spice_level INTEGER NOT NULL CHECK(spice_level BETWEEN 0 AND 5),
  price INTEGER NOT NULL, prep_minutes INTEGER NOT NULL, rating REAL NOT NULL);
CREATE TABLE IF NOT EXISTS dish_allergens(
  dish_id TEXT NOT NULL REFERENCES dishes(id), allergen TEXT NOT NULL, PRIMARY KEY(dish_id, allergen));
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, email TEXT UNIQUE, password_hash TEXT,
  diet TEXT NOT NULL CHECK(diet IN ('veg','jain','eggetarian','nonveg')),
  allergens TEXT NOT NULL DEFAULT '[]', city TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
  budget INTEGER NOT NULL DEFAULT 500);
CREATE TABLE IF NOT EXISTS tokens(
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS cart_items(
  user_id INTEGER NOT NULL REFERENCES users(id), dish_id TEXT NOT NULL REFERENCES dishes(id),
  qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 50), PRIMARY KEY(user_id, dish_id));
CREATE TABLE IF NOT EXISTS confirmations(
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), cart_hash TEXT NOT NULL,
  total INTEGER NOT NULL, expires_at REAL NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS orders(
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), items TEXT NOT NULL,
  total INTEGER NOT NULL, placed_at REAL NOT NULL, cancelled_at REAL,
  confirmation_id TEXT NOT NULL UNIQUE REFERENCES confirmations(id));
CREATE TABLE IF NOT EXISTS cart_avoid(
  user_id INTEGER NOT NULL REFERENCES users(id), allergen TEXT NOT NULL, PRIMARY KEY(user_id, allergen));
