# Twiggy Genie
Order food from an AI assistant over MCP. TypeScript, Express, SQLite, MCP SDK v2, Groq.

**Live URL:** _add after deploy_

## Run
    npm ci
    echo "GROQ_API_KEY=your_key" > .env   # on Windows, create .env in an editor
    npm run dev                           # web app: http://localhost:3000, MCP: /mcp
    npm test

Needs Node 22. Optional env: `PORT`, `DB_PATH`, `GROQ_MODEL`, `STATUS_STEP_SECONDS`.

## Get a test token
    curl -X POST <URL>/api/eval/token -H "content-type: application/json" \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

Use the token as `Authorization: Bearer <token>` on `<URL>/mcp` (Streamable HTTP). It lasts 24 hours.

## Tools
`search_restaurants`, `get_menu`, `add_to_cart`, `update_cart_item`, `remove_from_cart`, `view_cart`,
`preview_order`, `place_order`, `track_order`, `cancel_order`

## Evals
With the server running: `npx tsx eval/run.ts`

_Paste eval/RESULTS.md here after a fresh run._

## Known limitations
- Delivery address is the centre of the city's restaurants.
- Only `is_open` is enforced, not `open_hours`.
- An external MCP client can send `acknowledged_total` itself; the server cannot prove a human agreed.
- Chat history is in memory. Replies are not streamed token by token.
- No rate limiting on sign up, login or the token endpoint.
- Free hosting with a temporary disk loses users and orders on restart.
