import { runAgent } from "./agent.js";
import { makeTools } from "../tools/tools.js";
import type { Data } from "../inventory/data.js";
import type { Trace } from "../metrics/trace.js";
import type { Scenario } from "../inventory/scenarios.js";
import type { GroqUsage } from "../groq/usage.js";
export const traditional = (
  data: Data,
  s: Scenario,
  usage: GroqUsage,
  trace: Trace,
) => runAgent(makeTools(data, trace), s, usage, trace);
