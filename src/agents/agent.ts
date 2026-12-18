import { isStepCount } from "ai";
import { settings } from "../groq/settings.js";
import type { GroqUsage } from "../groq/usage.js";
import { request, outputSchema, type Scenario } from "../inventory/scenarios.js";
import type { Trace } from "../metrics/trace.js";

// All three approaches use the same model, limits and task.
export function agentOptions(scenario: Scenario, usage: GroqUsage) {
  const config = settings(usage);
  return {
    model: config.model,
    temperature: config.temperature,
    providerOptions: config.providerOptions,
    maxOutputTokens: config.maxOutputTokens,
    stopWhen: isStepCount(config.maxSteps),
    abortSignal: AbortSignal.timeout(config.timeoutMs),
    maxRetries: 0,
    system: "Use the supplied tools for inventory analysis. Return only the requested JSON object after completing tool work.",
    prompt: request(scenario),
  };
}

export function finishAgent(
  result: { text: string; finishReason: string },
  scenario: Scenario,
  trace: Trace,
) {
  trace.finalText = result.text;
  trace.finishReason = result.finishReason;
  const text = result.text.trim()
    .replace(/^```(?:json)?\s*/, "")
    .replace(/\s*```$/, "");
  return outputSchema(scenario).parse(JSON.parse(text));
}
