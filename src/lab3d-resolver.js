// Unified Cross-Engine Target Resolver shared by BOTH 0.20 Workspace (App.jsx) and 3D Knowledge Tree!
// Guarantees 100% consistency between tree branch highlight, CTA text, and actual opened 3D/Lab engine.

const BONDING_CARD_DEFAULTS = {
  'K04-01': { mode: 'sp_sigma', label: 's–p 头碰头重叠 · 3D 量子电子云' },
  'K04-02': { mode: 'pp_sigma', label: 'σ 键头碰头轴对称 · 3D 量子电子云' },
  'K04-03': { mode: 'double_bond', label: 'π 键肩并肩与旋转限制 · 3D 量子电子云' },
  'K04-04': { mode: 'triple_bond', label: '三键 1σ+2π 空间结构 · 3D 量子电子云' },
  'K04-16': { mode: 'double_bond', label: '乙烯双键 1σ+1π · 3D 量子电子云' },
  'K04-17': { mode: 'triple_bond', label: '乙炔三键 1σ+2π · 3D 量子电子云' },
};

const PROCESS_LABELS = {
  roast_redox: '01 氧化焙烧变价（铬/钒矿）',
  ksp_ph: '02 氧化除铁调pH（Ksp 窗口）',
  precip_complex: '03 沉淀转化配位（PbCl₂ V型曲线）',
  solvent_extract: '04 有机相萃取分离（Co/稀土）',
  noble_potential: '05 电位阶梯贵金属（阳极泥）',
  hydro_distill_ampho: '06 水解精馏两性（Ti/Ge/Ga）',
  lfp_closed_loop: '07 脱嵌逆溶闭环（磷酸铁锂）',
};

const BOND_LABELS = {
  ss_sigma: '01 s–s 头碰头 (σ 键 · H₂)',
  sp_sigma: '02 s–p 头碰头 (σ 键 · HCl)',
  pp_sigma: '03 p–p 头碰头 (σ 键 · Cl₂)',
  pp_pi: '04 p–p 肩并肩 (π 键)',
  double_bond: '05 双键 1σ+1π（不可自由旋转）',
  triple_bond: '06 三键 1σ+2π（正交双 π 键）',
  hybrid_morph: '07 杂化轨道动态演化 (sp / sp² / sp³)',
  delocalized_pi: '08 离域大 π 键量子融合 (苯 Π₆⁶ / CO₃²⁻ Π₄⁶)',
};

const CRYSTAL_SET = new Set([
  'SC', 'BCC', 'FCC', 'NaCl', 'CsCl', 'diamond', 'CaF2', 'ZnS',
  'dryice', 'SiO2', 'hcp', 'graphite', 'V3Si', 'LaBeH8',
]);

const TAB_LABELS = {
  periodic: '118 元素周期表',
  atom: '原子结构实验室',
  bonding: '量子轨道 3D',
  vsepr: '分子空间构型',
  crystal: '三维晶胞实验室',
  process: '工业工艺 3D 工厂',
  demo: '化学交互实验',
  cards: '审定知识卡片',
};

const TAB_TO_TREE_NODE = {
  periodic: 'root',
  atom: 'root',
  bonding: 'trunk',
  vsepr: 'bough_left',
  demo: 'bough_left',
  cards: 'bough_left',
  crystal: 'bough_right',
  process: 'crown',
};

export function tabForSpecies(sp = '', axiom = null) {
  const s = String(sp || '');
  if (!s && axiom?.card) return 'cards';
  if (s.startsWith('el_') || s.startsWith('ion_')) return 'atom';
  if (s.startsWith('demo_')) return 'demo';
  if (CRYSTAL_SET.has(s)) return 'crystal';
  return 'vsepr';
}

