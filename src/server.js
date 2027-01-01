import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { SemanticCache } from './cache.js';
import { makeProvider } from './provider.js';
import { loadEnvFile } from 'node:process';
try {loadEnvFile();} catch(e){if(e.code!=='ENOENT')throw e;}
const provider=makeProvider();
await mkdir('data',{recursive:true});
const cache=new SemanticCache({database:'data/cache.sqlite',provider});
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript']};
const json=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
async function body(req){
  if(!req.headers['content-type']?.startsWith('application/json'))throw new Error('Expected application/json.');
  let data=''; for await(const chunk of req){data+=chunk;if(data.length>40000)throw new Error('Request too large.');}
  return JSON.parse(data);
}
const server=createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'");
  try{
    if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host??''))return json(res,403,{error:'Invalid host.'});
    const url=new URL(req.url,'http://localhost');
    const ns=url.searchParams.get('namespace')??'default';
    if(!/^[-\w]{1,60}$/.test(ns))return json(res,400,{error:'Invalid namespace.'});
    // Browser cross-origin requests cannot modify the local cache.
    if(req.headers.origin && req.headers.origin!==('http://'+req.headers.host))return json(res,403,{error:'Cross-origin request denied.'});
    if(req.method==='GET'&&url.pathname==='/api/config')return json(res,200,{mode:provider.mode,embeddingMode:provider.embeddingMode,generationMode:provider.generationMode,embeddingModel:provider.embeddingModel,chatModel:provider.chatModel});
    if(req.method==='GET'&&url.pathname==='/api/stats')return json(res,200,cache.stats(ns));
    if(req.method==='POST'&&url.pathname==='/api/query')return json(res,200,await cache.query(await body(req)));
    if(req.method==='DELETE'&&url.pathname==='/api/cache'){cache.clear(ns);return json(res,200,{ok:true});}
    if(req.method==='GET'&&staticFiles[url.pathname]){
      const [file,type]=staticFiles[url.pathname];
      res.writeHead(200,{'Content-Type':type});return res.end(await readFile(new URL('../public/'+file,import.meta.url)));
    }
    json(res,404,{error:'Not found.'});
  }catch(e){json(res,400,{error:e.message});}
});
const port=Number(process.env.PORT||3000);
server.listen(port,'127.0.0.1',()=>console.log('CacheMind running at http://127.0.0.1:'+port+' ('+provider.mode+' mode)'));
