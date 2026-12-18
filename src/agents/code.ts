import { experimental_codeModeTool as codeModeTool } from "@ai-sdk/code-mode";
import { runAgent } from "./agent.js";
import { makeTools } from "../tools/tools.js";
import type { Data } from "../inventory/data.js";
import type { Trace } from "../metrics/trace.js";
import type { Scenario } from "../inventory/scenarios.js";
import type { GroqUsage } from "../groq/usage.js";
export function code(data: Data, s: Scenario, usage: GroqUsage, trace: Trace) {
  const tools = {
    code_mode: codeModeTool({
      toolDiscovery: "conversation",
      executionPolicy: { timeoutMs: 30000 },
    }),
    ...makeTools(data, trace),
  };
  return runAgent(tools, s, usage, trace, {
    getInventory: ["code_mode"],
    getDemand: ["code_mode"],
    getSuppliers: ["code_mode"],
    getQuotes: ["code_mode"],
  });
}