export function resolveEnhanced3D(result, rawQuery = '') {
  if (!result || !result.card) return null;
  const card = result.card;
  const q = String(rawQuery || '').normalize('NFKC');

  // 1. Direct Industrial Process Card (P01-01 .. P07-01)
  if (card.lab3d?.engine === 'process') {
    const procId = card.lab3d.process;
    return {
      engine: 'process',
      process: procId,
      label: card.lab3d.label || PROCESS_LABELS[procId] || '工业工艺 3D 数字孪生',
      badge: PROCESS_LABELS[procId] || '3D 工业工艺数字孪生',
      autoSwitch: true,
    };
  }

  // 2. Direct H2 / HCl / Cl2 covalent-bond queries (fixes P0-07: "H2的一对电子是谁在用？" opens H2 s-s sigma 3D, NOT C2H2 VSEPR!)
  const explicitSimpleBondH2 = /(?:^|[^A-Za-z])(?:H2|H₂|氢气)(?:$|[^A-Za-z0-9])/i.test(q) && /共价|电子对|成键|重叠|σ|单键|电子是谁/.test(q);
  const explicitSimpleBondHCl = /(?:^|[^A-Za-z])(?:HCl|氯化氢)(?:$|[^A-Za-z0-9])/i.test(q) && /共价|电子对|成键|重叠|σ/.test(q);
  const explicitSimpleBondCl2 = /(?:^|[^A-Za-z])(?:Cl2|Cl₂|氯气)(?:$|[^A-Za-z0-9])/i.test(q) && /共价|电子对|成键|重叠|σ/.test(q);

  const cardHit = BONDING_CARD_DEFAULTS[card.id];
  const explicitOverlapQuery = /头碰头|肩并肩|轨道重叠|成键方式|不能.*旋转|自由旋转|旋转限制|扭转.*断/.test(q)
    || explicitSimpleBondH2 || explicitSimpleBondHCl || explicitSimpleBondCl2;
  const explicitDelocalQuery = /大π键|大Π键|离域.*π|苯.*π|CO3.*π|碳酸根.*π|Π6|Π4/i.test(q) || /^K08-/.test(card.id);
  const explicitHybridQuery = /杂化轨道|怎么杂化|sp3|sp2|sp杂化|轨道杂化/i.test(q);

  if (cardHit || explicitOverlapQuery || explicitDelocalQuery || explicitHybridQuery) {
    let mode = cardHit?.mode || 'double_bond';
    let anim = 'approach';
    let subType;

    if (explicitSimpleBondH2) {
      mode = 'ss_sigma';
    } else if (explicitSimpleBondHCl) {
      mode = 'sp_sigma';
    } else if (explicitSimpleBondCl2) {
      mode = 'pp_sigma';
    } else if (explicitDelocalQuery) {
      mode = 'delocalized_pi';
      subType = /CO3|碳酸根|Π4/i.test(q) ? 1 : 0;
    } else if (explicitHybridQuery && !explicitOverlapQuery) {
      mode = 'hybrid_morph';
      subType = /sp3/i.test(q) ? 2 : /sp2/i.test(q) ? 1 : /sp(?![23])/i.test(q) ? 0 : 1;
    } else if (/三键|乙炔|C2H2|HC≡CH/i.test(q)) {
      mode = 'triple_bond';
    } else if (/双键|乙烯|C2H4|CH2=CH2/i.test(q)) {
      mode = 'double_bond';
    } else if (/肩并肩|侧向重叠|镜面对称/.test(q) && !/双键|乙烯/.test(q)) {
      mode = 'pp_pi';
    } else if (/s[-–]s|H2|H₂|氢气|1s.*1s/i.test(q)) {
      mode = 'ss_sigma';
    } else if (/s[-–]p|HCl|氯化氢/i.test(q)) {
      mode = 'sp_sigma';
    } else if (/p[-–]p.*头碰头|头碰头.*p|Cl2|Cl₂|氯气|乙烷|单键.*旋转/i.test(q)) {
      mode = 'pp_sigma';
    }

    if (/不能.*旋转|自由旋转|旋转限制|为何.*不可.*转/.test(q)) {
      anim = (mode === 'double_bond' || mode === 'pp_pi') ? 'resist' : 'twist';
    }

    return {
      engine: 'bonding',
      mode,
      anim,
      ...(typeof subType === 'number' ? { subType } : {}),
      label: BOND_LABELS[mode] || cardHit?.label || '共价键轨道重叠 3D 量子演示',
      badge: anim === 'resist' ? '常温受阻回弹 · 264 kJ/mol 能垒' : (BOND_LABELS[mode] || '3D 量子轨道重叠'),
      autoSwitch: explicitOverlapQuery || card.id === 'K04-03' || /^K08-/.test(card.id),
    };
  }

  return null;
}

/**
 * Single source of truth for BOTH Workspace (App.jsx) and 3D Knowledge Tree:
 * Computes the EXACT engine, tab, tree nodeId, species/mode, label, and example note
 * that will actually be opened when navigating from a diagnosis result.
 */
