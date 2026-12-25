import {useState} from 'react';
import {openModel} from './axiom-bridge.js';
import {markCardRepaired} from './profile-store.js';

const REASONS={CARD_NOT_IN_CANDIDATES:'卡片不在候选中',ERROR_NOT_ON_CARD:'错因不属于该卡片',EXPLANATION_TOO_LONG:'讲解超过 150 字',EXPLANATION_EMPTY:'讲解为空',EXPLANATION_NOT_STRING:'讲解格式不正确',EXPLANATION_HAS_LINK:'讲解含网址',INVALID_CONFIDENCE:'把握程度无效',INVALID_STRUCTURE:'格式不正确',INVALID_ARGUMENTS:'参数格式不正确',QUERY_TOO_SHORT:'检索词太短',LIMIT:'次数已用完',
  HTTP_ERROR:'接口返回错误',NETWORK_ERROR:'网络不可用',TIMEOUT:'超时',ABORTED:'已取消',JSON_PARSE_FAILED:'返回内容无法解析',EMPTY_CONTENT:'返回内容为空',NO_TOOL_CALL:'模型没有调用工具',INVALID_RESPONSE:'返回内容不合规',MAX_ROUNDS:'轮次用完',INVALID_CONFIGURATION:'配置无效'};
const reasonText=r=>REASONS[r]||r||'未知原因';
const CONFIDENCE={high:'高',medium:'中',low:'低'};
const STATUS={unavailable:'本地模式未调用外部模型',invalid:'返回不合规',none:'未找到匹配',ok:'完成'};

function describe(s){
  switch(s.type){
    case 'retrieve':return ['检索知识库',typeof s.top?.[0]?.score==='number'&&s.top[0].score<.12
      ?'知识库中没有相关卡片'
      :'找到 '+s.count+' 张候选卡片'+(s.top?.[0]?'，最相关：'+s.top[0].point:'')];
    case 'thinking':return ['AI 思考','第 '+s.round+' 轮推理与工具选择'];
    case 'search':return ['AI 重新检索',s.ok===false
      ?'search_knowledge'+(s.query?'「'+s.query+'」':'')+' · 被拒绝（'+reasonText(s.reason)+'）'
      :'search_knowledge「'+s.query+'」，新增 '+s.added+' 张卡片'];
    case 'open':return ['AI 打开三维模型',s.ok
      ?'open_3d_model：'+(s.label||s.species)+(s.layer_labels?.length?'，图层：'+s.layer_labels.join('、'):'')+' · 校验通过'
      :'open_3d_model：'+(s.label||s.species||'未知物质')+' · 被拒绝（'+reasonText(s.reason)+'）'];
    case 'submit':return ['AI 提交诊断',s.ok
      ?'submit_diagnosis：'+s.card_id+' / '+s.error_id+(s.confidence?' · 把握'+CONFIDENCE[s.confidence]:'')+' · 校验通过'
      :'submit_diagnosis：校验未通过（'+reasonText(s.reason)+'），退回 AI 修正'];
    default:return [s.type,''];
  }
}

export function AgentSteps({steps,live=false}){
  return <ol className={'agent-steps'+(live?' is-live':'')} aria-live={live?'polite':undefined} aria-atomic={live?'false':undefined}>
    {steps.map((s,i)=>{const [title,detail]=describe(s);const active=live&&i===steps.length-1&&s.type==='thinking';const state=active?'active':s.ok===false?'fail':'ok';
      return <li key={i} className={'agent-step is-'+state}><span className="agent-dot" aria-hidden="true">{state==='fail'?'!':state==='ok'?'✓':''}</span><div><strong>{title}</strong><small>{detail}{active&&<span className="visually-hidden">（进行中）</span>}</small></div></li>;})}
  </ol>;
}

function handleCardSpot(e){
  const el=e.currentTarget;
  const r=el.getBoundingClientRect();
  const x=e.clientX-r.left,y=e.clientY-r.top;
  el.style.setProperty('--mx',`${x.toFixed(1)}px`);
  el.style.setProperty('--my',`${y.toFixed(1)}px`);
  el.style.setProperty('--rx',`${(-((y/r.height-0.5)*2)*2.6).toFixed(2)}deg`);
  el.style.setProperty('--ry',`${(((x/r.width-0.5)*2)*2.6).toFixed(2)}deg`);
}

function handleCardLeave(e){
  const el=e.currentTarget;
  el.style.removeProperty('--mx');
  el.style.removeProperty('--my');
  el.style.setProperty('--rx','0deg');
  el.style.setProperty('--ry','0deg');
}

