import { mkdir, writeFile, readdir, readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { createData } from "./inventory/data.js";
import { reference, request, type Scenario } from "./inventory/scenarios.js";
import { newTrace } from "./metrics/trace.js";
import { GroqUsage, type Entry } from "./groq/usage.js";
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
// Count previous runs today against the conservative local testing budget.
for (const file of await readdir("results")) {
  if (!file.endsWith(".json")) continue;
  const saved = JSON.parse(await readFile("results/" + file, "utf8")) as {
    entries?: Entry[];
  };
  usage.entries.push(
    ...(saved.entries ?? []).filter(
      (e) =>
        new Date(e.at).toISOString().slice(0, 10) ===
        new Date().toISOString().slice(0, 10),
    ),
  );
}
const model = process.env.GROQ_MODEL ?? "openai/gpt-oss-20b";
const runs =
  mode === "all"
    ? (["traditional", "optimized", "code"] as const)
    : ([mode] as const);
const rows: Record<string, unknown>[] = [];
const approachLabels: Record<string, string> = {
  traditional: "Classique",
  optimized: "Optimisée",
  code: "Mode code",
};
console.log(`Modèle ${model} | Scénario ${scenario}\n${request(scenario)}`);
await mkdir("results", { recursive: true });
for (const approach of runs) {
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
      reasoningEffort: "medium",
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
  const displayAnswer = answer as {
    items: { productId: string; deficit: number; supplierId?: string | null; cost?: number | null }[];
  } | null;
  console.log(
    approachLabels[approach],
    displayAnswer ? JSON.stringify(displayAnswer.items.map((item) => ({
      produit: item.productId,
      déficit: item.deficit,
      ...("supplierId" in item ? { fournisseur: item.supplierId, coût: item.cost } : {}),
    }))) : "Aucun résultat",
    correct ? "Correct" : "ÉCHEC",
    error ? "Consultez le fichier de résultats pour le détail de l’erreur." : "",
    path,
  );
  if (args.includes("--verbose")) console.log(JSON.stringify(trace, null, 2));
  rows.push({
    Approche: approachLabels[approach],
    Correct: correct ? "Oui" : "Non",
    "Jetons d’entrée": metrics.inputTokens,
    "Jetons de sortie": metrics.outputTokens,
    "Jetons totaux": metrics.totalTokens,
    Requêtes: metrics.requests,
    "Appels hôte": metrics.hostCalls,
    Programmes: metrics.programs,
    "Octets bruts": metrics.rawBytes,
    "Octets outils transmis": metrics.modelToolBytes,
    "Durée (ms)": metrics.elapsedMs,
    "Attente (ms)": metrics.waitMs,
    "Durée active (ms)": metrics.activeMs,
  });
}
console.table(rows);
