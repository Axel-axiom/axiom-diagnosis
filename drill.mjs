// Variant Consolidation Drill Generator ("以错出题 · 变式巩固验证")
// Supports real DeepSeek API generation grounded strictly on the audited card + curated offline verified bank.

const CURATED_DRILLS = {
  'K04-03': [
    {
      stem: '下列关于乙烯（CH₂=CH₂）与乙烷（CH₃—CH₃）分子中碳碳键旋转性的判断，正确的是（  ）',
      options: [
        'A. 乙烯中碳碳双键由两个相同的 σ 键组成，因此可以自由旋转',
        'B. 乙烯中 π 键由未杂化 p 轨道“肩并肩”重叠形成，常温下旋转会破坏 π 键重叠，故不能自由旋转',
        'C. 乙烷中 C—C 单键电子云呈镜面对称，常温下同样不能自由旋转',
        'D. 乙烯发生加成反应时，通常优先断裂键能更大的中心 σ 键',
      ],
      answer: 1,
      rationale: 'π 键呈镜面对称，旋转 90° 会使平行 p 轨道正交断键（能垒约 264 kJ/mol），故常温锁定共平面；加成反应优先断 π 留 σ。',
    },
    {
      stem: '2-丁烯（CH₃—CH=CH—CH₃）存在顺反异构体的根本微观原因是（  ）',
      options: [
        'A. 碳碳双键中的 σ 键键长过短，空间位阻极大',
        'B. 双键中的 π 键要求两侧 p 轨道严格平行，常温下无法绕键轴自由旋转',
        'C. 两个甲基之间形成了强分子内氢键',
        'D. 双键碳原子采取了 sp³ 杂化',
      ],
      answer: 1,
      rationale: 'π 键的肩并肩重叠锁定了共平面构型，使双键两侧不同取代基的相对空间位置固定，产生顺反异构。',
    },
  ],
  'K08-06': [
    {
      stem: '碳酸根离子（CO₃²⁻）中中心 C 原子采取 sp² 杂化，其离域大 π 键记号应表示为（  ）',
      options: [
        'A. Π₃⁴（3 中心 4 电子）',
        'B. Π₄⁶（4 中心 6 电子）',
        'C. Π₆⁶（6 中心 6 电子）',
        'D. Π₄⁴（4 中心 4 电子）',
      ],
      answer: 1,
      rationale: '中心 C 提供 1 个平行 p 轨道与 1 电子，3 个 O 共提供 3 个平行 p 轨道与 3+2（负电荷）=5 电子，合计 4 轨道 6 电子，写作 Π₄⁶。',
    },
    {
      stem: '下列关于苯分子大 π 键 Π₆⁶ 的说法中，错误的是（  ）',
      options: [
        'A. 下标 6 表示 6 个碳原子各提供 1 个相互平行的未杂化 2p 轨道',
        'B. 上标 6 表示共有 6 个电子参与离域成键',
        'C. 大 π 键使苯环中 6 条碳碳键键长完全等同，介于单键和双键之间',
        'D. 苯环中每个碳原子均采取 sp³ 杂化，形成立体环状离域云',
      ],
      answer: 3,
      rationale: '形成大 π 键必须共平面并留出平行未杂化 p 轨道，苯环中每个碳原子均采取 sp² 杂化而非 sp³。',
    },
  ],
  'K04-08': [
    {
      stem: 'NH₃ 与 BF₃ 中心原子均直接相连 3 个原子，但 NH₃ 为三角锥形而 BF₃ 为平面三角形，根本原因是（  ）',
      options: [
        'A. N 的电负性小于 B，对成键电子吸引更弱',
        'B. NH₃ 中心 N 上有 1 对孤电子对（AX₃E），而 BF₃ 中心 B 无孤电子对（AX₃）',
        'C. BF₃ 中 B—F 键全部为离子键',
        'D. NH₃ 分子中只存在 π 键',
      ],
      answer: 1,
      rationale: '判断空间构型必须先算价层电子对数：NH₃ 为 3+1=4（四面体 VSEPR 骨架，去掉 1 对孤对呈三角锥形）；BF₃ 为 3+0=3（平面三角形）。',
    },
  ],
  'H02-10': [
    {
      stem: '某金属晶体属于面心立方（FCC）最密堆积，每个晶胞中顶点有 8 个原子、6 个面心各有 1 个原子，则该晶胞实际净含原子数为（  ）',
      options: [
        'A. 14 个',
        'B. 2 个',
        'C. 4 个',
        'D. 8 个',
      ],
      answer: 2,
      rationale: '按三维晶胞均摊法：8 个顶点 × 1/8 = 1，6 个面心 × 1/2 = 3，合计净含 1 + 3 = 4 个原子。',
    },
  ],
  'P01-01': [
    {
      stem: '工业上用铬铁矿（主要成分 FeO·Cr₂O₃）与纯碱（Na₂CO₃）在高温下通入足量空气氧化焙烧，下列说法正确的是（  ）',
      options: [
        'A. 焙烧时 Cr(Ⅲ) 被氧化为可溶性 Na₂CrO₄，Fe(Ⅱ) 同时氧化为难溶 Fe₂O₃ 留于浸渣',
        'B. 加入纯碱仅为了降低熔点，不参与化学反应',
        'C. 若改用密闭隔绝空气焙烧，可显著提高 CrO₄²⁻ 产率',
        'D. 水浸后向滤液加碱调高 pH 可将 CrO₄²⁻ 转化为 Cr₂O₇²⁻',
      ],
      answer: 0,
      rationale: '碱性氧化焙烧需 O₂ 将 Cr(Ⅲ)→Cr(Ⅵ) 生成水溶性 Na₂CrO₄，同时 Fe 转为 Fe₂O₃ 滤除；CrO₄²⁻ 转 Cr₂O₇²⁻ 需加酸（H⁺）而非加碱。',
    },
  ],
  'P02-01': [
    {
      stem: '在软锰矿或硫酸锌浸出液除铁工艺中，必须先加入 H₂O₂ 或 MnO₂ 再调 pH，其核心原因是（  ）',
      options: [
        'A. H₂O₂ 可直接将 Fe²⁺ 还原为铁单质析出',
        'B. Fe(OH)₂ 完全沉淀 pH > 9，此时目标离子 Mn²⁺/Zn²⁺ 早已共沉淀；氧化为 Fe³⁺ 后可在 pH ≈ 3.2 优先完全沉淀',
        'C. Fe³⁺ 的 Ksp 大于 Fe²⁺，更难沉淀',
        'D. 调 pH 时只能加入 NaOH 强碱溶液以加快反应',
      ],
      answer: 1,
      rationale: '利用 Ksp 差异构建安全除杂窗口：先氧化 Fe²⁺→Fe³⁺，再加难溶碳酸盐/氧化物调 pH≈3.2–4.7 沉除 Fe³⁺/Al³⁺ 且保留 Mn²⁺/Zn²⁺。',
    },
  ],
  'P03-01': [
    {
      stem: '向含 PbCl₂ 沉淀的悬浊液中不断加入浓 NaCl 溶液，观察到 PbCl₂ 的溶解度先减小后显著增大，合理的化学解释是（  ）',
      options: [
        'A. 先因温度降低析出，后因 NaCl 水解放热溶解',
        'B. 低浓 Cl⁻ 时同离子效应抑制 PbCl₂ 溶解；高浓 Cl⁻ 时生成可溶配离子 [PbCl₄]²⁻ 推动溶解平衡右移',
        'C. Na⁺ 与 Pb²⁺ 发生了氧化还原反应',
        'D. Cl⁻ 浓度越大，PbCl₂ 的溶度积常数 Ksp 越大',
      ],
      answer: 1,
      rationale: '温度不变 Ksp 不变；低浓 Cl⁻ 主导同离子效应（降），高浓 Cl⁻ 主导配位反应 PbCl₂ + 2Cl⁻ ⇌ [PbCl₄]²⁻（升），构成经典 V 型曲线。',
    },
  ],
  'P04-01': [
    {
      stem: '采用有机萃取剂 HA（如 P507）按 Mⁿ⁺(水) + nHA(有机) ⇌ MAₙ(有机) + nH⁺(水) 提取稀土离子 Nd³⁺，欲将有机相中的 Nd³⁺ 反萃取回水相，应采取的措施是（  ）',
      options: [
        'A. 加入氨水提高水相 pH',
        'B. 加入较浓无机酸降低水相 pH，增大 c(H⁺) 使平衡逆向移动',
        'C. 继续增加有机萃取剂 HA 的用量',
        'D. 加水稀释降低水相酸度',
      ],
      answer: 1,
      rationale: '萃取反应释放 H⁺，因此高 pH 利于正向萃取，加酸增大 c(H⁺) 则推动平衡逆向移动实现反萃取。',
    },
  ],
  'P05-01': [
    {
      stem: '电解精炼粗铜时，阳极泥中富集了 Au、Ag、Pt 等贵金属；工业上常采用“浓盐酸 + NaClO₃”浸出金粉，加入浓盐酸除提供酸性外，最关键的作用是（  ）',
      options: [
        'A. Cl⁻ 与 Au³⁺ 形成极稳定的 [AuCl₄]⁻ 配离子，显著降低 Au 的氧化电极电势',
        'B. 盐酸将 Au 还原为低价态',
        'C. 生成难溶 AuCl₃ 沉淀便于过滤',
        'D. 防止阳极泥发生电解',
      ],
      answer: 0,
      rationale: '配位效应（生成稳定 [AuCl₄]⁻）大幅拉低 φ(Au³⁺/Au)，使原本极惰性的金可被 ClO₃⁻/Cl₂ 氧化浸出。',
    },
  ],
  'P06-01': [
    {
      stem: '从含 Ge 废料中提取高纯 GeCl₄（沸点 83.1 ℃，极易水解）时，酸浸与精馏过程均须加入浓盐酸，其核心目的是（  ）',
      options: [
        'A. 提高 GeCl₄ 的沸点以便结晶',
        'B. 增大 c(H⁺) 与 c(Cl⁻)，抑制 GeCl₄ 水解平衡右移并利于低温精馏提纯',
        'C. 将 Ge(Ⅳ) 还原为 Ge 单质',
        'D. 使 SiO₂ 完全溶解进入滤液',
      ],
      answer: 1,
      rationale: 'GeCl₄ + 2H₂O ⇌ GeO₂↓ + 4HCl，高浓盐酸通过同离子效应抑制水解，再利用其低沸点精馏与高沸点杂质高效分离。',
    },
  ],
  'P07-01': [
    {
      stem: '废旧磷酸铁锂（LiFePO₄）正极材料回收中，采用“H₂SO₄ + H₂O₂”选择性脱锂浸出后，将富锂液加 Na₂CO₃ 沉锂时通常采用“加热煮沸并趁热过滤”，原因是（  ）',
      options: [
        'A. Li₂CO₃ 溶解度随温度升高而减小，趁热过滤可减少 Li₂CO₃ 溶解损失',
        'B. 防止 FePO₄ 在低温下溶解',
        'C. 加快 H₂O₂ 的分解放氧',
        'D. 促进 Na₂SO₄ 在高温下先析出',
      ],
      answer: 0,
      rationale: 'Li₂CO₃ 具有反常负溶解度温度系数（越热越难溶），加热浓缩并趁热过滤可显著提高锂回收率与纯度。',
    },
  ],
};