function Trace({result,viewTrace}){
  const {retrieval,model={},validation={}}=result.trace;
  const first=retrieval?.top?.[0];
  const view=result.view;
  const agent=model.mode==='agent';
  const attempts=Number(model.attempts||0);
  const rounds=Number(model.rounds||0);
  const isLocalOnly=(attempts===0&&rounds===0)||(model.name==='offline'||result.mode==='local'&&attempts===0&&rounds===0);
  const steps=agent?[{type:'retrieve',count:retrieval.top.length,top:retrieval.top.slice(0,1)},...(model.steps||[]).filter(s=>s.type!=='thinking')]:null;
  const issue=Boolean(!isLocalOnly&&(model.agent_fallback||result.trace.view_rejected||!validation.passed||steps?.some(s=>s.ok===false)));
  const summary=agent?'AI 智能体提交依据 · '+steps.length+' 步'+(issue?'':' · 校验通过'):isLocalOnly?'诊断提交依据 · 审定库检索':'诊断提交依据';
  return <details className="trace-card spot-card liquid-glass" style={{'--accent':'#e4e4e7'}} onPointerMove={handleCardSpot} onPointerLeave={handleCardLeave} open={issue||(!agent&&!isLocalOnly)}>
    <summary>
      <span className="trace-sum-text">{summary}</span>
      <span className={'trace-seal '+(validation.passed?'ok':isLocalOnly?'local':'warn')}>
        {validation.passed?'校验通过':isLocalOnly?'审定库直连':'规则兜底'}
      </span>
    </summary>
    {agent&&<AgentSteps steps={steps}/>}
    {model.agent_fallback&&<p className="badge">{'智能体调用出错（'+reasonText(model.agent_fallback.reason)+'），已改用单轮选择'}</p>}
    {result.trace.view_rejected&&<p className="badge">AI 选择的模型与结论无关，已改用规则选择的模型</p>}
    {first&&(
      <details>
        <summary>{'检索依据：候选 '+retrieval.top.length+' 张 · '+first.id+' / '+Number(first.score||0).toFixed(3)}</summary>
        {retrieval.top.map(c=><p key={c.id}>{c.id+' '+c.point+' '+Number(c.score||0).toFixed(3)+' '+(c.tier||'')}</p>)}
      </details>
    )}
    {isLocalOnly?(
      <>
        <p>诊断来源：256 张人工审定知识库（规则与关键词检索）</p>
        <p>模型调用：未调用（当前为离线 / 无密钥模式）</p>
        <p>模型校验：未调用（未触发外部大模型生成）</p>
      </>
    ):(
      <>
        <p>{(agent?'AI 智能体：':'AI 选择：')+(model.name||'deepseek')+' · '+(agent?rounds+' 轮':attempts+' 次')+' · '+(Number(model.latency_ms)||0)+'ms · '+(model.confidence?'把握'+CONFIDENCE[model.confidence]:STATUS[model.status]||model.status||'完成')}</p>
        <p>{'校验：'+(validation.passed?'通过':'未通过（'+reasonText(validation.reason)+'）')}</p>
      </>
    )}
    <p id="view-trace">{viewTrace??'三维：'+(view?.axiom?.species||view?.axiom?.card||'无')+' · '+(view?.from==='ai'?'AI 选择':view?.from==='query'?'来自问题':'来自卡片')}</p>
  </details>;
}

function Section({title,id,order=0,children}){
  return <article id={id} className="result-reveal result-glass-card spot-card liquid-glass" style={{'--reveal-i':order,'--accent':'#e4e4e7'}} onPointerMove={handleCardSpot} onPointerLeave={handleCardLeave}><h3>{title}</h3>{children}</article>;
}

