import { gzipSync, gunzipSync } from 'node:zlib';
// Self-contained Offline Single-File Bundler for AXIOM Lab 0.20 (zero hardcoded local usernames!)
// Usage: node pack-standalone.mjs [optional_output_path.html]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIAG = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUT = path.resolve(DIAG, '../AXIOM_Lab_0.20_知识之树_免安装单文件演示版.html');
const OUT_HTML = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_OUT;
const TMP_DIR = path.join(os.tmpdir(), 'axiom_020_pack');
fs.mkdirSync(TMP_DIR, { recursive: true });
fs.mkdirSync(path.dirname(OUT_HTML), { recursive: true });

const { build } = await import(pathToFileURL(path.join(DIAG, 'node_modules/esbuild/lib/main.js')).href);

// 1. Offline in-browser API shim (P0-06 Fix: includes attempts:0, rounds:0 + card inheritance error/trace!)
const shimEntry = path.join(TMP_DIR, '_offline_api_shim_entry.mjs');
fs.writeFileSync(shimEntry, `
import { createRetriever } from ${JSON.stringify(path.join(DIAG, 'retrieve.mjs'))};
import { makeView } from ${JSON.stringify(path.join(DIAG, 'view.mjs'))};
import { generateDrill } from ${JSON.stringify(path.join(DIAG, 'drill.mjs'))};
import baseKb from ${JSON.stringify(path.join(DIAG, 'data/kb.json'))};
import procKb from ${JSON.stringify(path.join(DIAG, 'data/kb-process.json'))};

const kb = {
  ...baseKb,
  cards: [...(baseKb.cards || []), ...(procKb.cards || [])],
  errors: [...(baseKb.errors || []), ...(procKb.errors || [])],
};
const retrieve = createRetriever(kb);
const MIN_ALT = 0.12;

function localDiagnose(query) {
  const candidates = retrieve.search(query);
  const top = candidates[0];
  const low = !top || top.score < 0.12;
  const trace = {
    retrieval: {
      top: candidates.map((x) => ({ id: x.card.id, point: x.card.point, score: x.score, tier: x.card.tier })),
    },
    model: { name: 'local-kb', mode: 'local', status: 'unavailable', attempts: 0, rounds: 0, latency_ms: 0, steps: [] },
    validation: { passed: false, reason: null },
    view: { from: 'card', species: '' },
  };
  if (low) {
    return {
      trace,
      view: null,
      mode: 'none',
      card: null,
      error: null,
      explanation: null,
      alternatives: [],
      axiom: null,
      message: '知识库中没有找到对应内容',
    };
  }
  const card = top.card;
  const error = retrieve.localError(query, card);
  const view = makeView(query, card.axiom, card);
  trace.view = { from: view.from, species: view.axiom?.species || '' };
  const alternatives = candidates
    .filter((x) => x.card.id !== card.id && x.score >= Math.max(MIN_ALT, (candidates[0]?.score || 0) * 0.4))
    .slice(0, 2)
    .map((x) => ({ id: x.card.id, point: x.card.point }));
  return {
    trace,
    view,
    mode: 'local',
    card,
    error,
    explanation: null,
    alternatives,
    axiom: card.axiom,
    message: '离线无密钥演示模式：已基于 256 张人工审定知识库完成检索与 3D 联动',
  };
}

function makeJsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

const origFetch = window.fetch ? window.fetch.bind(window) : null;
window.fetch = async function (input, init = {}) {
  const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
  if (urlStr === '/api/status' || urlStr.endsWith('/api/status')) {
    return makeJsonResponse({ ai: false });
  }
  if (urlStr === '/api/diagnose' || urlStr.endsWith('/api/diagnose')) {
    let body = {};
    try { body = JSON.parse(init.body || '{}'); } catch {}
    const q = String(body.query || '').trim();
    if (!q) return makeJsonResponse({ message: '请输入 1–4000 字的问题' }, 400);
    const result = localDiagnose(q);
    const accept = String((init.headers && (init.headers.Accept || init.headers.accept)) || '');
    if (accept.includes('text/event-stream')) {
      const stepEvt = {
        type: 'step',
        step: {
          type: 'retrieve',
          count: result.trace.retrieval.top.length,
          top: result.trace.retrieval.top.slice(0, 3),
        },
      };
      const payload = 'data: ' + JSON.stringify(stepEvt) + '\\n\\n' + 'data: ' + JSON.stringify({ type: 'result', result }) + '\\n\\n';
      return new Response(payload, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
      });
    }
    return makeJsonResponse(result);
  }
  if (urlStr === '/api/drill' || urlStr.endsWith('/api/drill')) {
    let body = {};
    try { body = JSON.parse(init.body || '{}'); } catch {}
    const card = kb.cards.find((c) => c.id === body.cardId);
    if (!card) return makeJsonResponse({ message: '未找到对应审定卡片' }, 404);
    let error = null;
    if (body.errorId) {
      const cand = kb.errors.find((e) => e.id === body.errorId) || null;
      const onCard = cand && (
        (Array.isArray(cand.cards) && cand.cards.includes(card.id))
        || (Array.isArray(card.errors) && card.errors.some((e) => (typeof e === 'string' ? e : e?.id) === cand.id))
        || cand.card_id === card.id
      );
      if (onCard) error = cand;
    }
    const drill = await generateDrill({
      card,
      error,
      query: String(body.query || '').slice(0, 400),
      variantIndex: Number(body.variantIndex || 0),
      key: '',
    });
    return makeJsonResponse(drill);
  }
  if (urlStr.startsWith('/api/card/')) {
    const [pathPart, qs] = urlStr.split('?');
    const id = decodeURIComponent(pathPart.slice('/api/card/'.length));
    const params = new URLSearchParams(qs || '');
    const q = params.get('query') || '';
    const fromTree = params.get('from') === 'tree';
    const card = kb.cards.find((c) => c.id === id);
    if (!card) return makeJsonResponse({}, 404);
    const view = makeView(q, card.axiom, card);
    const error = fromTree ? retrieve.localError(q, card) : null;
    const trace = fromTree ? {
      retrieval: { top: [{ id: card.id, point: card.point, score: 1, tier: card.tier }] },
      model: { name: 'local-kb', mode: 'local', status: 'unavailable', attempts: 0, rounds: 0, latency_ms: 0, steps: [] },
      validation: { passed: false, reason: null },
      view: { from: view.from, species: view.axiom?.species || '' },
    } : undefined;
    return makeJsonResponse({
      ...(trace ? { trace } : {}),
      view,
      mode: 'local',
      card,
      error,
      explanation: null,
      alternatives: [],
      axiom: card.axiom,
      message: fromTree ? '已继承知识导航树审定卡片（离线审定库模式）' : '已切换知识卡片',
    });
  }
  if (origFetch) return origFetch(input, init);
  return makeJsonResponse({ message: 'offline' }, 404);
};
`, 'utf8');

