import { packTree } from './pack-tree.mjs';
// Self-contained 3D Knowledge Tree bundler inside 0.20 (zero absolute paths or external project deps!)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const TREE_ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIAG_ROOT = path.resolve(TREE_ROOT, '..');
const OUT_HTML = path.join(DIAG_ROOT, 'public/tree3d/index.html');
fs.mkdirSync(path.dirname(OUT_HTML), { recursive: true });

const jsOut = await build({
  entryPoints: [path.join(TREE_ROOT, 'src/main.js')],
  absWorkingDir: DIAG_ROOT,
  bundle: true,
  format: 'iife',
  minify: true,
  target: 'es2020',
  define: { 'process.env.AI_OFF': '"1"', 'process.env.DEEPSEEK_API_KEY': '""' },
  write: false,
});

const appJs = jsOut.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');
const css = fs.readFileSync(path.join(TREE_ROOT, 'src/style.css'), 'utf8');
const titleFontB64 = fs.readFileSync(path.join(TREE_ROOT, 'assets/noto-serif-sc-title.woff2')).toString('base64');
const glbB64 = packTree(fs.readFileSync(path.join(TREE_ROOT, 'assets/axiom_tree.glb'))).toString('base64');

const embeddedFontCss = `@font-face{font-family:'AXIOMTitleSerif';font-style:normal;font-weight:700;font-display:swap;src:url(data:font/woff2;base64,${titleFontB64}) format('woff2');}`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AXIOM · 高中化学知识导航树</title>
<style>${embeddedFontCss}\n${css}</style>
</head>
<body>
<canvas id="stage"></canvas>

<header class="hud-top">
  <div class="hud-brand">
    <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3 29 26H3Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="m9 21 7-12 7 12M12 17h8" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>
    <strong>AXIOM</strong>
    <span>Lab</span>
  </div>
</header>

<div class="tree-hero-title" id="tree-hero-title" aria-hidden="true">
  <div class="tht-kicker"><i></i><span>AXIOM · FIRST-PRINCIPLES ATLAS</span></div>
  <h1>高中化学知识导航树</h1>
  <p>物有本末，事有终始 · 原子根脉至工业工艺的五阶空间图谱</p>
</div>

<form class="ai-command-bar" id="ai-form" autocomplete="off">
  <div class="ai-input-row">
    <span class="ai-spark" aria-hidden="true">✦</span>
    <input id="ai-query" type="text" placeholder="输入化学问题或错因，检索审定库并点亮枝脉…" />
    <button type="submit" class="ai-go-btn">快速检索 →</button>
  </div>
  <div class="ai-chips">
    <button type="button" class="ai-chip" data-q="为什么乙烯双键不能自由旋转，而乙烷单键可以？">双键旋转</button>
    <button type="button" class="ai-chip" data-q="工业除铁为什么要先把 Fe²⁺ 氧化成 Fe³⁺ 再调 pH？">除铁调pH</button>
    <button type="button" class="ai-chip" data-q="为什么 Cr 的电子排布是 3d⁵4s¹ 而不是 3d⁴4s²？">Cr 3d⁵4s¹</button>
    <button type="button" class="ai-chip" data-q="面心立方晶胞里有几个原子？我数了14个。">晶胞计数</button>
    <span class="ai-badge-seal">256 人工审定卡</span>
  </div>
</form>

<aside class="ai-panel" id="ai-panel" aria-live="polite">
  <div class="ai-panel-head">
    <div class="ai-panel-tags">
      <span class="ai-locus-pill" id="ai-panel-locus">审定库预检索</span>
      <span class="ai-seal-pill" id="ai-panel-seal">256 人工审定卡</span>
    </div>
    <button type="button" class="dc-close" id="ai-panel-close" aria-label="关闭">×</button>
  </div>
  <div id="ai-panel-body"></div>
</aside>

<div id="markers-layer"></div>

<section class="detail-card" id="detail-card" aria-live="polite">
  <div class="dc-head">
    <span class="dc-locus" id="dc-locus"></span>
    <button type="button" class="dc-close" id="dc-close" aria-label="关闭">×</button>
  </div>
  <h2 id="dc-title"></h2>
  <div class="dc-sub" id="dc-sub"></div>
  <p class="dc-desc" id="dc-desc"></p>
  <div class="dc-actions">
    <button type="button" class="dc-cta" id="dc-cta"></button>
    <button type="button" class="dc-reset" id="dc-reset">返回全景</button>
  </div>
</section>

<nav class="hud-dock" id="hud-dock" aria-label="高中化学知识导航树"></nav>
<div class="toast" id="toast"></div>

<script>window.__AXIOM_TREE_GLB_B64__=${JSON.stringify(glbB64)};</script>
<script>${appJs}</script>
</body>
</html>`;

fs.writeFileSync(OUT_HTML, html, 'utf8');
const mb = (fs.statSync(OUT_HTML).size / 1024 / 1024).toFixed(2);
console.log('TREE_020_BUILT:', OUT_HTML, mb + ' MB');

