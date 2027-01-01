export const DEFAULT_LOCAL_MODEL = 'Xenova/all-MiniLM-L6-v2';

// Lazy loading keeps the dependency-free demo working. No silent fallback.
export function createLocalEmbedder({model=DEFAULT_LOCAL_MODEL, loadPipeline=async()=> {
  try { return (await import('@huggingface/transformers')).pipeline; }
  catch (error) {
    if (error.code==='ERR_MODULE_NOT_FOUND') {
      throw new Error('Local embeddings require npm install @huggingface/transformers', {cause:error});
    }
    throw error;
  }
}}={}) {
  let initialization;
  return async function embed(prompt) {
    initialization ??= loadPipeline().then(pipeline=>pipeline('feature-extraction',model,{device:'cpu',dtype:'q8'})).catch(error=>{
      initialization=undefined;
      throw error;
    });
    const extractor=await initialization;
    const output=await extractor(prompt,{pooling:'mean',normalize:true});
    const v=output.tolist()[0];
    if(!Array.isArray(v)||!v.length||!v.every(Number.isFinite)||!v.some(x=>x!==0)) throw new Error('Invalid local embedding vector.');
    return v;
  };
}