function buildLocalFallbackDrill(card, error, variantIndex = 0) {
  const pool = CURATED_DRILLS[card?.id];
  if (pool && pool.length) {
    return { source: 'local', ...pool[variantIndex % pool.length] };
  }
  const point = card?.point || '化学核心概念';
  const conclusion = (card?.conclusion || '需依据微观结构与定量条件综合判断。').slice(0, 78);
  const wrongA = (error?.symptom || `忽略前提条件，直接凭表面现象对「${point}」作单一推断`).slice(0, 68);
  const wrongB = `认为「${point}」仅取决于原子序数大小，与电子排布或空间排布无关`;
  const wrongC = `将「${point}」的微观本质与宏观实验条件割裂，直接套用特例结论`;

  const rawOptions = [
    { text: conclusion, ok: true },
    { text: wrongA, ok: false },
    { text: wrongB, ok: false },
    { text: wrongC, ok: false },
  ];
  // Deterministic rotation so correct option isn't always A
  const shift = (String(card?.id || 'X').charCodeAt(0) + variantIndex) % 4;
  const rotated = rawOptions.map((_, i) => rawOptions[(i + shift) % 4]);
  const letters = ['A', 'B', 'C', 'D'];
  const answer = rotated.findIndex((x) => x.ok);
  return {
    source: 'local',
    stem: `围绕「${point}」的核心判断，下列说法最符合化学本质的是（  ）`,
    options: rotated.map((x, i) => `${letters[i]}. ${x.text}`),
    answer,
    rationale: error?.correct ? `纠偏要点：${error.correct}` : `核心依据：${card?.conclusion || ''}`,
  };
}

