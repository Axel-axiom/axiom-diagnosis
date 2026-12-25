import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {getSafeTargetOrigin,onFrameLoad,openDirectInLab,openModel,render,store} from './axiom-bridge.js';
import {buildBondingUrl,buildProcessUrl,resolveUnifiedTarget,tabForSpecies} from './lab3d-resolver.js';
import {mountOptionASky} from './optionA-sky.js';
import PeriodicTable from './PeriodicTable.jsx';
import ProfileDrawer from './ProfileDrawer.jsx';
import {profileStore} from './profile-store.js';
import Result,{AgentSteps} from './Result.jsx';
import {createSSEParser} from './sse.js';
import Welcome,{Guide,Icon,Mark} from './Welcome.jsx';

const EXAMPLES=[
  ['双键旋转','为什么乙烯双键不能自由旋转，而乙烷单键可以？'],
  ['除铁调pH','工业除铁为什么要先把 Fe²⁺ 氧化成 Fe³⁺ 再调 pH？'],
  ['苯大π键','苯分子的大π键怎么写？'],
  ['晶胞计数','面心立方晶胞里有几个原子？我数了14个。'],
];

const CHEM_SYMBOLS=['²⁺','³⁺','²⁻','σ','π','Π','⇌','→'];

// The embedded lab runs its own animation loop even when its shell is inert.
// Park callbacks only in this same-origin frame and preserve cancellation across switches.
function bindLabFrames(win) {
  const request=win.requestAnimationFrame.bind(win);
  const cancel=win.cancelAnimationFrame.bind(win);
  const pending=new Map();
  let nextId=-1;
  let visible=true;

  function schedule(id,callback){
    const entry={callback,handle:null};
    pending.set(id,entry);
    if(visible){
      entry.handle=request(time=>{
        if(!pending.delete(id))return;
        callback.call(win,time);
      });
    }
  }

  win.requestAnimationFrame=callback=>{
    const id=nextId--;
    schedule(id,callback);
    return id;
  };
  win.cancelAnimationFrame=id=>{
    const entry=pending.get(id);
    if(!entry)return cancel(id);
    if(entry.handle!==null)cancel(entry.handle);
    pending.delete(id);
  };

  return active=>{
    if(active===visible)return;
    visible=active;
    for(const [id,entry] of pending){
      if(active)schedule(id,entry.callback);
      else if(entry.handle!==null){
        cancel(entry.handle);
        entry.handle=null;
      }
    }
  };
}

const UNIFIED_TABS=[
  {id:'periodic',label:'周期表'},
  {id:'atom',label:'原子结构',labMod:'atom'},
  {id:'bonding',label:'量子轨道 3D'},
  {id:'vsepr',label:'分子构型',labMod:'vsepr'},
  {id:'crystal',label:'晶胞结构',labMod:'crystal'},
  {id:'process',label:'工业工艺 3D'},
  {id:'demo',label:'实验',labMod:'demo'},
  {id:'cards',label:'知识卡片',labMod:'cards'},
];

const LAB_MOD_SET=new Set(['atom','vsepr','crystal','demo','cards']);
const ALLOWED_TREE_TABS=new Set(['periodic','atom','bonding','vsepr','crystal','process','demo','cards']);
const ALLOWED_TREE_ACTIONS=new Set(['tree_ready','tree_error','enter_hub','navigate','open_card_3d','ai_deep_diagnose']);

