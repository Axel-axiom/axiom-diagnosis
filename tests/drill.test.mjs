import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createServer } from '../server.mjs';
import { generateDrill } from '../drill.mjs';

async function withServer(options, fn) {
  const server = createServer(options);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test('POST /api/drill 返回精选审定变式题（工业工艺 P02-01 与双键 K04-03）', async () => {
  await withServer({ key: '' }, async (base) => {
    for (const cardId of ['P02-01', 'K04-03', 'K08-06']) {
      const res = await fetch(`${base}/api/drill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardId, variantIndex: 0 }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.source, 'local');
      assert.equal(typeof data.stem, 'string');
      assert.equal(data.options.length, 4);
      assert.ok(Number.isInteger(data.answer) && data.answer >= 0 && data.answer <= 3);
      assert.ok(data.rationale.length > 10);
    }
  });
});

test('POST /api/drill 对非预置卡片也能基于审定卡片动态生成 4 选项校验题', async () => {
  await withServer({ key: '' }, async (base) => {
    const res = await fetch(`${base}/api/drill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardId: 'K01-01', variantIndex: 1 }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.source, 'local');
    assert.equal(data.options.length, 4);
    assert.ok(Number.isInteger(data.answer) && data.answer >= 0 && data.answer <= 3);
  });
});

test('POST /api/drill 非法卡片返回 404，无效 JSON 返回 400', async () => {
  await withServer({ key: '' }, async (base) => {
    const r404 = await fetch(`${base}/api/drill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardId: 'NO_SUCH_CARD' }),
    });
    assert.equal(r404.status, 404);

    const r400 = await fetch(`${base}/api/drill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad json',
    });
    assert.equal(r400.status, 400);
  });
});

test('generateDrill 使用模拟 DeepSeek 接口正常命题并在非法返回时自动降级到审定变式库', async () => {
  let mode = 'ok';
  const mock = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      const content =
        mode === 'ok'
          ? JSON.stringify({
              stem: '下列关于 Fe²⁺ 氧化除铁的说法正确的是（  ）',
              options: ['A. 错1', 'B. 正确：先氧化为 Fe³⁺ 在低 pH 沉淀', 'C. 错2', 'D. 错3'],
              answer: 1,
              rationale: 'Fe(OH)₃ 沉淀 pH 远低于 Fe(OH)₂。',
            })
          : '{"broken": true}';
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  const { port } = mock.address();
  const prevAiOff = process.env.AI_OFF;
  delete process.env.AI_OFF;
  try {
    const card = { id: 'P02-01', point: '先氧化除铁调pH', conclusion: '先氧化 Fe²⁺ 为 Fe³⁺' };
    const aiDrill = await generateDrill({ card, key: 'test-key', base: `http://127.0.0.1:${port}` });
    assert.equal(aiDrill.source, 'ai');
    assert.equal(aiDrill.answer, 1);

    mode = 'bad';
    const fallback = await generateDrill({ card, key: 'test-key', base: `http://127.0.0.1:${port}` });
    assert.equal(fallback.source, 'local');
    assert.equal(fallback.options.length, 4);
  } finally {
    if (prevAiOff !== undefined) process.env.AI_OFF = prevAiOff;
    await new Promise((r) => mock.close(r));
  }
});
