import {
  generateText,
  isStepCount,
  type ToolSet,
  type Experimental_ToolCallers,
} from "ai";
import { settings } from "../groq/settings.js";
import { GroqUsage } from "../groq/usage.js";
import { request, outputSchema, type Scenario } from "../inventory/scenarios.js";
import type { Trace } from "../metrics/trace.js";

export async function runAgent<T extends ToolSet>(
  tools: T,
  scenario: Scenario,
  usage: GroqUsage,
  trace: Trace,
  callers?: Experimental_ToolCallers<T>,
) {
  const config = settings(usage);
  const result = await generateText({
    model: config.model,
    temperature: config.temperature,
    providerOptions: config.providerOptions,
    maxOutputTokens: config.maxOutputTokens,
    stopWhen: isStepCount(config.maxSteps),
    abortSignal: AbortSignal.timeout(config.timeoutMs),
    maxRetries: 0,
    tools,
    experimental_toolCallers: callers,
    system:
      "Use the supplied tools for inventory analysis. Return only the requested JSON object after completing tool work." +
      (callers
        ? " Use code_mode to execute plain JavaScript. Its js argument must be a valid JSON string with escaped newlines. Do not use Markdown fences or template literals."
        : ""),
    prompt: request(scenario),
    onStepFinish: (step) => {
      for (const call of step.toolCalls) {
        if (call.toolName === "code_mode") {
          const input = call.input as { js?: string };
          const output = step.toolResults.find(
            (r) => r.toolCallId === call.toolCallId,
          );
          trace.programs.push({
            js: input.js ?? "",
            output: output?.output ?? null,
            error: !output,
          });
        }
      }
    },
  });
  trace.finalText = result.text;
  trace.finishReason = result.finishReason;
  const text = result.text
    .trim()
    .replace(/^```(?:json)?\s*/, "")
    .replace(/\s*```$/, "");
  const answer = outputSchema(scenario).parse(JSON.parse(text));
  return answer;
}
