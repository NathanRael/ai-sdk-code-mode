# Inventory analysis with AI SDK Code Mode

An educational comparison using Groq GPT-OSS 20B and deterministic inventory data. Code Mode lets the model write JavaScript that calls host tools inside the official isolated sandbox. The program can join, filter and calculate before returning a compact result.

## Approaches

- **Traditional** exposes four raw tools and lets the model coordinate calls.
- **Optimized** exposes reusable product projection and offer filtering tools.
- **Code** routes the raw tools through the official Code Mode caller. Tool output schemas describe the returned records.

Scenario A ranks positive deficits. Scenario B also selects the cheapest feasible offer for each of the top three products. Ties use ascending IDs. Missing offers produce null supplier and cost. Prices and costs are integer cents.

## Setup

Use Node.js 22.13+ and pnpm. Run `pnpm install`, then copy `.env.example` to `.env` and provide your Groq key. Keep the key private. The model is restricted to `openai/gpt-oss-20b` with medium reasoning and temperature 0.

Before live testing, verify your organization is on the Free plan in Groq Console. Set `GROQ_FREE_PLAN_VERIFIED=yes` in your shell for the session after verification. The flag records your confirmation and cannot independently verify billing.

```powershell
pnpm typecheck
pnpm test
$env:GROQ_FREE_PLAN_VERIFIED = 'yes'
pnpm run traditional --scenario A
pnpm run optimized --scenario A
pnpm run code --scenario B --verbose
pnpm run compare --scenario A
pnpm run compare --scenario B
```

Add `--size 40` to select a dataset size from 10 to 100. Comparisons run sequentially. Each run saves JSON in `results/` with the answer, reference, metrics and trace. Verbose mode prints host results and generated programs. The native sandbox needs a supported OS environment. On Linux it requires Bubblewrap and permitted namespaces. Windows uses AppContainer.

## Measurement

The fetch wrapper counts HTTP attempts and reported usage, paces requests, checks rolling local usage and provider headers, and retries 429s up to twice. It stops at 30 requests or an estimated 40,000-token local daily testing budget. Previous result files from the current UTC day count toward this budget. Other processes may have consumed account quota. Estimates reserve completion capacity and approximate input size. The wrapper retains estimates for responses without usage.

Raw bytes are UTF-8 serialized host results. Model tool bytes count serialized tool-role messages at the HTTP request boundary, including repeated history and the empty array overhead. These are bytes, not tokens, and exclude tool descriptions and other prompt text. Wait time includes pacing and rate-limit delays. Active time subtracts waiting from elapsed time.

## Recorded experiments

One dataset of 40 products was used. Values below are single runs. Tokens marked * are estimates for HTTP errors without reported usage. Times are seconds. All failed runs remain in `results/`.

| Scenario | Approach | Correct | Tokens | HTTP | Host calls | Programs | Raw / model tool bytes | Elapsed / wait |
|---|---|---|---:|---:|---:|---:|---:|---:|
| A | Traditional | Yes | 3940 | 3 | 2 | 0 | 2723 / 5697 | 14.46 / 11.61 |
| A | Optimized | No | 2935 | 2 | 1 | 0 | 1491 / 1900 | 13.46 / 10.72 |
| A | Code, initial | No | 2052* | 1 | 0 | 0 | 0 / 2 | 39.59 / 38.65 |
| A | Code, corrected | Yes | 2275 | 2 | 2 | 1 | 2723 / 302 | 36.34 / 34.43 |
| B | Traditional | Yes | 10104 | 5 | 4 | 0 | 3697 / 14605 | 127.75 / 123.03 |
| B | Optimized | Yes | 6748 | 3 | 2 | 0 | 2784 / 6276 | 120.17 / 116.35 |
| B | Code, initial | No | 3132* | 1 | 0 | 0 | 0 / 2 | 6.96 / 5.34 |
| B | Code, corrected | Yes | 4235 | 2 | 4 | 1 | 3697 / 332 | 18.67 / 15.67 |

The initial A run used a 1200-token per-call output cap. Optimized output was truncated. The cap was raised to 2200 for B and subsequent runs. Both initial Code Mode requests failed Groq tool-call JSON parsing. The raw tools lacked output schemas, so the catalog could not describe result fields. After adding schemas and clarifying JSON escaping, one corrected run per scenario succeeded. A optimized was not rerun. The corrected Code Mode runs therefore differ in configuration from the initial runs.

For B, the corrected program performed the join, ranking and dependent supplier and quote calls in the sandbox. It returned the correct answer and used fewer reported tokens and HTTP requests than the other recorded B runs. For A it also reduced tool-message bytes. These results cannot establish a general advantage. The sample is small, the implementation changed mid-experiment, and rate pacing dominates elapsed time. Generated programs can fail to parse or calculate correctly.

The account was confirmed Free by the user. Across all eight runs, 19 HTTP requests consumed 30,237 reported tokens. Two failed requests lacked usage, with 5,184 estimated tokens reserved. Local budget accounting totals 35,421 tokens. No paid services were activated.

For a 60-second Short, use the saved B Code Mode trace to show the generated program and compact result. To run it live, use `pnpm run code --scenario B --verbose`. Live rate-limit waits may exceed a minute.

## References

- [AI SDK 7.1 announcement](https://vercel.com/blog/ai-sdk-7-1#code-mode)
- [Code Mode documentation](https://ai-sdk.dev/docs/ai-sdk-core/code-mode)
- [Groq provider documentation](https://ai-sdk.dev/providers/ai-sdk-providers/groq)
- [Groq rate limits](https://console.groq.com/docs/rate-limits)
