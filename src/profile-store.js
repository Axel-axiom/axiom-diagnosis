// Client-side Cognitive Error-Profile Store (localStorage persistence, demo preview isolated from real records)

const STORAGE_KEY='axiom_cognitive_profile_v1';

export const DIMENSIONS=[
  {id:'atom',label:'原子与周期律',short:'原子周期'},
  {id:'bonding',label:'成键与分子构型',short:'轨道分子'},
  {id:'crystal',label:'晶胞与晶体计算',short:'晶胞计算'},
  {id:'process',label:'宏观工业工艺',short:'工业工艺'},
];

const listeners=new Set();

function safeLoad(){
  try{
    const raw=localStorage.getItem(STORAGE_KEY);
    const parsed=raw?JSON.parse(raw):[];
    return Array.isArray(parsed)?parsed:[];
  }catch{return [];}
}

let realRecords=safeLoad();
let demoPreviewRecords=null; // Non-destructive preview state; never overwrites realRecords!

function emit(){
  for(const fn of listeners)fn();
}

function persist(){
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(realRecords.slice(0,60)));}catch{}
  emit();
}

export function classifyDimension(result,enhanced3d,query=''){
  const cid=String(result?.card?.id||'');
  const q=String(query||'');
  if(enhanced3d?.engine==='process'||/^P\d/.test(cid)||/工艺|焙烧|除铁|萃取|沉淀转化|阳极泥|精馏|磷酸铁锂/.test(q))return 'process';
  if(/^K(09|10|11)|^H0[23]/.test(cid)||/晶胞|均摊|配位数|空隙|分数坐标|投影|面心|体心|NaCl|ZnS|CaF2|金刚石/i.test(q))return 'crystal';
  if(/^K0[12]/.test(cid)||/周期表|电离能|电负性|电子排布|洪特|能级|对角线|原子轨道/.test(q))return 'atom';
  return 'bonding';
}

