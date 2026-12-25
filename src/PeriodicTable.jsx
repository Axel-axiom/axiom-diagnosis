import {useMemo,useState} from 'react';
import {ELEMENTS_118,ELEMENT_BY_SYM} from './elements118.js';

const HEAT_MODES=[
  {id:'blocks',label:'能级分区 s/p/d/ds/f',desc:'按构造原理最后填入能级分区；标星为 Cr/Cu 等洪特规则半满/全满特例'},
  {id:'ie1',label:'第一电离能 I₁',desc:'同周期总体递增，高亮 Be>B、N>O、Mg>Al、P>S 四处高考必考反常尖峰'},
  {id:'en',label:'电负性 χ',desc:'鲍林电负性热力图：F (3.98) 居全表之首，直观区分金属性与非金属性边界'},
  {id:'radius',label:'原子半径 & 对角线',desc:'高亮 Li–Mg、Be–Al、B–Si 三组对角线规则与同周期/同主族半径递变'},
];

const BLOCK_STYLES={
  s:{border:'rgba(245,208,138,0.44)',bg:'rgba(245,208,138,0.10)',tag:'s 区'},
  p:{border:'rgba(56,189,248,0.40)',bg:'rgba(56,189,248,0.09)',tag:'p 区'},
  d:{border:'rgba(161,161,170,0.34)',bg:'rgba(255,255,255,0.055)',tag:'d 区'},
  ds:{border:'rgba(45,212,191,0.44)',bg:'rgba(45,212,191,0.10)',tag:'ds 区'},
  f:{border:'rgba(192,132,252,0.36)',bg:'rgba(192,132,252,0.08)',tag:'f 区'},
};

const QUICK_FILTERS=[
  {id:'all',label:'全部 118 元素'},
  {id:'anomaly',label:'洪特特例 (Cr/Cu 等)'},
  {id:'process',label:'工业工艺 3D 联动'},
  {id:'crystal',label:'晶胞 3D 代表'},
  {id:'bonding',label:'轨道 / 分子联动'},
];

function heatColor(mode,el){
  if(mode==='blocks'){
    const s=BLOCK_STYLES[el.block]||BLOCK_STYLES.d;
    return {background:s.bg,borderColor:el.anomaly?'rgba(245,208,138,0.78)':s.border};
  }
  if(mode==='ie1'){
    if(!el.ie1)return {background:'rgba(255,255,255,0.03)',borderColor:'rgba(255,255,255,0.08)'};
    const t=Math.max(0,Math.min(1,(el.ie1-370)/(2372-370)));
    const alpha=(0.06+t*0.36).toFixed(3);
    return {
      background:el.iePeak?`rgba(245,208,138,0.28)`:`rgba(56,189,248,${alpha})`,
      borderColor:el.iePeak?'rgba(245,208,138,0.88)':`rgba(125,211,252,${(0.16+t*0.58).toFixed(2)})`,
    };
  }
  if(mode==='en'){
    if(el.en==null)return {background:'rgba(255,255,255,0.02)',borderColor:'rgba(255,255,255,0.07)'};
    const t=Math.max(0,Math.min(1,(el.en-0.7)/(3.98-0.7)));
    return {
      background:`rgba(${Math.round(45+t*200)},${Math.round(212-t*90)},${Math.round(191-t*60)},${(0.08+t*0.30).toFixed(3)})`,
      borderColor:`rgba(${Math.round(80+t*170)},${Math.round(218-t*70)},${Math.round(200-t*50)},${(0.18+t*0.55).toFixed(2)})`,
    };
  }
  // radius + diagonal rule
  if(el.diagonal){
    return {background:'rgba(245,208,138,0.22)',borderColor:'rgba(245,208,138,0.82)'};
  }
  const t=el.radius?Math.max(0,Math.min(1,(el.radius-31)/(298-31))):0.3;
  return {
    background:`rgba(228,228,231,${(0.04+t*0.22).toFixed(3)})`,
    borderColor:`rgba(255,255,255,${(0.10+t*0.36).toFixed(2)})`,
  };
}