export async function generateDrill({ card, error, query = '', variantIndex = 0, key, base, model, signal } = {}) {
  const apiKey = key ?? process.env.DEEPSEEK_API_KEY;
  if (!apiKey || process.env.AI_OFF === '1') {
    return buildLocalFallbackDrill(card, error, variantIndex);
  }

  const endpoint = `${(base || process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, '')}/chat/completions`;
  const modelName = model || process.env.DEEPSEEK_MODEL || 'deepseek-flash';
  const prompt = [
    '你是资深高考化学命题专家。请严格依据下方【审定卡片】与【学生错因】，命制 1 道高质量高考同类变式单选题（4 个选项 A/B/C/D，仅 1 个正确）。',
    '严禁编造卡片之外的错误化学事实；若涉及化学式请使用规范上下标（如 Fe²⁺、CO₃²⁻、Π₆⁶）。',
    `【审定卡片】${card.id}｜${card.point}\n结论：${card.conclusion}\n步骤：${card.steps || ''}`,
    error ? `【学生错因】${error.name}：${error.symptom}（正确理解：${error.correct || ''}）` : '',
    query ? `【学生原题】${query}` : '',
    '请仅返回严格 JSON（不要 markdown 围栏）：{"stem":"题干","options":["A. ...","B. ...","C. ...","D. ..."],"answer":0,"rationale":"不超过110字精炼解析"}',
  ].filter(Boolean).join('\n');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    if (signal) signal.addEventListener('abort', () => controller.abort(), { once: true });
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: modelName,
        response_format: { type: 'json_object' },
        thinking: { type: 'disabled' },
        max_tokens: 900,
        messages: [
          { role: 'system', content: '只输出合法 JSON 对象，确保化学事实严谨无幻觉。' },
          { role: 'user', content: prompt },
        ],
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return buildLocalFallbackDrill(card, error, variantIndex);
    const data = await res.json();
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = JSON.parse(cleaned);
    let ans = parsed?.answer;
    if (typeof ans === 'string') {
      const idx = ['A', 'B', 'C', 'D'].indexOf(ans.trim().toUpperCase().slice(0, 1));
      if (idx >= 0) ans = idx;
      else if (/^[0-3]$/.test(ans.trim())) ans = Number(ans.trim());
    }
    if (
      typeof parsed?.stem === 'string' &&
      Array.isArray(parsed?.options) &&
      parsed.options.length === 4 &&
      Number.isInteger(ans) &&
      ans >= 0 &&
      ans <= 3 &&
      typeof parsed.rationale === 'string'
    ) {
      return {
        source: 'ai',
        stem: parsed.stem.trim(),
        options: parsed.options.map((o) => String(o).trim()),
        answer: ans,
        rationale: parsed.rationale.trim(),
      };
    }
  } catch {}
  return buildLocalFallbackDrill(card, error, variantIndex);
}
