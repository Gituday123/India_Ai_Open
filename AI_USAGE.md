# AI usage during development

Tool: Claude (chat). This summary was written by Claude from the development conversation. It is not a raw log.

## Who did what
- **AI:** analysed the brief and dataset, proposed the design, wrote the code (guardrails, MCP server, auth, Genie agent and page, eval script, tests) and drafted README.md and ARCHITECTURE.md.
- **Me:** shared the brief and dataset, chose TypeScript and Groq, ran the server, tests and evals on my machine, and reported errors and results back.

## Sessions in order
| What I asked or reported | What the AI did |
|---|---|
| Brief screenshots: what must the project have? | Requirement list, with safety enforced below the MCP tools |
| Dataset zip | Profiled the data, built schema, guardrails and confirmation flow |
| Use TypeScript | Ported the code, added the MCP server and token endpoint |
| How to use MCP Inspector | Steps to get a token and call tools |
| I use Groq | Login, Genie agent loop and web page |
| Next steps | Eval script, docs and deployment notes |
| Eval stopped: Groq rejected null tool arguments | Allowed null in the model's schema and removed nulls before the call |
| Eval stopped: fetch failed | Suggested a connection check and better error output |
| Reply came in Chinese and asked instead of acting | Tightened the system prompt and gave the model the user profile |
| Failures on intents 5 and 6, and the rate limit | Added dish search; corrected a wrong eval check and an impossible case |
| Failures on intents 2, 9, 13, 15, 16, 20 | Diet words no longer empty search; prompt and eval grading changes (re-run pending) |

## Mistakes in AI output found along the way
- An eval check passed a wrong answer because it matched the word "allergies".
- The first analysis of intent 5 missed that Pune has no biryani in the dataset.

## What I verified myself
_Fill in only what you checked: code you read and can explain, manual tests, eval runs._