function VariantDrill({result,enhanced3d,queryText,activeRecordId,onOpenProfile}){
  const [loading,setLoading]=useState(false);
  const [drill,setDrill]=useState(null);
  const [variantIdx,setVariantIdx]=useState(0);
  const [picked,setPicked]=useState(null);
  const [repairInfo,setRepairInfo]=useState(null);
  const [errMsg,setErrMsg]=useState('');

  async function fetchDrill(nextIdx=variantIdx){
    if(loading||!result?.card)return;
    setLoading(true);setErrMsg('');setPicked(null);setRepairInfo(null);
    try{
      const res=await fetch('/api/drill',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({cardId:result.card.id,errorId:result.error?.id||null,query:queryText||'',variantIndex:nextIdx}),
      });
      if(!res.ok)throw Error();
      const data=await res.json();
      setDrill(data);
      setVariantIdx(nextIdx+1);
    }catch{
      setErrMsg('变式题生成失败，请重试');
    }finally{
      setLoading(false);
    }
  }

  function chooseOption(idx){
    if(picked!==null||!drill)return;
    setPicked(idx);
    if(idx===drill.answer){
      const info=markCardRepaired(result.card.id,result,enhanced3d,queryText,activeRecordId);
      setRepairInfo(info);
    }
  }

  if(!drill){
    return <div className="drill-launch">
      <p className="drill-hint">看完 3D 现场纠偏后，立即做 1 道同类高考变式题验证是否真掌握——答对后四维错因雷达实时涨分修复。</p>
      <button type="button" className="drill-gen-btn" onClick={()=>fetchDrill(0)} disabled={loading}>
        {loading?'✦ 正在基于审定卡片生成变式题…':'✦ 生成一道同类高考变式巩固题 →'}
      </button>
      {errMsg&&<small className="drill-err">{errMsg}</small>}
    </div>;
  }

  const isCorrect=picked===drill.answer;
  return <div className="drill-box">
    <div className="drill-meta">
      <span className={'drill-src '+(drill.source==='ai'?'ai':'local')}>
        {drill.source==='ai'?'AI 生成变式（仅供参考）':'人工审定变式题库'}
      </span>
      <button type="button" className="drill-next-btn" onClick={()=>fetchDrill(variantIdx)} disabled={loading}>
        {loading?'生成中…':'↻ 换一道变式'}
      </button>
    </div>
    <p className="drill-stem">{drill.stem}</p>
    <div className="drill-options">
      {drill.options.map((opt,idx)=>{
        let cls='drill-opt';
        if(picked!==null){
          if(idx===drill.answer)cls+=' is-correct';
          else if(idx===picked)cls+=' is-wrong';
        }
        return <button key={idx} type="button" className={cls} disabled={picked!==null} onClick={()=>chooseOption(idx)}>
          {opt}
        </button>;
      })}
    </div>
    {picked!==null&&(
      <div className={'drill-feedback '+(isCorrect?'ok':'bad')}>
        <strong>{isCorrect?'✓ 变式验证通过！':'✕ 还不完全准确，再对照解析复盘：'}</strong>
        <p>{drill.rationale}</p>
        {isCorrect&&repairInfo&&(
          <div className="drill-repair-row">
            <span>错因画像「{repairInfo.dimLabel}」已修复：<b>{repairInfo.beforeScore} → {repairInfo.afterScore} 分</b></span>
            {onOpenProfile&&(
              <button type="button" className="drill-radar-btn" onClick={onOpenProfile}>查看雷达图 →</button>
            )}
          </div>
        )}
      </div>
    )}
  </div>;
}

export default function Result({result:r,status,viewTrace,enhanced3d,queryText,activeRecordId,onOpenEnhanced,onOpenLab,onSwitch,onOpenProfile}){
  const hasClassic=Boolean(r.view?.axiom||r.axiom);
  let seq=0;
  return <div id="result">
    {r.trace&&<Trace result={r} viewTrace={viewTrace}/>}
    {r.card&&<>
      {r.trace?.model?.confidence==='low'&&<p className="badge result-reveal" style={{'--reveal-i':0}}>AI 把握较低，可查看其他候选</p>}
      {r.error&&<Section title="错因定位" order={seq++}>
        <h4>{r.error.name}</h4>
        {r.error.candidate&&<span className="badge">候选错因，待审定</span>}
        <p>{r.error.symptom}</p>
        {r.error.correct&&<p>{'正确理解：'+r.error.correct}</p>}
      </Section>}
      {r.explanation&&<Section title="AI 讲解 · AI 生成，供参考" order={seq++}><p className="ai-stream-text">{r.explanation}</p></Section>}
      <Section title={'审定依据 · '+r.card.id} order={seq++}>
        {r.card.tier==='进阶'&&<span className="badge">进阶内容</span>}
        <h4>{r.card.point}</h4>
        <p>{r.card.conclusion}</p>
        <p>{r.card.steps}</p>
      </Section>
      <Section title="三维现场联动" order={seq++}>
        {enhanced3d&&(
          <div className="linked-3d-box">
            <button type="button" className="linked-3d-btn conic-beam-card spot-card tilt-card liquid-glass" style={{'--accent':'#f4f4f6'}} onPointerMove={handleCardSpot} onPointerLeave={handleCardLeave} onClick={()=>onOpenEnhanced?.(enhanced3d)}>
              <span className="linked-3d-tag">{enhanced3d.engine==='process'?'3D 工业数字孪生':'3D 量子轨道动态演示'}</span>
              <strong>{enhanced3d.label}</strong>
              <small>{enhanced3d.badge} · 点击切换现场 →</small>
            </button>
          </div>
        )}
        {hasClassic
          ?<div className="classic-3d-row">
            <button type="button" onClick={()=>{onOpenLab?.();openModel();}}>打开分子 / 晶胞模型</button>
            <p id="model-status">{status}</p>
          </div>
          :(!enhanced3d&&<p>这张卡片暂无对应的三维模型</p>)}
      </Section>
      <Section title="以错出题 · 变式巩固验证" order={seq++}>
        <VariantDrill result={r} enhanced3d={enhanced3d} queryText={queryText} activeRecordId={activeRecordId} onOpenProfile={onOpenProfile}/>
      </Section>
      {r.alternatives?.length>0&&<Section title="换一个" id="alternatives" order={seq++}>
        {r.alternatives.map(c=><button type="button" key={c.id} onClick={()=>onSwitch(c,r)}>{c.point}</button>)}
      </Section>}
    </>}
  </div>;
}
