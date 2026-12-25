// 桥接层：回退请求重新计时；切到没有模型的结果后，过期回执不再改写状态。用假的 iframe 和可控计时器，不需要浏览器。
import test from 'node:test';import assert from 'node:assert/strict';
test('回退请求重新计时，过期回执被忽略',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const sent=[];const target=new EventTarget();
 const contentWindow={postMessage:m=>sent.push(m),AXIOM:{catalog:()=>({species:[{id:'NH3',layers:[]},{id:'H2O',layers:[]}],cards:[]})}};
 globalThis.window=target;globalThis.document={querySelector:()=>({contentWindow})};
 const {render,store}=await import('../src/axiom-bridge.js?bridge-test');
 const reply=data=>target.dispatchEvent(Object.assign(new Event('message'),{source:contentWindow,data:{type:'axiom:result',...data}}));
 render({card:{id:'K1'},axiom:{species:'H2O'},view:{from:'query',query_species:'NH3',axiom:{species:'NH3'}}});
 assert.equal(sent.length,1);assert.equal(sent[0].species,'NH3');
 reply({ok:false,error:'UNKNOWN_SPECIES'});
 assert.equal(sent.length,2,'按问题打开失败后发出回退请求');assert.equal(sent[1].species,'H2O');
 t.mock.timers.tick(12000);
 assert.equal(store.get().status,'模型未响应，请稍后点击重试','回退请求没有回执时也会超时提示');
 render({card:{id:'K2'},axiom:null,view:{from:'card',axiom:null}});
 assert.equal(sent.length,2,'没有模型的结果不发请求');
 reply({ok:true,state:{species:'H2O'}});
 assert.equal(store.get().status,'','过期回执不改写新结果的状态');
 t.mock.timers.tick(12000);assert.equal(store.get().status,'');
 delete globalThis.window;delete globalThis.document;
});
test('连续两次打开时，上一次的迟到回执被丢弃',async()=>{
 const sent=[];const target=new EventTarget();
 const contentWindow={postMessage:m=>sent.push(m),AXIOM:{catalog:()=>({species:[{id:'NH3',layers:[]},{id:'H2O',layers:[]}],cards:[]})}};
 globalThis.window=target;globalThis.document={querySelector:()=>({contentWindow})};
 const {render,store}=await import('../src/axiom-bridge.js?bridge-race');
 const reply=data=>target.dispatchEvent(Object.assign(new Event('message'),{source:contentWindow,data:{type:'axiom:result',...data}}));
 render({card:{id:'K1'},axiom:{species:'NH3'},view:{from:'card',axiom:{species:'NH3'}}});
 render({card:{id:'K2'},axiom:{species:'H2O'},view:{from:'card',axiom:{species:'H2O'}}});
 reply({ok:true,state:{species:'NH3'}});
 assert.equal(store.get().status,'正在打开模型…','上一次的回执不算数');
 reply({ok:true,state:{species:'H2O'}});
 assert.match(store.get().status,/H2O/);assert.equal(globalThis.window.lastAxiomResult.state.species,'H2O');
 delete globalThis.window;delete globalThis.document;
});

test('AI 选择的模型：按目录过滤图层、状态栏显示图层，打不开时退回卡片模型',async t=>{
 const sent=[];const target=new EventTarget();
 const contentWindow={postMessage:m=>sent.push(m),AXIOM:{catalog:()=>({layers:[{id:'lone_pairs',label:'中心孤电子对'},{id:'angle',label:'参考角度'}],species:[{id:'NH3',layers:['lone_pairs','angle']},{id:'H2O',layers:[]}],cards:[]})}};
 globalThis.window=target;globalThis.document={querySelector:()=>({contentWindow})};
 const {render,store}=await import('../src/axiom-bridge.js?bridge-ai');
 const reply=data=>target.dispatchEvent(Object.assign(new Event('message'),{source:contentWindow,data:{type:'axiom:result',...data}}));
 render({card:{id:'K1'},axiom:{species:'H2O'},view:{from:'ai',query_species:'NH3',axiom:{species:'NH3',layers:['lone_pairs','hybrid','angle']}}});
 assert.deepEqual(sent[0],{type:'axiom:open',species:'NH3',layers:['lone_pairs','angle']},'目录里没有的图层被过滤');
 reply({ok:true,state:{species:'NH3'}});
 assert.equal(store.get().status,'模型：AI 打开 NH3，显示中心孤电子对、参考角度');
 assert.match(store.get().viewTrace,/AI 选择/);
 render({card:{id:'K2'},axiom:{species:'H2O'},view:{from:'ai',query_species:null,axiom:{species:'NH3'}}});
 reply({ok:false,error:'UNKNOWN_SPECIES'});
 assert.equal(sent.at(-1).species,'H2O','AI 选择的模型打不开时退回卡片模型');
 reply({ok:true,state:{species:'H2O'}});
 assert.match(store.get().viewTrace,/来自卡片（替换失败，已退回）/);
 delete globalThis.window;delete globalThis.document;
});

test('单文件向 srcdoc 发出模型请求，网页预览保留同源目标',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const origins=[];
  const contentWindow={postMessage:(message,origin)=>origins.push(origin)};
  globalThis.window=new EventTarget();
  globalThis.document={querySelector:()=>({contentWindow})};
  t.after(()=>{
    delete globalThis.location;
    delete globalThis.window;
    delete globalThis.document;
  });
  const {openDirectInLab}=await import('../src/axiom-bridge.js?target-origin');
  for(const origin of ['file://','null','http://127.0.0.1:8080']){
    globalThis.location={origin};
    openDirectInLab({species:'el_O'});
  }
  assert.deepEqual(origins,['*','*','http://127.0.0.1:8080']);
});