export function resolveUnifiedTarget(result, rawQuery = '') {
  if (!result || !result.card) return null;
  const card = result.card;
  const enh = resolveEnhanced3D(result, rawQuery);
  const ax = result.view?.axiom || result.axiom || null;
  const qSp = result.view?.query_species || '';

  // Priority 1: Auto-switched enhanced 3D engine (process3d or bonding3d)
  if (enh && enh.autoSwitch) {
    const tab = enh.engine === 'process' ? 'process' : 'bonding';
    return {
      cardId: card.id,
      engine: enh.engine,
      tab,
      nodeId: TAB_TO_TREE_NODE[tab],
      species: '',
      mode: enh.engine === 'process' ? enh.process : enh.mode,
      label: enh.label,
      ctaLabel: enh.engine === 'process' ? '工业工艺 3D 工厂' : '量子轨道 3D',
      isExample: false,
      exampleNote: '',
      enhanced3d: enh,
    };
  }

  // Priority 2: Classic AXIOM_Lab.html model / card (atom / vsepr / crystal / demo / cards)
  if (ax && (ax.species || ax.card)) {
    const sp = String(ax.species || '');
    const tab = tabForSpecies(sp, ax);
    const isExample = Boolean(qSp && sp && qSp !== sp && !sp.startsWith('demo_') && !sp.startsWith('ACID_'));
    const exampleNote = isExample ? `以 ${sp} 为教学示例` : '';
    const baseLabel = TAB_LABELS[tab] || '三维化学实验室';
    return {
      cardId: card.id,
      engine: 'lab',
      tab,
      nodeId: TAB_TO_TREE_NODE[tab] || 'bough_left',
      species: sp,
      mode: ax.card || '',
      label: sp ? `${baseLabel} · ${sp}` : baseLabel,
      ctaLabel: isExample ? `${baseLabel}（${exampleNote}）` : baseLabel,
      isExample,
      exampleNote,
      enhanced3d: enh || null,
    };
  }

  // Priority 3: Non-autoSwitch enhanced 3D engine (when no classic axiom model exists)
  if (enh) {
    const tab = enh.engine === 'process' ? 'process' : 'bonding';
    return {
      cardId: card.id,
      engine: enh.engine,
      tab,
      nodeId: TAB_TO_TREE_NODE[tab],
      species: '',
      mode: enh.engine === 'process' ? enh.process : enh.mode,
      label: enh.label,
      ctaLabel: enh.engine === 'process' ? '工业工艺 3D 工厂' : '量子轨道 3D',
      isExample: false,
      exampleNote: '',
      enhanced3d: enh,
    };
  }

  // Priority 4: Pure conceptual card without 3D model -> Knowledge Cards tab, mapped by card chapter to tree node
  const cid = String(card.id || '');
  let nodeId = 'bough_left';
  if (cid.startsWith('P')) nodeId = 'crown';
  else if (/^K(09|10|11)|^H0[23]/.test(cid)) nodeId = 'bough_right';
  else if (/^K0[12]/.test(cid)) nodeId = 'root';
  else if (/^K0[348]/.test(cid)) nodeId = 'trunk';
  return {
    cardId: card.id,
    engine: 'lab',
    tab: 'cards',
    nodeId,
    species: '',
    mode: '',
    label: '审定知识卡片',
    ctaLabel: '审定知识卡片',
    isExample: false,
    exampleNote: '',
    enhanced3d: null,
  };
}

export function buildBondingUrl(spec = {}) {
  const params = new URLSearchParams();
  params.set('embed', '1');
  if (spec.mode) params.set('mode', spec.mode);
  if (spec.anim) params.set('anim', spec.anim);
  if (typeof spec.twistDeg === 'number') params.set('twist', String(spec.twistDeg));
  if (typeof spec.subType === 'number') params.set('sub', String(spec.subType));
  return `bonding3d/index.html?${params.toString()}`;
}

export function buildProcessUrl(spec = {}) {
  const params = new URLSearchParams();
  params.set('embed', '1');
  if (spec.process) params.set('process', spec.process);
  if (typeof spec.stage === 'number') params.set('stage', String(spec.stage));
  if (spec.mode) params.set('mode', spec.mode);
  return `process3d/index.html?${params.toString()}`;
}
