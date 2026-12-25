import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import anchorsData from './tree-anchors.json';
import { preDiagnoseChemistry } from './ai-agent.js';

// ============================================================================
// Secure Parent-Window PostMessage Helper (HTTP same-origin; srcdoc/file safe)
// ============================================================================
const PARENT_ORIGIN =
  window.location.origin && window.location.origin !== 'null' && !window.location.origin.startsWith('file:')
    ? window.location.origin
    : '*';

function postToParent(payload) {
  if (window.parent && window.parent !== window) {
    try {
      window.parent.postMessage({ source: 'AXIOM_TREE', ...payload }, PARENT_ORIGIN);
    } catch {
      try {
        window.parent.postMessage({ source: 'AXIOM_TREE', ...payload }, '*');
      } catch {}
    }
  }
}

// ============================================================================
// Procedural Cinema Textures (Baked Once at Startup)
// ============================================================================
function createBarkTextures() {
  const w = 1024, h = 768;
  const cColor = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cColor.width = cBump.width = w;
  cColor.height = cBump.height = h;
  const ctxC = cColor.getContext('2d');
  const ctxB = cBump.getContext('2d');

  ctxC.fillStyle = '#36383f';
  ctxC.fillRect(0, 0, w, h);
  ctxB.fillStyle = '#686868';
  ctxB.fillRect(0, 0, w, h);

  let seed = 202612;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  for (let i = 0; i < 1200; i++) {
    const x0 = rand() * w;
    const width = .8 + rand() * 4.15;
    const isCrest = rand() > 0.44;
    const amp = 3.4 + rand() * 9.8;
    const freq = (1 + Math.floor(rand() * 3)) * Math.PI * 2;
    const phase = rand() * Math.PI * 2;

    const drawStroke = (ctx, color, lw) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let y = -16; y <= h + 16; y += 16) {
        const x = x0 + Math.sin((y / h) * freq + phase) * amp
          + 10*Math.sin((y/h)*6.283185+x0*.01841) + 2*Math.cos((y/h)*18.84956+x0*.043);
        if (y === -16) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    if (isCrest) {
      const lum = Math.round(145 + rand() * 88);
      const warm = Math.round(rand() * 6);
      drawStroke(ctxC, `rgba(${Math.min(255, lum + warm)}, ${Math.min(255, lum + warm * 0.6)}, ${Math.min(255, lum + 5)}, 0.44)`, width);
      const bLum = Math.round(182 + rand() * 68);
      drawStroke(ctxB, `rgba(${bLum}, ${bLum}, ${bLum}, 0.56)`, width);
    } else {
      const lum = Math.round(8 + rand() * 18);
      drawStroke(ctxC, `rgba(${lum}, ${lum + 1}, ${lum + 4}, 0.76)`, width * 1.15);
      const bLum = Math.round(6 + rand() * 28);
      drawStroke(ctxB, `rgba(${bLum}, ${bLum}, ${bLum}, 0.68)`, width * 1.15);
    }
  }

  const map = new THREE.CanvasTexture(cColor);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function createBotanicalBlossomAtlas() {
  const atlasSize = 1024;
  const tile = 512;
  const c = document.createElement('canvas');
  c.width = c.height = atlasSize;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, atlasSize, atlasSize);

  const drawFlower = (cx, cy, r, col, alpha, rot, petals = 5) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = col;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    for (let p = 0; p < petals; p++) {
      const a = (p / petals) * Math.PI * 2;
      const px = Math.cos(a) * r * 0.52;
      const py = Math.sin(a) * r * 0.52;
      ctx.moveTo(px + r * 0.52, py);
      ctx.ellipse(px, py, r * 0.79, r * 0.24, a, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  };

  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const ox = tx * tile;
      const oy = ty * tile;
      let seed = 77113 + tx * 9137 + ty * 31991;
      const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, tile, tile);
      ctx.clip();

      ctx.strokeStyle = 'rgba(26, 22, 24, 0.72)';
      ctx.lineCap = 'round';
      const stemX = ox + tile * (0.48 + (rand() - 0.5) * 0.06);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(stemX, oy + tile * 0.86);
      ctx.quadraticCurveTo(stemX + (rand() - 0.5) * 32, oy + tile * 0.58, ox + tile * 0.5, oy + tile * 0.34);
      ctx.stroke();

      const lobes = [
        [0.50, 0.30, 0.19], [0.31, 0.38, 0.18], [0.69, 0.38, 0.18],
        [0.20, 0.52, 0.15], [0.80, 0.52, 0.15], [0.42, 0.50, 0.18],
        [0.59, 0.50, 0.18], [0.32, 0.62, 0.14], [0.68, 0.62, 0.14],
      ].map(([x, y, r]) => [
        x + (rand() - 0.5) * 0.06,
        y + (rand() - 0.5) * 0.05,
        r * (0.92 + rand() * 0.18),
      ]);

      ctx.lineWidth = 1.8;
      for (let i = 0; i < 5; i++) {
        const [lx, ly] = lobes[i];
        ctx.beginPath();
        ctx.moveTo(stemX, oy + tile * 0.64);
        ctx.quadraticCurveTo(ox + tile * 0.5, oy + tile * 0.50, ox + lx * tile, oy + ly * tile);
        ctx.stroke();
      }

      for (const [lx, ly, lr] of lobes) {
        const cx = ox + lx * tile;
        const cy = oy + ly * tile + tile * 0.032;
        const rad = lr * tile * 0.90;
        for (let i = 0; i < 22; i++) {
          const a = rand() * Math.PI * 2;
          const d = Math.pow(rand(), 0.62) * rad;
          const px = cx + Math.cos(a) * d;
          const py = cy + Math.sin(a) * d * 0.78;
          const fr = 6.2 + rand() * 8.2;
          const lum = Math.round(92 + rand() * 42);
          drawFlower(px, py, fr, `rgb(${lum + 5},${lum + 2},${lum})`, 0.90, rand() * Math.PI, 5);
        }
      }

      for (const [lx, ly, lr] of lobes) {
        const cx = ox + lx * tile;
        const cy = oy + ly * tile;
        const rad = lr * tile * 1.06;
        for (let i = 0; i < 42; i++) {
          const a = rand() * Math.PI * 2;
          const d = Math.pow(rand(), 0.58) * rad;
          const px = cx + Math.cos(a) * d;
          const py = cy + Math.sin(a) * d * 0.80;
          const localTop = Math.max(0, Math.min(1, 0.56 - (py - cy) / (rad * 1.3)));
          const globalTop = Math.max(0, Math.min(1, 1.0 - ((py - oy) / tile) * 1.06));
          const lit = localTop * 0.54 + globalTop * 0.46;
          const lum = Math.round(154 + lit * 86);
          const fr = (4.6 + rand() * 7.4) * (1.0 - 0.24 * (d / rad));
          drawFlower(px, py, fr, `rgb(${Math.min(255, lum + 5)},${Math.min(255, lum + 3)},${Math.min(255, lum + 1)})`, 0.88 + rand() * 0.12, rand() * Math.PI, 5);
        }
      }

      for (const [lx, ly, lr] of lobes) {
        const cx = ox + lx * tile;
        const cy = oy + ly * tile - tile * 0.02;
        const rad = lr * tile * 1.18;
        for (let i = 0; i < 28; i++) {
          const a = rand() * Math.PI * 2;
          const d = (0.34 + rand() * 0.66) * rad;
          const px = cx + Math.cos(a) * d;
          const py = cy + Math.sin(a) * d * 0.78;
          if (px < ox + 14 || px > ox + tile - 14 || py < oy + 14 || py > oy + tile - 14) continue;
          const topness = Math.max(0, Math.min(1, 1.0 - ((py - oy) / tile) * 1.10));
          const lum = Math.round(196 + topness * 46);
          const fr = 3.0 + rand() * 5.0;
          drawFlower(px, py, fr, `rgb(${Math.min(255, lum + 3)},${Math.min(255, lum + 2)},${lum})`, 0.80 + rand() * 0.20, rand() * Math.PI, 5);
        }
      }

      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

function createTileableCloudTexture() {
  const s = 256;
  const data = new Uint8Array(s * s * 4);

  const noiseTables = new Map();
  const hash2 = (ix, iy, p) => {
    const x = ((ix % p) + p) % p;
    const y = ((iy % p) + p) % p;
    let lut=noiseTables.get(p);
    if (!lut) {
      lut=Float32Array.from({length:p*p},(_,i)=>{
        const k=Math.sin((i%p)*127.1+Math.floor(i/p)*311.7+p*19.3)*43758.5453123;
        return k-Math.floor(k);
      });
      noiseTables.set(p,lut);
    }
    return lut[x+y*p];
  };

  const pNoise = (u, v, period) => {
    const x = u * period;
    const y = v * period;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, period);
    const b = hash2(ix + 1, iy, period);
    const c = hash2(ix, iy + 1, period);
    const d = hash2(ix + 1, iy + 1, period);
    return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
  };

  const hField = new Float32Array(s * s);
  const dField = new Float32Array(s * s);

  for (let y = 0; y < s; y++) {
    const v = y / s;
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const wx = (pNoise(u + 0.13, v + 0.41, 4) - 0.5) * 0.14;
      const wy = (pNoise(u + 0.67, v + 0.22, 4) - 0.5) * 0.14;
      const uu = u + wx;
      const vv = v + wy;

      let macro =
        0.50 * pNoise(uu, vv, 4) +
        0.28 * pNoise(uu, vv, 8) +
        0.14 * pNoise(uu, vv, 16) +
        0.08 * pNoise(uu, vv, 32);
      macro = Math.pow(Math.max(0, Math.min(1, (macro - 0.14) / 0.74)), 0.92);

      const fine =
        0.55 * pNoise(u + wy * 0.6, v - wx * 0.6, 12) +
        0.30 * pNoise(u, v, 24) +
        0.15 * pNoise(u, v, 48);

      hField[y * s + x] = macro;
      dField[y * s + x] = fine;
    }
  }

  for (let y = 0; y < s; y++) {
    const ym = (y - 2 + s) % s;
    const yp = (y + 2) % s;
    for (let x = 0; x < s; x++) {
      const xm = (x - 2 + s) % s;
      const xp = (x + 2) % s;
      const idx = y * s + x;
      const h = hField[idx];
      const f = dField[idx];
      const dx = (hField[y * s + xp] - hField[y * s + xm]) * 2.4;
      const dy = (hField[yp * s + x] - hField[ym * s + x]) * 2.4;
      const o = idx * 4;
      data[o + 0] = Math.round(Math.max(0, Math.min(1, h)) * 255);
      data[o + 1] = Math.round(Math.max(0, Math.min(1, f)) * 255);
      data[o + 2] = Math.round(Math.max(0, Math.min(1, dx * 0.5 + 0.5)) * 255);
      data[o + 3] = Math.round(Math.max(0, Math.min(1, dy * 0.5 + 0.5)) * 255);
    }
  }

  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// Safe WebGL Bootstrap (P0-01 Fix: catches WebGL context failure cleanly!)
