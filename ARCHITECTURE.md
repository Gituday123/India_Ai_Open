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
