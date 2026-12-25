import {useEffect,useRef,useState} from 'react';
import {mountHeroLiquidCore,mountOptionASky} from './optionA-sky.js';

export const SCALE_STAGES=[
  {
    step:'01',
    id:'atom',
    kind:'module',
    scale:'微观 · 原子尺度',
    title:'原子结构与周期律',
    desc:'构造原理、3d⁵4s¹ 洪特特例、轨道表示式与第一电离能/电负性周期趋势。',
    tags:['电子排布','原子轨道','I₁ 反常峰','对角线规则'],
    cta:'进入原子模块 →',
  },
  {
    step:'02',
    id:'bonding',
    kind:'flagship',
    scale:'微观 · 量子成键与分子',
    title:'量子轨道 3D & 分子构型',
    desc:'13,500 粒子实时波函数演进：σ/π 头碰头肩并肩、sp/sp²/sp³ 杂化形变、苯 Π₆⁶ 大π键与 53 种 VSEPR 构型。',
    tags:['σ/π 重叠','sp/sp²/sp³ 杂化','大π键 Π₆⁶','53 种 VSEPR'],
    cta:'打开量子轨道 3D →',
    secondary:{id:'vsepr',label:'切换 VSEPR 分子 →'},
  },
  {
    step:'03',
    id:'crystal',
    kind:'module',
    scale:'介观 · 三维晶胞计算',
    title:'晶胞结构与空间计算',
    desc:'14 种高考压轴晶胞（含 V₃Si / LaBeH₈）：均摊法明细、z 轴/体对角线投影、四/八面体空隙与分数坐标。',
    tags:['均摊法','配位数','轴向投影','四/八面体空隙'],
    cta:'进入晶胞实验室 →',
  },
  {
    step:'04',
    id:'process',
    kind:'flagship',
    scale:'宏观 · 全液态玻璃数字孪生',
    title:'工业工艺流程 3D 工厂',
    desc:'Blender 全 360° 液态玻璃光学釜体 + 釜内多相动态化学：覆盖百道高考真题提炼的 7 大核心分离母型。',
    tags:['全液态玻璃釜','7 大高考母型','元素流向追踪','21 真题复现'],
    cta:'打开工业工艺 3D →',
  },
];

const QUESTIONS=[
  ['为什么乙烯双键不能自由旋转，而乙烷单键可以？','工业除铁为什么要先把 Fe²⁺ 氧化成 Fe³⁺ 再调 pH？','苯分子的大π键怎么写？'],
  ['PbCl₂ 沉淀为什么加过量 Cl⁻ 反而溶解度先降后升？','面心立方晶胞里有几个原子？我数了14个。','为什么 NH₃ 是三角锥形，而 BF₃ 是平面三角形？'],
  ['铬铁矿氧化焙烧为什么要加纯碱并通入氧气？','为什么 Cr 的电子排布是 3d⁵4s¹ 而不是 3d⁴4s²？','三氟乙酸为什么比乙酸酸性强？'],
];

export function Mark(){
  return <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 29 26H3Z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="m9 21 7-12 7 12M12 17h8" fill="none" stroke="currentColor" strokeWidth="1.4"/></svg>;
}

export function Icon({kind}){
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kind==='search'?<><circle cx="13" cy="13" r="9"/><path d="m20 20 8 8"/></>:kind==='cube'?<><path d="m16 2 13 7v15l-13 7-13-7V9Z M3 9l13 7 13-7 M16 16v15"/></>:kind==='bot'?<><rect x="5" y="11" width="22" height="17" rx="6"/><path d="M16 11V6 M2 17v5 M30 17v5 M12 23h8"/><circle cx="16" cy="4" r="2"/><circle cx="11" cy="17" r="1"/><circle cx="21" cy="17" r="1"/></>:<><path d="m16 2 4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/></>}</svg>;
}

