import test from 'node:test';
import assert from 'node:assert/strict';
import { createData } from '../src/inventory/data.js';
import { reference, outputSchema } from '../src/inventory/scenarios.js';
import { makeTools, optimizedTools } from '../src/tools/tools.js';
import { newTrace } from '../src/metrics/trace.js';
import { experimental_runCodeMode } from '@ai-sdk/code-mode';
import { GroqUsage } from '../src/groq/usage.js';
import { createGroq } from '@ai-sdk/groq';
import { generateText } from 'ai';
function array<T>(value:T[] | AsyncIterable<T[]>):T[] {
  if (!Array.isArray(value)) throw new Error('Expected a single result');
  return value;
}

test('deterministic data and independent references', async () => {
  for (const size of [10,40,100]) {
    const data = createData(size);
    assert.deepEqual(data,createData(size));
    assert.equal(new Set(data.products.map(p=>p.id)).size,size);
    const trace = newTrace(), tools = makeTools(data,trace);
    const inventory = array(await tools.getInventory.execute!({}, {} as never));
    const demand = array(await tools.getDemand.execute!({}, {} as never));
    const ranked = inventory.map(p=>({productId:p.id,deficit:demand.find(d=>d.id===p.id)!.demand-p.stock}))
      .filter(p=>p.deficit>0).sort((a,b)=>b.deficit-a.deficit || a.productId.localeCompare(b.productId));
    assert.deepEqual(reference(data,'A'),{items:ranked.slice(0,5)});
    const ids = ranked.slice(0,3).map(p=>p.productId);
    const suppliers = array(await tools.getSuppliers.execute!({productIds:ids},{} as never));
    const quotes = array(await tools.getQuotes.execute!({productIds:ids,supplierIds:[...new Set(suppliers.map(o=>o.supplierId))]},{} as never));
    const items = ranked.slice(0,3).map(p=>{
      const best = quotes.filter(q=>q.productId===p.productId && q.quantity>=p.deficit)
        .sort((a,b)=>a.unitPrice-b.unitPrice || a.supplierId.localeCompare(b.supplierId))[0];
      return {...p,supplierId:best?.supplierId ?? null,cost:best ? best.unitPrice*p.deficit : null};
    });
    assert.deepEqual(reference(data,'B'),{items});
    outputSchema('B').parse({items});
    const optimized = optimizedTools(data,trace);
    assert.deepEqual(await optimized.queryProducts.execute!({ids:[ids[0]],fields:['id','stock']},{} as never),
      [{id:ids[0],stock:data.products.find(p=>p.id===ids[0])!.stock}]);
    assert.equal(trace.host.length,5);
  }
});

test('official native sandbox calls host tools', async () => {
  const data = createData(), trace = newTrace();
  const result = await experimental_runCodeMode({
    js:'const inventory = await tools.getInventory({}); return inventory.length;',
    tools:makeTools(data,trace),
  });
  assert.equal(result,40);
  assert.equal(trace.host.length,1);
});

test('usage wrapper counts actual requests and provider usage', async () => {
  let calls = 0;
  const usage = new GroqUsage(async () => {
    calls++;
    return Response.json({usage:{prompt_tokens:12,completion_tokens:8,total_tokens:20}});
  });
  await usage.fetch('https://example.test',{method:'POST',body:JSON.stringify({messages:[{role:'tool',content:'hello'}]})});
  assert.equal(calls,1);
  assert.equal(usage.entries[0].total,20);
  assert.ok(usage.entries[0].toolBytes>0);
});

test('Groq SDK sends requested settings through the tracked fetch', async () => {
  let body: Record<string,unknown> = {};
  const usage = new GroqUsage(async (_url,init) => {
    body = JSON.parse(String(init?.body));
    return Response.json({id:'mock',object:'chat.completion',created:1,model:'openai/gpt-oss-20b',
      choices:[{index:0,message:{role:'assistant',content:'ok'},finish_reason:'stop'}],
      usage:{prompt_tokens:10,completion_tokens:2,total_tokens:12}});
  });
  const groq = createGroq({apiKey:'mock',fetch:usage.fetch});
  const result = await generateText({model:groq('openai/gpt-oss-20b'),prompt:'Test',
    temperature:0,providerOptions:{groq:{reasoningEffort:'medium'}},maxRetries:0});
  assert.equal(result.text,'ok');
  assert.equal(body.reasoning_effort,'medium');
  assert.equal(body.temperature,0);
  assert.equal(usage.entries[0].total,12);
});
