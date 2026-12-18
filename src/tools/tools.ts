import { tool } from "ai";
import { z } from "zod";
import type { Data } from "../inventory/data.js";
import type { Trace } from "../metrics/trace.js";

const ids = z.array(z.string()).max(100);
const inventoryRow = z.object({
  id: z.string(),
  name: z.string(),
  stock: z.number(),
});
const demandRow = z.object({ id: z.string(), demand: z.number() });
const supplierRow = z.object({ productId: z.string(), supplierId: z.string() });
const quoteRow = supplierRow.extend({
  quantity: z.number(),
  unitPrice: z.number(),
});
export function makeTools(data: Data, trace: Trace) {
  function record<T>(name: string, input: unknown, result: T): T {
    trace.host.push({
      name,
      input,
      result,
      bytes: Buffer.byteLength(JSON.stringify(result)),
    });
    return result;
  }
  return {
    getInventory: tool({
      description: "Get inventory IDs, names and stock.",
      inputSchema: z.object({}),
      outputSchema: z.array(inventoryRow),
      execute: async (input) =>
        record(
          "getInventory",
          input,
          data.products.map(({ id, name, stock }) => ({ id, name, stock })),
        ),
    }),
    getDemand: tool({
      description: "Get forecast demand by product ID.",
      inputSchema: z.object({}),
      outputSchema: z.array(demandRow),
      execute: async (input) =>
        record(
          "getDemand",
          input,
          data.products.map((p) => ({ id: p.id, demand: p.demand })),
        ),
    }),
    getSuppliers: tool({
      description: "Get supplier IDs for selected product IDs.",
      inputSchema: z.object({ productIds: ids }),
      outputSchema: z.array(supplierRow),
      execute: async (input) =>
        record(
          "getSuppliers",
          input,
          data.offers
            .filter((o) => input.productIds.includes(o.productId))
            .map(({ productId, supplierId }) => ({ productId, supplierId })),
        ),
    }),
    getQuotes: tool({
      description:
        "Get offers for selected supplier and product IDs. Prices are cents.",
      inputSchema: z.object({ supplierIds: ids, productIds: ids }),
      outputSchema: z.array(quoteRow),
      execute: async (input) =>
        record(
          "getQuotes",
          input,
          data.offers.filter(
            (o) =>
              input.productIds.includes(o.productId) &&
              input.supplierIds.includes(o.supplierId),
          ),
        ),
    }),
  };
}

export function optimizedTools(data: Data, trace: Trace) {
  const fields = z.enum(["id", "name", "stock", "demand"]);
  function record<T>(name: string, input: unknown, result: T) {
    trace.host.push({
      name,
      input,
      result,
      bytes: Buffer.byteLength(JSON.stringify(result)),
    });
    return result;
  }
  return {
    queryProducts: tool({
      description:
        "Filter products by IDs or minimum demand and project requested fields. Omit filters for all.",
      inputSchema: z.object({
        ids: ids.optional(),
        minDemand: z.number().optional(),
        fields: z.array(fields).min(1),
      }),
      execute: async (input) =>
        record(
          "queryProducts",
          input,
          data.products
            .filter(
              (p) =>
                (!input.ids || input.ids.includes(p.id)) &&
                (input.minDemand === undefined || p.demand >= input.minDemand),
            )
            .map((p) => Object.fromEntries(input.fields.map((f) => [f, p[f]]))),
        ),
    }),
    queryOffers: tool({
      description:
        "Filter offers by product IDs, supplier IDs or minimum quantity. Prices in cents.",
      inputSchema: z.object({
        productIds: ids.optional(),
        supplierIds: ids.optional(),
        minQuantity: z.number().optional(),
      }),
      execute: async (input) =>
        record(
          "queryOffers",
          input,
          data.offers.filter(
            (o) =>
              (!input.productIds || input.productIds.includes(o.productId)) &&
              (!input.supplierIds ||
                input.supplierIds.includes(o.supplierId)) &&
              (input.minQuantity === undefined ||
                o.quantity >= input.minQuantity),
          ),
        ),
    }),
  };
}