const shimBuild = await build({
  entryPoints: [shimEntry],
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2020',
  write: false,
  define: { 'process.env.AI_OFF': '"1"', 'process.env.DEEPSEEK_API_KEY': '""' },
});
const shimCode = shimBuild.outputFiles[0].text;

// 2. Build standalone React app IIFE (ONLY inlines 4 Welcome SVGs — NO blind origin string replacement!)
const svgDataUris = {};
for (const name of ['module-atom.svg', 'module-crystal.svg', 'module-demo.svg', 'module-cards.svg']) {
  const b64 = fs.readFileSync(path.join(DIAG, 'public/assets', name)).toString('base64');
  svgDataUris['assets/' + name] = 'data:image/svg+xml;base64,' + b64;
}

const appBuild = await build({
  entryPoints: [path.join(DIAG, 'src/main.jsx')],
  absWorkingDir: DIAG,
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2020',
  jsx: 'automatic',
  write: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [
    {
      name: 'standalone-svg-inline',
      setup(b) {
        b.onLoad({ filter: /src[\\/]Welcome\.jsx$/ }, (args) => {
          let code = fs.readFileSync(args.path, 'utf8');
          for (const [rel, uri] of Object.entries(svgDataUris)) {
            code = code.replaceAll(rel, uri);
          }
          return { contents: code, loader: 'jsx' };
        });
      },
    },
  ],
});
const appCode = appBuild.outputFiles[0].text;

