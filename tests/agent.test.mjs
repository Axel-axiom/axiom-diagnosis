// 智能体（Function Calling）诊断流程：用本地假服务器模拟 DeepSeek 的工具调用。
import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';
import {diagnose} from '../server.mjs';
import {checkOpen,tools,relatedSpecies,SPECIES} from '../agent.mjs';

const NH3='NH₃ 有三个 N—H 键，为什么不是平面三角形？';
const EXPLAIN='NH₃ 中心 N 有一对孤电子对，价层电子对呈四面体分布，略去孤电子对后分子为三角锥形。';
const call=(id,name,args)=>({id,type:'function',function:{name,arguments:JSON.stringify(args)}});
const reply=(calls,extra={})=>({choices:[{finish_reason:calls?'tool_calls':'stop',message:{role:'assistant',content:extra.content??'',reasoning_content:'PRIVATE_REASONING_MARKER',...(calls?{tool_calls:calls}:{})}}],usage:{total_tokens:100,completion_tokens_details:{reasoning_tokens:40}}});

// script(body, n) 返回第 n 次请求的响应体；返回 {status} 表示 HTTP 错误
async function mock(t,script){
 const bodies=[];const server=http.createServer(async(req,res)=>{let b='';for await(const c of req)b+=c;const body=JSON.parse(b);bodies.push(body);const out=await script(body,bodies.length);if(out?.status){res.writeHead(out.status);res.end('{}');return;}res.end(JSON.stringify(out));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close();});
 return {bodies,options:{key:'test-key',endpoint:'http://127.0.0.1:'+server.address().port}};
}

