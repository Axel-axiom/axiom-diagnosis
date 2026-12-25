import {useSyncExternalStore} from 'react';
import {clearProfile,exitDemoProfile,getProfileStats,isDemoPreview,loadDemoProfile,profileStore} from './profile-store.js';

function escHtml(s){
  return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

function RadarChart({dimList}){
  const cx=150,cy=105,maxR=60;
  const angles=[-Math.PI/2,0,Math.PI/2,Math.PI];
  const pt=(idx,ratio)=>[
    cx+Math.cos(angles[idx])*maxR*ratio,
    cy+Math.sin(angles[idx])*maxR*ratio,
  ];
  const ringPath=(ratio)=>angles.map((_,i)=>pt(i,ratio).map(v=>v.toFixed(1)).join(',')).join(' ');
  const dataPath=dimList.map((d,i)=>pt(i,Math.max(0.22,d.score/100)).map(v=>v.toFixed(1)).join(',')).join(' ');

  const labelPos=[
    {x:cx,y:cy-maxR-14,anchor:'middle'},
    {x:cx+maxR+10,y:cy+3,anchor:'start'},
    {x:cx,y:cy+maxR+20,anchor:'middle'},
    {x:cx-maxR-10,y:cy+3,anchor:'end'},
  ];

  return <svg className="radar-svg" viewBox="0 0 300 212" aria-label="四维认知掌握雷达图">
    <defs>
      <linearGradient id="ax-radar-fill" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#f5d08a" stopOpacity="0.34"/>
        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.18"/>
      </linearGradient>
    </defs>
    {[0.33,0.66,1.0].map(r=>(
      <polygon key={r} points={ringPath(r)} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="1"/>
    ))}
    {angles.map((_,i)=>{
      const [x,y]=pt(i,1);
      return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(255,255,255,0.12)" strokeWidth="1"/>;
    })}
    <polygon points={dataPath} fill="url(#ax-radar-fill)" stroke="#f5d08a" strokeWidth="1.8" strokeLinejoin="round"/>
    {dimList.map((d,i)=>{
      const [x,y]=pt(i,Math.max(0.22,d.score/100));
      const lp=labelPos[i];
      const isHealed=d.repaired>0&&d.errors===0;
      return <g key={d.id}>
        <circle cx={x} cy={y} r="3.8" fill={isHealed?'#4ade80':'#fff4dc'} stroke={isHealed?'#4ade80':'#f5d08a'} strokeWidth="1.5"/>
        <text x={lp.x} y={lp.y} textAnchor={lp.anchor} fill="#e4e4e7" fontSize="10.5" fontWeight="600">{d.short}</text>
        <text x={lp.x} y={lp.y+12} textAnchor={lp.anchor} fill={isHealed?'#4ade80':'#f5d08a'} fontSize="9.5" fontFamily="monospace">
          {d.score}分 · {d.errors>0?`${d.errors}待修`:d.repaired>0?`✓已修${d.repaired}`:'稳定'}
        </text>
      </g>;
    })}
  </svg>;
}

// P1-05 Fix: Escape all dynamic fields cleanly (zero raw HTML interpolation!)
function exportStudySheet(stats){
  const win=window.open('','_blank','width=820,height=720');
  if(!win)return;
  const rows=stats.records.map((r,i)=>`
    <tr>
      <td>${i+1}</td>
      <td>${escHtml(r.point)}</td>
      <td>${escHtml(r.errorTitle)}</td>
      <td>${escHtml(r.errorDesc)}</td>
    </tr>
  `).join('');
  win.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>AXIOM Lab 化学错因复盘清单</title>
    <style>body{font-family:"Microsoft YaHei UI",sans-serif;padding:28px;color:#111}h1{font-size:20px;margin:0 0 8px}p{color:#444;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}th,td{border:1px solid #d4d4d8;padding:8px 10px;text-align:left;vertical-align:top}th{background:#f4f4f5}</style>
    </head><body>
    <h1>AXIOM Lab · 个人化学认知错因复盘单</h1>
    <p>累计诊断 ${Number(stats.total)||0} 次 · 定位高频错因 ${Number(stats.totalErrors)||0} 处 · 当前最需强化维度：${escHtml(stats.weakest?.label||'—')}</p>
    <table><thead><tr><th>#</th><th>核心知识点</th><th>定位错因</th><th>纠偏依据与本质</th></tr></thead><tbody>${rows||'<tr><td colspan="4">暂无诊断记录</td></tr>'}</tbody></table>
    <script>setTimeout(()=>window.print(),300)<\/script></body></html>`);
  win.document.close();
}

export default function ProfileDrawer({open,onClose,onReplay3D,onReAsk}){
  const list=useSyncExternalStore(profileStore.subscribe,profileStore.get);
  const demoMode=isDemoPreview();
  if(!open)return null;
  const stats=getProfileStats(list);

  return <div className="profile-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="化学认知错因画像">
    <div className="profile-modal" onClick={e=>e.stopPropagation()}>
      <div className="profile-head">
        <div>
          <span className="profile-kicker">
            {demoMode?'DEMO PREVIEW · 示例预览模式（不影响真实记录）':'COGNITIVE PROFILE · 本地隐私持久记录'}
          </span>
          <h2>化学认知错因画像与复盘</h2>
        </div>
        <div className="profile-head-actions">
          {demoMode
            ?<button type="button" className="ws-action-btn ws-tree-btn" onClick={exitDemoProfile}>退出示例预览</button>
            :<button type="button" className="ws-action-btn" onClick={loadDemoProfile}>预览示例画像</button>}
          <button type="button" className="ws-action-btn" onClick={()=>exportStudySheet(stats)} disabled={!stats.total}>导出打印</button>
          {!demoMode&&stats.total>0&&<button type="button" className="ws-action-btn" onClick={clearProfile}>清空</button>}
          <button type="button" className="ws-action-btn" onClick={onClose}>✕ 关闭</button>
        </div>
      </div>

      <div className="profile-body">
        <div className="profile-left">
          <div className="profile-radar-card">
            <RadarChart dimList={stats.dimList}/>
            <div className="profile-kpis">
              <span><em>待修错因</em><b>{stats.totalErrors}</b></span>
              <span><em>变式已修</em><b className="emerald">{stats.totalRepaired}</b></span>
              <span><em>优先攻克</em><b className="gold">{stats.total?stats.weakest.short:'待诊断'}</b></span>
            </div>
          </div>
          <div className="profile-dim-bars">
            {stats.dimList.map(d=>(
              <div className="pdim-row" key={d.id}>
                <div className="pdim-meta"><span>{d.label}</span><b>{d.score} / 100</b></div>
                <div className="pdim-track"><i style={{width:`${d.score}%`}}/></div>
              </div>
            ))}
          </div>
        </div>

        <div className="profile-right">
          <div className="profile-list-head">
            <strong>{demoMode?'示例错因复盘清单':'薄弱错因与 3D 复现清单'} ({stats.total})</strong>
            <span>{demoMode?'当前仅作预览，退出后恢复你的真实诊断记录':'每次提交诊断自动沉淀，支持一键直达对应 3D 现场'}</span>
          </div>
          {stats.total===0?(
            <div className="profile-empty">
              <p>你还没有提交过诊断问题。可以在右侧诊断台输入错题，或点击右上角「预览示例画像」查看四维雷达与 3D 复盘闭环。</p>
              <button type="button" className="pt-jump-btn gold" onClick={loadDemoProfile}>✦ 预览 6 道高频真题示例画像</button>
            </div>
          ):(
            <div className="profile-list">
              {stats.records.map(r=>(
                <article className={'profile-item'+(r.repaired?' is-repaired':'')} key={r.id}>
                  <div className="pi-top">
                    <span className="pi-tag">{stats.dimList.find(d=>d.id===r.dim)?.short||'化学'}</span>
                    <strong>{r.point}</strong>
                    {r.repaired&&<span className="pi-healed">✓ 变式已攻克</span>}
                    <span className="pi-cid">{r.cardId}</span>
                  </div>
                  <div className={'pi-err'+(r.repaired?' healed':'')}>
                    {r.repaired?`已修复错因：${r.errorTitle}`:`错因定位：${r.errorTitle}`}
                  </div>
                  {r.errorDesc&&<p className="pi-desc">{r.errorDesc}</p>}
                  <div className="pi-actions">
                    {(r.enhanced3d||r.axiom)&&(
                      <button type="button" className="pt-jump-btn cyan" onClick={()=>{onReplay3D(r);onClose();}}>
                        ▶ 复现 3D 现场
                      </button>
                    )}
                    <button type="button" className="pt-jump-btn ghost" onClick={()=>{onReAsk(r.query);onClose();}}>
                      ↻ 重新诊断
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  </div>;
}
