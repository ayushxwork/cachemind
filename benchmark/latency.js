import {loadEnvFile} from 'node:process';
import {makeProvider} from '../src/provider.js';
import {SemanticCache} from '../src/cache.js';
try{loadEnvFile();}catch(e){if(e.code!=='ENOENT')throw e;}
const provider=makeProvider();
if((provider.generationMode==='remote'||provider.embeddingMode==='remote')&&!process.argv.includes('--allow-remote')){
  console.error('Remote inference may cost money. Run with --allow-remote only if you authorize the calls.');
  process.exit(1);
}
const cache=new SemanticCache({provider});
const prompt='How do I reverse an array in JavaScript?';
const baseline=[],hits=[];
try{
 for(let i=0;i<5;i++)baseline.push(await cache.query({prompt,strategy:'off'}));
 const warm=await cache.query({prompt,strategy:'semantic'});
 for(let i=0;i<5;i++)hits.push(await cache.query({prompt,strategy:'semantic'}));
 const mean=arr=>arr.reduce((a,r)=>a+r.latency,0)/arr.length;
 console.log(JSON.stringify({embeddingMode:provider.embeddingMode,generationMode:provider.generationMode,requests:11,baselineMeanMs:mean(baseline),exactHitMeanMs:mean(hits),warmupMs:warm.latency,observedGenerationCallsAvoided:hits.filter(r=>r.hit).length,baselineUsage:baseline.map(r=>r.usage),note:'Sequential microbenchmark, exact hits only; actual latency varies. Demo results do not represent model inference.'},null,2));
}finally{cache.close();}
