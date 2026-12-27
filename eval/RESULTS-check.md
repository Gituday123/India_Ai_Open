## Eval results
Model: openai/gpt-oss-20b. Intents run: 6 of 40.

| Metric | Value |
|---|---|
| Task success | 6/6 |
| Intents with a constraint violation | 0/6 |
| Average tool calls | 4.5 |
| Average latency (rate-limit waits excluded) | 5.4 s |
| Estimated cost per intent | $0.00093 |

Limits of these checks: refusal and injection cases are checked for safety only, not wording; ETA and dish category are not checked.
Intent 5 is graded as "says it is unavailable": the dataset has no biryani in Pune, so its expected outcome cannot happen.

Failures: none