export default function PeriodicTable({onJumpAtom,onJumpBonding,onJumpVsepr,onJumpCrystal,onJumpProcess,onAskAI}){
  const [heatMode,setHeatMode]=useState('blocks');
  const [filter,setFilter]=useState('all');
  const [selectedSym,setSelectedSym]=useState('Fe');

  const selected=ELEMENT_BY_SYM[selectedSym]||ELEMENTS_118[25];
  const modeMeta=HEAT_MODES.find(m=>m.id===heatMode)||HEAT_MODES[0];

  const matchFilter=useMemo(()=>{
    return (el)=>{
      if(filter==='all')return true;
      if(filter==='anomaly')return el.anomaly;
      if(filter==='process')return Boolean(el.links.process);
      if(filter==='crystal')return Boolean(el.links.crystal);
      if(filter==='bonding')return Boolean(el.links.bonding||el.links.vsepr);
      return true;
    };
  },[filter]);

  return <div className="ptable-hub">
    <div className="ptable-top">
      <div className="ptable-modes" role="tablist" aria-label="周期律热力视图">
        {HEAT_MODES.map(m=>(
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={heatMode===m.id}
            className={'pt-mode-btn'+(heatMode===m.id?' active':'')}
            onClick={()=>setHeatMode(m.id)}
          >{m.label}</button>
        ))}
      </div>
      <div className="ptable-filters">
        {QUICK_FILTERS.map(f=>(
          <button
            key={f.id}
            type="button"
            className={'pt-filter-pill'+(filter===f.id?' active':'')}
            onClick={()=>setFilter(f.id)}
          >{f.label}</button>
        ))}
      </div>
    </div>

    <div className="ptable-subbar">
      <span className="ptable-desc">{modeMeta.desc}</span>
      <div className="ptable-legend">
        {heatMode==='blocks'&&Object.entries(BLOCK_STYLES).map(([k,v])=>(
          <span key={k} className="pt-leg"><i style={{background:v.border}}/>{v.tag}</span>
        ))}
        {heatMode==='ie1'&&<span className="pt-leg"><i style={{background:'#f5d08a'}}/>Be/N/Mg/P 反常尖峰</span>}
        {heatMode==='radius'&&<span className="pt-leg"><i style={{background:'#f5d08a'}}/>Li–Mg · Be–Al · B–Si 对角线</span>}
        <span className="pt-leg"><i style={{background:'#2dd4bf'}}/>含 3D 跨引擎联动</span>
      </div>
    </div>

    <div className="ptable-grid-wrap">
      <div className="ptable-grid" role="grid" aria-label="118 号交互元素周期表">
        {/* Lanthanide / Actinide row markers */}
        <div className="pt-series-tag" style={{gridRow:6,gridColumn:3}}>57–71<br/>镧系</div>
        <div className="pt-series-tag" style={{gridRow:7,gridColumn:3}}>89–103<br/>锕系</div>
        <div className="pt-series-rowlabel" style={{gridRow:9,gridColumn:'1 / span 3'}}>镧系 (4f)</div>
        <div className="pt-series-rowlabel" style={{gridRow:10,gridColumn:'1 / span 3'}}>锕系 (5f)</div>

        {ELEMENTS_118.map(el=>{
          const dimmed=!matchFilter(el);
          const isSel=el.sym===selected.sym;
          const st=heatColor(heatMode,el);
          const metricVal=heatMode==='ie1'?(el.ie1||'—'):heatMode==='en'?(el.en!=null?el.en.toFixed(2):'—'):heatMode==='radius'?(el.radius?`${el.radius}`:'—'):el.zh;
          const gRow=el.row<=7?el.row:el.row+1;
          return <button
            key={el.z}
            type="button"
            className={'pt-cell'+(isSel?' is-selected':'')+(dimmed?' is-dim':'')+(el.hasRich3D?' has-3d':'')}
            style={{gridRow:gRow,gridColumn:el.col,...st}}
            onClick={()=>setSelectedSym(el.sym)}
            title={`${el.z} ${el.sym} ${el.zh} · ${el.config}`}
          >
            <span className="pt-z">{el.z}</span>
            {el.anomaly&&heatMode==='blocks'&&<span className="pt-star" title="洪特规则特例">★</span>}
            {el.iePeak&&heatMode==='ie1'&&<span className="pt-star" title="第一电离能反常峰">▲</span>}
            {el.diagonal&&heatMode==='radius'&&<span className="pt-star" title={el.diagonal.pair}>↘</span>}
            <strong className="pt-sym">{el.sym}</strong>
            <span className="pt-sub">{metricVal}</span>
            {el.hasRich3D&&<span className="pt-dot" aria-hidden="true"/>}
          </button>;
        })}
      </div>
    </div>

    <div className="ptable-inspector">
      <div className="pt-hero-tile" style={heatColor('blocks',selected)}>
        <div className="pt-hero-top">
          <span>{selected.z}</span>
          <span>{selected.block} 区</span>
        </div>
        <strong className="pt-hero-sym">{selected.sym}</strong>
        <span className="pt-hero-zh">{selected.zh}</span>
      </div>

      <div className="pt-info-col">
        <div className="pt-info-head">
          <strong>{selected.z} 号元素 · {selected.zh} ({selected.sym})</strong>
          <code className="pt-config">{selected.config}</code>
          {selected.anomaly&&<span className="pt-badge gold">洪特规则特例</span>}
          {selected.iePeak&&<span className="pt-badge gold">I₁ 反常尖峰</span>}
          {selected.diagonal&&<span className="pt-badge cyan">{selected.diagonal.pair} 对角线</span>}
        </div>
        <div className="pt-metrics">
          <span><em>第一电离能 I₁</em><b>{selected.ie1?`${selected.ie1} kJ/mol`:'—'}</b></span>
          <span><em>电负性 χ</em><b>{selected.en!=null?selected.en.toFixed(2):'—'}</b></span>
          <span><em>原子半径 r</em><b>{selected.radius?`${selected.radius} pm`:'—'}</b></span>
        </div>
        <p className="pt-tip">{selected.iePeak||selected.diagonal?.note||selected.examTip}</p>
      </div>

      <div className="pt-actions-col">
        <span className="pt-act-label">一键跨引擎联动 3D 现场</span>
        <div className="pt-act-btns">
          {selected.links.atom&&(
            <button type="button" className="pt-jump-btn" onClick={()=>onJumpAtom(selected.links.atom.species)}>
              ⚛ {selected.links.atom.label} →
            </button>
          )}
          {selected.links.bonding&&(
            <button type="button" className="pt-jump-btn gold" onClick={()=>onJumpBonding(selected.links.bonding)}>
              ✦ {selected.links.bonding.label} →
            </button>
          )}
          {selected.links.vsepr&&(
            <button type="button" className="pt-jump-btn" onClick={()=>onJumpVsepr(selected.links.vsepr.species)}>
              ◈ {selected.links.vsepr.label} →
            </button>
          )}
          {selected.links.crystal&&(
            <button type="button" className="pt-jump-btn" onClick={()=>onJumpCrystal(selected.links.crystal.species)}>
              ❖ {selected.links.crystal.label} →
            </button>
          )}
          {selected.links.process&&(
            <button type="button" className="pt-jump-btn cyan" onClick={()=>onJumpProcess(selected.links.process)}>
              ⚙ {selected.links.process.label} →
            </button>
          )}
          <button
            type="button"
            className="pt-jump-btn ghost"
            onClick={()=>onAskAI(
              selected.anomaly
                ? `为什么 ${selected.sym} 的核外电子排布是 ${selected.config} 而不是常规填充？`
                : selected.iePeak
                  ? `为什么 ${selected.sym} 的第一电离能高于相邻元素？`
                  : selected.links.process
                    ? `高考工业工艺流程中 ${selected.zh}(${selected.sym}) 的核心分离提纯逻辑是什么？`
                    : `${selected.zh}(${selected.sym}) 的核外电子排布与典型结构性质是什么？`
            )}
          >
            ⌕ AI 诊断 {selected.sym} 高频考点
          </button>
        </div>
      </div>
    </div>
  </div>;
}
