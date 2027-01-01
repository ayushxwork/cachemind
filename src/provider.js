import { demoEmbedding } from './embedding.js';

const answers = [
  [/reverse.*(?:array|list)|(?:array|list).*reverse/i, 'JavaScript: use [...arr].reverse() to create a reversed copy, or arr.reverse() to reverse the original array in place.'],
  [/sort.*(?:array|list)|(?:array|list).*sort/i, 'For ascending numeric order in JavaScript: [...arr].sort((a, b) => a - b).'],
  [/binary search/i, 'Binary search repeatedly halves a sorted search range until it finds the target or the range is empty. Time complexity is O(log n).'],
  [/promise|async/i, 'A Promise represents an eventual result. Use async functions and await to write asynchronous JavaScript in a readable way.']
];
export function makeProvider(env = process.env) {
  if (!env.AI_BASE_URL) return {
    mode: 'demo', id: 'demo-lexical-v1', embeddingModel: 'token-hash-v1', chatModel: 'canned-demo-v1',
    embed: async p => demoEmbedding(p),
    complete: async p => ({ answer: answers.find(([re])=>re.test(p))?.[1] ?? 'Offline demo: no canned answer matches this prompt. Configure an AI provider to generate actual model responses.', usage: null })
  };
  if (!env.EMBEDDING_MODEL || !env.CHAT_MODEL) throw new Error('Set EMBEDDING_MODEL and CHAT_MODEL when using AI_BASE_URL.');
  const base = env.AI_BASE_URL.replace(/\/+$/, '');
  async function post(path, body) {
    const response = await fetch(base+path,{method:'POST', headers:{'Content-Type':'application/json', ...(env.AI_API_KEY ? {Authorization:'Bearer '+env.AI_API_KEY}: {})}, body:JSON.stringify(body), signal:AbortSignal.timeout(60000)});
    if (!response.ok) throw new Error('Provider returned HTTP '+response.status);
    return response.json();
  }
  return {
    mode:'provider', id:base+'|'+env.EMBEDDING_MODEL+'|'+env.CHAT_MODEL, embeddingModel:env.EMBEDDING_MODEL, chatModel:env.CHAT_MODEL,
    async embed(prompt) {
      const v=(await post('/embeddings',{model:env.EMBEDDING_MODEL,input:prompt})).data?.[0]?.embedding;
      if (!Array.isArray(v) || !v.length || !v.every(Number.isFinite)) throw new Error('Provider returned an invalid embedding.');
      return v;
    },
    async complete(prompt) {
      const result=await post('/chat/completions',{model:env.CHAT_MODEL,messages:[{role:'user',content:prompt}],temperature:0});
      const answer=result.choices?.[0]?.message?.content;
      if (typeof answer !== 'string' || !answer.trim()) throw new Error('Provider returned an empty response.');
      return {answer,usage:result.usage??null};
    }
  };
}