function ScaleArtwork({id}){
  if(id==='atom'){
    return <div className="scale-art-frame" aria-hidden="true">
      <img src="assets/module-atom.svg" alt="" className="scale-art-img"/>
    </div>;
  }
  if(id==='crystal'){
    return <div className="scale-art-frame" aria-hidden="true">
      <img src="assets/module-crystal.svg" alt="" className="scale-art-img"/>
    </div>;
  }
  if(id==='bonding'){
    return <div className="scale-art-frame" aria-hidden="true">
      <svg className="scale-art-svg" viewBox="0 0 112 96" fill="none">
        <defs>
          <radialGradient id="sb-pos" cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92"/>
            <stop offset="45%" stopColor="#7dd3fc" stopOpacity="0.45"/>
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.06"/>
          </radialGradient>
          <radialGradient id="sb-neg" cx="55%" cy="65%" r="65%">
            <stop offset="0%" stopColor="#fff4dc" stopOpacity="0.88"/>
            <stop offset="50%" stopColor="#f5d08a" stopOpacity="0.42"/>
            <stop offset="100%" stopColor="#d97706" stopOpacity="0.05"/>
          </radialGradient>
          <linearGradient id="sb-sigma" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#a1a1aa" stopOpacity="0.22"/>
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.72"/>
            <stop offset="100%" stopColor="#a1a1aa" stopOpacity="0.22"/>
          </linearGradient>
        </defs>
        {/* Mirror nodal plane */}
        <path d="M12 48 L30 37 L100 37 L82 48 Z" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.16)" strokeWidth="0.9" strokeDasharray="3 2"/>
        {/* Twin side-by-side pi orbital lobes */}
        <ellipse cx="38" cy="27" rx="12" ry="17" fill="url(#sb-pos)" stroke="rgba(186,230,253,0.65)" strokeWidth="1.2"/>
        <ellipse cx="74" cy="27" rx="12" ry="17" fill="url(#sb-pos)" stroke="rgba(186,230,253,0.65)" strokeWidth="1.2"/>
        <ellipse cx="38" cy="69" rx="12" ry="17" fill="url(#sb-neg)" stroke="rgba(245,208,138,0.65)" strokeWidth="1.2"/>
        <ellipse cx="74" cy="69" rx="12" ry="17" fill="url(#sb-neg)" stroke="rgba(245,208,138,0.65)" strokeWidth="1.2"/>
        {/* Delocalized pi bridge arcs */}
        <path d="M38 19 C50 13, 62 13, 74 19" stroke="#7dd3fc" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.75"/>
        <path d="M38 77 C50 83, 62 83, 74 77" stroke="#f5d08a" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.75"/>
        {/* Head-on sigma overlap core */}
        <ellipse cx="56" cy="48" rx="22" ry="9.5" fill="url(#sb-sigma)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.2"/>
        {/* Nuclei */}
        <circle cx="38" cy="48" r="4.2" fill="#ffffff" stroke="#f5d08a" strokeWidth="1.3"/>
        <circle cx="74" cy="48" r="4.2" fill="#ffffff" stroke="#f5d08a" strokeWidth="1.3"/>
      </svg>
    </div>;
  }
  return <div className="scale-art-frame" aria-hidden="true">
    <svg className="scale-art-svg" viewBox="0 0 112 96" fill="none">
      <defs>
        <linearGradient id="sp-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28"/>
          <stop offset="35%" stopColor="#7dd3fc" stopOpacity="0.08"/>
          <stop offset="100%" stopColor="#f5d08a" stopOpacity="0.18"/>
        </linearGradient>
        <linearGradient id="sp-gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#b08948"/>
          <stop offset="50%" stopColor="#fff1cc"/>
          <stop offset="100%" stopColor="#c99b52"/>
        </linearGradient>
        <linearGradient id="sp-liq" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.46"/>
          <stop offset="55%" stopColor="#2dd4bf" stopOpacity="0.26"/>
          <stop offset="100%" stopColor="#f5d08a" stopOpacity="0.48"/>
        </linearGradient>
      </defs>
      {/* Side connecting liquid pipes */}
      <path d="M8 38 H32 M80 58 H104" stroke="rgba(125,211,252,0.52)" strokeWidth="2.4" strokeLinecap="round"/>
      <circle cx="20" cy="38" r="2.2" fill="#7dd3fc"/>
      <circle cx="92" cy="58" r="2.2" fill="#f5d08a"/>
      {/* Liquid Glass Vessel Body + Conical Hopper */}
      <path d="M34 25 C34 14, 78 14, 78 25 V58 L62 79 H50 L34 58 Z" fill="url(#sp-glass)" stroke="rgba(255,255,255,0.68)" strokeWidth="1.35"/>
      {/* Internal two-phase optical liquid & reaction particles */}
      <path d="M36 42 H76 V57 L61 77 H51 L36 57 Z" fill="url(#sp-liq)"/>
      <ellipse cx="56" cy="42" rx="20" ry="3.6" fill="rgba(186,230,253,0.45)" stroke="#7dd3fc" strokeWidth="0.9"/>
      <circle cx="47" cy="50" r="2.1" fill="#ffffff" fillOpacity="0.85"/>
      <circle cx="58" cy="55" r="2.5" fill="#f5d08a" fillOpacity="0.9"/>
      <circle cx="65" cy="49" r="1.8" fill="#7dd3fc" fillOpacity="0.9"/>
      <circle cx="53" cy="64" r="2.2" fill="#fff4dc" fillOpacity="0.85"/>
      {/* Specular vertical Apple Liquid Glass light ribbon */}
      <path d="M40 26 V56 L51 72" stroke="rgba(255,255,255,0.52)" strokeWidth="1.8" strokeLinecap="round"/>
      {/* Precision Champagne-Gold Bolted Flanges & Tie Rods */}
      <rect x="29" y="25" width="54" height="4.2" rx="2.1" fill="url(#sp-gold)"/>
      <rect x="29" y="56" width="54" height="4.2" rx="2.1" fill="url(#sp-gold)"/>
      <line x1="31.5" y1="29" x2="31.5" y2="56" stroke="rgba(228,228,231,0.58)" strokeWidth="1.3"/>
      <line x1="80.5" y1="29" x2="80.5" y2="56" stroke="rgba(228,228,231,0.58)" strokeWidth="1.3"/>
      {/* Top motor & pedestal ring */}
      <rect x="50" y="9" width="12" height="7" rx="2" fill="rgba(228,228,231,0.8)" stroke="rgba(255,255,255,0.6)" strokeWidth="0.9"/>
      <ellipse cx="56" cy="84" rx="28" ry="4.5" stroke="rgba(45,212,191,0.55)" strokeWidth="1.2"/>
    </svg>
  </div>;
}

