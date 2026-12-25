import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { kb, diagnose, createServer, createQuota, root } from '../server.mjs';
import { resolveUnifiedTarget } from '../src/lab3d-resolver.js';
import { preDiagnoseChemistry as treeDiagnose } from '../tree3d-src/src/ai-agent.js';
import {
  profileStore,
  recordDiagnosis,
  markCardRepaired,
  loadDemoProfile,
  exitDemoProfile,
  isDemoPreview,
  clearProfile,
} from '../src/profile-store.js';

test('P0-07: 256-card batch regression — tree and workspace share identical resolved target', async () => {
  assert.equal(kb.cards.length, 256);
  let mismatches = 0;
  let missingTargets = 0;
  for (const card of kb.cards) {
    const q = (card.questions && card.questions[0]) || card.point;
    const treeRes = treeDiagnose(q);
    const wsRes = await diagnose(q, { key: '' });
    assert.ok(treeRes.ok, `Tree missed card ${card.id}: ${q}`);
    assert.equal(treeRes.card.id, wsRes.card.id, `Card mismatch on ${card.id}`);
    const wsTarget = resolveUnifiedTarget(wsRes, q);
    if (!treeRes.target || !wsTarget) {
      missingTargets++;
      continue;
    }
    if (treeRes.target.tab !== wsTarget.tab || treeRes.target.nodeId !== wsTarget.nodeId || treeRes.target.ctaLabel !== wsTarget.ctaLabel) {
      mismatches++;
    }
  }
  assert.equal(missingTargets, 0);
  assert.equal(mismatches, 0);
});

test('P0-07: H2 covalent-bond query maps to H2 ss_sigma quantum orbital, not C2H2 VSEPR', async () => {
  const q = 'H₂的一对电子是谁在用？';
  const treeRes = treeDiagnose(q);
  const wsRes = await diagnose(q, { key: '' });
  const wsTarget = resolveUnifiedTarget(wsRes, q);
  assert.equal(treeRes.ok, true);
  assert.equal(treeRes.target.tab, 'bonding');
  assert.equal(treeRes.target.nodeId, 'trunk');
  assert.equal(treeRes.target.enhanced3d?.mode, 'ss_sigma');
  assert.equal(wsTarget.tab, 'bonding');
  assert.equal(wsTarget.enhanced3d?.mode, 'ss_sigma');
  assert.match(treeRes.target.ctaLabel, /量子轨道 3D/);
});

test('P0-07: delocalized-pi & graphite queries have zero tree/workspace tab divergence', async () => {
  const queries = [
    '连续 p 通道需要检查哪四项？',
    '为什么两个 sp² 碳不一定属于同一共轭体系？',
    '石墨为什么层内能导电？',
    '苯胺的 N 孤电子对为什么不完全局限在 N 上？',
  ];
  for (const q of queries) {
    const treeRes = treeDiagnose(q);
    const wsRes = await diagnose(q, { key: '' });
    const wsTarget = resolveUnifiedTarget(wsRes, q);
    assert.equal(treeRes.ok, true, `Expected hit for: ${q}`);
    assert.equal(treeRes.target.tab, wsTarget.tab, `Tab divergence for: ${q}`);
    assert.equal(treeRes.target.nodeId, wsTarget.nodeId, `Node divergence for: ${q}`);
  }
});

test('P0-08: out-of-scope query returns ok:false and nodeId:null without lighting root', () => {
  const res = treeDiagnose('篮球比赛每队有几个人？');
  assert.equal(res.ok, false);
  assert.equal(res.nodeId, null);
  assert.equal(res.card ?? null, null);
  assert.equal(res.target, null);
});

test('P0-04 & P0-06: /api/card/:id?from=tree inherits card with clean numeric local trace', async (t) => {
  const s = createServer({ key: '' });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  t.after(() => s.close());
  const base = 'http://127.0.0.1:' + s.address().port;
  const res = await fetch(`${base}/api/card/K04-03?from=tree&query=${encodeURIComponent('为什么乙烯双键不能自由旋转')}`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.card.id, 'K04-03');
  assert.equal(data.mode, 'local');
  assert.equal(data.trace.model.attempts, 0);
  assert.equal(data.trace.model.rounds, 0);
  assert.ok(!JSON.stringify(data).includes('undefined'));
});

test('P0-01 & P1-08: static gzip compression works on tree3d/index.html and index.html has inline favicon', async (t) => {
  const s = createServer({ key: '' });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  t.after(() => s.close());
  const port = s.address().port;

  const rawSize = (await readFile(path.join(root, 'public', 'tree3d', 'index.html'))).length;
  const gzRes = await new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: '/tree3d/index.html', headers: { 'Accept-Encoding': 'gzip' } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, bytes: Buffer.concat(chunks).length }));
    }).on('error', reject);
  });
  assert.equal(gzRes.status, 200);
  assert.equal(gzRes.headers['content-encoding'], 'gzip');
  assert.ok(gzRes.bytes < rawSize * 0.45, `Expected gzipped tree < 45% of ${rawSize}, got ${gzRes.bytes}`);

  const idxHtml = await (await fetch(`http://127.0.0.1:${port}/index.html`)).text();
  assert.match(idxHtml, /<link rel="icon"[^>]*href="data:image\/svg\+xml/);
});

