import { demoEmbedding } from './embedding.js';
import { createLocalEmbedder, DEFAULT_LOCAL_MODEL } from './local-embedding.js';

const answers = [
  [/reverse.*(?:array|list)|(?:array|list).*reverse/i, 'JavaScript: use [...arr].reverse() to create a reversed copy, or arr.reverse() to reverse the original array in place.'],
  [/sort.*(?:array|list)|(?:array|list).*sort/i, 'For ascending numeric order in JavaScript: [...arr].sort((a, b) => a - b).'],
  [/binary search/i, 'Binary search repeatedly halves a sorted search range until it finds the target or the range is empty. Time complexity is O(log n).'],
  [/promise|async/i, 'A Promise represents an eventual result. Use async functions and await to write asynchronous JavaScript in a readable way.']
];
export function makeProvider(env=process.env,{fetchImpl=fetch,loadPipeline}={}) {
  const backend=env.EMBEDDING_BACKEND || (env.AI_BASE_URL?'remote':'demo');
  if(!['demo','local','remote'].includes(backend))throw new Error('EMBEDDING_BACKEND must be demo, local or remote.');
  const base=env.AI_BASE_URL?.replace(/\/+$/,'');
  const generationMode=env.CHAT_MODEL?'remote':'demo';
  if((backend==='remote'||generationMode==='remote')&&!base)throw new Error('Set AI_BASE_URL for remote inference.');
  if(backend==='remote'&&!env.EMBEDDING_MODEL)throw new Error('Set EMBEDDING_MODEL for remote embeddings.');
  if(base){
    const parsed=new URL(base);
    if(parsed.protocol!=='https:'&&!(parsed.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(parsed.hostname)))throw new Error('Remote services must use HTTPS; HTTP is allowed only on loopback.');
    if(parsed.username||parsed.password||parsed.search||parsed.hash)throw new Error('AI_BASE_URL cannot include credentials, query parameters or fragments.');
  }
  async function post(path,body) {
    const response=await fetchImpl(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(env.AI_API_KEY?{Authorization:'Bearer '+env.AI_API_KEY}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(60000),redirect:'error'});
    if(!response.ok)throw new Error('Provider returned HTTP '+response.status);
    return response.json();
  }
  const embeddingModel=backend==='local'?(env.EMBEDDING_MODEL||DEFAULT_LOCAL_MODEL):backend==='remote'?env.EMBEDDING_MODEL:'token-hash-v1';
  const chatModel=env.CHAT_MODEL||'canned-demo-v1';
  const embeddingMode=backend;
  const mode=backend==='demo'&&generationMode==='demo'?'demo':backend==='local'&&generationMode==='demo'?'local':'provider';
  const embed=backend==='local'?createLocalEmbedder({model:embeddingModel,loadPipeline}):backend==='remote'?async prompt=>{
    const v=(await post('/embeddings',{model:embeddingModel,input:prompt})).data?.[0]?.embedding;
    if(!Array.isArray(v)||!v.length||!v.every(Number.isFinite)||!v.some(x=>x!==0))throw new Error('Provider returned an invalid embedding.');
    return v;
  }:async prompt=>demoEmbedding(prompt);
  const complete=generationMode==='remote'?async prompt=>{
    const result=await post('/chat/completions',{model:chatModel,messages:[{role:'user',content:prompt}],temperature:0});
    const answer=result.choices?.[0]?.message?.content;
    if(typeof answer!=='string'||!answer.trim())throw new Error('Provider returned an empty response.');
    return {answer,usage:result.usage??null};
  }:async prompt=>({
    answer:answers.find(([re])=>re.test(prompt))?.[1]??'Demo response: no canned answer matches this prompt. Configure a chat model for generated answers.',usage:null
  });
  return {mode,embeddingMode,generationMode,id:JSON.stringify(['v2',backend,embeddingModel,generationMode,chatModel,base??null]),embeddingModel,chatModel,embed,complete};
}
