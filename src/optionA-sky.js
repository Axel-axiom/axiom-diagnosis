// Shared Option A (Titanium Edition) — Pure Carbon Black & Platinum-Silver Interstellar Horizon Arc
// Plus 60fps cursor-reactive Liquid-Chrome Quantum Core for the Welcome Hero centerpiece.

function drawHorizonFrame(ctx, w, h, opts = {}) {
  const {
    horizonRatio = 0.24,
    arcRadiusFactor = 2.65,
    starDensity = 1.0,
    glowScale = 1.0,
    t = 0,
  } = opts;

  ctx.clearRect(0, 0, w, h);

  // 1. Pure neutral carbon-obsidian void (ZERO navy-blue AI SaaS tint!)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#040406');
  baseGrad.addColorStop(Math.max(0.08, horizonRatio - 0.06), '#07070a');
  baseGrad.addColorStop(Math.min(0.95, horizonRatio + 0.16), '#050507');
  baseGrad.addColorStop(1, '#020203');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.52;
  const radius = Math.max(w, h) * arcRadiusFactor;
  const crestY = h * horizonRatio;
  const cy = crestY + radius;

  // 2. Sparse crisp platinum & warm-ivory pinpoint stars strictly ABOVE the planetary horizon
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.arc(cx, cy, radius + 1.5, 0, Math.PI * 2, true);
  ctx.clip('evenodd');

  const count = Math.round(Math.min(170, Math.max(46, (w * h) / 12000)) * starDensity);
  let seed = 20261222;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const sx = rand() * w;
    const sy = rand() * Math.min(h * 0.65, crestY + h * 0.26);
    const distFromLimb = Math.hypot(sx - cx, sy - cy) - radius;
    if (distFromLimb < 6) continue;
    const fade = Math.min(1, (distFromLimb - 6) / 34);
    const size = 0.5 + Math.pow(rand(), 3.2) * 1.3;
    const twinkle = 0.8 + 0.2 * Math.sin(t * 1.1 + i * 2.7);
    const alpha = (0.26 + rand() * 0.62) * fade * twinkle;
    const warm = rand() > 0.65;
    ctx.fillStyle = warm
      ? `rgba(255, 246, 232, ${alpha.toFixed(3)})`
      : `rgba(228, 232, 240, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Restrained platinum-silver + whisper-champagne atmospheric halo hugging the planetary limb
  const atmOuter = ctx.createRadialGradient(
    cx, cy, radius - h * 0.14,
    cx, cy, radius + h * 0.22
  );
  atmOuter.addColorStop(0.0, 'rgba(4, 4, 6, 0.0)');
  atmOuter.addColorStop(0.28, `rgba(38, 40, 48, ${(0.36 * glowScale).toFixed(3)})`);
  atmOuter.addColorStop(0.41, `rgba(116, 122, 136, ${(0.26 * glowScale).toFixed(3)})`);
  atmOuter.addColorStop(0.455, `rgba(224, 228, 236, ${(0.32 * glowScale).toFixed(3)})`);
  atmOuter.addColorStop(0.51, `rgba(110, 114, 126, ${(0.14 * glowScale).toFixed(3)})`);
  atmOuter.addColorStop(0.76, 'rgba(32, 34, 40, 0.025)');
  atmOuter.addColorStop(1.0, 'rgba(2, 2, 3, 0.0)');

  ctx.save();
  ctx.fillStyle = atmOuter;
  ctx.fillRect(0, 0, w, h);

  // 4. Focused crest highlight (pure liquid platinum + subtle warm silver sheen)
  const crestGlow = ctx.createRadialGradient(
    w * 0.52, crestY, 2,
    w * 0.52, crestY, w * 0.42
  );
  crestGlow.addColorStop(0.0, `rgba(255, 252, 246, ${(0.18 * glowScale).toFixed(3)})`);
  crestGlow.addColorStop(0.28, `rgba(200, 206, 218, ${(0.09 * glowScale).toFixed(3)})`);
  crestGlow.addColorStop(0.68, `rgba(92, 96, 110, ${(0.03 * glowScale).toFixed(3)})`);
  crestGlow.addColorStop(1.0, 'rgba(2, 2, 3, 0)');
  ctx.fillStyle = crestGlow;
  ctx.fillRect(0, 0, w, h);

  // 5. Razor-fine brushed platinum planetary limb arc
  const arcGrad = ctx.createLinearGradient(w * 0.04, crestY, w * 0.96, crestY);
  arcGrad.addColorStop(0.0, 'rgba(220, 224, 232, 0.0)');
  arcGrad.addColorStop(0.22, `rgba(180, 186, 198, ${(0.32 * glowScale).toFixed(3)})`);
  arcGrad.addColorStop(0.50, `rgba(252, 250, 246, ${(0.86 * glowScale).toFixed(3)})`);
  arcGrad.addColorStop(0.78, `rgba(180, 186, 198, ${(0.32 * glowScale).toFixed(3)})`);
  arcGrad.addColorStop(1.0, 'rgba(220, 224, 232, 0.0)');

  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 1.15, Math.PI * 1.85);
  ctx.strokeStyle = arcGrad;
  ctx.lineWidth = 1.9;
  ctx.shadowColor = 'rgba(244, 244, 248, 0.65)';
  ctx.shadowBlur = 11;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, Math.PI * 1.24, Math.PI * 1.76);
  ctx.strokeStyle = `rgba(255, 255, 255, ${(0.64 * glowScale).toFixed(3)})`;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  // 6. Pure obsidian planet shadow below the horizon
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 1, 0, Math.PI * 2);
  const planetFill = ctx.createRadialGradient(cx, cy, radius * 0.84, cx, cy, radius);
  planetFill.addColorStop(0.0, 'rgba(3, 3, 5, 0.94)');
  planetFill.addColorStop(0.88, 'rgba(6, 6, 9, 0.80)');
  planetFill.addColorStop(1.0, 'rgba(22, 23, 28, 0.0)');
  ctx.fillStyle = planetFill;
  ctx.fill();
  ctx.restore();
}

export function mountOptionASky(canvas, opts = {}) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return () => {};

  const renderOnce = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || window.innerWidth));
    const h = Math.max(200, Math.round(rect.height || window.innerHeight));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawHorizonFrame(ctx, w, h, opts);
  };

  renderOnce();
  const onResize = () => requestAnimationFrame(renderOnce);
  const win = canvas.ownerDocument?.defaultView || window;
  win.addEventListener('resize', onResize);

  let ro = null;
  if (typeof win.ResizeObserver === 'function' && canvas.parentElement) {
    ro = new win.ResizeObserver(onResize);
    ro.observe(canvas.parentElement);
  }

  return () => {
    win.removeEventListener('resize', onResize);
    if (ro) ro.disconnect();
  };
}

/**
 * Interactive 60fps Liquid-Chrome Quantum Core + Gyroscopic Orbital Rings for the Welcome Hero.
 * Gives the opening page an Apple-Pro / Zeiss sculptural centerpiece with authentic liquid-metal shading.
 */
export function mountHeroLiquidCore(canvas) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  let rafId = 0;
  let mx = 0, my = 0;
  let tx = 0, ty = 0;
  let w = 320, h = 160;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const rect = canvas.getBoundingClientRect();
    w = Math.max(220, Math.round(rect.width || 320));
    h = Math.max(120, Math.round(rect.height || 160));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();

  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
    ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('resize', resize);

  const traceBlob = (cx, cy, baseR, t, phaseShift = 0, amp = 1) => {
    const pts = 56;
    ctx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      // Smooth liquid-mercury spherical harmonic ripple
      const ripple =
        Math.sin(a * 3 + t * 1.15 + phaseShift) * 0.068 +
        Math.cos(a * 5 - t * 0.85 + phaseShift * 1.7) * 0.036 +
        Math.sin(a * 2 - t * 1.4 + mx * 1.2) * 0.042;
      const r = baseR * (1 + ripple * amp);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  const drawRing = (cx, cy, rx, ry, rot, t, nodePhase, frontHalf) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    const start = frontHalf ? 0 : Math.PI;
    const end = frontHalf ? Math.PI : Math.PI * 2;
    ctx.ellipse(0, 0, rx, ry, 0, start, end);
    const rg = ctx.createLinearGradient(-rx, 0, rx, 0);
    rg.addColorStop(0, 'rgba(255,255,255,0.05)');
    rg.addColorStop(0.35, frontHalf ? 'rgba(244,244,248,0.62)' : 'rgba(180,186,198,0.22)');
    rg.addColorStop(0.55, frontHalf ? 'rgba(255,248,236,0.88)' : 'rgba(200,204,214,0.28)');
    rg.addColorStop(1, 'rgba(255,255,255,0.06)');
    ctx.strokeStyle = rg;
    ctx.lineWidth = frontHalf ? 1.25 : 0.9;
    ctx.stroke();

    // Orbiting phase electron pearl
    const theta = t * 0.82 + nodePhase;
    const onFront = Math.sin(theta) >= 0;
    if (onFront === frontHalf) {
      const ex = Math.cos(theta) * rx;
      const ey = Math.sin(theta) * ry;
      const eg = ctx.createRadialGradient(ex, ey, 0.5, ex, ey, 9);
      eg.addColorStop(0, 'rgba(255,255,255,1)');
      eg.addColorStop(0.35, 'rgba(226,232,240,0.65)');
      eg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(ex, ey, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const render = (now) => {
    if (!reduced) rafId = requestAnimationFrame(render);
    if (document.hidden) return;
    const t = reduced ? 1.2 : now * 0.001;
    mx += (tx - mx) * 0.07;
    my += (ty - my) * 0.07;

    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.54 + mx * 6;
    const cy = h * 0.52 + my * 4;
    const baseR = Math.min(w * 0.22, h * 0.36);

    // Ambient silver-champagne studio aura behind the liquid-chrome core
    const aura = ctx.createRadialGradient(cx, cy, baseR * 0.25, cx, cy, baseR * 2.45);
    aura.addColorStop(0, 'rgba(244, 244, 248, 0.14)');
    aura.addColorStop(0.45, 'rgba(180, 186, 198, 0.06)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Back halves of 2 inclined precision orbital rings
    drawRing(cx, cy, baseR * 2.15, baseR * 0.62, -0.34 + my * 0.08, t, 0.4, false);
    drawRing(cx, cy, baseR * 1.72, baseR * 0.52, 0.58 - mx * 0.08, -t * 0.78, 2.5, false);

    // Liquid-Chrome / Molten Titanium Morphing Core
    ctx.save();
    traceBlob(cx, cy, baseR, t, 0, 1.0);
    ctx.clip();

    const lx = cx - baseR * (0.36 - mx * 0.24);
    const ly = cy - baseR * (0.42 - my * 0.22);
    const metalGrad = ctx.createRadialGradient(lx, ly, baseR * 0.06, cx, cy, baseR * 1.28);
    metalGrad.addColorStop(0.0, '#ffffff');
    metalGrad.addColorStop(0.16, '#e4e7ee');
    metalGrad.addColorStop(0.36, '#6e7382');
    metalGrad.addColorStop(0.54, '#14151a');
    metalGrad.addColorStop(0.76, '#3c404b');
    metalGrad.addColorStop(0.92, '#c8ccd8');
    metalGrad.addColorStop(1.0, '#ffffff');
    ctx.fillStyle = metalGrad;
    ctx.fillRect(cx - baseR * 1.4, cy - baseR * 1.4, baseR * 2.8, baseR * 2.8);

    // Crisp Apple studio softbox specular reflection pill
    ctx.save();
    ctx.translate(lx + baseR * 0.08, ly + baseR * 0.06);
    ctx.rotate(-0.48);
    const pill = ctx.createRadialGradient(0, 0, 0.5, 0, 0, baseR * 0.34);
    pill.addColorStop(0, 'rgba(255,255,255,0.95)');
    pill.addColorStop(0.5, 'rgba(255,255,255,0.38)');
    pill.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = pill;
    ctx.scale(1.45, 0.62);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // Razor-sharp Fresnel liquid-chrome rim stroke
    traceBlob(cx, cy, baseR, t, 0, 1.0);
    const rimGrad = ctx.createLinearGradient(cx - baseR, cy - baseR, cx + baseR, cy + baseR);
    rimGrad.addColorStop(0, 'rgba(255,255,255,0.92)');
    rimGrad.addColorStop(0.45, 'rgba(180,186,198,0.28)');
    rimGrad.addColorStop(0.85, 'rgba(255,250,242,0.72)');
    rimGrad.addColorStop(1, 'rgba(255,255,255,0.45)');
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Front halves of the 2 precision orbital rings
    drawRing(cx, cy, baseR * 2.15, baseR * 0.62, -0.34 + my * 0.08, t, 0.4, true);
    drawRing(cx, cy, baseR * 1.72, baseR * 0.52, 0.58 - mx * 0.08, -t * 0.78, 2.5, true);
  };

  rafId = requestAnimationFrame(render);

  return () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('resize', resize);
  };
}

export function buildStageSkyDataUrl(doc = document) {
  const c = doc.createElement('canvas');
  c.width = 960;
  c.height = 680;
  const ctx = c.getContext('2d', { alpha: false });
  if (!ctx) return '';
  drawHorizonFrame(ctx, 960, 680, {
    horizonRatio: 0.22,
    arcRadiusFactor: 2.2,
    starDensity: 0.85,
    glowScale: 0.88,
  });
  return c.toDataURL('image/png');
}