test('P1-07: /api/drill rejects mismatched errorId and enforces shared quota', async (t) => {
  let aiCalls = 0;
  let lastBody = '';
  const mockAi = http.createServer(async (req, res) => {
    aiCalls++;
    let body = '';
    for await (const c of req) body += c;
    lastBody = body;
    res.end(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({
            stem: '关于乙烯双键旋转限制，下列说法正确的是？',
            options: ['A. 可自由旋转', 'B. π 键侧向重叠导致室温难以自由旋转', 'C. 仅有 σ 键', 'D. 双键键长大于单键'],
            answer: 1,
            rationale: 'π 键由平行 p 轨道肩并肩重叠形成，扭转会破坏重叠。',
          }),
        },
      }],
    }));
  });
  await new Promise((r) => mockAi.listen(0, '127.0.0.1', r));
  t.after(() => mockAi.close());
  const endpoint = 'http://127.0.0.1:' + mockAi.address().port;

  // Quota cap = 1 call per IP; second drill call must gracefully degrade to local curated drill without hitting AI
  const s = createServer({ key: 'fake-key', endpoint, quota: createQuota({ daily: 1, perIpHour: 1 }) });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  t.after(() => s.close());
  const base = 'http://127.0.0.1:' + s.address().port;

  const foreignErr = kb.errors.find((e) => Array.isArray(e.cards) && !e.cards.includes('K04-03'));
  assert.ok(foreignErr && foreignErr.name, 'Expected a real foreign error in kb.errors');

  const r1 = await (await fetch(`${base}/api/drill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cardId: 'K04-03', errorId: foreignErr.id }), // real mismatched errorId!
  })).json();
  assert.ok(typeof r1.stem === 'string' && Array.isArray(r1.options) && r1.options.length === 4);
  assert.equal(aiCalls, 1);
  assert.ok(!lastBody.includes(foreignErr.name), 'Foreign error name must NOT leak into drill prompt');

  const r2 = await (await fetch(`${base}/api/drill`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cardId: 'K04-03', errorId: '' }),
  })).json();
  assert.ok(typeof r2.stem === 'string' && Array.isArray(r2.options) && r2.options.length === 4);
  assert.equal(r2.source, 'local');
  assert.equal(aiCalls, 1, 'Quota must prevent second AI drill call');
});

test('P1-06: profile-store uses error.correct, preserves repaired on re-query, scopes repair, and isolates demo preview', () => {
  clearProfile();
  const card = kb.cards.find((c) => c.id === 'K04-03');
  const errA = { id: 'E04-03A', name: '误区A', correct: '专项纠偏A：π键平行重叠不能旋转' };
  const errB = { id: 'E04-03B', name: '误区B', correct: '专项纠偏B：σ键可绕轴旋转' };

  const idA = recordDiagnosis({ card, error: errA }, null, '乙烯双键为何不能旋转');
  const idB = recordDiagnosis({ card, error: errB }, null, '乙烷单键为何可旋转');
  assert.ok(idA && idB && idA !== idB);

  const recA = profileStore.get().find((r) => r.id === idA);
  assert.equal(recA.errorDesc, errA.correct);

  // Repair ONLY idB; idA (same card, different errorId) must remain unrepaired!
  markCardRepaired(card.id, { card, error: errB }, null, '乙烷单键为何可旋转', idB);
  const afterRepair = profileStore.get();
  assert.equal(afterRepair.find((r) => r.id === idB).repaired, true);
  assert.equal(afterRepair.find((r) => r.id === idA).repaired, false);

  // Duplicate re-query of idB must NOT wipe repaired back to false!
  recordDiagnosis({ card, error: errB }, null, '乙烷单键为何可旋转');
  assert.equal(profileStore.get().find((r) => r.id === idB).repaired, true);

  // Demo preview must NOT overwrite real records!
  loadDemoProfile();
  assert.equal(isDemoPreview(), true);
  assert.equal(profileStore.get().length, 6);
  exitDemoProfile();
  assert.equal(isDemoPreview(), false);
  assert.equal(profileStore.get().length, 2);
  assert.equal(profileStore.get().find((r) => r.id === idB).repaired, true);

  clearProfile();
});

test('P0-09: standalone builder & tree source contain zero hardcoded user/cross-version paths', async () => {
  const files = [
    path.join(root, 'pack-standalone.mjs'),
    path.join(root, 'tree3d-src', 'build-tree.mjs'),
    path.join(root, 'tree3d-src', 'src', 'ai-agent.js'),
    path.join(root, 'tree3d-src', 'scripts', 'build_tree_glb.py'),
  ];
  for (const f of files) {
    const src = await readFile(f, 'utf8');
    assert.ok(!/(?:[A-Za-z]:[\\/]Users[\\/]|\/Users\/|\/home\/)/i.test(src), `Hardcoded personal home path leaked in ${f}`);
    assert.ok(!src.includes('0.19_国赛'), `Cross-version 0.19 path leaked in ${f}`);
    assert.ok(!src.includes('AXIOM_Lab_物有本末'), `External desktop tree path leaked in ${f}`);
  }
  const readme = await readFile(path.join(root, 'README.md'), 'utf8');
  assert.match(readme, /AI 的使用与团队分工/, 'README.md must include AI usage and team role division section');
  assert.match(readme, /\|\s*队长\s*\|/, 'README.md role table must use clean role labels');
});
