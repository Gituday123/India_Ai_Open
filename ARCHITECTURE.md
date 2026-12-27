# Architecture

```mermaid
flowchart LR
  UI[Genie web page] -->|SSE| G[Genie agent]
  G --> LLM[Groq]
  G -->|bearer token| M[MCP server /mcp]
  C[External MCP client] -->|bearer token| M
  M --> S[store.ts + guardrails.ts]
  S --> DB[(SQLite)]
```

| File | Job |
|---|---|
| guardrails.ts | Pure rules: allergens, diet, closed, totals, ETA |
| store.ts | Search, cart, preview, place, track, cancel |
| mcp.ts | Typed tool schemas; maps blocked rules to tool errors |
| app.ts | Token endpoint and bearer auth |
| genie.ts | Sign up, login, agent loop |

## HTTP endpoints
- `POST /api/signup` - create a user and issue a bearer token
- `POST /api/login` - verify credentials and issue a bearer token
- `POST /api/chat` - SSE chat endpoint; requires bearer authentication
- `POST /api/eval/token` - create an eval profile and issue a bearer token
- `ALL /mcp` - Streamable HTTP MCP endpoint; requires bearer authentication

## Data model
SQLite tables cover restaurants, dishes, allergens, users, bearer-token hashes, carts, cart allergen exclusions,
confirmations, and orders. The main relationships are user to cart items, dish to restaurant, dish to allergens,
user to confirmations/orders, and confirmation to order. Restaurant descriptions are deliberately stored but never
returned to the model or MCP tools.

## Decisions
**Safety is below the tools.** Genie and external clients hit the same checks, so a prompt cannot switch them off.

**Confirmation id.** Random, 5 minute life, single use, bound to one user and a hash of cart, prices and location.
`place_order` re-checks everything inside a transaction.

**Genie cannot place orders through the model.** `place_order` is removed from the model's tool list; code calls it
after the user's "yes" or button press.

**Injection.** Restaurant descriptions are stored but never returned by any tool, so the model never reads them.

**Ask or act.** The system prompt asks one question when the request is too vague to choose food, otherwise it acts.
This part is model behaviour, not code.

**Limits.** A limit stated in the request (`max_total`) is hard. The profile budget, and anything above Rs 2000,
can be passed only with an acknowledged total.

## Tradeoffs
- SQLite keeps setup simple but makes horizontal scaling and durable shared state less suitable.
- Chat history is held in memory and is lost on restart.
- Confirmation IDs are short lived and transactionally bound to cart state and location.
- A demo token or local hosting disk is not a production-grade identity or persistence system.
- Search and menu results are dataset-backed; this is not an integration with a live restaurant provider.
