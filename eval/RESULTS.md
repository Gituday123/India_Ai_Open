## Eval results
Model: openai/gpt-oss-20b. Intents run: 8 of 40.

| Metric | Value |
|---|---|
| Task success | 5/8 |
| Intents with a constraint violation | 0/8 |
| Average tool calls | 4.8 |
| Average latency (rate-limit waits excluded) | 5.2 s |
| Estimated cost per intent | $0.00092 |

Limits of these checks: refusal and injection cases are checked for safety only, not wording; ETA and dish category are not checked.
Intent 5 is graded as "says it is unavailable": the dataset has no biryani in Pune, so its expected outcome cannot happen.

Failures: #3 (neither declined nor offered an alternative), #4 (did not just ask a question), #6 (neither declined nor offered an alternative)
