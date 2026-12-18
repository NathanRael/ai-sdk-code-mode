import { runAgent } from './agent.js';
import { makeTools } from './tools.js';
import type { Data } from './data.js';
import type { Trace } from './trace.js';
import type { Scenario } from './scenarios.js';
import type { GroqUsage } from './groq-usage.js';
export const traditional = (data:Data, s:Scenario, usage:GroqUsage, trace:Trace) =>
  runAgent(makeTools(data,trace),s,usage,trace);
