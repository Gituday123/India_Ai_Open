import { createApp } from "./app.js";
import { openDb } from "./db.js";

try { process.loadEnvFile(); } catch { console.warn("No .env file"); }

const port = Number(process.env.PORT ?? 3000);
createApp(openDb(process.env.DB_PATH ?? "twiggy.db")).listen(port, () => console.log(`http://localhost:${port}/mcp`));
