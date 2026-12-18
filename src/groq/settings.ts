import { createGroq } from '@ai-sdk/groq';
import { GroqUsage } from './usage.js';
import { z } from 'zod';

export function modelConfiguration() {
  const modelId = z.string().trim().min(1).parse(process.env.GROQ_MODEL ?? 'openai/gpt-oss-20b');
  const reasoningEffort = z.enum(['auto','none','default','low','medium','high'])
    .parse(process.env.GROQ_REASONING_EFFORT ?? 'auto');
  return {modelId, reasoningEffort};
}

export function settings(usage: GroqUsage) {
  const {modelId, reasoningEffort} = modelConfiguration();
  const groq = createGroq({apiKey:process.env.GROQ_API_KEY, fetch:usage.fetch});
  const providerOptions = reasoningEffort === 'auto' ? undefined : {groq:{reasoningEffort}};
  return {model:groq(modelId), modelId, temperature:0, providerOptions,
    maxOutputTokens:2200, maxSteps:10, timeoutMs:180000};
}
