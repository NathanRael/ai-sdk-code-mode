import { generateText } from "ai";
import { experimental_codeModeTool as codeModeTool } from "@ai-sdk/code-mode";
import { makeTools } from "../tools/tools.js";
import type { Data } from "../inventory/data.js";
import type { Scenario } from "../inventory/scenarios.js";
import type { GroqUsage } from "../groq/usage.js";
import type { Trace } from "../metrics/trace.js";
import { agentOptions, finishAgent } from "./agent.js";

export async function code(data: Data, s: Scenario, usage: GroqUsage, trace: Trace) {
  const options = agentOptions(s, usage);
  const businessTools = makeTools(data, trace); 
  const tools = {
    code_mode: codeModeTool({
      toolDiscovery: "conversation",
      executionPolicy: { timeoutMs: 30000 },
    }),
    ...businessTools,
  };

  const result = await generateText({
    ...options,
    system: options.system +
      " Use code_mode to execute plain JavaScript. Its js argument must be a valid JSON string with escaped newlines. Do not use Markdown fences or template literals.",
    tools,
    experimental_toolCallers: {
      getInventory: ["code_mode"],
      getDemand: ["code_mode"],
      getSuppliers: ["code_mode"],
      getQuotes: ["code_mode"],
    },
    onStepFinish: (step) => {
      for (const call of step.toolCalls) {
        if (call.toolName === "code_mode") {
          const input = call.input as { js?: string };
          const output = step.toolResults.find((r) => r.toolCallId === call.toolCallId);
          trace.programs.push({
            js: input.js ?? "",
            output: output?.output ?? null,
            error: !output,
          });
        }
      }
    },
  });
  return finishAgent(result, s, trace);
}
