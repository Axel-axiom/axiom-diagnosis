// 诊断结果与 AXIOM iframe 之间的通信。这里不依赖 React，只通过 store 把状态交给界面。
import {filterLayers,modelStatus} from '../public/model-view.js';
import {resolveEnhanced3D} from './lab3d-resolver.js';
import {buildStageSkyDataUrl,mountOptionASky} from './optionA-sky.js';
import {recordDiagnosis} from './profile-store.js';

const listeners=new Set();
let snapshot={mode:'知识库检索',message:'',busy:false,compact:false,result:null,renderId:0,status:'',viewTrace:null,steps:[],enhanced3d:null};
export const store={
  get:()=>snapshot,
  set(patch){snapshot={...snapshot,...patch};for(const notify of listeners)notify();},
  subscribe(notify){listeners.add(notify);return ()=>listeners.delete(notify);},
};

const frame=()=>document.querySelector('#axiom');
// 状态栏显示中文名称（如「氯乙酸（CH₂ClCOOH）」），只打开知识卡片时显示卡片标题
const nameOf=id=>{try{const c=frame().contentWindow.AXIOM.catalog();return c.species.find(s=>s.id===id)?.label||c.cards.find(x=>x.id===id)?.title||id;}catch{return id;}};
let current=null,pending=null,timer,fromQuery=false,fromAI=false,fallback=false,waiting=false;
// 图层中文名（来自 AXIOM 目录），用于状态栏显示 AI 选择的图层
const layerNames=ids=>{try{const all=frame().contentWindow.AXIOM.catalog().layers||[];return (ids||[]).map(id=>all.find(l=>l.id===id)?.label||id);}catch{return ids||[];}};

// Safe postMessage targetOrigin helper (strict same-origin under HTTP/HTTPS; '*' only for file:/srcdoc standalone)
export function getSafeTargetOrigin(){
  const o=globalThis.location?.origin;
  return (o&&o!=='null'&&!o.startsWith('file:'))?o:'*';
}

// 发出一次打开请求并重新计时；回执丢失时 12 秒后提示重试。
function send(request){
  waiting=true;
  // 三维模块与诊断台同源，只发给同源窗口
  const target=frame()?.contentWindow;
  if(!target){waiting=false;store.set({status:'三维模块尚未载入'});return;}
  target.postMessage({type:'axiom:open',...request},getSafeTargetOrigin());
  store.set({status:'正在打开模型…'});
  clearTimeout(timer);
  timer=setTimeout(()=>{if(waiting)store.set({status:'模型未响应，请稍后点击重试'});},12000);
}

export function openModel(){
  if(!current?.axiom&&!current?.view?.axiom)return;
  fallback=false;
  // 按问题替换的模型和 AI 选择的模型一样处理：按目录过滤图层，打不开时退回卡片预设的模型
  fromAI=current.view?.from==='ai';
  fromQuery=current.view?.from==='query'||fromAI;
  pending=current.view?.axiom||current.axiom;
  if(fromQuery){
    try{pending=filterLayers(pending,frame().contentWindow.AXIOM.catalog());current.view.axiom=pending;}
    catch{pending={species:pending.species};}
  }
  send(pending);
}

export function openDirectInLab(request){
  if(!request)return;
  fromAI=false;fromQuery=false;fallback=false;
  pending=request;
  send(request);
}