export default function App(){
  const state=useSyncExternalStore(store.subscribe,store.get);
  const profileRecords=useSyncExternalStore(profileStore.subscribe,profileStore.get);
  const query=useRef(null);
  const frame=useRef(null);
  const setLabVisible=useRef(null);
  const bondingFrame=useRef(null);
  const processFrame=useRef(null);
  const treeFrame=useRef(null);
  const appSkyRef=useRef(null);

  const [treeOpen,setTreeOpen]=useState(true);
  const [treeReady,setTreeReady]=useState(false);
  const [treeFallbackNotice,setTreeFallbackNotice]=useState('');
  const [treeSourceLocus,setTreeSourceLocus]=useState('');
  const [workspace,setWorkspace]=useState(false);
  const [activeTab,setActiveTab]=useState('periodic');
  const [labSwitchReq,setLabSwitchReq]=useState(null);
  const [pendingLabNav,setPendingLabNav]=useState(null); // P0-02 Fix: queues 03/04 cold-start clicks until Lab is ready!
  const [labSwitching,setLabSwitching]=useState(false);
  const [bondingReady,setBondingReady]=useState(false);
  const [bondingSwitching,setBondingSwitching]=useState(false);
  const [processReady,setProcessReady]=useState(false);
  const [processSwitching,setProcessSwitching]=useState(false);
  const [pendingSpeciesReq,setPendingSpeciesReq]=useState(null);
  const labRevealTimer=useRef(null);
  const [expanded,setExpanded]=useState(false);
  const [profileOpen,setProfileOpen]=useState(false);
  const [ready,setReady]=useState(false);

  const [bondingSpec,setBondingSpec]=useState(null);
  const [processSpec,setProcessSpec]=useState(null);
  const bondingLoaded=useRef(false);
  const processLoaded=useRef(false);
  const pendingBondingMsg=useRef(null);
  const pendingProcessMsg=useRef(null);
  const pendingResultSync=useRef(false);

  const activeEngine=activeTab==='periodic'?'periodic':activeTab==='bonding'?'bonding':activeTab==='process'?'process':'lab';

  useEffect(()=>mountOptionASky(appSkyRef.current,{horizonRatio:0.15,arcRadiusFactor:2.8,starDensity:0.85,glowScale:0.75}),[]);

  useEffect(()=>{
    const timer=setInterval(()=>{if(frame.current?.contentWindow?.AXIOM){setReady(true);clearInterval(timer);}},150);
    return ()=>clearInterval(timer);
  },[]);

  // P0-01 Fix: Automatic fallback if 3D Knowledge Tree fails to render within 14s (e.g. WebGL disabled / extreme network)
  useEffect(()=>{
    if(!treeOpen||treeReady)return;
    const guard=setTimeout(()=>{
      setTreeOpen(false);
      setTreeFallbackNotice('高中化学知识导航树加载超时，已自动为您切换至全站工作台（可随时从顶栏重新进入）');
    },14000);
    return ()=>clearTimeout(guard);
  },[treeOpen,treeReady]);

  // P0-02 Fix: Consume queued cold-start navigation (e.g. 03 vsepr / 04 crystal / inherited card model) immediately once #axiom becomes ready!
  useEffect(()=>{
    if(!ready)return;
    if(pendingResultSync.current&&state.result){
      pendingResultSync.current=false;
      const target=resolveUnifiedTarget(state.result,query.current?.value||'');
      if(state.result.view?.axiom||state.result.axiom){
        openModel();
      }else if(target?.engine==='lab'){
        setLabSwitchReq(prev=>({id:target.tab,seq:(prev?.seq||0)+1}));
      }
      if(String(store.get().message||'').startsWith('正在准备'))store.set({message:''});
    }
    if(!pendingLabNav)return;
    const targetId=pendingLabNav.tab;
    setPendingLabNav(null);
    if(String(store.get().message||'').startsWith('正在准备'))store.set({message:''});
    setLabSwitching(true);
    setActiveTab(targetId);
    setWorkspace(true);
    setLabSwitchReq(prev=>({id:targetId,seq:(prev?.seq||0)+1}));
  },[ready,pendingLabNav,state.result]);

  // Sync diagnosis result with workspace & unified 3D target resolver
  useEffect(()=>{
    if(!state.result)return;
    setPendingLabNav(null);
    setPendingSpeciesReq(null);
    setWorkspace(true);
    const target=resolveUnifiedTarget(state.result,query.current?.value||'');
    if(!target)return;
    setLabSwitchReq(null);
    if(target.engine==='process'||target.engine==='bonding'){
      pendingResultSync.current=false;
      openEnhancedEngine(target.enhanced3d);
    }else if(target.engine==='lab'){
      const nextTab=target.tab;
      setActiveTab(nextTab);
      if(!ready){
        pendingResultSync.current=true;
        return;
      }
      pendingResultSync.current=false;
      const hasAxiom=Boolean(state.result.view?.axiom||state.result.axiom);
      if(!hasAxiom){
        setLabSwitching(true);
        setLabSwitchReq(prev=>({id:nextTab,seq:(prev?.seq||0)+1}));
        return;
      }
      const doc=frame.current?.contentDocument;
      const expectedEl=doc?.querySelector(nextTab==='cards'?'#knowledge-panel':`#${nextTab}-module`);
      const alreadyShowing=expectedEl&&!expectedEl.hidden&&(nextTab==='cards'||!doc?.querySelector('#knowledge-panel:not([hidden])'));
      if(!alreadyShowing){
        setLabSwitching(true);
        clearTimeout(labRevealTimer.current);
        labRevealTimer.current=setTimeout(()=>setLabSwitching(false),180);
      }
    }
  },[state.renderId]);

  useEffect(()=>{
    fetch('/api/status')
      .then(r=>r.ok?r.json():null)
      .then(s=>{if(s&&!store.get().result)store.set({mode:s.ai?'AI 诊断':'知识库检索'});})
      .catch(()=>{});
  },[]);

  useEffect(()=>{
    const win=frame.current?.contentWindow;
    if(ready&&win)setLabVisible.current=bindLabFrames(win);
  },[ready]);

  // Suspend hidden WebGL2 engines (truly stops tree RAF loop!) and trigger resize on active view
  useEffect(()=>{
    setLabVisible.current?.(!treeOpen&&workspace&&activeEngine==='lab');
    const targetOrigin=getSafeTargetOrigin();
    if(treeFrame.current?.contentWindow){
      treeFrame.current.contentWindow.postMessage({source:'AXIOM_DIAGNOSIS',suspended:!treeOpen},targetOrigin);
    }
    if(bondingLoaded.current&&bondingFrame.current?.contentWindow){
      bondingFrame.current.contentWindow.postMessage({source:'AXIOM_DIAGNOSIS',suspended:treeOpen||!(workspace&&activeEngine==='bonding')},targetOrigin);
    }
    if(processLoaded.current&&processFrame.current?.contentWindow){
      processFrame.current.contentWindow.postMessage({source:'AXIOM_DIAGNOSIS',suspended:treeOpen||!(workspace&&activeEngine==='process')},targetOrigin);
    }
    if(treeOpen){
      const resize=requestAnimationFrame(()=>treeFrame.current?.contentWindow?.dispatchEvent(new Event('resize')));
      return ()=>cancelAnimationFrame(resize);
    }
    if(!workspace)return;
    const fireResize=()=>{
      if(activeEngine==='lab')frame.current?.contentWindow?.dispatchEvent(new Event('resize'));
      if(activeEngine==='bonding')bondingFrame.current?.contentWindow?.dispatchEvent(new Event('resize'));
      if(activeEngine==='process')processFrame.current?.contentWindow?.dispatchEvent(new Event('resize'));
    };
    const resize=requestAnimationFrame(fireResize);
    const t1=setTimeout(fireResize,80);
    const t2=setTimeout(fireResize,220);
    return ()=>{cancelAnimationFrame(resize);clearTimeout(t1);clearTimeout(t2);};
  },[treeOpen,workspace,activeEngine,expanded,ready]);

  // Reliably switch AXIOM_Lab.html internal module AFTER React removes `inert`
  useEffect(()=>{
    if(!labSwitchReq||!workspace||activeEngine!=='lab'||!ready)return;
    const id=labSwitchReq.id;
    let cancelled=false;
    const reveal=()=>{
      if(cancelled)return;
      window.scrollTo(0,0);
      frame.current?.contentWindow?.scrollTo(0,0);
      frame.current?.contentWindow?.dispatchEvent(new Event('resize'));
      requestAnimationFrame(()=>{if(!cancelled)setLabSwitching(false);});
    };
    const trySwitch=(attempt=0)=>{
      if(cancelled)return;
      const doc=frame.current?.contentDocument;
      if(!doc){setLabSwitching(false);return;}
      if(id!=='cards'){
        const kp=doc.querySelector('#knowledge-panel');
        if(kp&&!kp.hidden)doc.querySelector('#knowledge-close')?.click();
      }
      const btn=doc.querySelector(id==='cards'?'#knowledge-open':'#module-'+id);
      if(btn)btn.click();
      const expectedEl=doc.querySelector(id==='cards'?'#knowledge-panel':`#${id}-module`);
      const ok=expectedEl&&!expectedEl.hidden;
      if(ok){
        setTimeout(reveal,24);
      }else if(attempt<6){
        setTimeout(()=>trySwitch(attempt+1),55);
      }else{
        reveal();
      }
    };
    const t=setTimeout(()=>trySwitch(0),10);
    const guard=setTimeout(()=>{if(!cancelled)setLabSwitching(false);},650);
    return ()=>{cancelled=true;clearTimeout(t);clearTimeout(guard);};
  },[labSwitchReq,workspace,activeEngine,ready]);

  useEffect(()=>{
    if(!pendingSpeciesReq||!workspace||activeEngine!=='lab'||!ready)return;
    const {tabId,species,layers}=pendingSpeciesReq;
    if(String(store.get().message||'').startsWith('正在准备'))store.set({message:''});
    let cancelled=false;
    const t=setTimeout(()=>{
      if(cancelled)return;
      openDirectInLab({species,...(layers?{layers}:{})});
      const check=(attempt=0)=>{
        if(cancelled)return;
        const doc=frame.current?.contentDocument;
        const el=doc?.querySelector(`#${tabId}-module`);
        if((el&&!el.hidden)||attempt>=6){
          window.scrollTo(0,0);
          frame.current?.contentWindow?.scrollTo(0,0);
          frame.current?.contentWindow?.dispatchEvent(new Event('resize'));
          requestAnimationFrame(()=>{
            if(cancelled)return;
            setLabSwitching(false);
            setPendingSpeciesReq(current=>current===pendingSpeciesReq?null:current);
          });
        }else{
          setTimeout(()=>check(attempt+1),50);
        }
      };
      setTimeout(()=>check(0),40);
    },12);
    const guard=setTimeout(()=>{if(!cancelled)setLabSwitching(false);},650);
    return ()=>{cancelled=true;clearTimeout(t);clearTimeout(guard);};
  },[pendingSpeciesReq,workspace,activeEngine,ready]);

  function postToBonding(spec){
    const msg={source:'AXIOM_DIAGNOSIS',mode:spec.mode,animMode:spec.anim||'approach'};
    if(typeof spec.twistDeg==='number')msg.twistDeg=spec.twistDeg;
    if(typeof spec.subType==='number')msg.subType=spec.subType;
    if(bondingLoaded.current&&bondingFrame.current?.contentWindow){
      bondingFrame.current.contentWindow.postMessage(msg,getSafeTargetOrigin());
    }else{
      pendingBondingMsg.current=msg;
    }
  }

  function postToProcess(spec){
    const msg={source:'AXIOM_DIAGNOSIS',process:spec.process};
    if(typeof spec.stage==='number')msg.stage=spec.stage;
    if(spec.params)msg.params=spec.params;
    if(processLoaded.current&&processFrame.current?.contentWindow){
      processFrame.current.contentWindow.postMessage(msg,getSafeTargetOrigin());
    }else{
      pendingProcessMsg.current=msg;
    }
  }

  function openEnhancedEngine(spec){
    if(!spec)return;
    pendingResultSync.current=false;
    setPendingLabNav(null);
    setPendingSpeciesReq(null);
    setWorkspace(true);
    if(spec.engine==='bonding'){
      if(!bondingSpec){
        setBondingSpec(spec);
      }else{
        setBondingSwitching(true);
        postToBonding(spec);
        setTimeout(()=>setBondingSwitching(false),140);
      }
      setActiveTab('bonding');
    }else if(spec.engine==='process'){
      if(!processSpec){
        setProcessSpec(spec);
      }else{
        setProcessSwitching(true);
        postToProcess(spec);
        setTimeout(()=>setProcessSwitching(false),150);
      }
      setActiveTab('process');
    }
  }

  function openFlagship(id){
    pendingResultSync.current=false;
    setPendingLabNav(null);
    setPendingSpeciesReq(null);
    setWorkspace(true);
    if(id==='bonding'){
      if(!bondingSpec)setBondingSpec({engine:'bonding',mode:'double_bond',anim:'approach'});
      setActiveTab('bonding');
    }else if(id==='process'){
      if(!processSpec)setProcessSpec({engine:'process',process:'roast_redox'});
      setActiveTab('process');
    }
  }

  function openLabModule(id){
    pendingResultSync.current=false;
    setPendingSpeciesReq(null);
    if(!ready){
      // P0-02 Fix: Preserve user intent in pendingLabNav so it executes automatically as soon as #axiom finishes loading!
      const labelMap={atom:'原子结构',vsepr:'分子构型',crystal:'晶胞结构',demo:'化学实验',cards:'知识卡片'};
      setPendingLabNav(prev=>({tab:id,seq:(prev?.seq||0)+1}));
      store.set({message:`正在准备「${labelMap[id]||id}」实验室，载入后将自动进入…`});
      return;
    }
    setPendingLabNav(null);
    const doc=frame.current?.contentDocument;
    const expectedEl=doc?.querySelector(id==='cards'?'#knowledge-panel':`#${id}-module`);
    const alreadyShowing=expectedEl&&!expectedEl.hidden&&(id==='cards'||!doc?.querySelector('#knowledge-panel:not([hidden])'));
    if(!alreadyShowing)setLabSwitching(true);
    setActiveTab(id);
    setWorkspace(true);
    setLabSwitchReq(prev=>({id,seq:(prev?.seq||0)+1}));
  }

  function openSpeciesDirectly(tabId,speciesId,layers){
    pendingResultSync.current=false;
    setPendingLabNav(null);
    if(!ready){
      const labelMap={atom:'原子结构',vsepr:'分子构型',crystal:'晶胞结构',demo:'化学实验'};
      store.set({message:`正在准备「${labelMap[tabId]||tabId}」三维模型，载入后将自动进入…`});
    }
    setLabSwitching(true);
    setActiveTab(tabId);
    setWorkspace(true);
    setLabSwitchReq(null);
    setPendingSpeciesReq({tabId,species:speciesId,layers});
  }

  function switchUnifiedTab(id){
    if(id==='periodic'){
      pendingResultSync.current=false;
      setPendingLabNav(null);
      setPendingSpeciesReq(null);
      setWorkspace(true);
      setActiveTab('periodic');
    }else if(id==='bonding'){
      pendingResultSync.current=false;
      setPendingLabNav(null);
      setPendingSpeciesReq(null);
      if(!bondingSpec)setBondingSpec({engine:'bonding',mode:'double_bond',anim:'approach'});
      setWorkspace(true);
      setActiveTab('bonding');
    }else if(id==='process'){
      pendingResultSync.current=false;
      setPendingLabNav(null);
      setPendingSpeciesReq(null);
      if(!processSpec)setProcessSpec({engine:'process',process:'roast_redox'});
      setWorkspace(true);
      setActiveTab('process');
    }else if(LAB_MOD_SET.has(id)){
      openLabModule(id);
    }
  }

  // P0-04 Fix: Inherit exact cardId from 3D Knowledge Tree WITHOUT re-running a second AI judgment!
  async function openInheritedCardFromTree(cardId,rawQuery,fallbackTab){
    const text=String(rawQuery||'').trim();
    if(query.current)query.current.value=text;
    try{
      const url='/api/card/'+encodeURIComponent(cardId)+'?query='+encodeURIComponent(text)+'&from=tree';
      const response=await fetch(url);
      if(!response.ok)throw Error();
      const data=await response.json();
      render(data,text);
    }catch{
      if(fallbackTab&&ALLOWED_TREE_TABS.has(fallbackTab))switchUnifiedTab(fallbackTab);
    }
  }

  function fillExample(q){query.current.value=q;query.current.focus();}

  function insertChemSymbol(sym){
    const el=query.current;
    if(!el)return;
    const start=el.selectionStart??el.value.length;
    const end=el.selectionEnd??el.value.length;
    el.value=el.value.slice(0,start)+sym+el.value.slice(end);
    el.focus();
    const pos=start+sym.length;
    el.setSelectionRange(pos,pos);
  }

  async function runQuery(text){
    if(store.get().busy)return;
    if(!text.trim()){store.set({message:'请先输入问题或你的答案'});query.current?.focus();return;}
    store.set({busy:true,message:'',steps:[]});
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),90000);let reader=null;
    try{
      const response=await fetch('/api/diagnose',{method:'POST',signal:abort.signal,headers:{'Content-Type':'application/json',Accept:'text/event-stream'},body:JSON.stringify({query:text})});
      if(!response.ok){const r=await response.json().catch(()=>({}));throw Error(r.message);}
      if(!(response.headers.get('content-type')||'').includes('text/event-stream'))return render(await response.json(),text);
      reader=response.body.getReader();const decoder=new TextDecoder();let final=null,failure=null;
      const parser=createSSEParser(data=>{
        let event;try{event=JSON.parse(data);}catch{return;}
        if(event.type==='step')store.set({steps:[...store.get().steps,event.step]});
        else if(event.type==='result')final=event.result;
        else if(event.type==='error')failure=event.message||'诊断失败，请重试';
      });
      for(;;){
        const {value,done}=await reader.read();
        if(done){parser.push(decoder.decode());parser.end();break;}
        parser.push(decoder.decode(value,{stream:true}));
        if(failure)break;
      }
      if(failure)throw Error(failure);
      if(!final)throw Error('诊断中断，请重试');
      render(final,text);
    }catch(err){
      store.set({result:null,enhanced3d:null,message:err.name==='AbortError'?'诊断超时，请重试':err.message||'本地服务不可用，请检查启动状态'});
    }
    finally{clearTimeout(timer);reader?.cancel().catch(()=>{});store.set({busy:false,steps:[]});}
  }

  function submit(event){
    event.preventDefault();
    runQuery(query.current?.value||'');
  }

  function askAIImmediately(q){
    if(query.current)query.current.value=q;
    runQuery(q);
  }

  async function switchCard(target,from){
    if(store.get().busy)return;
    try{
      const text=query.current.value;
      const response=await fetch('/api/card/'+encodeURIComponent(target.id)+'?query='+encodeURIComponent(text));
      if(!response.ok)throw Error();
      const next=await response.json();
      next.alternatives=[{id:from.card.id,point:from.card.point},...(from.alternatives||[]).filter(x=>x.id!==target.id)].slice(0,2);
      render(next,text);
    }catch{store.set({message:'切换失败，请重试'});}
  }

  // P1-04 Fix: Strict e.source, same-origin (under HTTP), action & tab allowlist validation for tree messages!
  const treeBridgeRef=useRef({});
  treeBridgeRef.current={switchUnifiedTab,askAIImmediately,openInheritedCardFromTree};
  useEffect(()=>{
    const onTreeMsg=(e)=>{
      if(!treeFrame.current||e.source!==treeFrame.current.contentWindow)return;
      const safeOrigin=getSafeTargetOrigin();
      if(safeOrigin!=='*'&&e.origin&&e.origin!=='null'&&e.origin!==safeOrigin)return;
      const d=e.data;
      if(!d||d.source!=='AXIOM_TREE'||typeof d.action!=='string'||!ALLOWED_TREE_ACTIONS.has(d.action))return;

      if(d.action==='tree_ready'){
        setTreeReady(true);
        setTreeFallbackNotice('');
      }else if(d.action==='tree_error'){
        setTreeOpen(false);
        setTreeFallbackNotice('当前浏览器未启用 WebGL 加速，已自动进入全站工作台（全部诊断、周期表与知识库均可正常使用）');
      }else if(d.action==='enter_hub'){
        setPendingLabNav(null);
        setExpanded(false);
        setWorkspace(false);
        setTreeOpen(false);
      }else if(d.action==='navigate'&&typeof d.tab==='string'&&ALLOWED_TREE_TABS.has(d.tab)){
        setTreeOpen(false);
        if(typeof d.locus==='string')setTreeSourceLocus(d.locus.slice(0,24));
        treeBridgeRef.current.switchUnifiedTab(d.tab);
      }else if(d.action==='open_card_3d'&&typeof d.cardId==='string'&&d.cardId.length<=32){
        setTreeOpen(false);
        if(typeof d.locus==='string')setTreeSourceLocus(d.locus.slice(0,24));
        const q=typeof d.query==='string'?d.query.slice(0,400):'';
        const tab=typeof d.tab==='string'&&ALLOWED_TREE_TABS.has(d.tab)?d.tab:null;
        treeBridgeRef.current.openInheritedCardFromTree(d.cardId,q,tab);
      }else if(d.action==='ai_deep_diagnose'){
        setTreeOpen(false);
        if(typeof d.locus==='string')setTreeSourceLocus(d.locus.slice(0,24));
        const q=typeof d.query==='string'?d.query.slice(0,400):'';
        if(q)treeBridgeRef.current.askAIImmediately(q);
      }
    };
    window.addEventListener('message',onTreeMsg);
    return ()=>window.removeEventListener('message',onTreeMsg);
  },[]);

  return <>
    {/* P0-01 Fix: Parent-controlled Knowledge Tree Portal with instant Escape Hatch + Loading Visual + WebGL Fallback! */}
    <div className={'tree-portal-overlay'+(treeOpen?' is-open':'')} aria-hidden={!treeOpen?'true':undefined} inert={!treeOpen}>
      {!treeReady&&(
        <div className="tree-boot-shell" role="status" aria-live="polite">
          <div className="tree-boot-glow" aria-hidden="true"/>
          <div className="tree-boot-card">
            <div className="tree-boot-brand"><Mark/><strong>AXIOM LAB</strong><span>高中化学知识导航树</span></div>
            <p className="tree-boot-sub">正在载入高中化学知识导航树与 256 张审定化学知识库…</p>
            <div className="tree-boot-bar" aria-hidden="true"><i/></div>
            <button
              type="button"
              id="skip-tree-btn"
              className="tree-skip-cta"
              onClick={()=>{setExpanded(false);setWorkspace(false);setTreeOpen(false);}}
            >跳过动画 · 立即进入全站工作台 →</button>
          </div>
        </div>
      )}
      <iframe
        ref={treeFrame}
        id="tree-frame"
        title="AXIOM 高中化学知识导航树"
        src="tree3d/index.html"
        onLoad={()=>{
          treeFrame.current?.contentWindow?.postMessage({source:'AXIOM_DIAGNOSIS',suspended:!treeOpen},getSafeTargetOrigin());
        }}
        tabIndex={treeOpen?0:-1}
      />
    </div>

    <canvas ref={appSkyRef} className="app-sky-backdrop" aria-hidden="true"/>
    <header className="app-header">
      <div className="brand-lockup" style={{cursor:'pointer'}} onClick={()=>{setPendingLabNav(null);setExpanded(false);setTreeOpen(true);}}>
        <Mark/>
        <strong>AXIOM <span>Lab</span></strong>
      </div>
      <small>致广大而尽精微 · 跨尺度三维化学认知诊断平台</small>
      <div className="header-actions">
        <button type="button" className="help-button tree-trigger" onClick={()=>{setExpanded(false);setTreeOpen(true);}}>✦ 知识导航树</button>
        <button type="button" className="help-button profile-trigger" onClick={()=>setProfileOpen(true)}>
          ✦ 错因画像{profileRecords.length>0?<em className="profile-count">{profileRecords.length}</em>:null}
        </button>
        <button type="button" className="help-button" onClick={()=>{setPendingLabNav(null);setExpanded(false);setTreeOpen(false);setWorkspace(false);query.current?.focus();}}>⌂ 总览页</button>
        <b id="mode"><Icon/>{state.mode}</b>
      </div>
    </header>

    {treeFallbackNotice&&(
      <div className="fallback-banner" role="status">
        <span>{treeFallbackNotice}</span>
        <button type="button" onClick={()=>setTreeFallbackNotice('')}>×</button>
      </div>
    )}

    <main className={'diagnosis-layout'+(workspace?' is-workspace':'')+(expanded&&workspace?' is-expanded':'')}>
      <section className={'model '+(workspace?'workspace-active':'welcome-active')} aria-label="化学探索工作区">
        <div className="workspace-bar" hidden={!workspace}>
          <div className="workspace-tabs unified-tabs" role="tablist" aria-label="化学尺度全站导航">
            {UNIFIED_TABS.map(tab=>(
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab===tab.id}
                className={'ws-tab'+(activeTab===tab.id?' active':'')}
                onClick={()=>switchUnifiedTab(tab.id)}
              >{tab.label}</button>
            ))}
          </div>
          <div className="workspace-right-btns">
            {/* P1-02 Fix: Avoid duplicate tree button in split mode; only show inside workspace bar when expanded! */}
            {expanded&&(
              <button type="button" className="ws-action-btn ws-tree-btn" title="返回高中化学知识导航树" onClick={()=>{setExpanded(false);setTreeOpen(true);}}>✦ 知识导航树</button>
            )}
            <button type="button" className="ws-action-btn" onClick={()=>setExpanded(e=>!e)}>{expanded?'恢复分栏':'宽屏'}</button>
            <button type="button" className="ws-action-btn" title="返回总览页" onClick={()=>{setPendingLabNav(null);setExpanded(false);setWorkspace(false);}}>⌂</button>
          </div>
        </div>

        {workspace&&activeEngine==='periodic'&&(
          <div className="frame-shell periodic-shell">
            <PeriodicTable
              onJumpAtom={sp=>openSpeciesDirectly('atom',sp,['orbital_box'])}
              onJumpBonding={b=>openEnhancedEngine({engine:'bonding',mode:b.mode,subType:b.subType,anim:'approach'})}
              onJumpVsepr={sp=>openSpeciesDirectly('vsepr',sp)}
              onJumpCrystal={sp=>openSpeciesDirectly('crystal',sp,['boundary','shared'])}
              onJumpProcess={p=>openEnhancedEngine({engine:'process',process:p.process})}
              onAskAI={askAIImmediately}
            />
          </div>
        )}

        <div className={'frame-shell lab-shell'+(!workspace||activeEngine!=='lab'?' is-hidden':'')+(labSwitching?' is-switching':'')} aria-hidden={!workspace||activeEngine!=='lab'?'true':undefined} inert={!workspace||activeEngine!=='lab'}>
          <iframe ref={frame} id="axiom" title="AXIOM 分子与晶胞三维实验室" src="axiom/AXIOM_Lab.html#app" onLoad={e=>{
              onFrameLoad(e);
              if(e.currentTarget.contentWindow?.AXIOM)setReady(true);
            }} tabIndex={workspace&&activeEngine==='lab'?0:-1}/>
        </div>

        {bondingSpec&&(
          <div className={'frame-shell engine-shell'+(activeEngine==='bonding'&&bondingReady&&!bondingSwitching?' is-front':'')} aria-hidden={!workspace||activeEngine!=='bonding'} inert={!workspace||activeEngine!=='bonding'}>
            <iframe
              ref={bondingFrame}
              id="bonding-frame"
              title="AXIOM 共价键轨道重叠 3D 量子演示"
              src={buildBondingUrl(bondingSpec)}
              onLoad={()=>{
                bondingLoaded.current=true;
                bondingFrame.current?.contentWindow?.postMessage({
                  source:'AXIOM_DIAGNOSIS',
                  suspended:treeOpen||!workspace||activeEngine!=='bonding'
                },getSafeTargetOrigin());
                if(pendingBondingMsg.current){
                  bondingFrame.current?.contentWindow?.postMessage(pendingBondingMsg.current,getSafeTargetOrigin());
                  pendingBondingMsg.current=null;
                }
                requestAnimationFrame(()=>setBondingReady(true));
              }}
              tabIndex={workspace&&activeEngine==='bonding'?0:-1}
            />
          </div>
        )}

        {processSpec&&(
          <div className={'frame-shell engine-shell'+(activeEngine==='process'&&processReady&&!processSwitching?' is-front':'')} aria-hidden={!workspace||activeEngine!=='process'} inert={!workspace||activeEngine!=='process'}>
            <iframe
              ref={processFrame}
              id="process-frame"
              title="AXIOM 工业工艺流程 3D 数字孪生"
              src={buildProcessUrl(processSpec)}
              onLoad={()=>{
                processLoaded.current=true;
                processFrame.current?.contentWindow?.postMessage({
                  source:'AXIOM_DIAGNOSIS',
                  suspended:treeOpen||!workspace||activeEngine!=='process'
                },getSafeTargetOrigin());
                if(pendingProcessMsg.current){
                  processFrame.current?.contentWindow?.postMessage(pendingProcessMsg.current,getSafeTargetOrigin());
                  pendingProcessMsg.current=null;
                }
                requestAnimationFrame(()=>setProcessReady(true));
              }}
              tabIndex={workspace&&activeEngine==='process'?0:-1}
            />
          </div>
        )}

        {!workspace&&!treeOpen&&(
          <Welcome
            onPeriodic={()=>{setPendingLabNav(null);setWorkspace(true);setActiveTab('periodic');}}
            onModule={openLabModule}
            onFlagship={openFlagship}
            onProfile={()=>setProfileOpen(true)}
            onExample={fillExample}
            ready={ready}
          />
        )}
      </section>

      <aside className={state.compact?'compact':''} aria-label="认知诊断面板">
        {treeSourceLocus&&(
          <div className="tree-origin-chip">
            <span>✦ 来自知识导航树 · {treeSourceLocus}</span>
            <button type="button" onClick={()=>setTreeSourceLocus('')} aria-label="关闭来源提示">×</button>
          </div>
        )}
        <form id="form" onSubmit={submit}>
          <div className="query-head-row">
            <label htmlFor="query">你的问题，或你认为的答案</label>
            <div className="chem-sym-bar" aria-label="化学符号快捷输入">
              {CHEM_SYMBOLS.map(s=>(
                <button key={s} type="button" className="chem-sym-btn" title={`插入 ${s}`} onClick={()=>insertChemSymbol(s)}>{s}</button>
              ))}
            </div>
          </div>
          <textarea ref={query} id="query" rows="3" placeholder="例如：为什么乙烯双键不能自由旋转？或：工业除铁为什么要先把 Fe²⁺ 氧化成 Fe³⁺？" onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter')submit(e);}}/>
          <div id="examples">
            {EXAMPLES.map(([label,q])=><button key={label} type="button" onClick={()=>fillExample(q)}>{label}</button>)}
          </div>
          <button
            id="submit"
            type="submit"
            className="liquid-cta"
            disabled={state.busy}
            onPointerMove={e=>{
              const r=e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty('--mx',`${(e.clientX-r.left).toFixed(1)}px`);
              e.currentTarget.style.setProperty('--my',`${(e.clientY-r.top).toFixed(1)}px`);
            }}
          >
            <span className="cta-core">
              <Icon/>
              <span>{state.busy?'智能体诊断中…':'开始诊断 →'}</span>
            </span>
          </button>
          <div id="message" className="message" role="status">{state.message}</div>
        </form>
        {state.busy?<AgentSteps steps={state.steps}/>:null}
        {state.result
          ?<Result
            key={state.renderId}
            result={state.result}
            status={state.status}
            viewTrace={state.viewTrace}
            enhanced3d={state.enhanced3d}
            queryText={query.current?.value||''}
            activeRecordId={state.activeRecordId}
            onOpenEnhanced={openEnhancedEngine}
            onOpenLab={()=>{
              const ax=state.result.view?.axiom||state.result.axiom;
              setActiveTab(tabForSpecies(ax?.species||'',ax));
              setWorkspace(true);
            }}
            onSwitch={switchCard}
            onOpenProfile={()=>setProfileOpen(true)}
          />
          :<Guide/>}
      </aside>
    </main>

    <ProfileDrawer
      open={profileOpen}
      onClose={()=>setProfileOpen(false)}
      onReplay3D={rec=>{
        if(rec.enhanced3d)openEnhancedEngine(rec.enhanced3d);
        else if(rec.axiom){
          const sp=String(rec.axiom.species||'');
          openSpeciesDirectly(tabForSpecies(sp,rec.axiom),sp,rec.axiom.layers);
        }
      }}
      onReAsk={askAIImmediately}
    />
  </>;
}