function MiniRadarIcon(){
  return <svg className="res-art-svg" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <polygon points="18,4 32,18 18,32 4,18" stroke="rgba(255,255,255,0.22)" strokeWidth="1.1"/>
    <polygon points="18,10 26,18 18,26 10,18" stroke="rgba(255,255,255,0.16)" strokeWidth="1"/>
    <polygon points="18,7 28,18 18,27 9,18" fill="rgba(245,208,138,0.22)" stroke="#f5d08a" strokeWidth="1.4"/>
    <circle cx="18" cy="7" r="2" fill="#4ade80"/>
    <circle cx="28" cy="18" r="2" fill="#f5d08a"/>
    <circle cx="18" cy="27" r="2" fill="#f5d08a"/>
    <circle cx="9" cy="18" r="2" fill="#7dd3fc"/>
  </svg>;
}

function HeroHorizon(){
  const skyRef=useRef(null);
  const coreRef=useRef(null);
  useEffect(()=>mountOptionASky(skyRef.current,{horizonRatio:0.24,arcRadiusFactor:2.35,starDensity:1.05,glowScale:1.0}),[]);
  useEffect(()=>mountHeroLiquidCore(coreRef.current),[]);
  return <div className="atmosphere option-a-hero" aria-hidden="true">
    <canvas ref={skyRef} className="hero-sky-canvas"/>
    <canvas ref={coreRef} className="hero-liquid-core"/>
  </div>;
}