// 将省赛版 AXIOM_Lab.html 的旧黑紫背景无缝升级为「方案 A 星际弧光暗曜石」视觉体系（不修改原件哈希！）
function upgradeProvincialBackdrop(doc){
  if(!doc||!doc.head||!doc.body||doc.getElementById('axiom-option-a-theme'))return;

  // 1. 注入全视口 Option A 星际轨道光弧背景画布
  const skyCanvas=doc.createElement('canvas');
  skyCanvas.id='axiom-option-a-sky';
  skyCanvas.setAttribute('aria-hidden','true');
  skyCanvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block;';
  doc.body.prepend(skyCanvas);
  mountOptionASky(skyCanvas,{horizonRatio:0.18,arcRadiusFactor:2.7,starDensity:0.9,glowScale:0.88});

  // 2. 为透明的 Three.js 三维模型舞台（.stage-wrap / .demo-viewport）生成独立星际地平弧背景贴图
  const stageBgUrl=buildStageSkyDataUrl(doc);
  const stageBgRule=stageBgUrl
    ?`background-image:url("${stageBgUrl}")!important;background-size:cover!important;background-position:center top!important;background-color:#02040a!important;`
    :`background:radial-gradient(85% 70% at 50% 22%,rgba(56,189,248,.16),rgba(6,13,26,.92) 60%,#02040a 100%)!important;`;

  const style=doc.createElement('style');
  style.id='axiom-option-a-theme';
  style.textContent=`
    .ax-hero{display:none!important}
    header.topbar{
      position:absolute!important;
      height:0!important;
      min-height:0!important;
      padding:0!important;
      margin:0!important;
      border:0!important;
      overflow:hidden!important;
      opacity:0!important;
      pointer-events:none!important;
    }
    :root{
      --ax-bg:#040406!important;
      --ax-card:rgba(12,12,15,0.86)!important;
      --ax-ink:#f4f4f6!important;
      --ax-ink-2:#d4d4d8!important;
      --ax-muted:#a1a1aa!important;
      --ax-line:rgba(255,255,255,0.11)!important;
      --ax-accent:#f5d08a!important;
      --ax-accent-hover:#fde68a!important;
      --ax-accent-soft:rgba(255,255,255,0.10)!important;
      --ax-grad:linear-gradient(96deg,#ffffff 0%,#e4e4e7 54%,#f5d08a 100%)!important;
    }
    html,body{background:#040406!important;position:relative;}
    body>*:not(#axiom-option-a-sky){position:relative;z-index:1;}
    .topbar{
      background:rgba(8,8,10,0.92)!important;
      backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
      border-bottom:1px solid rgba(255,255,255,0.10)!important;
    }
    /* 全面清除省赛旧版残留的 #17263b / #23577e / #64b5ff / rgba(41,151,255) 蓝块，统一为纯碳黑钛金体系 */
    button,.lg-glass{
      background:rgba(22,22,27,0.88)!important;
      border:1px solid rgba(255,255,255,0.14)!important;
      color:#e4e4e7!important;
      box-shadow:inset 0 1px 0 rgba(255,255,255,0.08)!important;
    }
    button:hover:not(:disabled){
      background:rgba(34,34,42,0.94)!important;
      border-color:rgba(255,255,255,0.32)!important;
      color:#ffffff!important;
    }
    .module-nav>button,.module-nav>button.lg-glass{
      background-color:rgba(22,22,27,0.90)!important;
      border:1px solid rgba(255,255,255,0.14)!important;
      color:#d4d4d8!important;
    }
    .module-nav>button:hover:not(:disabled),.module-nav>button.lg-glass:hover:not(:disabled){
      background-color:rgba(36,36,44,0.95)!important;
      border-color:rgba(255,255,255,0.34)!important;
      color:#ffffff!important;
    }
    .module-nav>button[aria-pressed=true],
    .module-nav>button[aria-pressed=true]:hover,
    .module-nav>button.lg-glass[aria-pressed=true],
    .module-nav>button.lg-glass[aria-pressed=true]:hover,
    .topbar button[aria-current="page"],.topbar button.active,.module-tabs button.active{
      background:linear-gradient(180deg,#ffffff 0%,#e4e4e7 100%)!important;
      background-color:#f4f4f6!important;
      color:#09090b!important;
      border-color:rgba(255,255,255,0.9)!important;
      font-weight:650!important;
      box-shadow:0 4px 16px rgba(255,255,255,0.18)!important;
    }
    .lesson-nav button{
      background:transparent!important;
      border-color:transparent!important;
      color:#d4d4d8!important;
      box-shadow:none!important;
    }
    .lesson-nav button:hover:not(:disabled){
      background:rgba(255,255,255,0.06)!important;
      color:#ffffff!important;
    }
    .lesson-nav button.active,.lesson-nav button.active:hover,
    button[aria-pressed=true],button[aria-pressed=true]:hover{
      background:rgba(255,255,255,0.11)!important;
      border-color:rgba(245,208,138,0.45)!important;
      color:#f5d08a!important;
    }
    .compare-buttons button[aria-pressed=true],
    .compare-buttons button[aria-pressed=true]:hover{
      background:rgba(245,208,138,0.12)!important;
      border-color:rgba(245,208,138,0.58)!important;
      color:#fff4dc!important;
    }
    .toolbar .view-controls.lg-glass{
      background:rgba(18,18,22,0.92)!important;
      border:1px solid rgba(255,255,255,0.14)!important;
    }
    .toolbar .view-controls.lg-glass button{
      background:transparent!important;
      border-color:transparent!important;
      color:#e4e4e7!important;
      box-shadow:none!important;
    }
    .toolbar .view-controls.lg-glass button:hover:not(:disabled){
      background:rgba(255,255,255,0.12)!important;
      color:#ffffff!important;
    }
    .ax-lock-hint{
      background:rgba(245,208,138,0.09)!important;
      border:1px solid rgba(245,208,138,0.28)!important;
      color:#f5d08a!important;
    }
    .question-kicker,.eyebrow,.learning>.eyebrow,.ax-store>summary,a,.text-button,.notation-help summary,#knowledge-index a{
      color:#f5d08a!important;
    }
    .v014-supplement{
      margin-top:20px!important;
      padding:18px 0 0!important;
      border:0!important;
      border-top:1px solid rgba(255,255,255,0.10)!important;
      background:transparent!important;
      color:#d4d4d8!important;
    }
    /* 知识卡片独立页：彻底消除省赛旧版 #101c31 蓝底、80px 顶部空洞与 #64b5ff 蓝条 */
    .v011-knowledge-panel,#knowledge-panel{
      width:calc(100% - 28px)!important;
      max-width:1480px!important;
      margin:14px auto 24px!important;
      padding:18px 22px!important;
      border-radius:16px!important;
      background:linear-gradient(160deg,rgba(16,16,20,0.94) 0%,rgba(8,8,11,0.96) 100%)!important;
      backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
      border:1px solid rgba(255,255,255,0.12)!important;
      box-shadow:0 16px 48px rgba(0,0,0,0.58),inset 0 1px 0 rgba(255,255,255,0.08)!important;
      color:#e4e4e7!important;
    }
    body:has(#knowledge-panel:not([hidden])) #knowledge-panel{
      margin:14px auto 24px!important;
      grid-template-columns:228px minmax(0,1fr)!important;
      column-gap:22px!important;
    }
    body:has(#knowledge-panel:not([hidden])) #knowledge-index{
      top:14px!important;
      max-height:calc(100vh - 56px)!important;
      padding:2px 8px 16px 0!important;
      border-right:1px solid rgba(255,255,255,0.08)!important;
    }
    #knowledge-index::-webkit-scrollbar{width:4px;}
    #knowledge-index::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.18);border-radius:99px;}
    #knowledge-panel>.v011-card-header{display:none!important;}
    #knowledge-index .v014-index-label{
      font-size:11.5px!important;
      letter-spacing:0.06em!important;
      color:#f5d08a!important;
      margin:0 0 8px!important;
    }
    #knowledge-index h3{
      font-size:11.5px!important;
      letter-spacing:0.05em!important;
      color:#71717a!important;
      margin:14px 0 5px!important;
    }
    #knowledge-index button{
      background:rgba(255,255,255,0.03)!important;
      border:1px solid rgba(255,255,255,0.07)!important;
      color:#d4d4d8!important;
      padding:7px 10px!important;
      border-radius:9px!important;
      font-size:13px!important;
      transition:all .16s ease!important;
    }
    #knowledge-index button:hover{
      background:rgba(255,255,255,0.08)!important;
      border-color:rgba(255,255,255,0.22)!important;
      color:#ffffff!important;
    }
    #knowledge-index button[aria-current=true],
    #knowledge-index .active,
    #knowledge-index [aria-current=true]{
      background:rgba(245,208,138,0.14)!important;
      border-color:rgba(245,208,138,0.56)!important;
      color:#fff4dc!important;
      font-weight:600!important;
    }
    #knowledge-card-content>h3:first-child{
      color:#ffffff!important;
      font-size:22px!important;
      margin:0 0 12px!important;
      padding-bottom:10px!important;
      border-bottom:1px solid rgba(255,255,255,0.09)!important;
    }
    #knowledge-card-content p,#knowledge-card-content li{
      color:#d4d4d8!important;
      font-size:14px!important;
      line-height:1.78!important;
    }
    .v011-table-wrap{
      border:1px solid rgba(255,255,255,0.10)!important;
      border-radius:11px!important;
      background:rgba(10,10,14,0.72)!important;
      margin:12px 0!important;
    }
    .v011-table-wrap caption{color:#f5d08a!important;padding:8px 12px 4px!important;font-weight:600!important;}
    .v011-table-wrap th{
      background:rgba(255,255,255,0.055)!important;
      color:#fafafa!important;
      border:1px solid rgba(255,255,255,0.08)!important;
      font-weight:600!important;
    }
    .v011-table-wrap td{
      color:#d4d4d8!important;
      border:1px solid rgba(255,255,255,0.07)!important;
    }
    .v014-supplement .v014-supplement-title{
      color:#f5d08a!important;
      font-size:12px!important;
      letter-spacing:0.08em!important;
    }
    .v014-supplement .v014-sub{color:#ffffff!important;}
    .v014-supplement .v014-formula{
      background:rgba(255,255,255,0.04)!important;
      border:1px solid rgba(255,255,255,0.09)!important;
      color:#fafafa!important;
    }
    .v014-supplement .v014-err{
      border-left:3px solid #f5d08a!important;
      background:rgba(245,208,138,0.07)!important;
    }
    .v014-supplement .v014-err-title{color:#f5d08a!important;}
    .v014-supplement .v014-open-3d{
      border:1px solid rgba(245,208,138,0.44)!important;
      background:rgba(245,208,138,0.10)!important;
      color:#fff4dc!important;
    }
    .v014-supplement .v014-open-3d:hover{
      border-color:rgba(245,208,138,0.76)!important;
      background:rgba(245,208,138,0.18)!important;
    }
    .v014-supplement .v014-exam{
      border:1px solid rgba(255,255,255,0.12)!important;
      background:rgba(255,255,255,0.035)!important;
    }
    .v014-supplement .v014-exam>summary{color:#f5d08a!important;}
    .v014-supplement .v014-exam[open]>summary{border-bottom:1px solid rgba(255,255,255,0.10)!important;}
    #knowledge-card-actions{
      border-top:1px solid rgba(255,255,255,0.09)!important;
      margin-top:16px!important;
      padding-top:14px!important;
    }
    .learning{
      box-shadow:0 0 0 1px rgba(255,255,255,0.14),0 24px 60px rgba(0,0,0,0.62)!important;
    }
    #demo-equation,.demo-label.tag{
      background:rgba(16,16,20,0.92)!important;
      border-color:rgba(255,255,255,0.20)!important;
      color:#f4f4f6!important;
    }
    #demo-module button[aria-current=true]{
      border-color:rgba(245,208,138,0.65)!important;
      color:#f5d08a!important;
    }
    g[data-object]:hover .selection-ring,g[data-object].selected .selection-ring{
      fill:rgba(245,208,138,0.16)!important;
      stroke:#f5d08a!important;
    }
    g[data-object].selected line:not(.hit-area){stroke:#f5d08a!important;}
    /* 修复「提交依据 →」等主按钮：纯碳黑液态钛金按钮 + 清晰纯白字 + 悬停高光 */
    .primary,button.primary{
      background:linear-gradient(180deg,#282832 0%,#14141a 56%,#0b0b0f 100%)!important;
      color:#ffffff!important;
      border:1px solid rgba(255,255,255,0.32)!important;
      box-shadow:0 8px 22px rgba(0,0,0,0.52),inset 0 1px 0 rgba(255,255,255,0.30),0 0 0 1px rgba(245,208,138,0.18)!important;
      font-weight:600!important;
      letter-spacing:0.04em!important;
      transition:transform .2s cubic-bezier(.34,1.56,.64,1),border-color .2s ease,box-shadow .2s ease,background .2s ease!important;
    }
    .primary:hover:not(:disabled),button.primary:hover:not(:disabled){
      background:linear-gradient(180deg,#343442 0%,#1b1b23 58%,#111116 100%)!important;
      color:#ffffff!important;
      border-color:rgba(245,208,138,0.72)!important;
      box-shadow:0 12px 28px rgba(0,0,0,0.62),0 0 22px rgba(245,208,138,0.20),inset 0 1px 0 rgba(255,255,255,0.42)!important;
      transform:translateY(-1.5px)!important;
    }
    .primary:active:not(:disabled),button.primary:active:not(:disabled){
      transform:scale(1.03,0.94)!important;
    }
    .sidebar,.workbench,.learning,.knowledge-panel,.ax-card{
      background:linear-gradient(180deg,rgba(16,16,20,0.90) 0%,rgba(9,9,12,0.88) 100%)!important;
      backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
      border-color:rgba(255,255,255,0.11)!important;
      box-shadow:0 12px 34px rgba(0,0,0,0.52),inset 0 1px 0 rgba(255,255,255,0.08)!important;
    }
    .stage-wrap,.demo-viewport,.crystal-stage,.vsepr-stage{
      ${stageBgRule}
      border:1px solid rgba(255,255,255,0.14)!important;
      box-shadow:inset 0 0 42px rgba(0,0,0,0.62),0 14px 36px rgba(0,0,0,0.5)!important;
    }
    .molecule-card,.notation-help,.particle-guide,.operation-status,.saved-answer{
      background:rgba(20,20,24,0.72)!important;
      border-color:rgba(255,255,255,0.10)!important;
    }
    /* 分栏/小屏自适应：杜绝在 760–1150px 分栏视口下侧边栏塌成两行巨型下拉把 3D 画布挤到首屏之外 */
    @media(max-width:1180px),(max-height:660px){
      main{padding:10px 12px!important;gap:10px!important;}
      .sidebar{padding:12px 11px!important;}
      .workbench{padding:14px 14px!important;}
      .learning{padding:14px 14px!important;}
      .viewport{height:clamp(240px,48vh,380px)!important;}
    }
    @media(max-width:900px) and (min-width:651px){
      main{grid-template-columns:minmax(0,1.25fr) minmax(230px,0.85fr)!important;gap:10px!important;}
      .sidebar{
        grid-column:1/-1!important;
        display:flex!important;
        flex-direction:row!important;
        flex-wrap:wrap!important;
        align-items:center!important;
        gap:8px 12px!important;
        padding:8px 12px!important;
      }
      .sidebar>.section-label{
        flex-basis:auto!important;
        margin:0!important;
        font-size:12px!important;
        white-space:nowrap!important;
      }
      .sidebar select,.sidebar #preset-select{
        width:auto!important;
        min-width:130px!important;
        flex:1 1 150px!important;
        max-width:260px!important;
        margin:0!important;
        padding:6px 10px!important;
      }
      .sidebar .lesson-nav{flex:1 1 auto!important;margin-left:0!important;}
    }
  `;
  doc.head.append(style);
}