// ============================================================================
const canvas = document.getElementById('stage');
let liteMode = false;
// Limit the multi-pass render target, including on 4K projectors.
const getDpr = () => {
  const pixels = Math.max(1,innerWidth * innerHeight);
  return Math.min(devicePixelRatio || 1, liteMode ? 1 : 1.5,
    Math.sqrt((liteMode ? 1550000 : 2250000) / pixels));
};

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
} catch (err) {
  console.error('AXIOM_TREE_WEBGL_FAIL:', err);
  postToParent({ action: 'tree_error', reason: 'webgl' });
}

if (!renderer) {
  // Minimal fallback DOM notice inside iframe while parent automatically transitions to Workspace
  const notice = document.createElement('div');
  notice.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#040406;color:#d4d4d8;font-size:14px;z-index:99;padding:24px;text-align:center;';
  notice.textContent = '当前环境未启用 WebGL，正在自动切换至全站化学工作台…';
  document.body.appendChild(notice);
} else {
  initTreeApp(renderer);
}

function initTreeApp(renderer) {
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    postToParent({ action: 'tree_error', reason: 'context_lost' });
  });

  const halfFloat=renderer.extensions.has('EXT_color_buffer_float');
  if(!halfFloat)liteMode=true;
  renderer.setPixelRatio(getDpr());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020203);


  // Responsive overview framing (P1-01 & P1-A Fix: 390x844 mobile & 768x1024 iPad portrait keep all 5 nodes cleanly clear of plaque!)
  function computeOverviewPose(w, h) {
    const aspect = w / Math.max(1, h);
    if (aspect < 0.68) {
      // Narrow portrait mobile (e.g. 390x844): widen FOV & pull camera back so horizontal span fits 100%!
      const zDist = THREE.MathUtils.clamp(14.0 / Math.max(0.42, aspect) * 0.78, 17.5, 25.0);
      return { fov: 44, pos: [0.25, 1.32, zDist], tgt: [0.35, 1.28, 0.0] };
    }
    if (aspect < 0.96) {
      // Portrait tablet / split-screen (e.g. 768x1024, aspect 0.75): lower camera target Y slightly so tree lifts cleanly above lower-left plaque!
      return { fov: 42, pos: [0.18, 1.05, 18.8], tgt: [0.26, 0.98, 0.0] };
    }
    if (aspect < 1.15) {
      return { fov: 40, pos: [0.15, 1.25, 17.2], tgt: [0.24, 1.42, 0.0] };
    }
    const distance = THREE.MathUtils.clamp(21.84 / aspect, 11.8, 15.3);
    return { fov: 36, pos: [-0.22, 1.88, distance], tgt: [-0.22, 1.42, 0.0] };
  }

  const initPose = computeOverviewPose(window.innerWidth, window.innerHeight);
  const camera = new THREE.PerspectiveCamera(initPose.fov, window.innerWidth / window.innerHeight, 0.1, 140);
  const DEFAULT_CAM_POS = new THREE.Vector3(...initPose.pos);
  const DEFAULT_CAM_TARGET = new THREE.Vector3(...initPose.tgt);
  camera.position.copy(DEFAULT_CAM_POS);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(DEFAULT_CAM_TARGET);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.enablePan = false;
  controls.minDistance = 4.2;
  controls.maxDistance = 28.0;
  controls.minPolarAngle = Math.PI * 0.22;
  controls.maxPolarAngle = Math.PI * 0.56;
  controls.rotateSpeed = 0.62;
  controls.zoomSpeed = 0.75;

  // One distant source above the left edge, shared by bark, crown and shafts.
  const sunDir = new THREE.Vector3(-.64, 1, -.42).normalize();
  const pool = new THREE.Vector3(-2.03,-1.48,1.75);

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(72, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uSunDir: { value: sunDir } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float y = d.y;
          vec3 zenithCol   = vec3(0.002, 0.002, 0.003);
          vec3 lowDark     = vec3(0.014, 0.015, 0.019);
          vec3 horizonMist = vec3(0.24,0.232,0.24);

          float horizonBand = exp(-pow(abs(y + 0.092) * 12.5, 2.0));
          float lowerFill   = (1.-smoothstep(-.24,-.04,y)) * .32;
          float midFade     = (1.-smoothstep(-.04,.16,y));

          vec3 col = mix(zenithCol, lowDark, midFade * 0.85);
          col = mix(col, horizonMist, clamp(horizonBand * 0.90 + lowerFill, 0.0, 1.0));

          float sunAlign = max(0.0, dot(d, uSunDir));
          float leftBias = (1.-smoothstep(-.75,.20,d.x));
          float warmHorizon = horizonBand * leftBias * 0.15;
          float sunWash = pow(sunAlign,3.5)*.17 + pow(sunAlign,12.)*.52;
          sunWash+=smoothstep(.08,.45,y)*smoothstep(.13,.62,-d.x)*.26;
          col += vec3(1.0, 0.78, 0.42) * (sunWash + warmHorizon);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(skyDome);

  const renderTarget = new THREE.WebGLRenderTarget(
    Math.floor(window.innerWidth * getDpr()),
    Math.floor(window.innerHeight * getDpr()),
    { type: halfFloat?THREE.HalfFloatType:THREE.UnsignedByteType }
  );
  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(1); // Width and height already include device scale.
  composer.addPass(new RenderPass(scene, camera));

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
    0.31,
    0.50,
    1.06
  );
  composer.addPass(bloomPass);
  bloomPass.setSize(window.innerWidth * 0.5,window.innerHeight * 0.5);

  const ditherPass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      varying vec2 vUv;
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        vec2 d = vUv - 0.5;
        float vig = smoothstep(1.14, 0.38, length(d * vec2(1.02, 1.12)));
        c.rgb *= mix(0.84, 1.0, vig);
        c.rgb += (ign(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5) / 255.0;
        gl_FragColor = c;
      }
    `,
  });
  composer.addPass(ditherPass);

  // ============================================================================
  // Shared Vein + Restrained Matte-Silver Carbon Bark + Terrain Shaders
  // ============================================================================
  const veinUniforms = {
    uTime: { value: 0 },
    uFocusMin: { value: 0.0 },
    uFocusMax: { value: 1.0 },
    uFocusBoost: { value: 0.0 },
    uSurgeT: { value: -1.0 },

  };

  // Share focus and diagnosis highlights between the inlaid roots and the branch mesh.
  const goldLighting = /* glsl */ `
    uniform float uFocusMin, uFocusMax, uFocusBoost, uSurgeT;
    float goldLight(float u) {
      float focus=smoothstep(uFocusMin-.08,uFocusMin+.02,u)
                 *(1.-smoothstep(uFocusMax-.02,uFocusMax+.08,u));
      float surge=1.-smoothstep(.0,.13,abs(u-uSurgeT));
      return 1.+.16*focus*uFocusBoost+.58*surge;
    }
  `;
  const goldVeinMaterial = new THREE.ShaderMaterial({
    uniforms: veinUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      ${goldLighting}
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float facing=abs(dot(normalize(vNormalW),normalize(vViewDir)));
        float gleam=.72+.28*sin(53.*vUv.x);
        vec3 metal=mix(vec3(1.28,.49,.115),vec3(2.12,1.06,.48),facing*gleam);
        // Let the metal emerge gradually from the bark at the branch junctions.
        float taper=smoothstep(.60,.684,vUv.x)*(1.-smoothstep(.91,1.,vUv.x));
        gl_FragColor=vec4(mix(vec3(.29,.172,.078),metal*goldLight(vUv.x),taper),1.);
      }
    `,
  });

  // Both quality settings share a small lighting model so the palette
  // stays the same on machines without half-float render targets.
  const barkTex = createBarkTextures();
  function timber(cliff) {
    return new THREE.ShaderMaterial({
      uniforms:{...veinUniforms,uSunDir:{value:sunDir},
        uBark:{value:barkTex.map},uGrain:{value:barkTex.bumpMap},uCliff:{value:cliff}},
      vertexShader: `
        attribute vec4 color;
        varying vec3 P,N,meta;
        varying vec2 st;
        void main(){
          P=(modelMatrix*vec4(position,1.)).xyz;
          N=normal; meta=color.rgb; st=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        }`,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform sampler2D uBark,uGrain;

        uniform bool uCliff;
        varying vec3 P,N,meta;
        varying vec2 st;
        ${goldLighting}
        // Shade the halo in the bark pass so it also works in lite mode.
        vec3 inlay(vec3 wood, float offset, float width, float u, float mask) {
          float dist=abs(offset)/width;
          float aa=clamp(fwidth(offset)/width,.14,1.85);
          float core=1.-smoothstep(.68-.47*aa,1.01+.61*aa,dist);
          float halo=exp2(-.78*dist);
          float gleam=.5+.5*sin(62.*u+1.25*sin(19.*u));
          float light=goldLight(u);
          vec3 warm=wood+vec3(1.,.39,.065)*halo*(.73+.45*gleam)*light;
          vec3 wire=mix(vec3(1.7,.83,.28),vec3(2.5,1.44,.68),gleam);
          return mix(wood,mix(warm,wire*light,core),mask);
        }
        void main(){
          vec3 V=normalize(cameraPosition-P);
          vec3 L=uSunDir;
          vec3 n=normalize(N);
          float grain=texture2D(uGrain,st*vec2(1.74,.56)).r;
          vec2 surface=st+vec2((grain-.5)*.006,0.);
          float g=texture2D(uGrain,surface).r;
          float base=texture2D(uBark,surface).r;
          float ridge=smoothstep(.08,.92,meta.r);
          float face=clamp(dot(n,V),0.,1.);
          float edge=pow(1.-face,2.3);
          float diffuse=clamp(dot(n,L)*.6+.47,0.,1.);
          float light=pow(max(0.,dot(n,normalize(V+L))),12.);
          float spec=pow(max(0.,dot(n,normalize(V+vec3(.3,.81,.46)))),17.);
          float stria=texture2D(uGrain,vec2(surface.x*3.13+.013*sin(st.y*12.+st.x*11.),st.y*.62)).r;
          float fiber=(.31+.8*g+.67*base+.34*grain)*(.71+.63*stria);
          float fissures=smoothstep(.14,.39,stria+.22*grain);
          fiber*=.82+.21*fissures;
          float shaft=exp(-.46*pow(abs(P.x+.64*P.y+2.98),2.));
          float reflected=.54+.36*diffuse+.29*edge+.31*light;
          float h=P.y;
          float wash=smoothstep(.25,.92,diffuse)*smoothstep(-.64,2.3,h);
          vec3 wood=mix(vec3(.063,.056,.052),vec3(.235,.225,.224),ridge);
          vec3 sheen=vec3(.36,.36,.38)*spec+vec3(.54,.497,.46)*light;
          vec3 col=wood*(.54+diffuse*.99) + sheen*(.19+.83*ridge)*(.78+.42*stria);
          col+=vec3(.425,.392,.342)*edge*(.22+.9*diffuse);
          col*=fiber*mix(vec3(1.),vec3(1.17,1.055,.94),wash);
          col+=vec3(.43,.29,.145)*shaft*(.11+diffuse*diffuse+.48*edge)*mix(.28,1.,smoothstep(-.55,.65,h));
          col+=vec3(.083,.053,.023)*meta.g*reflected;
          if(!uCliff && meta.b>.90){
            float line=st.x-.183-.029*sin(st.y*2.47+2.);
            col=col*(.16+.24*ridge)+vec3(.019,.018,.021);
            float fade=1.-smoothstep(1.62,2.63,st.y);
            col=inlay(col,line,.0036,.106*st.y,fade);
            col=mix(col,vec3(.55,.522,.508),smoothstep(-1.19,-.25,P.x)*(1.-smoothstep(-1.7,-1.09,h)));
          }else if(!uCliff){
            float path=1.59+.64*sin(h*1.89-.76)+.072*sin(h*9.6)-1.0*pow(max(0.,.31-h),2.);
            float mask=smoothstep(.12,.32,P.z)*smoothstep(-1.31,-.86,h)*(1.-smoothstep(1.85,2.39,h));

            float rootMix=1.-smoothstep(-.92,-.6,h);
            float signedRoot=(-.735+.24*P.x+.039*sin(P.x*5.))-P.y;
            float offset=mix((P.x-path)/(1.+max(0.,-h)*1.85),signedRoot,rootMix);
            mask=mix(mask,smoothstep(.48,.93,P.z)*smoothstep(-2.35,-1.24,P.x)*(1.-smoothstep(-.66,-.33,h)),rootMix);
            float u=mix(.37+.146*h,.265+.043*P.x,rootMix);
            col=inlay(col,offset,.012,u,mask*(meta.b>.79?0.:1.));
            float root=1.-smoothstep(-.46,.03,h);
            col*=mix(1.,.55+.29*diffuse+.24*stria,root);
            col+=root*vec3(.159,.133,.112)*pow(diffuse,4.)*(.38+ridge)*(.4+grain);
            float fog=1.-smoothstep(-1.67,-.97,h+.12*(grain-.5));
            col=mix(col,vec3(.61,.576,.558),fog*.9);
          }else{
            vec2 rockUv=vec2(.24*P.x-.19*P.y,.31*P.y+.2*P.z);
            float fissure=texture2D(uGrain,rockUv).r*texture2D(uGrain,rockUv.yx*1.31).r;
            col=vec3(.017,.018,.023)+vec3(.15,.16,.18)*(.17+1.26*fissure)*(.12+diffuse+light)*(.4+1.4*texture2D(uGrain,rockUv*4.7+fissure*.08).r);
          }
          gl_FragColor=vec4(col,1.);
        }`
    });
  }
  const barkMaterial=timber(false);
  const foregroundCliffMaterial=timber(true);

  // Tapered buttresses close the seams where the original roots meet.
  const roots=[];
  function buttress(path,radius,front=false,spine=false,arch=false) {
    const curve=new THREE.CatmullRomCurve3(path.map(p=>new THREE.Vector3(...p)));
    const n=front||spine?88:arch?52:40,m=front||spine?48:arch?28:20;
    const geo=new THREE.TubeGeometry(curve,n,1,m,false);
    const {position:p,uv}=geo.attributes, meta=[];
    for(let j=0;j<=n;j++){
      const t=j/n, mid=curve.getPointAt(t);
      for(let i=0;i<=m;i++){
        const a=i/m,k=j*(m+1)+i;
        const twist=a*9+t*1.89+.19*Math.sin(t*13+a*6.283);
        const flute=.69*Math.sin(twist*Math.PI*2)+.31*Math.sin((a*17+t*3.1)*Math.PI*2);
        const v=new THREE.Vector3().fromBufferAttribute(p,k).sub(mid);
        const factor=arch ? (.023+.977*Math.pow(1-t,.68))*THREE.MathUtils.smoothstep(t,0,.153)*(1+.083*Math.sin(19*t+radius*13)) : front ? .54+.46*Math.sin(t*Math.PI) : spine ?
          Math.pow(Math.max(0,Math.sin(t*Math.PI)),1.37) : (1.-.91*t)*THREE.MathUtils.smoothstep(t,0,.16);
        const r=radius*(1+((arch||front) ? .137 : .086)*flute)*factor;
        v.multiplyScalar(r);
        if(arch)v.y*=.82+.12*Math.sin(t*11);
        v.add(mid);
        p.setXYZ(k,v.x,v.y,v.z);
        uv.setXY(k,a+.095*t+.013*Math.sin(9*t+6.283*a),t*(front?4:1.98));
        meta.push(.52+flute*.36,0,front?1.:arch?.83:0.,1);
      }
    }
    geo.computeVertexNormals();
    geo.setAttribute('color',new THREE.Float32BufferAttribute(meta,4));
    roots.push(geo);
  }
  buttress([[-7.9,-2.3,3.8],[-5.6,-1.78,3.4],[-3.25,-1.21,3.15],[-1.54,-1.59,3.21],[-.47,-1.78,2.99],[1.24,-2.64,2.6]],.72,true);
  buttress([[.52,3.54,.012],[1.1,2.74,.04],[1.92,1.91,.19],[2.15,1.19,.38],[1.93,.66,.54],
    [1.05,-.095,.85],[.64,-.55,1.05],[-.12,-.88,1.32],[-1.29,-1.15,1.42],[-2.78,-1.93,1.68]],.81,false,true);
  buttress([[1.82,.65,0],[1.17,-.27,.42],[.59,-.71,1.02],[-.68,-1.57,1.47],[-2.3,-2.1,1.94]],.57);
  buttress([[1.74,.43,-.12],[1.83,-.63,.46],[2.77,-.94,.92],[3.73,-1.26,1.28],[4.22,-2.21,1.74]],.62);
  buttress([[1.95,.57,-.08],[1.55,-.16,-.39],[1.9,-1.05,-1.29],[2.42,-2.1,-2.41]],.79);
  // The long roots bridge the mist. Each offshoot begins inside its parent.
  const arch=(r,...path)=>buttress(path,r,false,false,true);
  arch(.54,[1.7,.24,0],[.85,-.43,.04],[-.23,-.65,-.1],[-1.34,-.59,.08],[-2.24,-.86,.17],[-3.22,-1.01,.1],[-4.18,-1.24,.23],[-5.36,-1.97,.25]);
  arch(.29,[-.67,-.6,.08],[-1.56,-.69,.28],[-2.24,-.92,.56],[-2.68,-1.45,.87],[-3.24,-1.89,1.18]);
  arch(.15,[-2.5,-.9,.16],[-3.21,-.99,.29],[-3.84,-1.19,.66],[-4.54,-1.85,.79]);
  arch(.48,[1.9,.39,-.1],[2.52,-.41,-.1],[3.24,-.67,-.12],[4.35,-.63,-.14],[5.46,-.91,0],[6.45,-1.88,.37]);
  arch(.19,[3.71,-.66,-.13],[4.48,-.68,.05],[4.94,-.94,.37],[5.12,-1.52,.88],[5.56,-1.81,1.12]);
  arch(.415,[1.63,.67,.13],[1.87,-.04,.49],[2.56,-.52,1.03],[2.87,-.78,1.42],[2.67,-1.04,1.9],[1.89,-1.71,2.25]);
  arch(.18,[2.31,-.42,.87],[2.86,-.62,1.22],[3.1,-.99,1.66],[3.03,-1.86,2.04]);
  arch(.33,[1.46,.08,.52],[1.37,-.64,.97],[.92,-1.04,1.49],[.84,-1.92,1.95]);
  buttress([[2.04,1.46,-.22],[1.94,.83,-.1],[1.69,.25,.06],[1.54,-.47,.15],[1.57,-1.06,.28],[1.74,-1.94,.32],[1.98,-2.72,.36]],1.02,false,true);
  arch(.46,[2.04,1.16,.08],[2.22,.41,.18],[2.11,-.13,.49],[2.39,-.58,.92],[2.86,-.85,1.25],[3.42,-1.24,1.54],[4.08,-1.8,1.62]);
  arch(.35,[1.81,.32,.31],[1.59,-.4,.68],[1.72,-.84,1.02],[1.52,-1.28,1.46],[1.53,-1.8,1.87]);
  scene.add(new THREE.Mesh(mergeGeometries(roots),barkMaterial));
  roots.length=0;
  const horizonMountainMaterial = new THREE.ShaderMaterial({
    uniforms: { uSunDir: { value: sunDir } },
    vertexShader: /* glsl */ `
      attribute vec4 color;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec2 vMeta;
      void main() {
        vMeta = color.rg;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying vec2 vMeta;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 L = normalize(vec3(-0.82, 0.42, 0.25));
        float ndl = max(0.0, dot(N, L));
        float peakH = vMeta.x;
        float farT  = vMeta.y;

        vec3 shadowRock = vec3(0.052, 0.056, 0.068);
        vec3 litRock    = vec3(0.22, 0.23, 0.26);
        vec3 leftWarm   = vec3(0.38, 0.32, 0.24);
        float leftBias  = (1.-smoothstep(-14.,6.,vWorld.x));

        vec3 rock = mix(shadowRock, mix(litRock, leftWarm, leftBias * 0.42), pow(ndl, 0.90) * 0.78 + peakH * 0.24);

        vec3 hazeSilver = vec3(0.345, 0.335, 0.355);
        vec3 hazeWarm   = vec3(0.51, 0.45, 0.40);
        vec3 hazeCol    = mix(hazeSilver, hazeWarm, leftBias * 0.50);

        float distHaze  = smoothstep(0.18, 0.95, farT) * 0.76;
        float cloudSink = (1.-smoothstep(-1.69,-.8,vWorld.y));
        vec3 col = mix(rock, hazeCol, clamp(distHaze + cloudSink * 0.88, 0.0, 0.94));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // Five serrated ridge lines share a single indexed draw.
  function makeRidges() {
    const pts=[],cols=[],idx=[],steps=1152;
    let state=121;
    const rnd=()=> (state=state*16807%2147483647)/2147483647;
    for(let layer=0;layer<5;layer++){
      const r=12+layer*3.1, base=pts.length/3;
      const noise = Array.from({length:5},(_,i)=>Array.from({length:79<<i},rnd));
      for(let i=0;i<=steps;i++){
        const a=i/steps*2*Math.PI, x=Math.cos(a),z=Math.sin(a);
        let h=0;
        noise.forEach((ns,k)=>{
          const u=i/steps*ns.length, j=Math.floor(u), v=u-j;
          h+=(ns[j%ns.length]*(1-v)+ns[(j+1)%ns.length]*v-.5)*Math.pow(.63,k);
        });
        const y=-1.63+h*(.48+layer*.095)+.1*Math.sin(a*13+layer*3);
        pts.push(x*r,y,z*r,x*(r-.65),-2.5,z*(r-.65));
        cols.push(.4+h*.5,.14+layer*.18,0,1,0,.14+layer*.18,0,1);
        const k=base+2*i;
        if(i<steps)idx.push(k,k+2,k+1,k+1,k+2,k+3);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(cols,4));
    g.setIndex(idx);g.computeVertexNormals();
    horizonMountainMaterial.side=THREE.DoubleSide;
    scene.add(new THREE.Mesh(g,horizonMountainMaterial));
  }
  makeRidges();
  const treeRootGroup = new THREE.Group();
  scene.add(treeRootGroup);

  let glbLoaded = false;
  let notifiedReady = false;

  function loadTreeModel() {
    const loader = new GLTFLoader();
    // Warp wood and inlaid metal together.
    function shape(g){
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const k=Math.exp(-.32*(x-1.65)**2-.12*(y-.6)**2);
        const tw=THREE.MathUtils.smoothstep(y,.3,2.5);
        const arc=Math.sin(x*3.1+z*2.1+y*1.3)*.064+Math.sin(x*7.7-z*3.4+y*2.3)*.022;
        p.setXYZ(i,x+k*(x-1.55)*.57 + tw*.072*Math.sin(y*5+z*3),y+tw*arc-.42*THREE.MathUtils.smoothstep(-y,.59,1.88),z*(1+.28*k));
      }
    }
    const applyMaterials = (gltf) => {
      gltf.scene.traverse((child) => {
        if (!child.isMesh) return;
        if (child.name.includes('GoldVein')) {
          shape(child.geometry);
          // The first two Blender strands are replaced by continuous surface
          // inlays below. Keep the three fine branch filaments.
          const firstBough = 6*8*(64+110);
          child.geometry.setDrawRange(firstBough,child.geometry.index.count-firstBough);
          child.material = goldVeinMaterial;
          child.renderOrder = 3;
        } else if (child.name.includes('ForegroundCliffs')) {
          child.material = foregroundCliffMaterial;
          // Keep the two basalt shoulders at the edge of the cloud layer.
          const {position:rocks,color:kind}=child.geometry.attributes;
          for(let j=0;j<rocks.count;j++){
            const x=rocks.getX(j),z=rocks.getZ(j),y=rocks.getY(j);
            if(kind.getZ(j)>.5){rocks.setY(j,y-.62);continue;}
            const left=x<0;
            const height=left ? 1.74 : .75;
            const ramp=THREE.MathUtils.smoothstep(Math.abs(x),left?4.75:3.23,left?6.25:5.24);
            rocks.setXYZ(j,x+(left ? .55 : -.14),y+height*ramp-.27+.047*Math.sin(x*31.2+z*19.8),z+.11);
          }
          child.geometry.computeVertexNormals();
          child.geometry.computeBoundingSphere();
          child.renderOrder = 2;
        } else if (child.name.includes('HorizonRange')) {
          child.material = horizonMountainMaterial;
          child.renderOrder = 1;
        } else {
          shape(child.geometry);
          child.material = barkMaterial;
          child.renderOrder = 2;
        }
      });
      treeRootGroup.add(gltf.scene);
      glbLoaded = true;
    };

    const onErr = (err) => {
      console.error('GLB load error', err);
      postToParent({ action: 'tree_error', reason: 'glb' });
    };

    try {
      if (window.__AXIOM_TREE_GLB_B64__) {
        const bin = atob(window.__AXIOM_TREE_GLB_B64__);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        delete window.__AXIOM_TREE_GLB_B64__;
        loader.parse(bytes.buffer, '', applyMaterials, onErr);
      } else {
        loader.load('./assets/axiom_tree.glb', applyMaterials, undefined, onErr);
      }
    } catch (err) {
      onErr(err);
    }
  }
  loadTreeModel();

  // ============================================================================
  // Instanced silver foliage and branching twigs
  // ============================================================================
  const blossomAtlasTex = createBotanicalBlossomAtlas();
  const canopyUniforms = {
    uTime: { value: 0 },
    uTex: { value: blossomAtlasTex },
    uSunDir: { value: sunDir },
    uActiveGroup: { value: -1.0 },
  };

  const GROUP_IDS = { root: 0, trunk: 1, vsepr: 2, crystal: 3, process: 4, crown: 4 };

  function createSculptedCrossedFrondGeometry() {
    const positions = [];
    const uvs = [];
    const indices = [];

    const addBentCard = (rotY, tiltX) => {
      const base = positions.length / 3;
      const cY = Math.cos(rotY), sY = Math.sin(rotY);
      const cX = Math.cos(tiltX), sX = Math.sin(tiltX);
      const pts = [
        [-0.50, -0.44, 0.00], [ 0.00, -0.44, 0.11], [ 0.50, -0.44, 0.00],
        [-0.50,  0.46, 0.05], [ 0.00,  0.50, 0.16], [ 0.50,  0.46, 0.05],
      ];
      const qUvs = [[0, 0], [0.5, 0], [1, 0], [0, 1], [0.5, 1], [1, 1]];
      for (let i = 0; i < pts.length; i++) {
        const [x, y, z] = pts[i];
        const y1 = y * cX - z * sX;
        const z1 = y * sX + z * cX;
        const x2 = x * cY + z1 * sY;
        const z2 = -x * sY + z1 * cY;
        positions.push(x2, y1, z2);
        uvs.push(qUvs[i][0], qUvs[i][1]);
      }
      indices.push(
        base + 0, base + 1, base + 4, base + 0, base + 4, base + 3,
        base + 1, base + 2, base + 5, base + 1, base + 5, base + 4
      );
    };

    addBentCard(0.0, 0.24);
    addBentCard(Math.PI * 0.50, -0.20);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  function buildSculptedCloudCanopy() {
    const rawPads = [...anchorsData.canopyPads,
      {pos:[-3.92,2.21,-.36],rx:.82,ry:.21,rz:.62,group:'vsepr',tier:'mid',sun:1,density:.53},
      {pos:[3.82,1.87,.25],rx:.93,ry:.36,rz:.7,group:'crystal',tier:'mid',sun:.2,density:.49}
    ];
    // Fine boughs, recursively tapered and indexed together. Each tip
    // carries a small group of the same instanced silver fronds.
    const stems=[], triangles=[];
    let seed=619;
    const r=()=> (seed=seed*48271%2147483647)/2147483647;
    const twig=(start,delta,width,depth,group)=>{
      const tip=start.clone().add(delta);
      if(depth===1) rawPads.push({pos:tip.toArray(),rx:.57,ry:.18,rz:.33,group,tier:'under',density:.18,sun:.5});
      const axis=delta.clone().normalize();
      const ortho=new THREE.Vector3(-axis.y,axis.x,0).normalize();
      const binormal=axis.clone().cross(ortho);
      const base=stems.length/3;
      const bend=(r()-.5)*.37,phase=r()*6.28;
      for(let j=0;j<=7;j++){
        const t=j/7;
        const p=start.clone().addScaledVector(delta,t)
          .addScaledVector(ortho,delta.length()*Math.sin(Math.PI*t)*(bend+Math.sin(t*8+phase)*.045));
        const rad=width*(1-t*(depth ? .53 : .9));
        for(let k=0;k<5;k++){
          let a=k*1.256637;
          stems.push(...p.clone().addScaledVector(ortho,Math.cos(a)*rad).addScaledVector(binormal,Math.sin(a)*rad).toArray());
          let i=base+5*j+k, next=base+5*j+(k+1)%5;
          if(j)triangles.push(i-5,next-5,i,i,next-5,next);
        }
      }
      if(depth>0){
        for(const sign of [-1,1]){
          const v=delta.clone().multiplyScalar(.46+r()*.24).applyAxisAngle(new THREE.Vector3(0,0,1),sign*(.24+r()*.52));
          v.z+=(r()-.5)*.5;
          twig(tip,v,width*.53,depth-1,group);
        }
      }else{
        rawPads.push({pos:tip.toArray(),rx:.6+r()*.28,ry:.22+r()*.12,rz:.49,group,tier:'mid',density:.28,sun:0.5});
      }
    };
    for(const [x,y,z,dx,dy,dz,group] of [
      [-2.58,1.38,.18,-1.21,.19,.13,'vsepr'],[-3.4,1.6,.1,-1.07,.22,-.2,'vsepr'],
      [-4.26,2,.03,-.94,.16,.05,'vsepr'],[-2.48,1.38,.18,-.53,.95,-.25,'vsepr'],
      [-.91,1.48,.26,-.73,-.20,-.36,'vsepr'],[-.86,3.16,-.16,-.94,-.37,-.23,'vsepr'],
      [2.26,1.26,.05,1.12,.31,.02,'crystal'],[3.27,1.51,.1,1.06,-.06,.12,'crystal'],
      [2.2,1.80,0,.68,1.02,.14,'crystal'],[4.05,1.52,.08,.93,.51,-.22,'crystal'],
      [1.56,2.37,0,-.58,.92,.1,'process'],[.59,2.8,-.1,-.89,.05,.18,'process'],
      [1.95,1.8,-.2,.2,1.16,.16,'process']
    ])twig(new THREE.Vector3(x,y,z),new THREE.Vector3(dx,dy,dz),.041,2,group);
    const twigs=new THREE.BufferGeometry();
    twigs.setAttribute('position',new THREE.Float32BufferAttribute(stems,3));
    twigs.setIndex(triangles);twigs.computeVertexNormals();
    treeRootGroup.add(new THREE.Mesh(twigs,new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexShader:"varying vec3 N;void main(){N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",fragmentShader:"varying vec3 N;void main(){gl_FragColor=vec4(vec3(.34,.28,.21)*(.57+.55*max(0.,dot(normalize(N),vec3(-.6,.8,0.)))),1.);}"})));
    let s = 20261225;
    const rand = () => { s = (s * 48271) % 2147483647; return (s - 1) / 2147483646; };

    const subClusters = [];
    for (const pad of rawPads) {
      const cx = pad.pos[0], cy = pad.pos[1], cz = pad.pos[2];
      const gId = GROUP_IDS[pad.group] ?? 4;
      const tierVal = pad.tier === 'top' ? 1.0 : pad.tier === 'under' ? -1.0 : 0.15;

      subClusters.push({
        x: cx, y: cy + 0.06, z: cz,
        rx: pad.rx * 0.72, ry: pad.ry * 0.88, rz: pad.rz * 0.72,
        gId, tierVal, sun: pad.sun, count: Math.round(17 * (pad.density || 1)),
      });

      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + rand() * 0.85;
        const offR = 0.42 + rand() * 0.20;
        subClusters.push({
          x: cx + Math.cos(a) * pad.rx * offR,
          y: cy + (rand() - 0.35) * pad.ry * 0.55,
          z: cz + Math.sin(a) * pad.rz * offR,
          rx: pad.rx * (0.48 + rand() * 0.14),
          ry: pad.ry * (0.64 + rand() * 0.18),
          rz: pad.rz * (0.48 + rand() * 0.14),
          gId, tierVal, sun: pad.sun, count: Math.round(11 * (pad.density || 1)),
        });
      }
    }

    let total = 0;
    for (const sc of subClusters) total += sc.count;

    const baseGeo = createSculptedCrossedFrondGeometry();
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = baseGeo.index;
    instGeo.attributes.position = baseGeo.attributes.position;
    instGeo.attributes.uv = baseGeo.attributes.uv;

    const aOffset = new Float32Array(total * 3);
    const aClusterN = new Float32Array(total * 3);
    const aMeta = new Float32Array(total * 4);
    const aExtra = new Float32Array(total * 3);

    let idx = 0;
    for (const sc of subClusters) {
      for (let i = 0; i < sc.count; i++) {
        const theta = rand() * Math.PI * 2;
        const u = rand() * 2 - 1;
        const phi = Math.acos(u);
        const isCore = i < sc.count * 0.26;
        const dist = isCore ? Math.pow(rand(), 0.72) * 0.56 : (0.44 + Math.pow(rand(), 0.64) * 0.58);

        const dx = Math.sin(phi) * Math.cos(theta);
        let dy = Math.cos(phi);
        const dz = Math.sin(phi) * Math.sin(theta);
        if (dy < 0) dy *= 0.34;

        aOffset[idx * 3] = sc.x + dx * sc.rx * dist;
        aOffset[idx * 3 + 1] = sc.y + dy * sc.ry * dist * .72 + .07;
        aOffset[idx * 3 + 2] = sc.z + dz * sc.rz * dist;

        aClusterN[idx * 3] = dx;
        aClusterN[idx * 3 + 1] = dy * 0.92 + 0.16;
        aClusterN[idx * 3 + 2] = dz;

        const sz = isCore
          ? THREE.MathUtils.lerp(0.70, 1.05, rand())
          : THREE.MathUtils.lerp(0.48, 0.92, rand());

        aMeta[idx * 4] = sz * (0.82 + 0.26 * sc.rx);
        aMeta[idx * 4 + 1] = rand() * Math.PI * 2;
        aMeta[idx * 4 + 2] = isCore ? dist * 0.45 : dist;
        aMeta[idx * 4 + 3] = Math.floor(rand() * 4);

        aExtra[idx * 3] = sc.sun;
        aExtra[idx * 3 + 1] = sc.gId;
        aExtra[idx * 3 + 2] = sc.tierVal;
        idx++;
      }
    }

    instGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(aOffset, 3));
    instGeo.setAttribute('aClusterN', new THREE.InstancedBufferAttribute(aClusterN, 3));
    instGeo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(aMeta, 4));
    instGeo.setAttribute('aExtra', new THREE.InstancedBufferAttribute(aExtra, 3));
    instGeo.instanceCount = total;

    const mat = new THREE.ShaderMaterial({
      uniforms: canopyUniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform float uActiveGroup;
        attribute vec3 aOffset;
        attribute vec3 aClusterN;
        attribute vec4 aMeta;
        attribute vec3 aExtra;

        varying vec2 vAtlasUv;
        varying vec3 vColor;
        varying float vGoldSSS;

        void main() {
          float scale = aMeta.x;
          float rotY  = aMeta.y;
          float rim   = aMeta.z;
          float tile  = aMeta.w;

          float tx = mod(tile, 2.0);
          float ty = floor(tile * 0.5);
          vAtlasUv = (uv + vec2(tx, ty)) * 0.5;

          float wind = sin(uTime * 0.85 + aOffset.x * 0.6 + aOffset.z * 0.5 + rotY) * (0.016 + 0.022 * rim);
          float ang = rotY + wind * 1.1;
          float c = cos(ang), s = sin(ang);
          vec3 lp = position * scale * vec3(1.11,0.68,1.11);
          vec3 rp = vec3(lp.x * c + lp.z * s, lp.y, -lp.x * s + lp.z * c);
          vec3 wp = aOffset + rp + vec3(wind, cos(uTime * 0.7 + rotY) * 0.010 * rim, 0.0);

          vec3 n = normalize(aClusterN);
          vec3 viewDir = normalize(cameraPosition - wp);
          vec3 toSun = uSunDir;

          float topWrap   = clamp(n.y * 0.68 + 0.46, 0.0, 1.0);
          float macroLift = clamp((wp.y - 1.25) / 2.8, 0.0, 1.0);
          float ao        = mix(0.28, 1.0, smoothstep(0.10, 0.78, rim));
          float tierLift  = aExtra.z * 0.12;
          float lit       = clamp((topWrap * 0.68 + macroLift * 0.32 + tierLift) * ao, 0.05, 1.0);

          // Restrained pearl-snow highlights (reduces harsh white sparkle noise under compression!)
          vec3 deepUnderside = vec3(0.167,0.153,0.148);
          vec3 pearlSilver   = vec3(0.645,0.618,0.61);
          vec3 pureSnowTop   = vec3(1.11, 1.059, 1.04);

          vec3 col = mix(deepUnderside, pearlSilver, smoothstep(0.06, 0.44, lit));
          col = mix(col, pureSnowTop, smoothstep(0.40, 0.84, lit));

          float sunProx=exp(-.39*pow(abs(wp.x+.64*wp.y+2.98),2.))
            *smoothstep(1.05,4.56,wp.y);
          float forwardScatter = pow(clamp(dot(-viewDir, toSun) * 0.5 + 0.5, 0.0, 1.0), 2.2);
          float sss = clamp(sunProx * (.78 + 0.38 * forwardScatter), 0.0, 1.0);

          vec3 warmIvoryGold = vec3(1.30, 1.04, 0.64);
          vec3 peachAmber    = vec3(1.16, 0.84, 0.46);
          vec3 sssCol = mix(peachAmber, warmIvoryGold, smoothstep(0.22, 0.86, rim * 0.65 + lit * 0.45));
          col = mix(col, sssCol, clamp(sss * 0.64, 0.0, 0.74));
          col += vec3(0.26, 0.18, 0.06) * pow(sunProx, 2.4) * (0.45 + 0.55 * rim);

          float grpHit = step(abs(aExtra.y - uActiveGroup), 0.2);
          col *= (1.0 + grpHit * 0.20);

          float crownLight=clamp(dot(n,toSun)*.55+.5,.0,1.);
          col *= .78+.32*crownLight;
          col += vec3(.38,.308,.237)*sunProx*(.18+.87*crownLight);
          vColor = col * vec3(1.,.994,1.006);
          vGoldSSS = sss;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying vec2 vAtlasUv;
        varying vec3 vColor;
        varying float vGoldSSS;
        void main() {
          vec4 t = texture2D(uTex, vAtlasUv);
          if (t.a < 0.43) discard;
          float tips=1.-smoothstep(.42,.85,t.a);
          vec3 petal=vColor*mix(vec3(.89),t.rgb*1.07,.83);
          petal+=vec3(.128,.12,.107)*tips*(.28+vColor.g);
          petal += vec3(0.12, 0.08, 0.03) * vGoldSSS * smoothstep(0.34, 0.72, t.a) * (1.0 - smoothstep(0.72, 0.98, t.a));
          gl_FragColor = vec4(petal, 1.0);
        }
      `,
    });

    const mesh = new THREE.Mesh(instGeo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    treeRootGroup.add(mesh);
  }
  buildSculptedCloudCanopy();

  // ============================================================================
  // World-space sun shafts. The upper ends are above the entire crown.
  // Opaque wood and clipped foliage write depth before this one instanced pass.

  function buildVolumetricTyndallRays(){
    // Offset across the clearing, depth, radius, optical density.
    const bands=[
      [-1.58,-.6,.49,.105],[-1.04,.08,.14,.15],[-.86,-.16,.36,.22],
      [-.36,.28,.095,.14],[0,.0,.57,.33],[.34,-.1,.12,.145],
      [.79,-.52,.25,.24],[1.27,-.6,.085,.1],[1.56,-.24,.47,.10],
      [-.17,.35,1.9,.13],[-.52,2.08,.72,.107],[.25,2.15,.17,.081],
      [1.22,1.94,.39,.078],[1.93,.22,.18,.11],[2.23,-.12,.58,.085]
    ];
    const geo=new THREE.CylinderGeometry(.67,1,1,24,1,true);
    geo.setAttribute('density',new THREE.InstancedBufferAttribute(
      Float32Array.from(bands,b=>b[3]),1));
    const material=new THREE.ShaderMaterial({
      transparent:true,depthTest:true,depthWrite:false,
      blending:THREE.AdditiveBlending,
      vertexShader:`
        attribute float density;
        varying float optical, height, facing;
        void main(){
          vec4 wp=instanceMatrix*vec4(position,1.);
          vec3 n=normalize(mat3(instanceMatrix)*vec3(normal.x,0.,normal.z));
          vec3 V=normalize(cameraPosition-wp.xyz);
          facing=max(0.,dot(n,V));
          optical=density;
          height=wp.y;
          gl_Position=projectionMatrix*viewMatrix*wp;
        }`,
      fragmentShader:`
        varying float optical, height, facing;
        void main(){
          float fall=smoothstep(-1.65,.48,height)*(1.-smoothstep(6.2,9.9,height));
          float sky=smoothstep(2.55,5.8,height);
          float scatter=pow(max(facing,0.),2.7)*optical*fall*(1.28+sky*1.05);
          vec3 tint=mix(vec3(1.,.75,.49),vec3(1.,.854,.645),smoothstep(.0,5.,height));
          gl_FragColor=vec4(tint,scatter);
        }`
    });
    const rays=new THREE.InstancedMesh(geo,material,bands.length);
    const pose=new THREE.Object3D();
    pose.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),sunDir);
    const length=(10-pool.y)/sunDir.y;
    bands.forEach(([x,z,r],i)=>{
      pose.position.copy(pool).addScaledVector(sunDir,length*.5);
      pose.position.x+=x;pose.position.z+=z;
      pose.scale.set(r,length,r);
      pose.updateMatrix();rays.setMatrixAt(i,pose.matrix);
    });
    rays.renderOrder=5;
    scene.add(rays);
  }
  buildVolumetricTyndallRays();

  // ============================================================================
  // Rolling Sea of Silver-White Clouds + Root Mist Cushions
  // ============================================================================
  const mistUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: sunDir },
    uCloudTex: { value: createTileableCloudTexture() },
  };

  function buildVolumetricCloudSea() {
    const oceanGeo = new THREE.PlaneGeometry(54, 54, 156, 156);
    oceanGeo.rotateX(-Math.PI * 0.5);

    const oceanMat = new THREE.ShaderMaterial({
      uniforms: mistUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D uCloudTex;
        varying vec3 vWorld;
        void main() {
          vec3 p = position;
          float w1 = sin(p.x * 0.36 + uTime * 0.15) * cos(p.z * 0.32 - uTime * 0.10);
          float w2 = sin(p.x * 0.75 - p.z * 0.60 + uTime * 0.20) * 0.42;
          p.y += (w1 + w2) * .16 + .66*(texture2D(uCloudTex,p.xz*.123+vec2(.0,uTime*.003)).r-.5);
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D uCloudTex;
        varying vec3 vWorld;
        void main() {
          vec2 uv = vWorld.xz * vec2(.161,.142) + vec2(uTime*.002,0.);
          vec4 a=texture2D(uCloudTex,uv);
          vec4 b=texture2D(uCloudTex,uv*2.88+.14*a.rg);
          vec4 c=texture2D(uCloudTex,uv*7.31+.22*b.rg);
          float m=a.r*.48+b.r*.33+c.r*.19;
          float grad=dot(a.ba*.48+b.ba*.31+c.ba*.21-vec2(.5),vec2(-2.8,4.2));
          float sun=exp(-length((vWorld.xz-vec2(-2.03,1.75))*vec2(.49,.26)));
          float crest=smoothstep(.19,.88,m+grad*.23+(c.g-.5)*.17);
          vec3 col=mix(vec3(.225,.223,.247),vec3(.73,.691,.67),crest);
          col+=vec3(.31,.236,.159)*sun*(.32+crest);
          float alpha=(1.-smoothstep(14.,26.,length(vWorld.xz)))*(.84+.16*m);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const oceanMain = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMain.position.set(0, -1.52, -2.2);
    oceanMain.renderOrder = 2;
    scene.add(oceanMain);

    const wispTex = mistUniforms.uCloudTex.value;
    const wispCount = 940;
    const pPos = new Float32Array(wispCount * 3);
    const pSize = new Float32Array(wispCount);
    const pSeed = new Float32Array(wispCount);
    const pAlpha = new Float32Array(wispCount);

    let s = 91823;
    const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

    for (let i = 0; i < wispCount; i++) {
      if(i>=640){
        pPos[i*3]=-11+rand()*22;
        pPos[i*3+1]=-1.8+rand()*.32;
        pPos[i*3+2]=-2-rand()*9;
        pSize[i]=1.5+rand()*3.35;
        pAlpha[i]=.59+rand()*.31;
      }else if (i >= 550) {
        // A broken bank of low cloud feathers the edge of the near roots.
        pPos[i*3]=-2.8+rand()*8.4;
        pPos[i*3+1]=-1.69+rand()*.37;
        pPos[i*3+2]=2.18+rand()*1.14;
        pSize[i]=2.1+rand()*3.15;
        pAlpha[i]=.51+.32*rand();
      }else if (i < 350) {
        pPos[i * 3] = -6.0 + rand() * 13.2;
        pPos[i * 3 + 1] = -1.65 + rand() * 0.39;
        pPos[i * 3 + 2] = -.68 + rand() * 3.8;
        pSize[i] = 1.6 + rand() * 3.56;
        pAlpha[i] = 0.54 + rand() * 0.29;
      } else {
        const a = rand() * Math.PI * 2;
        const rad = 4.4 + Math.pow(rand(), 0.80) * 11.5;
        pPos[i * 3] = Math.cos(a) * rad * 1.22;
        pPos[i * 3 + 1] = -1.58 + rand() * 0.44;
        pPos[i * 3 + 2] = Math.sin(a) * rad * 0.88 - 2.0;
        pSize[i] = 2.4 + rand() * 3.2;
        pAlpha[i] = 0.55 + rand() * 0.32;
      }
      pSeed[i] = rand() * 6.28;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
    pGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));
    pGeo.setAttribute('aAlpha', new THREE.BufferAttribute(pAlpha, 1));

    const pMat = new THREE.ShaderMaterial({
      uniforms: { uTime: mistUniforms.uTime, uPixelRatio: { value: getDpr() }, uTex: { value: wispTex } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute float aSize;
        attribute float aSeed;
        attribute float aAlpha;
        varying float vSun;
        varying vec2 vShift;
        varying float vA;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.11 + aSeed) * 0.48;
          vSun = exp(-length(p.xz - vec2(-2.03, 1.75)) * 0.32);
          vA = aAlpha;
          vShift = vec2(aSeed,aSeed*.53);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((aSize * uPixelRatio * 360.0) / max(1.2, -mv.z), 18.0, 175.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying float vSun;
        varying vec2 vShift;
        varying float vA;
        void main() {
          vec2 p=gl_PointCoord-.5;
          p.y*=1.34;
          float d=length(p);
          if(d>.5)discard;
          vec4 cloud=texture2D(uTex,p*.61+vShift);
          vec4 detail=texture2D(uTex,p*1.88+cloud.rg*.14);
          float h=cloud.r*.62+detail.r*.29+detail.g*.09;
          float alpha=(1.-smoothstep(.18,.44,d+.56*(.5-h)))*(1.-smoothstep(.36,.5,d));
          float crest=clamp(.41-p.y*1.91-p.x*.54+.91*(h-.5)+dot(cloud.ba-.5,vec2(-.52,-.9)),0.,1.);
          vec3 col=mix(vec3(.277,.266,.28),vec3(.84,.802,.778),crest);
          col+=vec3(.23,.166,.098)*vSun*(.4+crest);
          gl_FragColor=vec4(col,alpha*vA*.94);
        }
      `,
    });

    const puffs = new THREE.Points(pGeo, pMat);
    puffs.renderOrder = 3;
    scene.add(puffs);
    return pMat;
  }
  const puffMat = buildVolumetricCloudSea();

  const moteUniforms = { uTime: { value: 0 }, uPixelRatio: { value: getDpr() } };
  let motePoints = null;

  function buildFloatingMotes() {
    const count = 110;
    const pos = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const goldMix = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 14.0;
      pos[i * 3 + 1] = -1.1 + Math.random() * 6.0;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 7.5;
      seeds[i] = Math.random() * 100.0;
      goldMix[i] = pos[i * 3] < -0.5 ? 0.85 : (Math.random() > 0.65 ? 1.0 : 0.0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aGold', new THREE.BufferAttribute(goldMix, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: moteUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute float aSeed;
        attribute float aGold;
        varying float vGold;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float cycle = fract((p.y + 1.2 + uTime * (0.06 + fract(aSeed) * 0.05)) / 6.2);
          p.y = -1.2 + cycle * 6.2;
          p.x += sin(uTime * 0.36 + aSeed) * 0.28;
          p.z += cos(uTime * 0.30 + aSeed * 1.3) * 0.20;
          vGold = aGold;
          vAlpha = sin(cycle * 3.14159) * (0.24 + 0.30 * sin(uTime * 1.6 + aSeed));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((0.042 * uPixelRatio * 420.0) / max(1.0, -mv.z), 1.4, 5.4);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vGold;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-d * d * 4.8) * vAlpha;
          if (a < 0.01) discard;
          vec3 col = mix(vec3(0.95, 0.96, 1.0), vec3(1.0, 0.80, 0.42), vGold);
          gl_FragColor = vec4(col * 1.0, a);
        }
      `,
    });
    motePoints = new THREE.Points(geo, mat);
    motePoints.renderOrder = 7;
    scene.add(motePoints);
  }
  buildFloatingMotes();

  // ============================================================================
  // Interactive "物有本末" 3D Knowledge Nodes + Focused Pre-Diagnosis Navigation
  // ============================================================================
  const nodes = anchorsData.nodes;
  const markersLayer = document.getElementById('markers-layer');
  const dockEl = document.getElementById('hud-dock');
  const detailCard = document.getElementById('detail-card');
  const dcLocus = document.getElementById('dc-locus');
  const dcTitle = document.getElementById('dc-title');
  const dcSub = document.getElementById('dc-sub');
  const dcDesc = document.getElementById('dc-desc');
  const dcCta = document.getElementById('dc-cta');
  const dcClose = document.getElementById('dc-close');
  const dcReset = document.getElementById('dc-reset');
  const toastEl = document.getElementById('toast');

  const aiForm = document.getElementById('ai-form');
  const aiQuery = document.getElementById('ai-query');
  const aiPanel = document.getElementById('ai-panel');
  const aiPanelBody = document.getElementById('ai-panel-body');
  const aiPanelClose = document.getElementById('ai-panel-close');
  const aiPanelLocus = document.getElementById('ai-panel-locus');
  const aiPanelSeal = document.getElementById('ai-panel-seal');

  let activeNode = null;
  let hoverNode = null;
  let pureMode = false;
  let toastTimer = null;
  let surgeActive = false;

  const camAnim = {
    active: false, t: 0, dur: 1.0,
    fromPos: new THREE.Vector3(), toPos: new THREE.Vector3(),
    fromTgt: new THREE.Vector3(), toTgt: new THREE.Vector3(),
  };

  function flyTo(posArr, tgtArr, dur = 1.0) {
    camAnim.fromPos.copy(camera.position);
    camAnim.toPos.set(...posArr);
    camAnim.fromTgt.copy(controls.target);
    camAnim.toTgt.set(...tgtArr);
    camAnim.t = 0;
    camAnim.dur = dur;
    camAnim.active = true;
  }

  function triggerGoldenSurge() {
    veinUniforms.uSurgeT.value = 0.0;
    surgeActive = true;
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 2400);
  }

  let markersDirty=true;
  const markerEls = new Map();
  const dockBtns = new Map();

  function syncUI() {
    markersDirty=true;
    for (const [id, el] of markerEls.entries()) {
      el.classList.toggle('is-active', activeNode?.id === id);
    }
    for (const [id, btn] of dockBtns.entries()) {
      if (id === 'overview') btn.classList.toggle('is-active', !activeNode && !pureMode);
      else if (id === 'pure') btn.classList.toggle('is-active', pureMode);
      else if (id === 'lite') btn.classList.toggle('is-active', liteMode);
      else btn.classList.toggle('is-active', activeNode?.id === id);
    }

    const focusNode = hoverNode || activeNode;
    if (focusNode) {
      veinUniforms.uFocusMin.value = focusNode.veinRange[0];
      veinUniforms.uFocusMax.value = focusNode.veinRange[1];
      veinUniforms.uFocusBoost.value = 1.0;
      const gMap = { root: 0, trunk: 1, bough_left: 2, bough_right: 3, crown: 4 };
      canopyUniforms.uActiveGroup.value = gMap[focusNode.id] ?? -1.0;
    } else {
      veinUniforms.uFocusBoost.value = 0.0;
      canopyUniforms.uActiveGroup.value = -1.0;
    }

    if (activeNode && !pureMode) {
      dcLocus.textContent = `${activeNode.step} · ${activeNode.locus}`;
      dcTitle.textContent = activeNode.title;
      dcSub.textContent = activeNode.subtitle;
      dcDesc.textContent = activeNode.desc;
      dcCta.textContent = `进入「${activeNode.title.split('（')[0]}」→`;
      detailCard.classList.add('is-open');
      document.body.classList.add('has-detail');
    } else {
      detailCard.classList.remove('is-open');
      document.body.classList.remove('has-detail');
    }
  }

  function selectNode(node) {
    pureMode = false;
    document.body.classList.remove('is-pure');
    activeNode = node;
    if (node) {
      flyTo(node.camPos, node.camTarget, 0.95);
    } else {
      flyTo(DEFAULT_CAM_POS.toArray(), DEFAULT_CAM_TARGET.toArray(), 0.9);
    }
    syncUI();
  }

  for (const node of nodes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tree-node';
    btn.dataset.nodeId = node.id;
    btn.innerHTML = `<span class="node-dot"></span><span class="node-pill"><em>${node.step}</em><span>${node.locus}</span></span>`;
    btn.addEventListener('pointerenter', () => { hoverNode = node; syncUI(); });
    btn.addEventListener('pointerleave', () => { if (hoverNode === node) hoverNode = null; syncUI(); });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectNode(activeNode?.id === node.id ? null : node);
    });
    markersLayer.appendChild(btn);
    markerEls.set(node.id, btn);
  }

  function addDockBtn(id, label, onClick, extraClass = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dock-btn' + (extraClass ? ' ' + extraClass : '');
    b.textContent = label;
    b.addEventListener('click', onClick);
    dockEl.appendChild(b);
    dockBtns.set(id, b);
  }

  addDockBtn('overview', '全景', () => selectNode(null), 'is-active');
  for (const node of nodes) {
    addDockBtn(node.id, `${node.step} ${node.locus.replace(' · ', '·')}`, () => selectNode(node));
  }
  const sep = document.createElement('span');
  sep.className = 'dock-sep';
  dockEl.appendChild(sep);
  addDockBtn('lite', '流畅', () => {
    liteMode = !halfFloat || !liteMode;
    bloomPass.enabled = !liteMode;
    if (motePoints) motePoints.visible = !liteMode;
    onResize();
    syncUI();
    showToast(liteMode ? '已切换至流畅模式（降低渲染分辨率上限，关闭辉光）' : '已恢复电影画质模式');
  }, 'is-lite');
  addDockBtn('pure', '纯净', () => {
    pureMode = !pureMode;
    wakeDock();
    document.body.classList.toggle('is-pure', pureMode);
    syncUI();
  }, 'is-gold');

  // Reveal the controls when the pointer returns or the screen is tapped.
  function wakeDock() {
    if(!pureMode)return;
    dockEl.classList.add('is-awake');
    clearTimeout(wakeDock.timer);
    wakeDock.timer=setTimeout(()=>dockEl.classList.remove('is-awake'),1800);
  }
  document.addEventListener('pointermove',wakeDock,{passive:true});
  document.addEventListener('pointerdown',wakeDock,{passive:true});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&pureMode)window.AXIOM_TREE_API.setPure(false);
  });

  if (window.parent && window.parent !== window) {
    const sep2 = document.createElement('span');
    sep2.className = 'dock-sep';
    dockEl.appendChild(sep2);
    addDockBtn('hub', '进入全站工作台 →', () => {
      postToParent({ action: 'enter_hub' });
    }, 'is-hub');
  }

  dcClose.addEventListener('click', () => selectNode(null));
  dcReset.addEventListener('click', () => selectNode(null));
  dcCta.addEventListener('click', () => {
    if (!activeNode) return;
    postToParent({
      action: 'navigate',
      tab: activeNode.targetTab,
      nodeId: activeNode.id,
      locus: activeNode.locus,
    });
    showToast(`正在进入 → ${activeNode.title}`);
  });

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  // P0-03 / P0-04 / P0-05 / P0-07 / P0-08 Unified Pre-Diagnosis Flow:
  //   - Out-of-scope: NEVER triggers surge, NEVER selects root, NEVER shows verified seal or jump CTA!
  //   - Matched: highlights exact unified branch & provides 2 clear non-conflicting actions:
  //       1. "进入「{actualTarget.ctaLabel}」→" (inherits exact cardId, NO second judgment!)
  //       2. "✦ 工作台 AI 深入分析" (explicitly invokes Workspace DeepSeek Agent + Drill + Profile!)
  function runPreDiagnosis(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return;
    aiQuery.value = text;
    const res = preDiagnoseChemistry(text);
    if (!res) return;

    // P0-08 Fix: Check !res.ok FIRST before any golden surge or node selection!
    if (!res.ok) {
      surgeActive=false;
      veinUniforms.uSurgeT.value=-1;
      selectNode(null);
      aiPanelLocus.textContent = '未命中审定考点';
      aiPanelLocus.classList.add('is-miss');
      if (aiPanelSeal) aiPanelSeal.style.display = 'none';

      const sampleBtns = (res.suggestions || [])
        .map((q) => `<button type="button" class="ai-sample-btn" data-sq="${esc(q)}">✦ ${esc(q)}</button>`)
        .join('');
      aiPanelBody.innerHTML = `
        <div class="ai-sec">
          <span class="ai-sec-k">审定库预检索结果</span>
          <p>${esc(res.message)}</p>
        </div>
        <div class="ai-sec">
          <span class="ai-sec-k">试试以下可检索的化学问题</span>
          <div class="ai-sample-list">${sampleBtns}</div>
        </div>`;
      aiPanel.classList.add('is-open');
      document.body.classList.add('has-ai-panel');

      aiPanelBody.querySelectorAll('.ai-sample-btn').forEach((b) => {
        b.addEventListener('click', () => runPreDiagnosis(b.dataset.sq));
      });
      return;
    }

    // Matched! Awaken the exact branch resolved by shared lab3d-resolver!
    triggerGoldenSurge();
    const matchedNode = nodes.find((n) => n.id === res.nodeId) || nodes[0];
    selectNode(matchedNode);

    aiPanelLocus.classList.remove('is-miss');
    aiPanelLocus.textContent = `点亮枝脉 · ${matchedNode.step} ${matchedNode.locus}`;
    if (aiPanelSeal) {
      aiPanelSeal.style.display = '';
      aiPanelSeal.textContent = '256 人工审定卡';
    }

    const { card, error, target } = res;
    let html = '';

    if (error) {
      html += `
        <div class="ai-sec is-err">
          <span class="ai-sec-k">可能错因 · 审定库匹配 · ${esc(error.id || '')}</span>
          <h3>${esc(error.name || '高频认知误区')}</h3>
          ${error.symptom ? `<p><strong>典型误区：</strong>${esc(error.symptom)}</p>` : ''}
          ${error.correct ? `<p><strong>纠偏要点：</strong>${esc(error.correct)}</p>` : ''}
        </div>`;
    }

    html += `
      <div class="ai-sec">
        <span class="ai-sec-k">审定卡片 · ${esc(card.id)}</span>
        <h3>${esc(card.point)}</h3>
        <p>${esc(card.conclusion || card.summary || '')}</p>
      </div>`;

    if (target.isExample && target.exampleNote) {
      html += `
        <div class="ai-sec is-note">
          <span class="ai-sec-k">三维演示说明</span>
          <p>当前模型库将以代表性物种演示该规律（${esc(target.exampleNote)}）。</p>
        </div>`;
    }

    html += `
      <div class="ai-cta-stack">
        <button type="button" class="dc-cta" id="ai-open-3d">进入「${esc(target.ctaLabel)}」→</button>
        <button type="button" class="ai-deep-btn" id="ai-deep-go">✦ 进入工作台 AI 深入诊断与变式巩固 →</button>
      </div>`;

    aiPanelBody.innerHTML = html;
    aiPanel.classList.add('is-open');

    document.getElementById('ai-open-3d')?.addEventListener('click', () => {
      postToParent({
        action: 'open_card_3d',
        tab: target.tab,
        cardId: card.id,
        errorId: error?.id || null,
        query: text,
        locus: matchedNode.locus,
      });
      showToast(`正在继承 ${card.id} 进入「${target.ctaLabel}」`);
    });

    document.getElementById('ai-deep-go')?.addEventListener('click', () => {
      postToParent({
        action: 'ai_deep_diagnose',
        tab: target.tab,
        cardId: card.id,
        query: text,
        locus: matchedNode.locus,
      });
      showToast('正在转入工作台执行深入诊断与画像闭环…');
    });
  }

  aiForm.addEventListener('submit', (e) => {
    e.preventDefault();
    runPreDiagnosis(aiQuery.value);
  });

  document.querySelectorAll('.ai-chip').forEach((chip) => {
    chip.addEventListener('click', () => runPreDiagnosis(chip.dataset.q));
  });

  aiPanelClose.addEventListener('click', () => {
    aiPanel.classList.remove('is-open');
    document.body.classList.remove('has-ai-panel');
  });
  controls.addEventListener('start', () => { camAnim.active = false; });

  // ============================================================================
  // True Zero-RAF Suspension Loop (Stops requestAnimationFrame completely when hidden!)
  // ============================================================================
  let suspended = false;
  let rafId = 0;
  const clock = new THREE.Clock();

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function ensureLoop() {
    if (suspended || document.hidden || rafId) return;
    clock.getDelta();
    rafId = requestAnimationFrame(animate);
  }

  function setSuspended(flag) {
    const next = Boolean(flag);
    if (next === suspended) return;
    suspended = next;
    if (suspended) stopLoop();
    else ensureLoop();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else ensureLoop();
  });

  window.AXIOM_TREE_API = {
    focusNode: (id) => selectNode(nodes.find((n) => n.id === id) || null),
    diagnose: (q) => runPreDiagnosis(q),
    resetView: () => { aiPanel.classList.remove('is-open'); document.body.classList.remove('has-ai-panel'); selectNode(null); },
    setPure: (flag) => {
      pureMode = !!flag;
      document.body.classList.toggle('is-pure', pureMode);
      syncUI();
    },
    setLite: (flag) => {
      liteMode = !halfFloat || !!flag;
      bloomPass.enabled = !liteMode;
      if (motePoints) motePoints.visible = !liteMode;
      onResize();
      syncUI();
    },
    setCamera: (posArr, tgtArr) => {
      camAnim.active = false;
      camera.position.set(...posArr);
      controls.target.set(...tgtArr);
      controls.update();
    },
    setSuspended,
  };

  // P1-04 Fix: Strict e.source & origin verification on incoming parent messages
  window.addEventListener('message', (e) => {
    if (window.parent && window.parent !== window && e.source !== window.parent) return;
    if (PARENT_ORIGIN !== '*' && e.origin && e.origin !== 'null' && e.origin !== PARENT_ORIGIN) return;
    const d = e.data;
    if (!d || d.source !== 'AXIOM_DIAGNOSIS') return;
    if (typeof d.suspended === 'boolean') setSuspended(d.suspended);
    if (typeof d.focusNode === 'string') window.AXIOM_TREE_API.focusNode(d.focusNode);
    if (typeof d.diagnose === 'string' && d.diagnose.length <= 400) window.AXIOM_TREE_API.diagnose(d.diagnose);
  });

  let lastWidth=window.innerWidth, lastHeight=window.innerHeight;
  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = getDpr();
    if(w===lastWidth && h===lastHeight && dpr===renderer.getPixelRatio())return;
    markersDirty=true;
    lastWidth=w;
    lastHeight=h;
    const pose = computeOverviewPose(w, h);
    DEFAULT_CAM_POS.set(...pose.pos);
    DEFAULT_CAM_TARGET.set(...pose.tgt);
    camera.fov = pose.fov;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    if (!activeNode && !camAnim.active) {
      camera.position.copy(DEFAULT_CAM_POS);
      controls.target.copy(DEFAULT_CAM_TARGET);
    }
    if(renderer.getPixelRatio()!==dpr)renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    // The composer starts with a custom device-pixel target (ratio 1).
    // Resize once, avoiding a transient allocation at the previous DPR.
    composer.setSize(Math.floor(w*dpr), Math.floor(h*dpr));
    bloomPass.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
    moteUniforms.uPixelRatio.value = dpr;
    if (puffMat?.uniforms?.uPixelRatio) puffMat.uniforms.uPixelRatio.value = dpr;
  }
  window.addEventListener('resize', onResize);

  const tmpV = new THREE.Vector3();

  function updateMarkers() {
    if(!markersDirty)return;
    markersDirty=false;
    camera.updateMatrixWorld();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const padLeft = w < 520 ? 52 : 66;
    const padRight = w < 520 ? 64 : 76;
    const padTop = w < 520 ? 118 : 68;
    const padBot = w < 520 ? 112 : 76;

    for (const node of nodes) {
      const el = markerEls.get(node.id);
      if (!el) continue;
      tmpV.set(node.pos[0], node.pos[1], node.pos[2]).project(camera);
      if (tmpV.z > 1.0) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }
      // Clamp gracefully inside safe viewport margin on narrow screens so zero nodes clip at rest OR on hover!
      const rawX = (tmpV.x * 0.5 + 0.5) * w;
      const rawY = (-tmpV.y * 0.5 + 0.5) * h;
      const sx = THREE.MathUtils.clamp(rawX, padLeft, Math.max(padLeft, w - padRight));
      const sy = THREE.MathUtils.clamp(rawY, padTop, Math.max(padTop, h - padBot));
      el.classList.toggle('is-edge-right', w <= 860 && sx > w * 0.68);
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = pureMode ? '0' : '1';
      el.style.pointerEvents = pureMode ? 'none' : 'auto';
    }
  }

  // Resting view only needs slow atmospheric motion.
  let lastRender=0, interactiveUntil=0;
  controls.addEventListener('change',()=>{
    markersDirty=true;
    interactiveUntil=performance.now()+200;
  });
  controls.addEventListener('start',()=>{interactiveUntil=performance.now()+200;});
  function animate() {
    rafId = 0;
    if (suspended || document.hidden) return;
    rafId = requestAnimationFrame(animate);

    const now=performance.now();
    if (!camAnim.active && !surgeActive && now>interactiveUntil &&
        now-lastRender < (liteMode?40:32)) return;
    lastRender=now;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    veinUniforms.uTime.value = t;
    canopyUniforms.uTime.value = t;
    mistUniforms.uTime.value = t;
    moteUniforms.uTime.value = t;
    ditherPass.uniforms.uTime.value = t;

    if (surgeActive) {
      veinUniforms.uSurgeT.value += dt * 0.85;

      if (veinUniforms.uSurgeT.value > 1.35) {
        veinUniforms.uSurgeT.value = -1.0;

        surgeActive = false;
      }
    }

    if (camAnim.active) {
      camAnim.t = Math.min(1, camAnim.t + dt / camAnim.dur);
      const k = 1 - Math.pow(1 - camAnim.t, 3);
      camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, k);
      controls.target.lerpVectors(camAnim.fromTgt, camAnim.toTgt, k);
      if (camAnim.t >= 1) camAnim.active = false;
    }

    controls.update();
    updateMarkers();
    if (liteMode) renderer.render(scene,camera);
    else composer.render();

    if (glbLoaded && !notifiedReady) {
      notifiedReady = true;
      postToParent({ action: 'tree_ready' });
    }
  }

  syncUI();
  ensureLoop();
}
