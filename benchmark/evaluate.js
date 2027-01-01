import {cosine,unsafeForSemanticReuse} from '../src/embedding.js';
export async function evaluate(provider,seeds,queries,thresholds=[.80,.85,.90,.94,.97]){
  const seedVectors=[];
  for(const seed of seeds)seedVectors.push({...seed,vector:await provider.embed(seed.prompt)});
  const results=[];
  for(const query of queries){
    const t=performance.now();
    const vector=await provider.embed(query.prompt);
    const embeddingMs=performance.now()-t;
    let best=null;
    if(!unsafeForSemanticReuse(query.prompt)){
      for(const seed of seedVectors){
        if(unsafeForSemanticReuse(seed.prompt))continue;
        const score=cosine(vector,seed.vector);
        if(!best||score>best.score)best={id:seed.id,score};
      }
    }
    results.push({...query,best,embeddingMs});
  }
  const table=thresholds.map(threshold=>{
    let correctHits=0,falseHits=0,missedParaphrases=0,correctMisses=0;
    for(const r of results){
      const actual=r.best&&r.best.score>=threshold?r.best.id:null;
      if(actual&&actual===r.expected)correctHits++;
      else if(actual)falseHits++;
      else if(r.expected)missedParaphrases++;
      else correctMisses++;
    }
    const hits=correctHits+falseHits;
    return {threshold,correctHits,falseHits,missedParaphrases,correctMisses,hitRate:hits/queries.length,precision:hits?correctHits/hits:null,recall:correctHits/queries.filter(q=>q.expected).length};
  });
  return {embeddingModel:provider.embeddingModel,embeddingMode:provider.embeddingMode,averageEmbeddingMs:results.reduce((a,r)=>a+r.embeddingMs,0)/results.length,table,results};
}