test('一轮内打开模型并提交诊断：AI 选择的图层生效',async t=>{
 const {bodies,options}=await mock(t,()=>reply([call('a','open_3d_model',{species:'NH3',layers:['lone_pairs','angle','hybrid'],reason:'孤电子对决定三角锥形'}),call('b','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const r=await diagnose(NH3,options);
 assert.equal(bodies.length,1,'常见情况只请求一次');
 assert.ok(Array.isArray(bodies[0].tools)&&bodies[0].tools.map(x=>x.function.name).join()==='search_knowledge,open_3d_model,submit_diagnosis');
 const open=bodies[0].tools[1].function;assert.ok(open.parameters.properties.species.enum.includes('NH3'));assert.ok(!open.parameters.properties.species.enum.includes('SF6'),'只列本题相关的物质');assert.match(open.description,/NH3（NH₃）：lone_pairs=中心孤电子对/);
 assert.deepEqual(bodies[0].thinking,{type:'enabled'});
 assert.equal(r.mode,'ai');assert.equal(r.card.id,'K04-11');assert.equal(r.error.id,'E-K04-13');assert.equal(r.explanation,EXPLAIN);
 assert.equal(r.view.from,'ai');assert.deepEqual(r.view.axiom,{species:'NH3',layers:['lone_pairs','angle','hybrid']});assert.equal(r.view.query_species,'NH3');
 assert.equal(r.trace.model.mode,'agent');assert.deepEqual(r.trace.model.steps.map(s=>s.type+':'+(s.ok??'')),['thinking:','open:true','submit:true']);
 assert.equal(r.trace.view.from,'ai');
});

test('打开无关物质被拒绝，退回规则选模型，诊断照常',async t=>{
 const {bodies,options}=await mock(t,()=>reply([call('a','open_3d_model',{species:'SF6',layers:['angle'],reason:'看看八面体'}),call('b','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const r=await diagnose(NH3,options);
 assert.equal(bodies.length,1);assert.equal(r.mode,'ai');
 assert.equal(r.view.from,'card','退回原规则');assert.equal(r.view.axiom.species,'NH3');
 const open=r.trace.model.steps.find(s=>s.type==='open');assert.equal(open.ok,false);assert.match(open.reason,/只能打开/);
});

test('候选不合适时智能体重新检索，并回传 reasoning_content',async t=>{
 const {bodies,options}=await mock(t,(body,n)=>n===1
  ?reply([call('s','search_knowledge',{query:'晶胞 均摊 面心立方 原子数'})])
  :reply([call('o','open_3d_model',{species:'FCC',layers:['shared'],reason:'看均摊'}),call('d','submit_diagnosis',{card_id:'K09-13',error_id:'E-CRYS-11',confidence:'medium',explanation:'面心立方晶胞顶点按 1/8、面心按 1/2 均摊，共 4 个原子，不能直接数 14 个。'})]));
 const r=await diagnose(NH3,options);
 assert.equal(bodies.length,2);
 const second=bodies[1].messages;const assistant=second.find(m=>m.role==='assistant');
 assert.equal(assistant.reasoning_content,'PRIVATE_REASONING_MARKER','思考模式下必须回传 reasoning_content');
 const toolMsg=second.find(m=>m.role==='tool');assert.equal(toolMsg.tool_call_id,'s');assert.match(toolMsg.content,/K09-13/);
 assert.equal(r.card.id,'K09-13');assert.equal(r.view.from,'ai');assert.equal(r.view.axiom.species,'FCC');
 assert.ok(r.trace.retrieval.agent_added.some(c=>c.id==='K09-13'));
 assert.ok(!JSON.stringify(r.trace).includes('PRIVATE_REASONING_MARKER'),'trace 不记录思维链原文');
});

test('提交不合规时把原因交还模型修正一次',async t=>{
 const {bodies,options}=await mock(t,(body,n)=>n===1
  ?reply([call('d','submit_diagnosis',{card_id:'K99-99',error_id:'none',confidence:'high',explanation:'编造的卡片'})])
  :reply([call('d2','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const r=await diagnose(NH3,options);
 assert.equal(bodies.length,2);
 assert.match(bodies[1].messages.find(m=>m.role==='tool').content,/CARD_NOT_IN_CANDIDATES/);
 assert.equal(r.mode,'ai');assert.equal(r.card.id,'K04-11');
 assert.deepEqual(r.trace.model.steps.filter(s=>s.type==='submit').map(s=>s.ok),[false,true]);
 assert.equal(r.view.from,'card','没有调用 open_3d_model 时按规则选模型');
});

test('连续两次提交不合规：放弃 AI，给出知识库结果',async t=>{
 const {bodies,options}=await mock(t,()=>reply([call('d','submit_diagnosis',{card_id:'K99-99',error_id:'none',confidence:'high',explanation:'x'})]));
 const r=await diagnose(NH3,options);
 assert.equal(bodies.length,2);assert.equal(r.mode,'local');assert.equal(r.card.id,'K04-11');assert.match(r.message,/AI 暂不可用/);
});

test('接口不支持工具调用（第一轮 HTTP 错误）时自动退回单轮选择',async t=>{
 const {bodies,options}=await mock(t,body=>body.tools?{status:400}:{choices:[{finish_reason:'stop',message:{content:JSON.stringify({card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})}}]});
 const r=await diagnose(NH3,options);
 assert.equal(bodies.length,2);assert.ok(!bodies[1].tools);assert.deepEqual(bodies[1].response_format,{type:'json_object'});
 assert.equal(r.mode,'ai');assert.equal(r.trace.model.agent_fallback.reason,'HTTP_ERROR');assert.notEqual(r.view.from,'ai');
});

test('模型不调用工具、直接给 JSON 时也能解析',async t=>{
 const {options}=await mock(t,()=>reply(null,{content:JSON.stringify({card_id:'K04-11',error_id:'E-K04-13',confidence:'medium',explanation:EXPLAIN})}));
 const r=await diagnose(NH3,options);
 assert.equal(r.mode,'ai');assert.equal(r.card.id,'K04-11');assert.equal(r.trace.model.steps.at(-1).via,'content');
});

test('AI_AGENT=off 时使用原来的单轮选择',async t=>{
 const {bodies,options}=await mock(t,()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify({card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})}}]}));
 const r=await diagnose(NH3,{...options,agent:'off'});
 assert.equal(bodies.length,1);assert.ok(!bodies[0].tools);assert.equal(r.mode,'ai');assert.ok(!r.trace.model.mode);
});

test('打开模型的校验规则：只开相关物质，图层按三维目录过滤',()=>{
 const pool=new Map([['K04-11',{model:'NH3'}],['K09-13',{model:'FCC'}]]);
 assert.equal(checkOpen({species:'NH3',layers:['lone_pairs']},'随便问问',pool).ok,true,'候选卡片对应的物质可以打开');
 assert.equal(checkOpen({species:'H2O',layers:[]},'H₂O 为什么是 V 形',pool).ok,true,'问题里提到的物质可以打开');
 assert.equal(checkOpen({species:'SF6',layers:[]},'H₂O 为什么是 V 形',pool).ok,false);
 assert.equal(checkOpen({species:'不存在',layers:[]},'',pool).ok,false);
 const ch4=checkOpen({species:'CH4',layers:['lone_pairs','angle','hybrid','angle']},'甲烷为什么是正四面体',pool);
 assert.deepEqual(ch4.view,{species:'CH4',layers:['angle','hybrid']},'CH4 没有孤电子对图层，被过滤');assert.deepEqual(ch4.unsupported,['lone_pairs']);assert.deepEqual(ch4.truncated,[]);
 const many=checkOpen({species:'NH3',layers:['lone_pairs','angle','labels','polarity','hybrid']},'',pool);assert.deepEqual(many.truncated,['hybrid'],'超过 4 个的图层单独标为截断，不算不支持');assert.deepEqual(many.unsupported,[]);
 assert.deepEqual(relatedSpecies('甲烷为什么是正四面体',new Map([['X',{model:'demo_pka'}],['Y',{model:null}]])),['CH4','demo_pka']);
 assert.equal(tools([]).map(t=>t.function.name).join(),'search_knowledge,submit_diagnosis','没有相关物质时不提供打开模型工具');
 for(const id of ['NH3','CH4','FCC','NaCl','H2O'])assert.ok(SPECIES[id],id);
});


test('总时间上限：超时后不再发起新一轮，给出知识库结果',async t=>{
 const {bodies,options}=await mock(t,()=>new Promise(()=>{}));
 const started=Date.now();const r=await diagnose(NH3,{...options,timeout:60000,budget:4000});
 assert.ok(Date.now()-started<8000,'不会一直等下去');assert.equal(bodies.length,1);assert.equal(r.mode,'local');assert.equal(r.trace.model.status,'unavailable');
});

test('SSE：按步骤实时推送，最后推送完整结果',async t=>{
 const {createServer}=await import('../server.mjs');
 const {options}=await mock(t,()=>reply([call('a','open_3d_model',{species:'NH3',layers:['lone_pairs'],reason:'孤电子对'}),call('b','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const s=createServer(options);await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close());
 const res=await fetch('http://127.0.0.1:'+s.address().port+'/api/diagnose',{method:'POST',headers:{'Content-Type':'application/json',Accept:'text/event-stream'},body:JSON.stringify({query:NH3})});
 assert.match(res.headers.get('content-type'),/text\/event-stream/);
 const events=(await res.text()).split('\n\n').filter(Boolean).map(x=>JSON.parse(x.replace(/^data: /,'')));
 assert.deepEqual(events.map(e=>e.type==='step'?e.step.type:e.type),['retrieve','thinking','open','submit','result']);
 assert.equal(events[2].step.label,'NH₃');assert.deepEqual(events[2].step.layer_labels,['中心孤电子对']);
 assert.equal(events.at(-1).result.view.from,'ai');
 const plain=await fetch('http://127.0.0.1:'+s.address().port+'/api/diagnose',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:NH3})});
 assert.equal((await plain.json()).mode,'ai','不带 SSE 请求头时仍返回 JSON');
});

test('客户端中途断开：取消进行中的 AI 调用，不再发起下一轮或退回旧流程',async t=>{
 const {createServer}=await import('../server.mjs');
 const {bodies,options}=await mock(t,async()=>{await new Promise(r=>setTimeout(r,1500));return reply([call('s','search_knowledge',{query:'氨分子 孤电子对'})]);});
 const s=createServer(options);await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>{s.closeAllConnections();s.close();});
 const client=new AbortController();
 const pending=fetch('http://127.0.0.1:'+s.address().port+'/api/diagnose',{method:'POST',signal:client.signal,headers:{'Content-Type':'application/json',Accept:'text/event-stream'},body:JSON.stringify({query:NH3})}).then(r=>r.text()).catch(()=>{});
 await new Promise(r=>setTimeout(r,300));client.abort();await pending;
 await new Promise(r=>setTimeout(r,3000));
 assert.equal(bodies.length,1,'断开后不再请求 AI');
});

test('同一轮里先提交合规、再提交不合规：保留第一次，校验结果不被覆盖',async t=>{
 const {options}=await mock(t,()=>reply([call('a','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN}),call('b','submit_diagnosis',{card_id:'K99-99',error_id:'none',confidence:'high',explanation:'x'})]));
 const r=await diagnose(NH3,options);
 assert.equal(r.mode,'ai');assert.equal(r.card.id,'K04-11');assert.equal(r.trace.validation.passed,true);
});

test('工具调用缺 id 时补上 id，下一轮 tool 消息能对上',async t=>{
 const {bodies,options}=await mock(t,(body,n)=>n===1
  ?{choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:'',reasoning_content:'r',tool_calls:[{type:'function',function:{name:'search_knowledge',arguments:JSON.stringify({query:'氨分子 孤电子对'})}}]}}]}
  :reply([call('d','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const r=await diagnose(NH3,options);
 const msgs=bodies[1].messages,assistant=msgs.find(m=>m.role==='assistant'),tool=msgs.find(m=>m.role==='tool');
 assert.equal(assistant.tool_calls[0].id,'call_1_0');assert.equal(tool.tool_call_id,'call_1_0');assert.equal(r.mode,'ai');
});

test('退回规则：只有协议类错误（400 等）退回单轮选择；欠费、限流、服务故障直接用知识库结果',async t=>{
 const legacy={choices:[{finish_reason:'stop',message:{content:JSON.stringify({card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})}}]};
 for(const [status,fallback] of [[400,true],[422,true],[401,false],[402,false],[429,false],[503,false]]){
  const {bodies,options}=await mock(t,(body,n)=>n===1?reply([call('s','search_knowledge',{query:'氨分子 孤电子对'})]):body.tools?{status}:legacy);
  const r=await diagnose(NH3,options);
  if(fallback){assert.equal(bodies.length,3,status+' 应退回');assert.equal(r.mode,'ai');assert.equal(r.trace.model.agent_fallback.reason,'HTTP_ERROR');}
  else{assert.equal(bodies.length,2,status+' 不应退回');assert.equal(r.mode,'local');assert.equal(r.trace.model.failures.at(-1).http_status,status);}
 }
});

test('退回单轮选择时只用剩余时间，剩余不足 8 秒时不再退回',async t=>{
 const {bodies,options}=await mock(t,async(body)=>{if(body.tools){await new Promise(r=>setTimeout(r,1200));return {status:400};}return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})}}]};});
 const r=await diagnose(NH3,{...options,budget:9000});
 assert.equal(bodies.length,1,'智能体用掉 1.2 秒后剩余不足 8 秒，不再退回');assert.equal(r.mode,'local');
});

test('工具参数不是对象（null、数组、截断的 JSON）时不崩溃，交还模型修正',async t=>{
 const bad=[{id:'a',type:'function',function:{name:'search_knowledge',arguments:'null'}},{id:'b',type:'function',function:{name:'open_3d_model',arguments:'[]'}},{id:'c',type:'function',function:{name:'submit_diagnosis',arguments:'{"card_id":"K04'}}];
 const {bodies,options}=await mock(t,(body,n)=>n===1?{choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:'',reasoning_content:'r',tool_calls:bad}}]}:reply([call('d','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const r=await diagnose(NH3,options);
 assert.equal(r.mode,'ai');assert.equal(bodies.length,2);
 assert.equal(bodies[1].messages.filter(m=>m.role==='tool').length,3);assert.ok(bodies[1].messages.filter(m=>m.role==='tool').every(m=>/不是合法的 JSON 对象/.test(m.content)));
 assert.equal(r.trace.model.steps.filter(s=>s.reason==='INVALID_ARGUMENTS').length,3);
});

test('重新检索：检索词过短被拒；低分卡片不并入候选',async t=>{
 const {bodies,options}=await mock(t,(body,n)=>n===1?reply([call('a','search_knowledge',{query:' '}),call('b','search_knowledge',{query:'zzqq xxyy 无关词'})]):reply([call('d','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const r=await diagnose(NH3,options);
 const tools=bodies[1].messages.filter(m=>m.role==='tool').map(m=>JSON.parse(m.content));
 assert.equal(tools[0].ok,false);assert.match(tools[0].reason,/太短/);
 assert.equal(tools[1].ok,true);assert.deepEqual(tools[1].candidates,[]);
 assert.ok(!r.trace.retrieval.agent_added,'没有新卡片并入');
});

test('借重新检索打开无关模型：最终改用规则选择的模型',async t=>{
 const {options}=await mock(t,(body,n)=>n===1
  ?reply([call('s','search_knowledge',{query:'金刚石 共价晶体 碳原子 杂化'})])
  :reply([call('o','open_3d_model',{species:'diamond',layers:['hybrid'],reason:'看金刚石'}),call('d','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const r=await diagnose(NH3,options);
 assert.equal(r.trace.model.steps.find(s=>s.type==='open').ok,true,'工具调用本身合规（检索后 diamond 成为候选物质）');
 assert.equal(r.view.from,'card','但与问题、初始候选和最终卡片都无关，最终不采用');assert.equal(r.view.axiom.species,'NH3');
 assert.equal(r.trace.view_rejected.species,'diamond');
});

test('同一轮两次提交都不合规：只算一轮失败，下一轮还能修正',async t=>{
 const badSubmit=id=>call(id,'submit_diagnosis',{card_id:'K99-99',error_id:'none',confidence:'high',explanation:'x'});
 const {bodies,options}=await mock(t,(body,n)=>n===1?reply([badSubmit('a'),badSubmit('b')]):reply([call('d','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const r=await diagnose(NH3,options);
 assert.equal(bodies.length,2);assert.equal(r.mode,'ai');
});

test('讲解里出现网址时不通过',async t=>{
 const {bodies,options}=await mock(t,(body,n)=>n===1?reply([call('d','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:'更多内容见 www.example.com'})]):reply([call('d2','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]));
 const r=await diagnose(NH3,options);
 assert.match(bodies[1].messages.find(m=>m.role==='tool').content,/EXPLANATION_HAS_LINK/);assert.equal(r.explanation,EXPLAIN);
});

test('工具定义：没有可选图层时不写空枚举；card_id 只能取当前候选',()=>{
 const t1=tools(['demo_pka'],['K1','K2']);const open=t1.find(x=>x.function.name==='open_3d_model').function.parameters.properties.layers;
 assert.ok(!open.items.enum,'不出现 enum: []');assert.equal(open.maxItems,0);
 const submit=t1.find(x=>x.function.name==='submit_diagnosis').function.parameters.properties.card_id;assert.deepEqual(submit.enum,['K1','K2','none']);
 const t2=tools(['NH3']);assert.ok(t2.find(x=>x.function.name==='open_3d_model').function.parameters.properties.layers.items.enum.includes('lone_pairs'));
});

test('模型回答前后带换行的代码围栏 JSON 也能解析',async t=>{
 const {options}=await mock(t,()=>reply(null,{content:'\n```json\n'+JSON.stringify({card_id:'K04-11',error_id:'E-K04-13',confidence:'medium',explanation:EXPLAIN})+'\n```\n'}));
 const r=await diagnose(NH3,options);assert.equal(r.mode,'ai');
});


test('三维目录与 AXIOM 原件一致：导出目录时记录的哈希与当前 AXIOM_Lab.html 相同',async()=>{
 const {readFile}=await import('node:fs/promises');const {createHash}=await import('node:crypto');
 const html=await readFile(new URL('../public/axiom/AXIOM_Lab.html',import.meta.url));
 const catalog=JSON.parse(await readFile(new URL('../data/axiom-catalog.json',import.meta.url),'utf8'));
 assert.equal(createHash('sha256').update(html).digest('hex'),catalog.axiom_lab_sha256,'AXIOM_Lab.html 已更新，需要重新导出 data/axiom-catalog.json');
 assert.equal(catalog.species.length,135);
});


test('SSE 心跳：模型思考期间定时发送注释行',async t=>{
 const {createServer}=await import('../server.mjs');
 const {options}=await mock(t,async()=>{await new Promise(r=>setTimeout(r,400));return reply([call('b','submit_diagnosis',{card_id:'K04-11',error_id:'E-K04-13',confidence:'high',explanation:EXPLAIN})]);});
 const s=createServer({...options,heartbeat:100});await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close());
 const res=await fetch('http://127.0.0.1:'+s.address().port+'/api/diagnose',{method:'POST',headers:{'Content-Type':'application/json',Accept:'text/event-stream'},body:JSON.stringify({query:NH3})});
 assert.match(res.headers.get('cache-control'),/no-transform/);
 const text=await res.text();assert.match(text,/^: ping$/m);assert.match(text,/"type":"result"/);
});