// 3. Prepare self-contained HTML payloads for all 4 embedded engines
const treeHtml = fs.readFileSync(path.join(DIAG, 'public/tree3d/index.html'), 'utf8');

let axiomHtml = fs.readFileSync(path.join(DIAG, 'public/axiom/AXIOM_Lab.html'), 'utf8');
axiomHtml = axiomHtml.replace(
  "document.documentElement.classList.add(location.hash.startsWith('#open=')?'ax-launch-skip':location.hash==='#app'?'ax-launch-skip':'ax-launch-pending')",
  "document.documentElement.classList.add('ax-launch-skip')"
);
axiomHtml = axiomHtml.replace('<head>', "<head><script>document.documentElement.classList.add('ax-launch-skip');</script>");

const bondingCss = fs.readFileSync(path.join(DIAG, 'public/bonding3d/assets/app.bundle.css'), 'utf8');
const bondingJs = fs
  .readFileSync(path.join(DIAG, 'public/bonding3d/assets/app.bundle.js'), 'utf8')
  .replaceAll('window.location.search', '(window.__AXIOM_SEARCH__||window.location.search)');
let bondingHtml = fs.readFileSync(path.join(DIAG, 'public/bonding3d/index.html'), 'utf8');
bondingHtml = bondingHtml
  .replace('<link rel="stylesheet" href="./assets/app.bundle.css" />', () => `<style>${bondingCss}</style>`)
  .replace('<script defer src="./assets/app.bundle.js"></script>', () => `<script>${bondingJs.replace(/<\/script>/gi, '<\\/script>')}</script>`);

const processCss = fs.readFileSync(path.join(DIAG, 'public/process3d/assets/app.bundle.css'), 'utf8');
const processJs = fs
  .readFileSync(path.join(DIAG, 'public/process3d/assets/app.bundle.js'), 'utf8')
  .replaceAll('window.location.search', '(window.__AXIOM_SEARCH__||window.location.search)');
let processHtml = fs.readFileSync(path.join(DIAG, 'public/process3d/index.html'), 'utf8');
processHtml = processHtml
  .replace('<link rel="stylesheet" href="./assets/app.bundle.css" />', () => `<style>${processCss}</style>`)
  .replace('<script defer src="./assets/app.bundle.js"></script>', () => `<script>${processJs.replace(/<\/script>/gi, '<\\/script>')}</script>`);

const outerCss = ['style.css', 'ui015.css', 'ui016.css', 'ui019.css']
  .map((f) => fs.readFileSync(path.join(DIAG, 'public', f), 'utf8'))
  .join('\n');

// Deflate frames independently, decode each at first mount.
const inflateBundle=await build({
  stdin:{
    contents:"export { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';",
    resolveDir:DIAG,
  },
  bundle:true, format:'iife', globalName:'FrameCodec', write:false,
  target:'es2020', minify:true, legalComments:'inline'
});
function framePayload(html) {
  const bytes=Buffer.from(html,'utf8');
  const packed=gzipSync(bytes,{level:9});
  if(!gunzipSync(packed).equals(bytes)) throw Error('Invalid embedded frame');
  return packed.toString('base64');
}
const b64Tree=framePayload(treeHtml);
const b64Axiom=framePayload(axiomHtml);
const b64Bonding=framePayload(bondingHtml);
const b64Process=framePayload(processHtml);

