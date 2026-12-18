import { styleText } from "node:util";
import type { Trace } from "./trace.js";

export const approachLabels: Record<string, string> = {
  traditional: "Classique",
  optimized: "Optimisée",
  code: "Code Mode",
};

function heading(text: string) {
  console.log(styleText("cyan", `\n${text}`));
}

export function showRunDetails(run: {
  answer: unknown;
  correct: boolean;
  error: string | null;
  metrics: Record<string, number>;
  trace: Trace;
  path: string;
  rawTrace: boolean;
  codeMode: boolean;
}) {
  const { answer, correct, error, metrics, trace } = run;

  if (run.codeMode || trace.programs.length) {
    heading("JavaScript généré par le LLM");
    if (!trace.programs.length) console.log("Aucun programme enregistré");
    trace.programs.forEach((program, index) => {
      if (trace.programs.length > 1) console.log(`Programme ${index + 1}`);
      console.log(program.js);
    });
  }

  heading("Outils métier appelés");
  if (!trace.host.length) console.log("Aucun appel");
  trace.host.forEach(({ name, input }, index) =>
    console.log(`${index + 1}. ${name} ${JSON.stringify(input)}`),
  );

  heading("Résultat métier");
  const result = answer as {
    items: { productId: string; deficit: number; supplierId?: string | null; cost?: number | null }[];
  } | null;
  if (result) {
    console.log(JSON.stringify(result.items.map((item) => ({
      produit: item.productId,
      déficit: item.deficit,
      ...("supplierId" in item ? { fournisseur: item.supplierId, coût: item.cost } : {}),
    })), null, 2));
  } else {
    console.log("Aucun résultat");
  }
  console.log(correct ? styleText("green", "✓ Réussi") : styleText("red", "✗ Échec"));
  if (error) console.log(`Erreur : ${error}`);

  heading("Mesures");
  const labels: Record<string, string> = {
    inputTokens: "Tokens d’entrée",
    outputTokens: "Tokens de sortie",
    totalTokens: "Tokens totaux",
    requests: "Appels LLM",
    hostCalls: "Appels aux outils",
    programs: "Programmes",
    rawBytes: "Résultats bruts (octets)",
    modelToolBytes: "Données transmises (octets)",
    elapsedMs: "Durée totale (ms)",
    waitMs: "Attente (ms)",
    activeMs: "Durée active (ms)",
  };
  for (const [key, value] of Object.entries(metrics))
    console.log(`${labels[key] ?? key} : ${value}`);
  console.log(`Résultat complet : ${run.path}`);

  if (run.rawTrace) {
    heading("Trace complète");
    console.log(JSON.stringify(trace, null, 2));
  }
}
