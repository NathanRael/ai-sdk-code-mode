import { setTimeout as sleep } from "node:timers/promises";

export type Entry = {
  at: number;
  input: number;
  output: number;
  total: number;
  status: number;
  estimate: number;
  toolBytes: number;
  reported?: boolean;
  error?: string;
};
function durationMs(value: string) {
  let ms = 0;
  for (const match of value.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h|d)/g))
    ms +=
      Number(match[1]) *
      ({ ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 }[match[2]] ?? 0);
  return ms;
}
export class GroqUsage {
  entries: Entry[] = [];
  waitMs = 0;
  private lastHeaders = new Headers();
  private lastAt = 0;
  private busy = false;
  constructor(private transport: typeof fetch = fetch) {}
  private async wait(ms: number, signal?: AbortSignal | null) {
    if (ms <= 0) return;
    const start = Date.now();
    try {
      await sleep(ms, undefined, { signal: signal ?? undefined });
    } finally {
      this.waitMs += Date.now() - start;
    }
  }
  fetch: typeof fetch = async (input, init) => {
    if (this.busy) throw new Error("Parallel inference is disabled");
    this.busy = true;
    try {
      const body = typeof init?.body === "string" ? JSON.parse(init.body) : {};
      const serialized = JSON.stringify(body);
      // Conservative approximation, including requested completion capacity.
      const estimate =
        Math.ceil(Buffer.byteLength(serialized) / 3) +
        Number(body.max_completion_tokens ?? body.max_tokens ?? 1200);
      const toolBytes = Buffer.byteLength(
        JSON.stringify(
          (body.messages ?? []).filter(
            (m: { role: string }) => m.role === "tool",
          ),
        ),
      );
      const signal = init?.signal;
      for (let attempt = 0; attempt < 3; attempt++) {
        while (true) {
          const now = Date.now();
          if (this.lastHeaders.get("x-ratelimit-remaining-requests") === "0")
            throw new Error("Provider daily request budget exhausted");
          if (estimate > 8000)
            throw new Error("Estimated request exceeds minute token limit");
          const recent = this.entries.filter((e) => now - e.at < 60000);
          const tokens = recent.reduce((n, e) => n + e.total, 0);
          let delay = Math.max(0, 6500 - (now - this.lastAt));
          if (recent.length >= 10 || tokens + estimate > 8000)
            delay = Math.max(delay, 60050 - (now - recent[0].at));
          const reset = Number(
            this.lastHeaders.get("x-ratelimit-reset-tokens-ms") ?? 0,
          );
          const remaining = this.lastHeaders.get(
            "x-ratelimit-remaining-tokens",
          );
          if (remaining !== null && Number(remaining) < estimate && reset > 0)
            delay = Math.max(delay, reset - (now - this.lastAt));
          if (delay <= 0) break;
          await this.wait(delay, signal);
        }
        this.lastAt = Date.now();
        // Count transport failures as requests too, reserving the estimate until usage is known.
        const entry: Entry = {
          at: this.lastAt,
          input: 0,
          output: 0,
          total: estimate,
          status: 0,
          estimate,
          toolBytes,
          reported: false,
        };
        this.entries.push(entry);
        const response = await this.transport(input, init);
        entry.status = response.status;
        this.lastHeaders = new Headers(response.headers);
        const resetHeader =
          response.headers.get("x-ratelimit-reset-tokens") ?? "";
        if (resetHeader)
          this.lastHeaders.set(
            "x-ratelimit-reset-tokens-ms",
            String(durationMs(resetHeader)),
          );
        if (response.ok) {
          try {
            const json = (await response.clone().json()) as {
              usage?: {
                prompt_tokens?: number;
                completion_tokens?: number;
                total_tokens?: number;
              };
            };
            if (json.usage?.total_tokens !== undefined) {
              entry.input = json.usage.prompt_tokens ?? 0;
              entry.output = json.usage.completion_tokens ?? 0;
              entry.total = json.usage.total_tokens;
              entry.reported = true;
            }
          } catch {
            /* Non-JSON responses retain the estimate. */
          }
        } else {
          try {
            const json = (await response.clone().json()) as {
              error?: { message?: string; failed_generation?: string };
            };
            entry.error = [json.error?.message, json.error?.failed_generation]
              .filter(Boolean)
              .join(" | ")
              .slice(0, 8000);
          } catch {
            /* Preserve status for non-JSON errors. */
          }
        }
        if (response.status !== 429 || attempt === 2) return response;
        const retry = response.headers.get("retry-after");
        const seconds = retry ? Number(retry) : NaN;
        const date = retry ? Date.parse(retry) : NaN;
        await this.wait(
          Math.min(
            120000,
            Math.max(
              1000,
              Number.isFinite(seconds)
                ? seconds * 1000
                : Number.isFinite(date)
                  ? date - Date.now()
                  : 60000,
            ),
          ),
          signal,
        );
      }
      throw new Error("Retry limit reached");
    } finally {
      this.busy = false;
    }
  };
}