const iframeLoaderScript = `
(function(){
  ${inflateBundle.outputFiles[0].text}
  const cache = {};
  function decodeTpl(id) {
    if (cache[id]) return cache[id];
    const el = document.getElementById(id);
    if (!el) return '';
    const bin = atob(el.textContent.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    cache[id] = new TextDecoder('utf-8').decode(FrameCodec.gunzipSync(bytes));
    return cache[id];
  }
  function injectSearch(html, search) {
    const tag = '<script>window.__AXIOM_SEARCH__=' + JSON.stringify(search || '') + ';<' + '/script>';
    return html.replace('<head>', '<head>' + tag);
  }
  function resolveSrcdoc(rawUrl) {
    const s = String(rawUrl || '');
    if (s.includes('tree3d/index.html')) return decodeTpl('tpl-tree3d');
    if (s.includes('axiom/AXIOM_Lab.html')) return decodeTpl('tpl-axiom');
    if (s.includes('bonding3d/index.html')) {
      const qIdx = s.indexOf('?');
      return injectSearch(decodeTpl('tpl-bonding'), qIdx >= 0 ? s.slice(qIdx) : '');
    }
    if (s.includes('process3d/index.html')) {
      const qIdx = s.indexOf('?');
      return injectSearch(decodeTpl('tpl-process'), qIdx >= 0 ? s.slice(qIdx) : '');
    }
    return null;
  }
  const srcDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src');
  const origSetAttr = HTMLIFrameElement.prototype.setAttribute;
  function applyIntercept(el, val) {
    const doc = resolveSrcdoc(val);
    if (doc !== null) {
      if (el.getAttribute('data-virtual-src') === String(val)) return true;
      origSetAttr.call(el, 'data-virtual-src', String(val));
      el.removeAttribute('src');
      el.srcdoc = doc;
      return true;
    }
    return false;
  }
  if (srcDesc && srcDesc.set) {
    Object.defineProperty(HTMLIFrameElement.prototype, 'src', {
      configurable: true,
      enumerable: true,
      get() { return this.getAttribute('data-virtual-src') || srcDesc.get.call(this); },
      set(val) { if (!applyIntercept(this, val)) srcDesc.set.call(this, val); }
    });
  }
  HTMLIFrameElement.prototype.setAttribute = function(name, val) {
    if (String(name).toLowerCase() === 'src') {
      if (applyIntercept(this, val)) return;
    }
    return origSetAttr.call(this, name, val);
  };
})();
`;

const safeInline = (s) => s.replace(/<\/script>/gi, '<\\/script>');

const finalHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AXIOM Lab 0.20 · 高中化学知识导航树 × 跨尺度化学认知诊断平台（免安装单文件演示版）</title>
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23050507'/%3E%3Cpath d='M16 5 27 25H5Z' fill='none' stroke='%23f5d08a' stroke-width='2.2'/%3E%3Cpath d='m10 21 6-10 6 10M12.5 17.5h7' fill='none' stroke='%23fafafa' stroke-width='1.5'/%3E%3C/svg%3E">
<style>${outerCss}</style>
</head>
<body>
<div id="root"></div>
<script type="text/plain" id="tpl-tree3d">${b64Tree}</script>
<script type="text/plain" id="tpl-axiom">${b64Axiom}</script>
<script type="text/plain" id="tpl-bonding">${b64Bonding}</script>
<script type="text/plain" id="tpl-process">${b64Process}</script>
<script>${safeInline(iframeLoaderScript)}</script>
<script>${safeInline(shimCode)}</script>
<script>${safeInline(appCode)}</script>
</body>
</html>`;

fs.writeFileSync(OUT_HTML, finalHtml, 'utf8');
const mb = (fs.statSync(OUT_HTML).size / 1024 / 1024).toFixed(2);
console.log('STANDALONE_020_BUILT:', OUT_HTML, mb + ' MB');
