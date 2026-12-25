import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {createQuota,createServer} from '../server.mjs';
test('每日与每 IP 每小时的 AI 调用上限',()=>{let t=Date.UTC(2026,10,16,1);const q=createQuota({daily:3,perIpHour:2,now:()=>t});
 assert.equal(q.take('a'),'');assert.equal(q.take('a'),'');assert.match(q.take('a'),/这一小时/);assert.equal(q.take('b'),'');assert.match(q.take('c'),/今天/);
 t+=3601e3;assert.match(q.take('a'),/今天/);t=Date.UTC(2026,10,17,1);assert.equal(q.take('a'),'');});
test('不设上限时不限制',()=>{const q=createQuota({daily:0,perIpHour:0});for(let i=0;i<50;i++)assert.equal(q.take('x'),'');});
test('超过上限时不调用模型，仍返回知识库结果',async t=>{let calls=0;const ai=http.createServer((q,r)=>{calls++;r.end('{}');});await new Promise(r=>ai.listen(0,'127.0.0.1',r));
 const s=createServer({key:'test-key',endpoint:'http://127.0.0.1:'+ai.address().port,quota:createQuota({daily:0,perIpHour:0,now:Date.now})&&{take:()=>'在线演示今天的 AI 诊断次数已用完，以下为知识库检索结果'}});await new Promise(r=>s.listen(0,'127.0.0.1',r));
 t.after(()=>{s.close();ai.close();});const res=await fetch('http://127.0.0.1:'+s.address().port+'/api/diagnose',{method:'POST',body:JSON.stringify({query:'NH₃ 为什么不是平面三角形？'})}).then(r=>r.json());
 assert.equal(calls,0);assert.equal(res.mode,'local');assert.match(res.message,/今天/);assert.equal(res.card.id,'K04-11');});
test('配额：每日用完后不再占用每小时名额；按北京时间零点重置',()=>{
 let t=Date.UTC(2026,11,10,15,30);   // 北京时间 12 月 10 日 23:30
 const q=createQuota({daily:1,perIpHour:2,now:()=>t});
 assert.equal(q.take('a'),'');assert.match(q.take('a'),/今天/);
 t=Date.UTC(2026,11,10,16,10);       // 北京时间 12 月 11 日 00:10，新的一天
 assert.equal(q.take('a'),'','前一次被每日上限拒绝，没有占用这一小时的名额');
});
test('反向代理：取 X-Forwarded-For 最右一项，客户端伪造的左侧地址无效',async t=>{
 const seen=[];const s=createServer({key:'test-key',endpoint:'http://127.0.0.1:9',quota:{take:ip=>{seen.push(ip);return '在线演示今天的 AI 诊断次数已用完，以下为知识库检索结果';}}});
 await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close());
 process.env.TRUST_PROXY='1';t.after(()=>{delete process.env.TRUST_PROXY;});
 await fetch('http://127.0.0.1:'+s.address().port+'/api/diagnose',{method:'POST',headers:{'X-Forwarded-For':'1.1.1.1, 203.0.113.9'},body:JSON.stringify({query:'NH₃ 为什么不是平面三角形？'})}).then(r=>r.json());
 assert.deepEqual(seen,['203.0.113.9']);
});
test('请求体按字节拼接：汉字被拆在两个数据包之间也不乱码',async t=>{
 const s=createServer({key:''});await new Promise(r=>s.listen(0,'127.0.0.1',r));t.after(()=>s.close());
 const body=Buffer.from(JSON.stringify({query:'氨分子为什么是三角锥形'}),'utf8');const cut=body.indexOf(Buffer.from('三'))+1;
 const res=await new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port:s.address().port,method:'POST',path:'/api/diagnose',headers:{'Content-Type':'application/json'}},r=>{let d='';r.setEncoding('utf8');r.on('data',c=>d+=c);r.on('end',()=>resolve(JSON.parse(d)));});req.on('error',reject);req.write(body.subarray(0,cut));setTimeout(()=>req.end(body.subarray(cut)),50);});
 assert.equal(res.card.id,'K04-11','汉字没有被拆坏，仍检索到氨分子卡片');
});
