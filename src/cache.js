import { DatabaseSync } from 'node:sqlite';
import { cosine, unsafeForSemanticReuse } from './embedding.js';

export class SemanticCache {
  constructor({database=':memory:', provider, now=Date.now}){
    this.db=new DatabaseSync(database);
    this.provider=provider; this.now=now;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cache (
        id INTEGER PRIMARY KEY, scope TEXT NOT NULL, prompt TEXT NOT NULL, answer TEXT NOT NULL,
        vector TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL,
        UNIQUE(scope,prompt)
      );
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY, scope TEXT NOT NULL, prompt TEXT NOT NULL, kind TEXT NOT NULL,
        score REAL, matched TEXT, latency INTEGER NOT NULL, created INTEGER NOT NULL
      );
    `);
    const columns=new Set(this.db.prepare("PRAGMA table_info(events)").all().map(c=>c.name));
    for(const [name,type] of [["embedding_ms","REAL"],["generation_ms","REAL"],["prompt_tokens","INTEGER"],["completion_tokens","INTEGER"]]) {
      if(!columns.has(name))this.db.exec("ALTER TABLE events ADD COLUMN "+name+" "+type);
    }
  }
  scope(namespace) { return JSON.stringify([this.provider.id,namespace]); }
  async query({prompt, threshold=.94, namespace='default', ttl=3600, strategy='semantic'}) {
    if(typeof prompt!=='string'||!prompt.trim()||prompt.length>4000) throw new Error('Prompt must contain 1–4000 characters.');
    if(typeof threshold!=='number'||!Number.isFinite(threshold)||threshold<.8||threshold>1) throw new Error('Threshold must be between 0.80 and 1.00.');
    if(typeof namespace!=='string'||!/^[-\w]{1,60}$/.test(namespace)) throw new Error('Namespace must be 1–60 letters, numbers, dashes or underscores.');
    if(!Number.isInteger(ttl)||ttl<60||ttl>86400) throw new Error('TTL must be 60–86400 seconds.');
    if(!['semantic','exact','off'].includes(strategy)) throw new Error('Invalid cache strategy.');
    prompt=prompt.trim();
    const started=performance.now(), scope=this.scope(namespace), now=this.now();
    this.db.prepare('DELETE FROM cache WHERE expires <= ?').run(now);
    const candidates=this.db.prepare('SELECT * FROM cache WHERE scope = ? ORDER BY created DESC LIMIT 500').all(scope);
    let best=null, score=null, vector=null, kind='miss', answer, usage=null;
    let embeddingMs=0,generationMs=0;
    const embed=async()=>{const t=performance.now();const v=await this.provider.embed(prompt);embeddingMs+=performance.now()-t;return v;};
    if(strategy!=='off'){
      best=this.db.prepare('SELECT * FROM cache WHERE scope=? AND prompt=?').get(scope,prompt);
      if(best) {score=1; kind='exact';}
      else if(strategy==='semantic'&&!unsafeForSemanticReuse(prompt)){
        vector=await embed();
        for(const candidate of candidates){
          if(unsafeForSemanticReuse(candidate.prompt))continue;
          const value=cosine(vector,JSON.parse(candidate.vector));
          if(score===null||value>score){score=value;best=candidate;}
        }
        if(best&&score>=threshold)kind='semantic';
      }
    }
    const hit=kind!=='miss';
    if(hit)answer=best.answer;
    else {
      const t=performance.now();
      ({answer,usage}=await this.provider.complete(prompt));
      generationMs=performance.now()-t;
      if(strategy!=='off'){
        vector??=await embed();
        const created=this.now();
        this.db.prepare('INSERT INTO cache(scope,prompt,answer,vector,created,expires) VALUES(?,?,?,?,?,?) ON CONFLICT(scope,prompt) DO UPDATE SET answer=excluded.answer,vector=excluded.vector,created=excluded.created,expires=excluded.expires').run(scope,prompt,answer,JSON.stringify(vector),created,created+ttl*1000);
      }
    }
    const latency=Number((performance.now()-started).toFixed(3));
    const tokenCount=n=>Number.isSafeInteger(n)&&n>=0?n:null;
    const promptTokens=tokenCount(usage?.prompt_tokens),completionTokens=tokenCount(usage?.completion_tokens);
    this.db.prepare('INSERT INTO events(scope,prompt,kind,score,matched,latency,created,embedding_ms,generation_ms,prompt_tokens,completion_tokens) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(scope,prompt,kind,score,best?.prompt??null,latency,this.now(),embeddingMs,generationMs,promptTokens,completionTokens);
    return {answer,kind,hit,score,matched:best?.prompt??null,latency,embeddingMs,generationMs,usage,mode:this.provider.mode};
  }
  stats(namespace='default'){
    const scope=this.scope(namespace);
    const counts=this.db.prepare('SELECT kind, count(*) AS count FROM events WHERE scope=? GROUP BY kind').all(scope);
    const map=Object.fromEntries(counts.map(x=>[x.kind,x.count]));
    const exact=map.exact??0,semantic=map.semantic??0,misses=map.miss??0,total=exact+semantic+misses;
    const entries=this.db.prepare('SELECT id,prompt,created,expires FROM cache WHERE scope=? AND expires>? ORDER BY created DESC LIMIT 100').all(scope,this.now());
    const events=this.db.prepare('SELECT kind,prompt,score,matched,latency,created,embedding_ms,generation_ms,prompt_tokens,completion_tokens FROM events WHERE scope=? ORDER BY id DESC LIMIT 50').all(scope);
    const entryCount=this.db.prepare('SELECT count(*) AS count FROM cache WHERE scope=? AND expires>?').get(scope,this.now()).count;
    const timing=this.db.prepare("SELECT avg(CASE WHEN kind='miss' THEN latency END) as missMs,avg(CASE WHEN kind!='miss' THEN latency END) as hitMs,sum(prompt_tokens) as promptTokens,sum(completion_tokens) as completionTokens,count(prompt_tokens) as usageReports FROM events WHERE scope=?").get(scope);
    return {total,exact,semantic,misses,entryCount,timing,hitRate:total?(exact+semantic)/total:0,entries,events};
  }
  clear(namespace='default'){
    const scope=this.scope(namespace);
    this.db.prepare('DELETE FROM cache WHERE scope=?').run(scope);
    this.db.prepare('DELETE FROM events WHERE scope=?').run(scope);
  }
  close(){this.db.close();}
}
