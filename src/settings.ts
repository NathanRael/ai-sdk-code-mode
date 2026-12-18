import { createGroq } from '@ai-sdk/groq';
import { GroqUsage } from './groq-usage.js';
import { z } from 'zod';

export function settings(usage: GroqUsage) {
  const modelId = z.literal('openai/gpt-oss-20b').parse(process.env.GROQ_MODEL ?? 'openai/gpt-oss-20b');
  const reasoningEffort = z.literal('medium').parse(process.env.GROQ_REASONING_EFFORT ?? 'medium');
  const groq = createGroq({apiKey:process.env.GROQ_API_KEY, fetch:usage.fetch});
  return {model:groq(modelId), modelId, temperature:0, providerOptions:{groq:{reasoningEffort}},
    maxOutputTokens:2200, maxSteps:10, timeoutMs:180000};
}
