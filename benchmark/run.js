import {loadEnvFile} from 'node:process';
import {makeProvider} from '../src/provider.js';
import {evaluate} from './evaluate.js';
import {seeds,queries} from './cases.js';
try { loadEnvFile(); } catch(e){if(e.code!=='ENOENT')throw e;}
const mode=process.argv.includes('--demo')?'demo':process.env.EMBEDDING_BACKEND;
const provider=makeProvider({...process.env,...(mode?{EMBEDDING_BACKEND:mode}:{}),CHAT_MODEL:undefined});
if(provider.embeddingMode==='remote'&&!process.argv.includes('--allow-remote')){
 console.error('Remote embeddings may incur charges. To authorize benchmark requests, add --allow-remote.');
 process.exit(1);
}
const report=await evaluate(provider,seeds,queries);
if(process.argv.includes('--json')) console.log(JSON.stringify(report,null,2));
else {
 console.log('Embedding model:',report.embeddingModel,'('+report.embeddingMode+')');
 console.log('Hand-labeled benchmark: '+seeds.length+' seed prompts, '+queries.length+' test prompts. No LLM generation calls.');
 console.log('Mean query embedding latency: '+report.averageEmbeddingMs.toFixed(2)+' ms (includes first query after seed warmup).');
 console.table(report.table.map(r=>({...r,hitRate:r.hitRate.toFixed(2),precision:r.precision===null?'n/a':r.precision.toFixed(2),recall:r.recall.toFixed(2)})));
}
