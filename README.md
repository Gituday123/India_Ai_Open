# Twiggy Genie
Order food from an AI assistant over MCP. TypeScript, Express, SQLite, MCP SDK v2, Groq.

**Live URL:** Not deployed yet. The repository and local app are ready, but no public hosted URL is available.

## Run
    npm ci
    copy .env.example .env
    npm run dev

- Web app: http://localhost:3000
- MCP endpoint: http://localhost:3000/mcp
- Node.js 22 is required.
- Tests: `npm test`
- Type check: `npm run typecheck`

Needs Node 22. Optional env: `PORT`, `DB_PATH`, `GROQ_MODEL`, `STATUS_STEP_SECONDS`.

Set `GROQ_API_KEY` in `.env`. Never commit `.env` or real credentials.

## Features
- City-aware restaurant search and menu lookup
- Diet, allergen, open status, spending, cart, and confirmation guardrails
- Signup/login, per-user carts, order placement, tracking, and cancellation
- Groq-powered chat agent that can use MCP tools but cannot place an order directly
- Streamable HTTP MCP access with bearer tokens
- User confirmation flow for normal and over-budget orders
- AI usage returned in the web chat event stream

## Web login
Open http://localhost:3000 and use the signup form. Signup requires an email, password of at least 8 characters,
diet, city, optional comma-separated allergens, and a positive budget.

Existing users can log in with the same email and password.

API equivalents:

```bash
curl -X POST http://localhost:3000/api/signup \
  -H "content-type: application/json" \
  -d '{"email":"demo@example.com","password":"change-me-123","diet":"veg","city":"Bengaluru","allergens":"peanut","budget":500}'

curl -X POST http://localhost:3000/api/login \
  -H "content-type: application/json" \
  -d '{"email":"demo@example.com","password":"change-me-123"}'
```

Both endpoints return a bearer token. Use it as `Authorization: Bearer <token>` for `/api/chat` and `/mcp`.

## Get a test token
    curl -X POST http://localhost:3000/api/eval/token -H "content-type: application/json" \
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
