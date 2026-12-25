import {makeView} from './view.mjs';
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createRetriever} from './retrieve.mjs';
import {choose} from './deepseek.mjs';
import {agentChoose} from './agent.mjs';
import {lex} from './aliases.mjs';
import {generateDrill} from './drill.mjs';
export const root=fileURLToPath(new URL('.',import.meta.url));
const baseKb=JSON.parse(await readFile(path.join(root,'data/kb.json'),'utf8'));
let procKb={cards:[],errors:[]};
try{procKb=JSON.parse(await readFile(path.join(root,'data/kb-process.json'),'utf8'));}catch{}
export const kb={...baseKb,cards:[...baseKb.cards,...(procKb.cards||[])],errors:[...baseKb.errors,...(procKb.errors||[])]};
const retrieve=createRetriever(kb);
const MIN_ALT=.12;
const GZIP_EXTS=new Set(['.html','.js','.mjs','.css','.svg','.json']);
const gzipCache=new Map();

export async function diagnose(query,options={}){
 const candidates=retrieve.search(query), top=candidates[0],low=top.score<.12;
 try{options.onStep?.({type:'retrieve',count:candidates.length,top:candidates.slice(0,3).map(x=>({id:x.card.id,point:x.card.point,score:x.score}))});}catch{}
 const useAgent=(options.agent??process.env.AI_AGENT??'on')!=='off';
 let choice=useAgent?await agentChoose(query,candidates,kb,retrieve,options):null;
 const budget=Number(options.budget??process.env.AI_AGENT_BUDGET??45000),left=budget-(choice?.trace.latency_ms||0);
 if(!choice)choice=await choose(query,candidates,kb,options);
 else if(choice.protocolError&&!options.signal?.aborted&&left>=8000){const legacy=await choose(query,candidates,kb,{...options,timeout:Math.min(Number(options.timeout)||15000,Math.floor(left/2))});legacy.trace.agent_fallback={reason:choice.protocolError,steps:choice.trace.steps};choice=legacy;}
 const ai=choice.value,pool=[...candidates,...(choice.extra||[]).map(card=>({card,score:null}))];
 const trace={retrieval:{top:candidates.map(x=>({id:x.card.id,point:x.card.point,score:x.score,tier:x.card.tier})),...(choice.extra?.length?{agent_added:choice.extra.map(c=>({id:c.id,point:c.point,tier:c.tier}))}:{})},model:choice.trace,validation:choice.validation,view:{from:'card',species:''}};
 const matched=ai&&ai.card_id!=='none';
 if(!matched&&low)return {trace,view:null,mode:'none',card:null,error:null,explanation:null,alternatives:[],axiom:null,message:'知识库中没有找到对应内容'};
 const card=matched?pool.find(x=>x.card.id===ai.card_id).card:top.card;
 const error=matched?kb.errors.find(e=>e.id===ai.error_id)||null:retrieve.localError(query,card);
 const ruled=makeView(query,card.axiom,card);
 let view=ruled;
 const allowed=new Set([...lex(query).species,...candidates.map(x=>x.card.axiom?.species),card.axiom?.species].filter(Boolean));
 if(matched&&choice.view&&!allowed.has(choice.view.species))trace.view_rejected={species:choice.view.species,reason:'与问题、初始候选和最终卡片都无关，改用规则选择的模型'};
 else if(matched&&choice.view&&ruled.axiom?.species!=='demo_pka'){const asked=lex(query).species;view={query_species:asked.length===1?asked[0].replace(/^unknown:/,''):null,from:'ai',axiom:choice.view,...(ruled.note&&choice.view.species.startsWith('ACID_')?{note:ruled.note}:{})};}
 trace.view={from:view.from,species:view.axiom?.species||''};
 return {trace,view,mode:matched?'ai':'local',card,error,explanation:matched?ai.explanation:null,alternatives:pool.filter(x=>x.card.id!==card.id&&(x.score===null||x.score>=Math.max(MIN_ALT,(candidates[0]?.score||0)*.4))).slice(0,2).map(x=>({id:x.card.id,point:x.card.point})),axiom:card.axiom,message:matched?'':ai?.card_id==='none'?'AI 未找到确切匹配，以下为知识库检索结果':'AI 暂不可用，以下为知识库检索结果'};
}
export function createQuota({daily=Number(process.env.AI_DAILY_LIMIT||0),perIpHour=Number(process.env.AI_IP_HOURLY||0),now=()=>Date.now()}={}){
 let day='',used=0;const hits=new Map();
 return {take(ip){const t=now(),d=new Date(t+8*3600e3).toISOString().slice(0,10);if(d!==day){day=d;used=0;}
  const list=perIpHour>0?(hits.get(ip)||[]).filter(x=>t-x<3600e3):null;
  if(list&&list.length>=perIpHour){hits.set(ip,list);return '你这一小时的 AI 诊断次数已用完，以下为知识库检索结果';}
  if(daily>0&&used>=daily)return '在线演示今天的 AI 诊断次数已用完，以下为知识库检索结果';
  if(list){list.push(t);hits.set(ip,list);if(hits.size>5000)for(const [k,v] of hits)if(!v.some(x=>t-x<3600e3))hits.delete(k);}
  if(daily>0)used++;
  return '';}};
}
export function createServer(options={}){const quota=options.quota||createQuota();return http.createServer(async(req,res)=>{
 const send=(status,data)=>{if(res.headersSent){if(!res.writableEnded)res.end();return;}res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 try{const url=new URL(req.url,'http://localhost');
 if(req.method==='POST'&&url.pathname==='/api/diagnose'){const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>20000){req.resume();return send(413,{message:'输入过长'});}chunks.push(chunk);}let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{message:'无效 JSON'});}if(typeof input.query!=='string'||!input.query.trim()||input.query.length>4000)return send(400,{message:'请输入 1–4000 字的问题'});const key=options.key??process.env.DEEPSEEK_API_KEY;const ip=(process.env.TRUST_PROXY==='1'&&String(req.headers['x-forwarded-for']||'').split(',').at(-1).trim())||req.socket.remoteAddress||'';
  const limited=key?quota.take(ip):'';
  const cancel=new AbortController();res.on('close',()=>{if(!res.writableFinished)cancel.abort();});
  const run={...options,signal:cancel.signal,...(limited?{key:''}:{})};
  if(String(req.headers.accept||'').includes('text/event-stream')){
   res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-store, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
   const write=chunk=>{if(res.destroyed||res.writableEnded)return;try{res.write(chunk);}catch{}};
   const emit=o=>write('data: '+JSON.stringify(o)+'\n\n');
   const ping=setInterval(()=>write(': ping\n\n'),Number(options.heartbeat||10000));
   try{const r=await diagnose(input.query,{...run,onStep:s=>emit({type:'step',step:s})});if(limited&&r.mode==='local')r.message=limited;emit({type:'result',result:r});}
   catch{emit({type:'error',message:'诊断失败，请重试'});}
   finally{clearInterval(ping);}
   return void(res.writableEnded||res.end());
  }
  const r=await diagnose(input.query,run);if(limited&&r.mode==='local')r.message=limited;
  if(cancel.signal.aborted)return res.end();
  return send(200,r);}
 // P1-07 Fix: Share quota protection & validate errorId belongs to card!
 if(req.method==='POST'&&url.pathname==='/api/drill'){
  const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>12000){req.resume();return send(413,{message:'请求过大'});}chunks.push(chunk);}
  let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return send(400,{message:'无效 JSON'});}
  const card=kb.cards.find(c=>c.id===input.cardId);if(!card)return send(404,{message:'未找到对应审定卡片'});
  let error=null;
  if(input.errorId){
   const cand=kb.errors.find(e=>e.id===input.errorId)||null;
   const onCard=cand&&((Array.isArray(cand.cards)&&cand.cards.includes(card.id))||(Array.isArray(card.errors)&&card.errors.some(e=>(typeof e==='string'?e:e?.id)===cand.id))||cand.card_id===card.id);
   if(onCard)error=cand;
  }
  const rawKey=options.key??process.env.DEEPSEEK_API_KEY;
  const ip=(process.env.TRUST_PROXY==='1'&&String(req.headers['x-forwarded-for']||'').split(',').at(-1).trim())||req.socket.remoteAddress||'';
  const limited=rawKey?quota.take(ip):'';
  const cancel=new AbortController();res.on('close',()=>{if(!res.writableFinished)cancel.abort();});
  const drillBase=options.drillBase||(options.endpoint?options.endpoint.replace(/\/chat\/completions\/?$/,''):undefined);
  const drill=await generateDrill({card,error,query:String(input.query||'').slice(0,400),variantIndex:Number(input.variantIndex||0),key:limited?'':rawKey,base:drillBase,signal:cancel.signal});
  return send(200,drill);
 }
 if(req.method==='GET'&&url.pathname==='/api/status')return send(200,{ai:Boolean(options.key??process.env.DEEPSEEK_API_KEY)});
 if(req.method==='GET'&&url.pathname.startsWith('/api/card/')){
  const id=decodeURIComponent(url.pathname.slice(10));
  const card=kb.cards.find(c=>c.id===id);
  if(!card)return send(404,{});
  const q=url.searchParams.get('query')||'';
  const fromTree=url.searchParams.get('from')==='tree';
  const view=makeView(q,card.axiom,card);
  const error=fromTree?retrieve.localError(q,card):null;
  const trace=fromTree?{
   retrieval:{top:[{id:card.id,point:card.point,score:1,tier:card.tier}]},
   model:{name:'local-kb',mode:'local',status:'unavailable',attempts:0,rounds:0,latency_ms:0,steps:[]},
   validation:{passed:false,reason:null},
   view:{from:view.from,species:view.axiom?.species||''},
  }:undefined;
  return send(200,{...(trace?{trace}:{}),view,mode:'local',card,error,explanation:null,alternatives:[],axiom:card.axiom,message:fromTree?'已继承知识导航树审定卡片（如需在线大模型分析，请点击「开始诊断」）':'已切换知识卡片'});
 }
 if(req.method!=='GET')return send(405,{});
 const relative=decodeURIComponent(url.pathname==='/'?'index.html':url.pathname.slice(1)),base=path.join(root,'public'),file=path.resolve(base,relative);
 if(!file.startsWith(base+path.sep))return send(403,{});
 const ext=path.extname(file).toLowerCase();
 const contentType=({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.json':'application/json; charset=utf-8'})[ext]||'application/octet-stream';
 const acceptEnc=String(req.headers['accept-encoding']||'');
 // P0-01 Fix: On-the-fly cached Gzip compression for static assets (shrinks tree3d HTML by ~65% over public network!)
 if(GZIP_EXTS.has(ext)&&acceptEnc.includes('gzip')){
  const st=await stat(file);
  if(st.size>1024){
   const cacheKey=file+'|'+st.mtimeMs+'|'+st.size;
   let gz=gzipCache.get(cacheKey);
   if(!gz){
    const raw=await readFile(file);
    gz=gzipSync(raw,{level:6});
    if(gzipCache.size>64)gzipCache.clear();
    gzipCache.set(cacheKey,gz);
   }
   res.writeHead(200,{'Content-Type':contentType,'Content-Encoding':'gzip','Vary':'Accept-Encoding','Cache-Control':'public, max-age=300'});
   return res.end(gz);
  }
 }
 const buffer=await readFile(file);
 res.writeHead(200,{'Content-Type':contentType,'Cache-Control':'public, max-age=300'});
 res.end(buffer);
 }catch{send(404,{message:'请求失败'});}
 });}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))createServer().listen(Number(process.env.PORT||8787),process.env.HOST||'127.0.0.1',()=>console.log('AXIOM 诊断台：http://localhost:'+ (process.env.PORT||8787)));