export function recordDiagnosis(result,enhanced3d,rawQuery=''){
  if(!result||!result.card)return null;
  demoPreviewRecords=null;
  const dim=classifyDimension(result,enhanced3d,rawQuery);
  const cleanQuery=String(rawQuery||'').trim()||result.card.point;
  const errId=result.error?.id||null;
  // P1-06 Fix: Read result.error.correct first (all 248 KB errors use `correct`, not `correction`/`why`)
  const errDesc=result.error?.correct||result.error?.correction||result.error?.why||result.card.conclusion||'';

  // P1-06 Fix: Deduplicate same card + query + errorId WITHOUT wiping an existing repaired state!
  const dupIdx=realRecords.findIndex(r=>r.cardId===result.card.id&&r.query===cleanQuery&&(r.errorId||null)===errId);
  if(dupIdx===0){
    const prev=realRecords[0];
    const updated={
      ...prev,
      ts:Date.now(),
      dim,
      point:result.card.point||prev.point,
      errorTitle:result.error?.name||prev.errorTitle,
      errorDesc:errDesc||prev.errorDesc,
      hasError:Boolean(result.error)||prev.hasError,
      // Never downgrade an already-repaired entry back to false on duplicate re-query!
      repaired:Boolean(prev.repaired),
      repairedTs:prev.repairedTs||null,
      enhanced3d:enhanced3d||prev.enhanced3d||null,
      axiom:result.view?.axiom||result.axiom||prev.axiom||null,
    };
    realRecords=[updated,...realRecords.slice(1)];
    persist();
    return updated.id;
  }

  // If the same card + errorId already exists and was already repaired earlier, preserve repaired status if query matches
  const existingRepaired=realRecords.find(r=>r.cardId===result.card.id&&(r.errorId||null)===errId&&r.query===cleanQuery&&r.repaired);
  const entry={
    id:`${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
    ts:Date.now(),
    dim,
    query:cleanQuery,
    cardId:result.card.id,
    errorId:errId,
    point:result.card.point||result.card.id,
    errorTitle:result.error?.name||result.error?.label||result.error?.misconception||'概念辨析强化',
    errorDesc:errDesc,
    hasError:Boolean(result.error),
    repaired:Boolean(existingRepaired),
    repairedTs:existingRepaired?.repairedTs||null,
    enhanced3d:enhanced3d||null,
    axiom:result.view?.axiom||result.axiom||null,
  };
  realRecords=[entry,...realRecords].slice(0,60);
  persist();
  return entry.id;
}

function buildDemoRecords(){
  const now=Date.now();
  return [
    {
      id:'demo_1',ts:now-3600*1000*18,dim:'bonding',
      query:'为什么乙烯双键不能自由旋转，而乙烷单键可以？',
      cardId:'K04-03',errorId:'E04-03',point:'π 键的侧向重叠与旋转限制',
      errorTitle:'误认为双键可像单键一样绕轴自由旋转',
      errorDesc:'π 键由平行 p 轨道肩并肩重叠形成，扭转会破坏平行重叠（能垒约 264 kJ/mol），常温锁定共平面。',
      hasError:true,repaired:false,
      enhanced3d:{engine:'bonding',mode:'double_bond',anim:'resist',label:'05 双键 1σ+1π（不可自由旋转）'},
      axiom:null,
    },
    {
      id:'demo_2',ts:now-3600*1000*14,dim:'process',
      query:'工业除铁为什么要先把 Fe²⁺ 氧化成 Fe³⁺ 再调 pH？',
      cardId:'P02-01',errorId:'PE02-01',point:'先氧化 Fe²⁺ 为 Fe³⁺ 再调 pH 阶梯除杂（Ksp 沉淀窗口）',
      errorTitle:'未先氧化直接调 pH 除铁',
      errorDesc:'Fe(OH)₂ 完全沉淀 pH > 9，此时 Zn²⁺/Mn²⁺/Ni²⁺ 等目标离子早已共沉淀损失，必先氧化为 Fe³⁺ 在 pH ≈ 3.2 优先沉除。',
      hasError:true,repaired:false,
      enhanced3d:{engine:'process',process:'ksp_ph',stage:1,label:'02 氧化除铁调pH（Ksp 窗口）'},
      axiom:null,
    },
    {
      id:'demo_3',ts:now-3600*1000*9,dim:'crystal',
      query:'面心立方晶胞里有几个原子？我数了14个。',
      cardId:'H02-10',errorId:'EH02-10',point:'晶胞均摊法（顶点 1/8 · 面心 1/2）',
      errorTitle:'直接数可见原子数而未按共享比例均摊',
      errorDesc:'8 个顶点各占 1/8（共 1 个）+ 6 个面心各占 1/2（共 3 个）= 每晶胞净含 4 个原子。',
      hasError:true,repaired:false,
      enhanced3d:null,
      axiom:{species:'FCC',layers:['boundary','shared']},
    },
    {
      id:'demo_4',ts:now-3600*1000*5,dim:'bonding',
      query:'苯分子的大π键怎么写？',
      cardId:'K08-06',errorId:'E08-06',point:'大 π 键记号的上下标含义（苯 Π₆⁶）',
      errorTitle:'混淆大 π 键上下标（轨道数 m 与电子数 n）',
      errorDesc:'下标 m = 参与离域的平行 p 轨道数（6），上标 n = 离域电子总数（6），苯为 Π₆⁶。',
      hasError:true,repaired:false,
      enhanced3d:{engine:'bonding',mode:'delocalized_pi',subType:0,anim:'approach',label:'08 离域大 π 键量子融合 (苯 Π₆⁶)'},
      axiom:{species:'C6H6',layers:['delocalized']},
    },
    {
      id:'demo_5',ts:now-3600*1000*2,dim:'atom',
      query:'为什么 Cr 的电子排布是 [Ar]3d⁵4s¹ 而不是 3d⁴4s²？',
      cardId:'K01-14',errorId:'E01-14',point:'洪特规则特例（3d 半满与全满稳定性）',
      errorTitle:'机械套用能级交错忽略半满/全满特例',
      errorDesc:'Cr（3d⁵4s¹）与 Cu（3d¹⁰4s¹）因 d 轨道半充满/全充满具有更低的交换能与对称性，能量更低更稳定。',
      hasError:true,repaired:false,
      enhanced3d:null,
      axiom:{species:'el_Cr',layers:['orbital_box']},
    },
    {
      id:'demo_6',ts:now-3600*1000*1,dim:'process',
      query:'PbCl₂ 沉淀为什么加过量 Cl⁻ 反而溶解度先降后升？',
      cardId:'P03-01',errorId:'PE03-01',point:'PbCl₂ 溶解度 V 型曲线（同离子效应 vs 配位溶解）',
      errorTitle:'只考虑同离子效应忽略高浓 Cl⁻ 配位平衡',
      errorDesc:'低浓度 Cl⁻ 时抑制溶解；高浓度 Cl⁻ 时生成可溶配离子 [PbCl₄]²⁻，推动沉淀溶解平衡右移。',
      hasError:true,repaired:false,
      enhanced3d:{engine:'process',process:'precip_complex',stage:1,label:'03 沉淀转化配位（PbCl₂ V型曲线）'},
      axiom:null,
    },
  ];
}

// Non-destructive demo preview (P1-06 Fix): never overwrites or wipes persisted realRecords!
export function loadDemoProfile(){
  demoPreviewRecords=buildDemoRecords();
  emit();
}

export function exitDemoProfile(){
  demoPreviewRecords=null;
  emit();
}

export function isDemoPreview(){
  return demoPreviewRecords!==null;
}

export function clearProfile(){
  demoPreviewRecords=null;
  realRecords=[];
  persist();
}

// P1-06 Fix: Repair ONLY the targeted diagnosis record (or matching cardId + errorId), never blindly all historical errors on the card!
export function markCardRepaired(cardId,fallbackResult=null,enhanced3d=null,rawQuery='',targetRecordId=null){
  demoPreviewRecords=null;
  const before=getProfileStats(realRecords);
  const errId=fallbackResult?.error?.id||null;
  let targetDim=null;
  let updated=false;

  // 1. Prefer exact active diagnosis recordId
  if(targetRecordId){
    realRecords=realRecords.map(r=>{
      if(r.id===targetRecordId&&!r.repaired){
        targetDim=r.dim;
        updated=true;
        return {...r,repaired:true,repairedTs:Date.now()};
      }
      if(r.id===targetRecordId&&r.repaired){
        targetDim=r.dim;
        updated=true;
      }
      return r;
    });
  }

  // 2. Fallback: most recent unrepaired entry matching BOTH cardId AND errorId
  if(!updated){
    const idx=realRecords.findIndex(r=>r.cardId===cardId&&!r.repaired&&(r.errorId||null)===errId);
    if(idx>=0){
      const r=realRecords[idx];
      targetDim=r.dim;
      updated=true;
      realRecords=realRecords.map((item,i)=>i===idx?{...item,repaired:true,repairedTs:Date.now()}:item);
    }
  }

  // 3. If no matching entry existed yet, append a repaired record
  if(!updated&&fallbackResult?.card){
    targetDim=classifyDimension(fallbackResult,enhanced3d,rawQuery);
    realRecords=[{
      id:`rep_${Date.now()}`,
      ts:Date.now(),
      dim:targetDim,
      query:String(rawQuery||'').trim()||fallbackResult.card.point,
      cardId:fallbackResult.card.id,
      errorId:errId,
      point:fallbackResult.card.point||fallbackResult.card.id,
      errorTitle:fallbackResult.error?.name||'变式验证巩固',
      errorDesc:fallbackResult.error?.correct||fallbackResult.card.conclusion||'',
      hasError:Boolean(fallbackResult.error),
      repaired:true,
      repairedTs:Date.now(),
      enhanced3d:enhanced3d||null,
      axiom:fallbackResult.view?.axiom||fallbackResult.axiom||null,
    },...realRecords].slice(0,60);
  }
  persist();
  const after=getProfileStats(realRecords);
  const dimId=targetDim||'bonding';
  const b=before.dimList.find(d=>d.id===dimId);
  const a=after.dimList.find(d=>d.id===dimId);
  return {dimId,dimLabel:a?.label||'化学维度',beforeScore:b?.score??76,afterScore:a?.score??90};
}

export function getProfileStats(list=profileStore.get()){
  const byDim={};
  DIMENSIONS.forEach(d=>{byDim[d.id]={id:d.id,label:d.label,short:d.short,total:0,errors:0,repaired:0,score:82};});
  list.forEach(r=>{
    const bucket=byDim[r.dim]||byDim.bonding;
    bucket.total+=1;
    if(r.repaired)bucket.repaired+=1;
    else if(r.hasError)bucket.errors+=1;
  });
  const dimList=DIMENSIONS.map(d=>{
    const b=byDim[d.id];
    const score=b.total===0?76:Math.max(28,Math.min(98,84-b.errors*16+b.repaired*10+(b.total-b.errors-b.repaired)*5));
    return {...b,score};
  });
  const weakest=[...dimList].sort((a,b)=>a.score-b.score)[0];
  const totalErrors=list.filter(r=>r.hasError&&!r.repaired).length;
  const totalRepaired=list.filter(r=>r.repaired).length;
  return {records:list,dimList,weakest,total:list.length,totalErrors,totalRepaired};
}

export const profileStore={
  get:()=>demoPreviewRecords!==null?demoPreviewRecords:realRecords,
  getRealCount:()=>realRecords.length,
  isDemo:()=>demoPreviewRecords!==null,
  subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
};
