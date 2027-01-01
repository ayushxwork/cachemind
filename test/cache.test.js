import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SemanticCache} from '../src/cache.js';
import {cosine,demoEmbedding} from '../src/embedding.js';
const sample='How do I reverse an array in JavaScript?';
const paraphrase='How to reverse a JS array?';
function fixture(){
 let calls=0, time=100;
 const provider={id:'test',mode:'test',embed:async p=>demoEmbedding(p),complete:async p=>({answer:'Answer: '+p,usage:null})};
 const original=provider.complete;provider.complete=async p=>{calls++;return original(p);};
 const cache=new SemanticCache({provider,now:()=>time});
 return {cache,calls:()=>calls,advance:n=>{time+=n;}};
}
test('cosine similarity handles same, orthogonal, invalid vectors',()=>{
 assert.equal(cosine([1,0],[1,0]),1);assert.equal(cosine([1,0],[0,1]),0);assert.equal(cosine([0,0],[0,0]),0);assert.equal(cosine([1],[1,2]),0);
});
test('miss, exact hit, similar hit, distinct miss',async()=>{
 const f=fixture(); const c=f.cache;
 assert.equal((await c.query({prompt:sample})).kind,'miss');
 assert.equal((await c.query({prompt:sample})).kind,'exact');
 assert.equal((await c.query({prompt:paraphrase})).kind,'semantic');
 assert.equal((await c.query({prompt:'How does binary search work?'})).kind,'miss');
 assert.equal(f.calls(),2);assert.equal(c.stats().hitRate,.5);c.close();
});
test('changed constraints cannot reuse a similar result',async()=>{
 const {cache}=fixture();
 await cache.query({prompt:sample});assert.equal((await cache.query({prompt:'How to reverse a JS array without mutation?'})).kind,'miss');cache.close();
});
test('namespace, expiry, bypass, exact-only',async()=>{
 const f=fixture();const c=f.cache;
 await c.query({prompt:sample,ttl:60});
 assert.equal((await c.query({prompt:paraphrase,strategy:'exact',ttl:60})).kind,'miss');
 assert.equal((await c.query({prompt:sample,namespace:'other'})).kind,'miss');
 assert.equal((await c.query({prompt:sample,strategy:'off'})).kind,'miss');
 f.advance(61000);
 assert.equal((await c.query({prompt:sample})).kind,'miss');
 c.clear();assert.equal(c.stats().total,0);assert.equal(c.stats('other').total,1);c.close();
});
test('rejects invalid arguments',async()=>{
 const {cache}=fixture();await assert.rejects(cache.query({prompt:''}));await assert.rejects(cache.query({prompt:sample,threshold:.1}));await assert.rejects(cache.query({prompt:sample,namespace:'bad space'}));cache.close();
});
test('exact hit skips embedding and generation; telemetry records actual token usage',async()=>{
 let embeddings=0, generations=0;
 const provider={id:'telemetry',mode:'test',embed:async p=>{embeddings++;return demoEmbedding(p);},complete:async()=>{generations++;return {answer:'demo',usage:{prompt_tokens:12,completion_tokens:8}};}};
 const cache=new SemanticCache({provider});
 const first=await cache.query({prompt:sample});const second=await cache.query({prompt:sample});
 assert.equal(first.kind,'miss');assert.equal(second.kind,'exact');
 assert.equal(embeddings,1);assert.equal(generations,1);
 assert.equal(second.embeddingMs,0);assert.equal(second.generationMs,0);
 assert.equal(cache.stats().timing.promptTokens,12);assert.equal(cache.stats().timing.completionTokens,8);
 cache.close();
});
