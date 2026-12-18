import { mkdir, writeFile, readdir, readFile } from "node:fs/promises";
import { isDeepStrictEqual, styleText } from "node:util";
import { createData } from "./inventory/data.js";
import { reference, request, type Scenario } from "./inventory/scenarios.js";
import { newTrace } from "./metrics/trace.js";
import { approachLabels, showRunDetails } from "./metrics/demo-output.js";
import { GroqUsage, type Entry } from "./groq/usage.js";
import { modelConfiguration } from "./groq/settings.js";
import { traditional } from "./agents/traditional.js";
import { optimized } from "./agents/optimized.js";
import { code } from "./agents/code.js";

process.loadEnvFile?.();
const args = process.argv.slice(2);
const mode = args[0];
const scenario = args[args.indexOf("--scenario") + 1] as Scenario;
if (
  !["traditional", "optimized", "code", "all"].includes(mode) ||
  !["A", "B"].includes(scenario)
)
  throw new Error(
    "Utilisation : pnpm run compare --scenario A|B [--size 40] [--verbose]",
  );
const size = Number(
  args.includes("--size") ? args[args.indexOf("--size") + 1] : 40,
);
const data = createData(size);
if (!process.env.GROQ_API_KEY) throw new Error("Variable GROQ_API_KEY manquante");
const usage = new GroqUsage();
await mkdir("results", { recursive: true });
// Include recent runs when calculating rolling minute usage.
for (const file of await readdir("results")) {
  if (!file.endsWith(".json")) continue;
  const saved = JSON.parse(await readFile("results/" + file, "utf8")) as {
    entries?: Entry[];
  };
  usage.entries.push(
    ...(saved.entries ?? []).filter(
      (e) => Date.now() - e.at < 60000,
    ),
  );
}
const { modelId: model, reasoningEffort } = modelConfiguration();
const runs =
  mode === "all"
    ? (["traditional", "optimized", "code"] as const)
    : ([mode] as const);
const rows: string[][] = [];
const verbose = args.includes("--verbose") || args.includes("--trace");
if (verbose) console.log(styleText("cyan", "\nPrompt soumis à l’agent"));
console.log(`Modèle ${model} | Scénario ${scenario}\n${request(scenario)}`);
await mkdir("results", { recursive: true });
for (const approach of runs) {
  if (verbose) console.log(styleText("cyan", `\nApproche : ${approachLabels[approach]}`));
  const trace = newTrace();
  const start = Date.now(),
    first = usage.entries.length,
    waitStart = usage.waitMs;
  let answer: unknown = null,
    error: string | null = null;
  try {
    const fn = { traditional, optimized, code }[
      approach as "traditional" | "optimized" | "code"
    ];
    answer = await fn(data, scenario, usage, trace);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const expected = reference(data, scenario);
  const entries = usage.entries.slice(first);
  const elapsedMs = Date.now() - start,
    waitMs = usage.waitMs - waitStart;
  const metrics = {
    inputTokens: entries.reduce((n, e) => n + e.input, 0),
    outputTokens: entries.reduce((n, e) => n + e.output, 0),
    totalTokens: entries.reduce((n, e) => n + e.total, 0),
    requests: entries.length,
    hostCalls: trace.host.length,
    programs: trace.programs.length,
    rawBytes: trace.host.reduce((n, t) => n + t.bytes, 0),
    modelToolBytes: entries.reduce((n, e) => n + e.toolBytes, 0),
    elapsedMs,
    waitMs,
    activeMs: elapsedMs - waitMs,
  };
  const correct = !error && isDeepStrictEqual(answer, expected);
  const programChecks = trace.programs.map((p) => ({
    sandboxSucceeded: !p.error,
    outputCorrect: isDeepStrictEqual(p.output, expected),
  }));
  const timestamp = new Date().toISOString();
  const result = {
    timestamp,
    model,
    scenario,
    approach,
    config: {
      size,
      temperature: 0,
      reasoningEffort,
      maxOutputTokens: 2200,
    },
    answer,
    expected,
    correct,
    error,
    programChecks,
    metrics,
    entries,
    trace,
  };
  const path = `results/${timestamp.replace(/[:.]/g, "-")}-${scenario}-${approach}.json`;
  await writeFile(path, JSON.stringify(result, null, 2));
  if (verbose) showRunDetails({
    answer, correct, error, metrics, trace, path,
    codeMode: approach === "code",
    rawTrace: args.includes("--trace"),
  });
  rows.push([
    approachLabels[approach],
    correct ? "✓ Réussi" : "✗ Échec",
    String(metrics.totalTokens),
    String(metrics.requests),
    String(metrics.modelToolBytes),
    (metrics.activeMs / 1000).toFixed(2),
  ]);
}
const headers = [
  "Approche", "Réussite", "Tokens", "Appels LLM",
  "Données transmises (octets)", "Durée active (s)",
];
const widths = headers.map((header, i) =>
  Math.max(header.length, ...rows.map((row) => row[i].length)),
);
const formatRow = (row: string[]) =>
  row.map((value, i) => i < 2 ? value.padEnd(widths[i]) : value.padStart(widths[i])).join(" | ");
console.log(styleText("cyan", formatRow(headers)));
console.log(widths.map((width) => "-".repeat(width)).join("-+-"));
for (const row of rows) {
  const cells = row.map((value, i) => {
    const padded = i < 2 ? value.padEnd(widths[i]) : value.padStart(widths[i]);
    return i === 1 ? styleText(value.startsWith("✓") ? "green" : "red", padded) : padded;
  });
  console.log(cells.join(" | "));
}
