// Self-contained Knowledge Tree Pre-Diagnosis Resolver inside 0.20 (ZERO cross-version absolute paths!)
// Shares the EXACT same retrieve.mjs, view.mjs, kb.json, kb-process.json and lab3d-resolver.js as 0.20 Workspace!
import { createRetriever } from '../../retrieve.mjs';
import { makeView } from '../../view.mjs';
import { resolveUnifiedTarget } from '../../src/lab3d-resolver.js';
import baseKb from '../../data/kb.json' with { type: 'json' };
import procKb from '../../data/kb-process.json' with { type: 'json' };

const kb = {
  ...baseKb,
  cards: [...(baseKb.cards || []), ...(procKb.cards || [])],
  errors: [...(baseKb.errors || []), ...(procKb.errors || [])],
};

const retriever = createRetriever(kb);

export const SAMPLE_QUERIES = [
  '为什么乙烯双键不能自由旋转，而乙烷单键可以？',
  '工业除铁为什么要先把 Fe²⁺ 氧化成 Fe³⁺ 再调 pH？',
  '面心立方晶胞里有几个原子？我数了14个。',
];

export function preDiagnoseChemistry(query) {
  const q = String(query || '').trim();
  if (!q) return null;
  const candidates = retriever.search(q);
  const top = candidates[0];

  // P0-08 Fix: Out-of-scope / low-score query returns nodeId: null (NEVER lights up root!)
  if (!top || top.score < 0.12) {
    return {
      ok: false,
      query: q,
      nodeId: null,
      target: null,
      message: '未在 256 张人工审定化学知识库中命中相关考点，请尝试输入化学式、分子结构或工业流程问题。',
      suggestions: SAMPLE_QUERIES,
      top: candidates.slice(0, 3).map((x) => ({ id: x.card.id, point: x.card.point, score: x.score })),
    };
  }

  const card = top.card;
  const error = retriever.localError(q, card);
  const view = makeView(q, card.axiom, card);
  const resultPayload = { card, error, view, axiom: card.axiom };
  // P0-07 Fix: Single shared target resolver guarantees 100% parity with Workspace!
  const target = resolveUnifiedTarget(resultPayload, q);

  return {
    ok: true,
    query: q,
    nodeId: target.nodeId,
    target,
    card,
    error,
    view,
    score: top.score,
    top: candidates.slice(0, 3).map((x) => ({ id: x.card.id, point: x.card.point, score: x.score })),
  };
}
