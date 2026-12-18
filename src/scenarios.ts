import type { Data } from './data.js';
import { z } from 'zod';

export type Scenario = 'A' | 'B';
export const request = (s: Scenario) => s === 'A'
  ? 'Find the five products with the largest positive stock deficits (demand minus stock). Break ties by product ID ascending. Return JSON {"items":[{"productId":"…","deficit":0}]} in rank order.'
  : 'Find the three products with the largest positive stock deficits (demand minus stock). Break ties by product ID ascending. For each select the cheapest offer with quantity >= deficit, breaking price ties by supplier ID ascending. Cost is deficit times unit price in cents. If none is feasible use null for supplierId and cost. Return JSON {"items":[{"productId":"…","deficit":0,"supplierId":null,"cost":null}]} in rank order.';
export const outputSchema = (s: Scenario) => z.object({
  items: z.array(s === 'A' ? z.object({ productId: z.string(), deficit: z.number().int() })
    : z.object({ productId: z.string(), deficit: z.number().int(), supplierId: z.string().nullable(), cost: z.number().int().nullable() })),
});

// Independent oracle, never passed to the model.
export function reference(data: Data, s: Scenario) {
  const ranked = data.products.map(p => ({ productId: p.id, deficit: p.demand - p.stock }))
    .filter(p => p.deficit > 0).sort((a,b) => b.deficit-a.deficit || a.productId.localeCompare(b.productId))
    .slice(0, s === 'A' ? 5 : 3);
  if (s === 'A') return { items: ranked };
  return { items: ranked.map(p => {
    const best = data.offers.filter(o => o.productId === p.productId && o.quantity >= p.deficit)
      .sort((a,b) => a.unitPrice-b.unitPrice || a.supplierId.localeCompare(b.supplierId))[0];
    return { ...p, supplierId: best?.supplierId ?? null, cost: best ? best.unitPrice*p.deficit : null };
  }) };
}