function makeTiltHandler(maxDeg=3.6){
  return {
    onPointerMove(e){
      const el=e.currentTarget;
      const r=el.getBoundingClientRect();
      const x=e.clientX-r.left;
      const y=e.clientY-r.top;
      const nx=(x/r.width-0.5)*2;
      const ny=(y/r.height-0.5)*2;
      el.style.setProperty('--mx',`${x.toFixed(1)}px`);
      el.style.setProperty('--my',`${y.toFixed(1)}px`);
      el.style.setProperty('--rx',`${(-ny*maxDeg).toFixed(2)}deg`);
      el.style.setProperty('--ry',`${(nx*maxDeg).toFixed(2)}deg`);
    },
    onPointerLeave(e){
      const el=e.currentTarget;
      el.style.removeProperty('--mx');
      el.style.removeProperty('--my');
      el.style.setProperty('--rx','0deg');
      el.style.setProperty('--ry','0deg');
    },
  };
}

const cardTilt=makeTiltHandler(3.4);
const evidenceTilt=makeTiltHandler(2.4);

export default function Welcome({onPeriodic,onModule,onFlagship,onProfile,onExample,ready}){
  const [batch,setBatch]=useState(0);
  return <div className="welcome" id="welcome">
    <div className="welcome-hero">
      <HeroHorizon/>
      <div className="hero-copy">
        <div className="lab-brand">
          <Mark/>
          <strong className="brand-ai">AXIOM LAB</strong>
          <span className="hero-pill">物有本末 · 跨尺度 3D 化学认知诊断平台</span>
        </div>
        <h1><span className="h1-lead">致广大而尽精微，</span><strong className="h1-focus">看见化学本质</strong></h1>
        <p>从周期表总纲、量子轨道演化、分子晶胞计算，到全液态玻璃工业工艺数字孪生——<br className="desktop-break"/>输入错题或化学疑问，AI 智能体定位错因并实时联动三维现场。</p>
      </div>
    </div>

    {/* Master Hub Banner: 118-Element Cross-Engine Periodic Table */}
    <button type="button" className="pt-banner-card spot-card tilt-card liquid-glass" style={{'--accent':'#f5d08a'}} {...cardTilt} onClick={onPeriodic}>
      <div className="pt-banner-left">
        <span className="pt-banner-kicker">全站总纲枢纽 · 118 元素跨引擎联动</span>
        <strong>交互式元素周期表总控台</strong>
        <p>4 维周期律热力图（s/p/d/ds/f 分区 · 第一电离能反常峰 · 电负性 · 对角线规则）— 点击任意元素一键直达原子轨道、分子晶胞或液态玻璃工业工艺 3D。</p>
      </div>
      <div className="pt-banner-right">
        <div className="pt-mini-cells" aria-hidden="true">
          <span className="pmc gold"><b>24</b><i>Cr</i></span>
          <span className="pmc cyan"><b>26</b><i>Fe</i></span>
          <span className="pmc"><b>6</b><i>C</i></span>
          <span className="pmc teal"><b>60</b><i>Nd</i></span>
        </div>
        <span className="pt-banner-cta">进入周期表总控台 →</span>
      </div>
    </button>

    {/* 4-Stage Micro -> Meso -> Macro Progression Matrix WITH Sculpted Visual Artwork */}
    <section className="scale-matrix" aria-label="从微观到宏观四阶实验室">
      {SCALE_STAGES.map(st=>(
        <div
          key={st.id}
          role="button"
          tabIndex={0}
          className={'scale-card spot-card tilt-card liquid-glass'+(st.kind==='module'&&!ready?' is-disabled':'')}
          style={{'--accent':st.step==='04'?'#f5d08a':'#e4e4e7'}}
          {...cardTilt}
          onClick={()=>{
            if(st.kind==='flagship')onFlagship(st.id);
            else if(ready)onModule(st.id);
          }}
          onKeyDown={e=>{
            if(e.key==='Enter'||e.key===' '){
              e.preventDefault();
              if(st.kind==='flagship')onFlagship(st.id);
              else if(ready)onModule(st.id);
            }
          }}
        >
          <div className="scale-card-main">
            <div className="scale-copy">
              <div className="scale-card-top">
                <span className="scale-step">{st.step}</span>
                <span className="scale-kicker">{st.scale}</span>
              </div>
              <strong>{st.title}</strong>
              <p className="scale-desc">{st.desc}</p>
            </div>
            <ScaleArtwork id={st.id}/>
          </div>
          <div className="scale-foot">
            <span className="module-tags">{st.tags.map(t=><span key={t}>{t}</span>)}</span>
            <div className="scale-actions">
              {st.secondary&&(
                <button
                  type="button"
                  className="scale-sub-btn"
                  disabled={!ready}
                  onClick={e=>{e.stopPropagation();if(ready)onModule(st.secondary.id);}}
                >{st.secondary.label}</button>
              )}
              <span className="flagship-cta" aria-hidden="true">{st.cta}</span>
            </div>
          </div>
        </div>
      ))}
    </section>

    {/* Compact Resource & AI Review Strip WITH Mini Sculpted Icons */}
    <div className="resource-strip" aria-label="实验、卡片与错因复盘">
      <button type="button" className="res-pill" disabled={!ready} onClick={()=>onModule('demo')}>
        <img className="res-art-img" src="assets/module-demo.svg" alt=""/>
        <div className="res-text"><span className="res-k">实验与演示</span><b>16 项课本 / 光谱 / 超分子实验</b></div>
        <i aria-hidden="true">→</i>
      </button>
      <button type="button" className="res-pill" disabled={!ready} onClick={()=>onModule('cards')}>
        <img className="res-art-img" src="assets/module-cards.svg" alt=""/>
        <div className="res-text"><span className="res-k">审定知识库</span><b>256 张选必二与工业卡片</b></div>
        <i aria-hidden="true">→</i>
      </button>
      <button type="button" className="res-pill gold" onClick={onProfile}>
        <MiniRadarIcon/>
        <div className="res-text"><span className="res-k">AI 认知闭环</span><b>四维错因画像与变式复盘</b></div>
        <i aria-hidden="true">→</i>
      </button>
    </div>

    <section className="suggestions" aria-label="示例问题">
      <div className="suggestions-title">
        <Icon/><strong>试试这些问题</strong>
        <button type="button" onClick={()=>setBatch((batch+1)%QUESTIONS.length)}><span aria-hidden="true">↻</span> 换一批</button>
      </div>
      <div className="question-row">
        {QUESTIONS[batch].map(q=><button key={q} type="button" onClick={()=>onExample(q)}>{q}<span aria-hidden="true">›</span></button>)}
      </div>
    </section>
  </div>;
}

