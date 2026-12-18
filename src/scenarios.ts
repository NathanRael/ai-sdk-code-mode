import type { Data } from './data.js';
import { z } from 'zod';

export type Scenario = 'A' | 'B';
export const request = (s: Scenario) => s === 'A'
  ? 'Trouvez les cinq produits présentant les plus grands déficits de stock positifs (demande moins stock). En cas d’égalité, classez les identifiants de produit par ordre croissant. Renvoyez le JSON {"items":[{"productId":"…","deficit":0}]} dans l’ordre du classement.'
  : 'Trouvez les trois produits présentant les plus grands déficits de stock positifs (demande moins stock). En cas d’égalité, classez les identifiants de produit par ordre croissant. Pour chacun, sélectionnez l’offre la moins chère dont la quantité est >= au déficit. À prix égal, choisissez l’identifiant de fournisseur le plus petit. Le coût correspond au déficit multiplié par le prix unitaire en centimes. Si aucune offre ne convient, utilisez null pour supplierId et cost. Renvoyez le JSON {"items":[{"productId":"…","deficit":0,"supplierId":null,"cost":null}]} dans l’ordre du classement.';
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
