/* Sacred Moments living-art showcase */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const state = {
    verses: [],
    index: 0,
    trans: localStorage.getItem("sm-trans") || "web",
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    raf: 0,
    t0: performance.now(),
    particles: new Map(),
    lightning: { until: 0, next: 0, bolt: null, started: false },
    swipeHintSeen: sessionStorage.getItem("sm-hint") === "1",
  };

  const track = $("#track");
  const ui = $("#ui");
  const refEl = $("#ref");
  const titleEl = $("#vtitle");
  const textEl = $("#text");
  const counterEl = $("#counter");
  const card = $("#card");
  const drawer = $("#drawer");
  const drawerList = $("#drawerList");
  const prevBtn = $("#prev");
  const nextBtn = $("#next");

  function seedRng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashId(id) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  function buildParticles(verse) {
    const fx = verse.fx || {};
    const rand = seedRng(hashId(verse.id));
    const pack = { stars: [], motes: [], embers: [], glints: [], plants: [], filaments: [] };

    if (fx.stars) {
      const dens = fx.stars.density || 60;
      const [x0, y0, w, h] = fx.stars.region || [0, 0, 1, 0.5];
      const rich = !!fx.stars.rich;
      for (let i = 0; i < dens; i++) {
        const bright = rich ? Math.pow(rand(), 0.55) : rand();
        pack.stars.push({
          x: x0 + rand() * w,
          y: y0 + rand() * h,
          r: 0.4 + bright * (rich ? 2.1 : 1.5),
          base: 0.25 + bright * 0.75,
          rate: 0.6 + rand() * (rich ? 2.4 : 1.8),
          phase: rand() * Math.PI * 2,
          layer: rand(),
        });
      }
      if (fx.stars.milkyWay) {
        const mw = fx.stars.milkyWay;
        for (let i = 0; i < (rich ? 90 : 50); i++) {
          const t = rand();
          const along = t * 1.2 - 0.1;
          const off = (rand() - 0.5) * 0.16;
          const ang = mw.angle || 0;
          pack.stars.push({
            x: 0.08 + along * Math.cos(ang) - off * Math.sin(ang),
            y: (mw.y || 0.25) + along * 0.35 * Math.sin(ang) + off * Math.cos(ang),
            r: 0.3 + rand() * 1.1,
            base: 0.08 + rand() * 0.22,
            rate: 0.3 + rand() * 0.8,
            phase: rand() * Math.PI * 2,
            layer: 0.2,
            soft: true,
          });
        }
      }
    }

    if (fx.motes) {
      const [x0, y0, w, h] = fx.motes.region || [0, 0, 1, 1];
      for (let i = 0; i < (fx.motes.count || 16); i++) {
        pack.motes.push({
          x: x0 + rand() * w,
          y: y0 + rand() * h,
          r: 0.6 + rand() * 1.6,
          spx: (rand() - 0.5) * 0.012,
          spy: (-0.004 - rand() * 0.01),
          phase: rand() * Math.PI * 2,
          color: fx.motes.color || "white",
        });
      }
    }

    if (fx.fire) {
      for (let i = 0; i < (fx.fire.embers || 12); i++) {
        pack.embers.push({
          x: 0, y: 0,
          life: rand(),
          speed: 0.08 + rand() * 0.16,
          drift: (rand() - 0.5) * 0.06,
          r: 0.8 + rand() * 1.6,
          phase: rand() * Math.PI * 2,
        });
      }
    }

    if (fx.plants) {
      for (const region of fx.plants.regions || []) {
        const [x0, y0, w, h] = region;
        const n = Math.round((fx.plants.glints || 16) / (fx.plants.regions.length || 1));
        for (let i = 0; i < n; i++) {
          pack.plants.push({
            x: x0 + rand() * w,
            y: y0 + rand() * h,
            phase: rand() * Math.PI * 2,
            rate: 0.5 + rand() * 1.2,
            r: 0.5 + rand() * 1.3,
          });
        }
      }
    }

    if (fx.water) {
      for (let i = 0; i < (fx.water.glints || 14); i++) {
        pack.glints.push({
          x: rand(),
          y: rand(),
          phase: rand() * Math.PI * 2,
          rate: 0.7 + rand() * 1.6,
          w: 4 + rand() * 14,
        });
      }
    }

    if (fx.radiance) {
      for (let i = 0; i < 10; i++) {
        pack.filaments.push({
          a0: rand() * Math.PI * 2,
          span: 0.5 + rand() * 0.9,
          len: 0.55 + rand() * 0.7,
          phase: rand() * Math.PI * 2,
          width: 0.7 + rand() * 1.2,
        });
      }
    }

    return pack;
  }

  function ensureParticles(verse) {
    if (!state.particles.has(verse.id)) state.particles.set(verse.id, buildParticles(verse));
    return state.particles.get(verse.id);
  }

  function strokeRay(ctx, len, halfW) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-halfW, len);
    ctx.lineTo(halfW, len);
    ctx.closePath();
    ctx.fill();
  }

  function drawRays(ctx, W, H, t, rays) {
    const x = rays.x * W, y = rays.y * H;
    const count = rays.count || 12;
    const spread = rays.spread || 1.15;
    const length = (rays.length || 0.8) * Math.max(W, H);
    const intensity = rays.intensity || 1;
    const sweep = (rays.sweep || 0.08) * Math.sin(t * 0.22);
    const breathe = 0.72 + 0.28 * Math.sin(t * 0.55);
    const isSun = rays.color === "sun";
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = "lighter";
    ctx.rotate(-Math.PI / 2 + sweep);
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count - 0.5) * spread * Math.PI;
      const pulse = 0.55 + 0.45 * Math.sin(t * 0.7 + i * 0.62);
      const alpha = 0.045 * intensity * breathe * pulse;
      ctx.save();
      ctx.rotate(a);
      const g = ctx.createLinearGradient(0, 0, 0, length);
      if (isSun) {
        g.addColorStop(0, `rgba(255, 232, 180, ${alpha * 2.2})`);
        g.addColorStop(0.35, `rgba(255, 200, 120, ${alpha})`);
        g.addColorStop(1, "rgba(255, 180, 80, 0)");
      } else {
        g.addColorStop(0, `rgba(255, 255, 255, ${alpha * 2.4})`);
        g.addColorStop(0.4, `rgba(255, 255, 255, ${alpha})`);
        g.addColorStop(1, "rgba(255, 255, 255, 0)");
      }
      ctx.fillStyle = g;
      strokeRay(ctx, length, 8 + 18 * pulse);
      ctx.restore();
    }
    // source bloom
    const br = (isSun ? 0.14 : 0.12) * Math.min(W, H) * (0.9 + 0.1 * Math.sin(t * 0.8));
    const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, br);
    if (isSun) {
      bg.addColorStop(0, `rgba(255, 245, 210, ${0.28 * intensity * breathe})`);
      bg.addColorStop(0.45, `rgba(255, 200, 120, ${0.12 * intensity})`);
      bg.addColorStop(1, "rgba(255, 170, 80, 0)");
    } else {
      bg.addColorStop(0, `rgba(255, 255, 255, ${0.32 * intensity * breathe})`);
      bg.addColorStop(0.5, `rgba(255, 255, 255, ${0.10 * intensity})`);
      bg.addColorStop(1, "rgba(255, 255, 255, 0)");
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRadiance(ctx, W, H, t, rad, pack) {
    const x = rad.x * W, y = rad.y * H;
    const r = (rad.r || 0.18) * Math.min(W, H);
    const breathe = 0.82 + 0.18 * Math.sin(t * 0.7);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(x, y, r * 0.12, x, y, r * 1.65 * breathe);
    g.addColorStop(0, `rgba(255, 255, 255, ${0.22 * breathe})`);
    g.addColorStop(0.35, `rgba(255, 255, 255, ${0.10 * breathe})`);
    g.addColorStop(0.7, `rgba(255, 255, 255, 0.035)`);
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.65 * breathe, 0, Math.PI * 2);
    ctx.fill();

    // flowing white filaments
    for (const f of pack.filaments) {
      const rot = f.a0 + Math.sin(t * 0.25 + f.phase) * 0.35;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.10 + 0.08 * Math.sin(t * 0.8 + f.phase)})`;
      ctx.lineWidth = f.width;
      ctx.lineCap = "round";
      ctx.beginPath();
      const len = r * f.len * (0.9 + 0.1 * Math.sin(t * 0.5 + f.phase));
      ctx.moveTo(r * 0.25, 0);
      ctx.quadraticCurveTo(len * 0.55, Math.sin(t * 0.6 + f.phase) * r * 0.18, len, Math.sin(t * 0.4 + f.phase) * r * 0.12);
      ctx.stroke();
      ctx.restore();
    }

    // white sparkles
    for (let i = 0; i < 18; i++) {
      const a = i * 0.7 + t * 0.15;
      const d = r * (0.35 + 0.7 * (0.5 + 0.5 * Math.sin(t * 0.4 + i)));
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a * 0.85) * d * 0.85;
      const al = 0.15 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.3), 3);
      ctx.fillStyle = `rgba(255, 255, 255, ${al})`;
      ctx.beginPath();
      ctx.arc(px, py, 0.7 + al * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStars(ctx, W, H, t, starsCfg, pack, verseStarted) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const s of pack.stars) {
      const tw = Math.pow(0.5 + 0.5 * Math.sin(t * s.rate + s.phase), s.soft ? 1 : 2.2);
      const a = s.base * (s.soft ? 0.7 + 0.3 * tw : 0.35 + 0.65 * tw);
      const r = s.r * (0.75 + 0.35 * tw);
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, a)})`;
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, r, 0, Math.PI * 2);
      ctx.fill();
      if (!s.soft && s.base > 0.7 && tw > 0.7) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${a * 0.55})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(s.x * W - r * 3, s.y * H);
        ctx.lineTo(s.x * W + r * 3, s.y * H);
        ctx.moveTo(s.x * W, s.y * H - r * 3);
        ctx.lineTo(s.x * W, s.y * H + r * 3);
        ctx.stroke();
      }
    }
    if (starsCfg.guideStar) {
      const gx = starsCfg.guideStar.x * W, gy = starsCfg.guideStar.y * H;
      const pulse = 0.7 + 0.3 * Math.sin(t * 1.15);
      const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 28 * pulse);
      rg.addColorStop(0, `rgba(255, 255, 255, ${0.85 * pulse})`);
      rg.addColorStop(0.25, `rgba(255, 248, 230, ${0.28 * pulse})`);
      rg.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(gx, gy, 28 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.65 * pulse})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(gx - 18 * pulse, gy);
      ctx.lineTo(gx + 18 * pulse, gy);
      ctx.moveTo(gx, gy - 18 * pulse);
      ctx.lineTo(gx, gy + 18 * pulse);
      ctx.stroke();
    }

    // shooting stars
    const every = starsCfg.shooting || 10;
    const cycle = every;
    const local = (t + hashId(starsCfg.density + "") % 7) % cycle;
    if (local < 1.15) {
      const rand = seedRng((Math.floor((t + 3) / cycle) + 19) * 9973);
      const x0 = 0.1 + rand() * 0.75;
      const y0 = 0.04 + rand() * 0.32;
      const p = local / 1.15;
      const len = 0.16 + rand() * 0.1;
      const x1 = x0 + p * len;
      const y1 = y0 + p * len * (0.35 + rand() * 0.2);
      const fade = p < 0.15 ? p / 0.15 : (p > 0.7 ? (1 - p) / 0.3 : 1);
      const g = ctx.createLinearGradient(x0 * W, y0 * H, x1 * W, y1 * H);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.7, `rgba(255,255,255,${0.55 * fade})`);
      g.addColorStop(1, `rgba(255,255,255,${0.95 * fade})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x0 * W, y0 * H);
      ctx.lineTo(x1 * W, y1 * H);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWater(ctx, W, H, t, water, pack) {
    const y0 = water.y0 * H;
    const y1 = (water.y1 || 1) * H;
    const x0 = (water.x0 || 0) * W;
    const x1 = (water.x1 || 1) * W;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    ctx.globalCompositeOperation = "lighter";

    // moving highlight bands
    for (let i = 0; i < 5; i++) {
      const yy = y0 + ((t * (8 + i * 3) + i * 40) % (y1 - y0 + 40));
      const g = ctx.createLinearGradient(x0, yy - 10, x0, yy + 10);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, `rgba(210, 230, 255, ${0.045 + 0.02 * Math.sin(t + i)})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x0, yy - 10, x1 - x0, 20);
    }

    // horizontal caustics
    ctx.strokeStyle = "rgba(230, 245, 255, 0.09)";
    ctx.lineWidth = 1;
    const rows = 7;
    for (let i = 0; i < rows; i++) {
      const yy = y0 + (i + 1) / (rows + 1) * (y1 - y0);
      ctx.beginPath();
      for (let x = x0; x <= x1; x += 8) {
        const y = yy + Math.sin(x * 0.02 + t * 0.9 + i) * 3.5 + Math.sin(x * 0.05 + t * 1.3 + i * 2) * 2;
        if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    for (const gnt of pack.glints) {
      const gx = x0 + gnt.x * (x1 - x0);
      const gy = y0 + gnt.y * (y1 - y0);
      const al = Math.pow(0.5 + 0.5 * Math.sin(t * gnt.rate + gnt.phase), 4);
      if (al < 0.12) continue;
      ctx.fillStyle = `rgba(255, 255, 255, ${al * 0.85})`;
      ctx.beginPath();
      ctx.ellipse(gx, gy, gnt.w * al, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (water.cascade) {
      const cx0 = (water.cx0 || water.x0 || 0.1) * W;
      const cx1 = (water.cx1 || water.x1 || 0.3) * W;
      const cy0 = (water.cy0 || water.y0) * H;
      const cy1 = (water.cy1 || (water.y0 + 0.2)) * H;
      for (let i = 0; i < 10; i++) {
        const x = cx0 + ((i / 10 + t * 0.07) % 1) * (cx1 - cx0);
        const fall = ((t * (0.35 + i * 0.05) + i * 0.17) % 1);
        const y = cy0 + fall * (cy1 - cy0);
        ctx.fillStyle = `rgba(255,255,255,${0.18 * (1 - fall)})`;
        ctx.fillRect(x, y, 1.6, 6);
      }
    }
    ctx.restore();
  }

  function drawMist(ctx, W, H, t, mist) {
    ctx.save();
    const layers = mist.layers || 2;
    const op = mist.opacity || 1;
    for (let i = 0; i < layers; i++) {
      const speed = (0.008 + i * 0.006) * (i % 2 ? -1 : 1);
      const xOff = ((t * speed * W) % (W * 1.4));
      const y = (mist.y0 + (mist.y1 - mist.y0) * ((i + 0.5) / layers)) * H;
      const hh = ((mist.y1 - mist.y0) / layers) * H * 1.6;
      const alpha = (0.07 + 0.04 * (i % 2)) * op;
      for (let k = -1; k <= 2; k++) {
        const x = xOff + k * W * 0.7;
        const g = ctx.createRadialGradient(x, y, 10, x, y, Math.max(W * 0.55, hh));
        g.addColorStop(0, `rgba(220, 226, 232, ${alpha})`);
        g.addColorStop(1, "rgba(220, 226, 232, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, W * 0.55, hh, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (mist.keepOff) {
      const [kx, ky, kr] = mist.keepOff;
      ctx.globalCompositeOperation = "destination-out";
      const r = kr * Math.min(W, H) * 1.15;
      const g = ctx.createRadialGradient(kx * W, ky * H, r * 0.25, kx * W, ky * H, r);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(kx * W, ky * H, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFire(ctx, W, H, t, fire, pack) {
    const x = fire.x * W, y = fire.y * H;
    const r = (fire.r || 0.06) * Math.min(W, H);
    const flicker = 0.82 + 0.18 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1.2);
    const mode = fire.mode || "campfire";
    const reach = mode === "campfire" ? 6.2 : 4.4;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(x, y - r * 0.4, r * 0.15, x, y, r * reach * flicker);
    g.addColorStop(0, `rgba(255, 230, 170, ${0.42 * flicker})`);
    g.addColorStop(0.2, `rgba(255, 170, 60, ${0.22 * flicker})`);
    g.addColorStop(0.55, `rgba(255, 110, 30, ${0.08 * flicker})`);
    g.addColorStop(1, "rgba(255, 80, 10, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * reach * flicker, 0, Math.PI * 2);
    ctx.fill();

    // small flame body
    ctx.translate(x, y);
    ctx.scale(flicker, 0.9 + 0.15 * Math.sin(t * 9));
    const flame = ctx.createLinearGradient(0, -r * 2.2, 0, r * 0.6);
    flame.addColorStop(0, "rgba(255, 245, 210, 0.85)");
    flame.addColorStop(0.45, "rgba(255, 170, 50, 0.55)");
    flame.addColorStop(1, "rgba(255, 90, 20, 0)");
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, 0);
    ctx.quadraticCurveTo(-r * 0.2, -r * 1.1, 0, -r * (mode === "lamp" ? 2.0 : 2.6));
    ctx.quadraticCurveTo(r * 0.2, -r * 1.1, r * 0.55, 0);
    ctx.closePath();
    ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    for (const e of pack.embers) {
      e.life += 0.004 * e.speed * 16;
      if (e.life > 1) e.life = 0;
      const ex = x + Math.sin(t * 0.8 + e.phase) * r * 0.8 + e.drift * e.life * W * 0.15;
      const ey = y - e.life * r * (mode === "campfire" ? 8 : 5);
      const a = (1 - e.life) * 0.7;
      ctx.fillStyle = `rgba(255, ${160 + 60 * (1 - e.life)}, 60, ${a})`;
      ctx.beginPath();
      ctx.arc(ex, ey, e.r * (1 - e.life * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMotes(ctx, W, H, t, pack) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const m of pack.motes) {
      const x = ((m.x + t * m.spx) % 1 + 1) % 1 * W;
      const y = ((m.y + t * m.spy) % 1 + 1) % 1 * H;
      const a = 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.9 + m.phase));
      let col = `rgba(255,255,255,${a})`;
      if (m.color === "gold") col = `rgba(255, 220, 150, ${a})`;
      else if (m.color === "leaf") col = `rgba(210, 240, 180, ${a * 0.85})`;
      else if (m.color === "petal") col = `rgba(255, 214, 230, ${a})`;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlants(ctx, W, H, t, pack) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of pack.plants) {
      const sway = Math.sin(t * 0.7 + p.phase) * 0.008;
      const al = Math.pow(0.5 + 0.5 * Math.sin(t * p.rate + p.phase), 3);
      if (al < 0.15) continue;
      ctx.fillStyle = `rgba(230, 255, 200, ${al * 0.55})`;
      ctx.beginPath();
      ctx.arc((p.x + sway) * W, p.y * H, p.r * (0.7 + al), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWings(ctx, W, H, t, wings) {
    const x = wings.x * W, y = wings.y * H;
    const r = (wings.r || 0.3) * Math.min(W, H);
    const breathe = 0.85 + 0.15 * Math.sin(t * 0.6);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = `rgba(255,255,255,${0.08 * breathe})`;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1;
      const k = i % 4;
      ctx.beginPath();
      ctx.ellipse(x + side * r * (0.25 + k * 0.12), y + k * r * 0.08, r * (0.45 - k * 0.06) * breathe, r * 0.22, side * 0.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const a = 0.2 + 0.35 * Math.sin(t * 1.4 + i);
      const px = x + Math.cos(t * 0.2 + i) * r * (0.3 + (i % 5) * 0.12);
      const py = y + Math.sin(t * 0.15 + i * 0.7) * r * 0.35 + ((t * 0.03 + i * 0.1) % 0.4) * r;
      ctx.fillStyle = `rgba(255,255,255,${a * 0.55})`;
      ctx.beginPath();
      ctx.arc(px, py, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSheen(ctx, W, H, t, sheen) {
    const x = sheen.x * W, y = sheen.y * H;
    const w = sheen.w * W, h = sheen.h * H;
    const p = (0.5 + 0.5 * Math.sin(t * 0.55));
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const gx = x - w * 0.6 + p * w * 1.6;
    const g = ctx.createLinearGradient(gx - 20, y, gx + 20, y + h * 0.2);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, "rgba(255, 245, 220, 0.16)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.7, h * 0.7, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function makeBolt(origin, rand) {
    const pts = [[origin[0], origin[1]]];
    let x = origin[0], y = origin[1];
    const segs = 7 + Math.floor(rand() * 4);
    for (let i = 0; i < segs; i++) {
      x += (rand() - 0.55) * 0.06;
      y += 0.035 + rand() * 0.04;
      pts.push([x, y]);
    }
    const forks = [];
    if (rand() > 0.35) {
      const mid = pts[2 + Math.floor(rand() * 3)] || pts[2];
      const f = [[mid[0], mid[1]]];
      let fx = mid[0], fy = mid[1];
      for (let i = 0; i < 3; i++) {
        fx += 0.03 + rand() * 0.04;
        fy += 0.03 + rand() * 0.03;
        f.push([fx, fy]);
      }
      forks.push(f);
    }
    return { pts, forks };
  }

  function drawLightning(ctx, W, H, t, verse, lg) {
    const L = state.lightning;
    if (!L.started || L.verseId !== verse.id) {
      L.started = true;
      L.verseId = verse.id;
      L.next = t + (lg.first || 2.5);
      L.until = 0;
      L.bolt = null;
    }
    if (t >= L.next && t >= L.until) {
      const rand = seedRng(Math.floor(t * 1000) ^ hashId(verse.id));
      const origin = lg.points[Math.floor(rand() * lg.points.length)];
      L.bolt = makeBolt(origin, rand);
      L.until = t + 0.9;
      const gap = (lg.minGap || 5) + rand() * ((lg.maxGap || 8) - (lg.minGap || 5));
      L.next = t + 0.9 + gap;
    }
    if (t > L.until || !L.bolt) return;
    const age = t - (L.until - 0.9);
    // 0.12s up, ~0.8s down
    let amp;
    if (age < 0.12) amp = age / 0.12;
    else amp = Math.max(0, 1 - (age - 0.12) / 0.78);
    amp = Math.pow(amp, 0.8);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    // sky flash
    const flash = ctx.createRadialGradient(L.bolt.pts[0][0] * W, L.bolt.pts[0][1] * H, 10, L.bolt.pts[0][0] * W, L.bolt.pts[0][1] * H, Math.max(W, H) * 0.7);
    flash.addColorStop(0, `rgba(220, 230, 255, ${0.22 * amp})`);
    flash.addColorStop(1, "rgba(200, 210, 255, 0)");
    ctx.fillStyle = flash;
    ctx.fillRect(0, 0, W, H);

    const strokeBolt = (pts, width, alpha) => {
      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = p[0] * W, y = p[1] * H;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = `rgba(230, 240, 255, ${alpha})`;
      ctx.lineWidth = width;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
    };
    strokeBolt(L.bolt.pts, 5.5, 0.25 * amp);
    strokeBolt(L.bolt.pts, 1.8, 0.85 * amp);
    for (const f of L.bolt.forks) {
      strokeBolt(f, 3, 0.18 * amp);
      strokeBolt(f, 1.2, 0.65 * amp);
    }
    ctx.restore();
  }

  function renderVerse(canvas, verse, t) {
    const ctx = canvas.getContext("2d");
    const dpr = canvas._dpr || 1;
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (state.reduced) return;
    const fx = verse.fx || {};
    const pack = ensureParticles(verse);
    if (fx.stars) drawStars(ctx, W, H, t, fx.stars, pack);
    if (fx.rays) drawRays(ctx, W, H, t, fx.rays);
    if (fx.mist) drawMist(ctx, W, H, t, fx.mist);
    if (fx.water) drawWater(ctx, W, H, t, fx.water, pack);
    if (fx.plants) drawPlants(ctx, W, H, t, pack);
    if (fx.motes) drawMotes(ctx, W, H, t, pack);
    if (fx.wings) drawWings(ctx, W, H, t, fx.wings);
    if (fx.sheen) drawSheen(ctx, W, H, t, fx.sheen);
    if (fx.fire) drawFire(ctx, W, H, t, fx.fire, pack);
    if (fx.radiance) drawRadiance(ctx, W, H, t, fx.radiance, pack);
    if (fx.lightning) drawLightning(ctx, W, H, t, verse, fx.lightning);
  }

  function sizeCanvas(canvas) {
    // Measure the slide/art/stage box — never window.innerWidth / innerHeight —
    // so living-art anchors stay aligned on both the desktop 9:16 stage and iPhone.
    const frame = canvas.closest(".art") || canvas.closest(".slide") || canvas.closest(".stage") || canvas;
    const rect = frame.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    canvas._dpr = dpr;
  }

  function activateCanvases(index) {
    state.verses.forEach((v, i) => {
      const slide = track.children[i];
      if (!slide) return;
      const art = slide.querySelector(".art");
      const near = Math.abs(i - index) <= 1;
      let c = art.querySelector("canvas");
      if (near) {
        if (!c) {
          c = document.createElement("canvas");
          art.appendChild(c);
        }
        sizeCanvas(c);
        art.classList.toggle("is-active", i === index && !state.reduced);
      } else {
        if (c) c.remove();
        art.classList.remove("is-active");
      }
    });
  }

  function loop(now) {
    const t = (now - state.t0) / 1000;
    const i = state.index;
    const slide = track.children[i];
    if (slide) {
      const c = slide.querySelector("canvas");
      if (c) renderVerse(c, state.verses[i], t);
    }
    state.raf = requestAnimationFrame(loop);
  }

  function setTranslation(tr) {
    if (!["web", "bsb", "kjv"].includes(tr)) tr = "web";
    state.trans = tr;
    localStorage.setItem("sm-trans", tr);
    $$(".pills button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tr === tr ? "true" : "false"));
    const v = state.verses[state.index];
    if (v) textEl.textContent = v[tr];
  }

  function updateChrome() {
    const v = state.verses[state.index];
    if (!v) return;
    refEl.textContent = v.reference;
    titleEl.textContent = v.title;
    textEl.textContent = v[state.trans];
    counterEl.textContent = `${state.index + 1} / ${state.verses.length}`;
    prevBtn.disabled = state.index === 0;
    nextBtn.disabled = state.index === state.verses.length - 1;
    $$(".vitem", drawerList).forEach((el, i) => el.classList.toggle("current", i === state.index));
  }

  function goTo(i, smooth = true) {
    i = Math.max(0, Math.min(state.verses.length - 1, i));
    const slide = track.children[i];
    if (!slide) return;
    slide.scrollIntoView({ behavior: smooth && !state.reduced ? "smooth" : "instant", inline: "start", block: "nearest" });
    state.index = i;
    state.lightning.started = false;
    activateCanvases(i);
    updateChrome();
    preloadAround(i);
  }

  function currentFromScroll() {
    const w = track.clientWidth || 1;
    return Math.max(0, Math.min(state.verses.length - 1, Math.round(track.scrollLeft / w)));
  }

  function preloadAround(i) {
    for (const j of [i + 1, i + 2, i - 1]) {
      const v = state.verses[j];
      if (!v) continue;
      const img = new Image();
      img.src = v.image;
    }
  }

  function buildSlides() {
    const frag = document.createDocumentFragment();
    state.verses.forEach((v, i) => {
      const sec = document.createElement("section");
      sec.className = "slide";
      sec.dataset.id = v.id;
      sec.setAttribute("aria-label", `${v.reference}. ${v.title}`);
      const art = document.createElement("div");
      art.className = "art";
      const img = document.createElement("img");
      img.src = v.image;
      img.alt = `${v.reference} — ${v.title}`;
      img.decoding = "async";
      img.loading = i < 2 ? "eager" : "lazy";
      if (i === 0) img.fetchPriority = "high";
      art.appendChild(img);
      sec.appendChild(art);
      frag.appendChild(sec);
    });
    track.appendChild(frag);
  }

  function buildDrawer() {
    drawerList.innerHTML = "";
    state.verses.forEach((v, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "vitem" + (i === 0 ? " current" : "");
      b.innerHTML = `<img src="${v.thumb}" alt="" width="46" height="76" loading="lazy"><span class="meta"><strong>${v.reference}</strong><span>${v.title}</span></span>`;
      b.addEventListener("click", () => {
        closeDrawer();
        goTo(i);
      });
      drawerList.appendChild(b);
    });
  }

  function openDrawer() {
    drawer.hidden = false;
    requestAnimationFrame(() => drawer.classList.add("open"));
    const cur = $(".vitem.current");
    if (cur) cur.scrollIntoView({ block: "center" });
  }
  function closeDrawer() {
    drawer.classList.remove("open");
    setTimeout(() => { if (!drawer.classList.contains("open")) drawer.hidden = true; }, 300);
  }

  function bind() {
    $$(".pills button").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      setTranslation(b.dataset.tr);
    }));
    prevBtn.addEventListener("click", (e) => { e.stopPropagation(); goTo(state.index - 1); });
    nextBtn.addEventListener("click", (e) => { e.stopPropagation(); goTo(state.index + 1); });
    $("#openDrawer").addEventListener("click", (e) => { e.stopPropagation(); openDrawer(); });
    $("#closeDrawer").addEventListener("click", (e) => { e.stopPropagation(); closeDrawer(); });
    drawer.addEventListener("click", (e) => { if (e.target === drawer) closeDrawer(); });
    card.addEventListener("click", (e) => e.stopPropagation());
    $(".topbar").addEventListener("click", (e) => e.stopPropagation());
    $$(".nav").forEach((n) => n.addEventListener("click", (e) => e.stopPropagation()));

    let tapStart = null;
    document.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".card, .topbar, .nav, .drawer, .icon-btn, .pills")) return;
      tapStart = { x: e.clientX, y: e.clientY, t: Date.now() };
    });
    document.addEventListener("pointerup", (e) => {
      if (!tapStart) return;
      const dx = Math.abs(e.clientX - tapStart.x);
      const dy = Math.abs(e.clientY - tapStart.y);
      const dt = Date.now() - tapStart.t;
      tapStart = null;
      if (dx < 10 && dy < 10 && dt < 400) {
        document.body.classList.toggle("immersive");
      }
    });

    let scrollT = null;
    track.addEventListener("scroll", () => {
      if (scrollT) cancelAnimationFrame(scrollT);
      scrollT = requestAnimationFrame(() => {
        const i = currentFromScroll();
        if (i !== state.index) {
          state.index = i;
          state.lightning.started = false;
          activateCanvases(i);
          updateChrome();
          preloadAround(i);
        }
      });
    }, { passive: true });

    document.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") goTo(state.index + 1);
      else if (e.key === "ArrowLeft") goTo(state.index - 1);
      else if (e.key === "Escape") {
        closeDrawer();
        document.body.classList.remove("immersive");
      }
    });

    matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (ev) => {
      state.reduced = ev.matches;
      activateCanvases(state.index);
    });

    window.addEventListener("resize", () => activateCanvases(state.index));
    const stage = document.getElementById("stage");
    if (stage && typeof ResizeObserver !== "undefined") {
      new ResizeObserver(() => activateCanvases(state.index)).observe(stage);
    }
  }

  async function start() {
    const res = await fetch("verses.json");
    const data = await res.json();
    state.verses = data.verses || [];
    if (!["web", "bsb", "kjv"].includes(state.trans)) state.trans = "web";
    buildSlides();
    buildDrawer();
    bind();
    setTranslation(state.trans);
    updateChrome();
    ui.hidden = false;
    activateCanvases(0);
    preloadAround(0);
    state.t0 = performance.now();
    state.raf = requestAnimationFrame(loop);

    const first = track.querySelector("img");
    const reveal = () => {
      $("#boot").classList.add("go");
      if (!state.swipeHintSeen) {
        const hint = $("#hint");
        hint.hidden = false;
        sessionStorage.setItem("sm-hint", "1");
        setTimeout(() => { hint.hidden = true; }, 4500);
      }
    };
    if (first && first.complete) reveal();
    else if (first) first.addEventListener("load", reveal, { once: true });
    else reveal();
    setTimeout(reveal, 1800);
  }

  start().catch((err) => {
    console.error(err);
    $("#boot").innerHTML = "<p>Unable to load Sacred Moments</p>";
  });
})();
