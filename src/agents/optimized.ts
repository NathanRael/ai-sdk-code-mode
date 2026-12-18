import { runAgent } from "./agent.js";
import { optimizedTools } from "../tools/tools.js";
import type { Data } from "../inventory/data.js";
import type { Trace } from "../metrics/trace.js";
import type { Scenario } from "../inventory/scenarios.js";
import type { GroqUsage } from "../groq/usage.js";
export const optimized = (
  data: Data,
  s: Scenario,
  usage: GroqUsage,
  trace: Trace,
) => runAgent(optimizedTools(data, trace), s, usage, trace);