export function onFrameLoad(event){
  try{
    const doc=event.currentTarget.contentDocument;
    upgradeProvincialBackdrop(doc);
  }catch{}
  if(current?.axiom||current?.view?.axiom)openModel();
}

window.addEventListener('message',e=>{
  // 没有在等的请求时（例如已经换成没有模型的结果），过期回执不再改写状态
  if(e.source!==frame()?.contentWindow||e.data?.type!=='axiom:result'||!waiting)return;
  // 连续两次打开时，上一次的迟到回执和这次请求的物种或卡片对不上，直接丢弃
  const got=e.data.state;if(e.data.ok&&got&&pending&&(pending.species?got.species!==pending.species:got.card!==pending.card))return;
  clearTimeout(timer);
  // 按问题替换的模型打不开时，退回卡片预设的模型，只退一次。
  if(!e.data.ok&&fromQuery&&!fallback&&current?.axiom){
    fallback=true;fromQuery=false;fromAI=false;pending=current.axiom;
    current.view={...current.view,from:'card',axiom:pending};
    if(current.trace)current.trace.view={from:'card',species:pending?.species||''};
    send(pending);
    return;
  }
  waiting=false;
  window.lastAxiomResult=e.data;
  window.actualView=pending;
  store.set({
    viewTrace:'三维：'+(pending?.species||pending?.card||'无')+' · '+(fromAI?'AI 选择':fromQuery?'来自问题':current?'来自卡片':'周期表联动')+(fallback?'（替换失败，已退回）':''),
    status:!e.data.ok?String(e.data.message||e.data.error||'打开失败'):pending&&!pending.species&&pending.card?'知识卡片：'+nameOf(pending.card):fromAI&&!(current?.view?.query_species&&current.view.query_species!==(e.data.state?.species||pending?.species))?'模型：AI 打开 '+nameOf(e.data.state?.species||pending?.species)+(pending?.layers?.length?'，显示'+layerNames(pending.layers).join('、'):'')+(current?.view?.note&&pending?.species?.startsWith('ACID_')?'（'+current.view.note+'）':''):modelStatus(current?.view?.query_species,e.data.state?.species||pending?.species||pending?.card,fromQuery,nameOf)+(current?.view?.note&&pending?.species?.startsWith('ACID_')?'（'+current.view.note+'）':''),
  });
});

// 展示一次诊断结果。renderId 让结果区域整体重建，折叠状态回到初始。
export function render(r,rawQuery=''){
  clearTimeout(timer);waiting=false;
  current=r;
  window.diagnosisResult=r;
  const enhanced3d=resolveEnhanced3D(r,rawQuery);
  const activeRecordId=recordDiagnosis(r,enhanced3d,rawQuery);
  store.set({
    mode:r.mode==='ai'?'AI 诊断':'知识库检索',
    message:r.message||'',
    compact:true,
    result:r,
    enhanced3d,
    activeRecordId,
    renderId:snapshot.renderId+1,
    status:enhanced3d&&!r.axiom&&!r.view?.axiom?('已联动打开：'+enhanced3d.label):'',
    viewTrace:enhanced3d&&!r.axiom&&!r.view?.axiom?('三维：'+enhanced3d.label+' · 联动'):null,
    steps:[],
  });
  if(r.card&&(r.view?.axiom||r.axiom))openModel();
}