export function Guide(){
  return <div className="diagnosis-guide" id="diagnosis-guide">
    <ol>
      {[
        ['search','防幻觉知识匹配','基于 256 张人工审定选必二与百道高考工业流程真题库，杜绝大模型幻觉'],
        ['cube','跨尺度 3D 现场复现','自动联动打开周期表、量子轨道演化、分子晶胞或液态玻璃工业工艺现场'],
        ['bot','DeepSeek 智能体闭环','自主检索、错因判断、工具校验并自动沉淀至个人四维错因画像'],
      ].map(([icon,title,copy],i)=>(
        <li key={icon}>
          <span className="step-number">{i+1}</span>
          <span className="step-icon"><Icon kind={icon}/></span>
          <div><strong>{title}</strong><p>{copy}</p></div>
        </li>
      ))}
    </ol>
    <div className="returns spot-card tilt-card liquid-glass evidence-card" style={{'--accent':'#f4f4f6'}} {...evidenceTilt}>
      <div className="evidence-head">
        <strong><span className="led-dot" aria-hidden="true"/>诊断提交依据与输出</strong>
        <span className="evidence-seal">256 张人工审定卡</span>
      </div>
      <div className="evidence-grid">
        {[
          ['精准错因','248 条高频误区'],
          ['知识依据','256 张课程卡片'],
          ['校验轨迹','程序双层拦截'],
          ['变式闭环','雷达实时修复'],
        ].map(([k,v])=>(
          <span className="evidence-pill" key={k}><b>✓</b><span><em>{k}</em><i>{v}</i></span></span>
        ))}
      </div>
      <small>支持 118 元素周期表、σ/π/杂化/大π键 3D、14 晶胞与 7 大液态玻璃工业母型联动。</small>
    </div>
  </div>;
}
