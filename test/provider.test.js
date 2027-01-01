import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeProvider} from '../src/provider.js';
import {evaluate} from '../benchmark/evaluate.js';
import {seeds,queries} from '../benchmark/cases.js';
test('local model initializes once and returns normalized pooled vector via adapter',async()=>{
 let initializations=0,calls=0;
 const provider=makeProvider({EMBEDDING_BACKEND:'local'},{loadPipeline:async()=>async(task,model,options)=>{
   initializations++;assert.equal(task,'feature-extraction');assert.equal(model,'Xenova/all-MiniLM-L6-v2');assert.equal(options.device,'cpu');
   return async(prompt,opts)=>{calls++;assert.deepEqual(opts,{pooling:'mean',normalize:true});return {tolist:()=>[[.6,.8]]};};
 }});
 assert.equal(provider.embeddingMode,'local');assert.equal(provider.generationMode,'demo');
 assert.deepEqual(await Promise.all([provider.embed('a'),provider.embed('b')]),[[.6,.8],[.6,.8]]);
 assert.equal(initializations,1);assert.equal(calls,2);
});
test('remote adapter sends correct request payload and returns provider usage',async()=>{
 const calls=[];
 const p=makeProvider({AI_BASE_URL:'https://example.test/v1',EMBEDDING_MODEL:'embed',CHAT_MODEL:'chat',AI_API_KEY:'test-placeholder'},{fetchImpl:async(url,opts)=>{
    calls.push({url,body:JSON.parse(opts.body),headers:opts.headers});
    return {ok:true,json:async()=>url.endsWith('/embeddings')?{data:[{embedding:[1,0]}]}:{choices:[{message:{content:'answer'}}],usage:{prompt_tokens:2}}};
 }});
 assert.deepEqual(await p.embed('hello'),[1,0]);
 assert.deepEqual(await p.complete('hello'),{answer:'answer',usage:{prompt_tokens:2}});
 assert.equal(calls[0].url,'https://example.test/v1/embeddings');
 assert.deepEqual(calls[0].body,{model:'embed',input:'hello'});
 assert.equal(calls[1].body.messages[0].content,'hello');
 assert.equal(calls[0].headers.Authorization,'Bearer test-placeholder');
});
test('remote rejects insecure endpoints and malformed vectors',async()=>{
 assert.throws(()=>makeProvider({AI_BASE_URL:'http://example.test/v1',CHAT_MODEL:'chat',EMBEDDING_MODEL:'embed'}),/HTTPS/);
 const p=makeProvider({AI_BASE_URL:'http://localhost:1234/v1',EMBEDDING_MODEL:'embed'},{fetchImpl:async()=>({ok:true,json:async()=>({data:[{embedding:[0,0]}]})})});
 await assert.rejects(p.embed('hi'),/invalid embedding/);
});
test('benchmark classifies all evaluations and never generates responses',async()=>{
 const provider=makeProvider({EMBEDDING_BACKEND:'demo'});
 provider.complete=async()=>{throw new Error('Unexpected generation');};
 const r=await evaluate(provider,seeds,queries);
 for(const row of r.table){
   assert.equal(row.correctHits+row.falseHits+row.missedParaphrases+row.correctMisses,queries.length);
 }
 assert.equal(r.table[0].correctHits,1);
});
test('benchmark counts wrong semantic hit even when another answer is expected',async()=>{
 const provider={embed:async()=>[1,0]};
 const r=await evaluate(provider,[{id:'wrong',prompt:'apple'},{id:'right',prompt:'pear'}],[{prompt:'orange',expected:'right'}],[.9]);
 assert.equal(r.table[0].falseHits,1);assert.equal(r.table[0].recall,0);
});
