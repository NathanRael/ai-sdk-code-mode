import { generateText } from "ai";
import { optimizedTools } from "../tools/tools.js";
import type { Data } from "../inventory/data.js";
import type { Scenario } from "../inventory/scenarios.js";
import type { GroqUsage } from "../groq/usage.js";
import type { Trace } from "../metrics/trace.js";
import { agentOptions, finishAgent } from "./agent.js";

export async function optimized(data: Data, s: Scenario, usage: GroqUsage, trace: Trace) {
  const result = await generateText({
    ...agentOptions(s, usage),
    tools: optimizedTools(data, trace),
  });
  return finishAgent(result, s, trace);
}
