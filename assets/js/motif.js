(function (global) {
  'use strict';
  const TAU = Math.PI * 2, UP = -Math.PI / 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  const parse = s => {
    let m = /rgba?\(([^)]+)\)/.exec(s);
    if (m) return m[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3).map(Number);
    m = /color\(srgb ([^)]+)\)/.exec(s);
    if (m) return m[1].trim().split(/\s+/).slice(0, 3).map(v => Math.round(parseFloat(v) * 255));
    return [128, 128, 128];
  };
  const rgb = (c, a = 1) => a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const shade = (c, amt) => c.map(v => clamp(Math.round(v + amt), 0, 255));
  const mixc = (a, b, p) => a.map((v, i) => Math.round(v * p + b[i] * (1 - p)));

  function readPalette(el) {
    const probe = document.createElement('i');
    probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none';
    el.appendChild(probe);
    const col = (name, fb) => { probe.style.color = fb; probe.style.color = `var(--${name}, ${fb})`; return parse(getComputedStyle(probe).color); };
    const C = {
      motif: [1, 2, 3, 4, 5, 6].map(i => col('motif-' + i, '#4f7f5c')),
      stem: col('stem', '#24453a'), link: col('link', '#3c6b52'), accent: col('accent', '#a9d45a'),
      spark: col('spark', '#f0c64a'), bloom: col('bloom', '#fbf3d6'), ground: col('ground', '#edf1ea'),
      surface: col('surface', '#f7f9f4'), deep: col('deep', '#0e2219'), text: col('text', '#10261c'),
    };
    probe.remove();
    return C;
  }

  function paintLeaf(c, s, col) {
    c.beginPath(); c.moveTo(0, 0);
    c.bezierCurveTo(s * .55, -s * .2, s * .5, -s * .8, 0, -s * 1.15);
    c.bezierCurveTo(-s * .5, -s * .8, -s * .55, -s * .2, 0, 0);
    const gr = c.createLinearGradient(-s * .5, 0, s * .5, -s); gr.addColorStop(0, rgb(col)); gr.addColorStop(1, rgb(shade(col, 30)));
    c.fillStyle = gr; c.globalAlpha = .93; c.fill();
    c.globalAlpha = .55; c.strokeStyle = rgb(shade(col, 60)); c.lineWidth = .7;
    c.beginPath(); c.moveTo(0, -s * .05); c.quadraticCurveTo(s * .06, -s * .55, 0, -s * 1.05); c.stroke(); c.globalAlpha = 1;
  }
  function paintStar(c, s) {
    c.beginPath(); c.moveTo(0, -s);
    c.quadraticCurveTo(0, 0, s, 0); c.quadraticCurveTo(0, 0, 0, s);
    c.quadraticCurveTo(0, 0, -s, 0); c.quadraticCurveTo(0, 0, 0, -s); c.fill();
  }
  function paintHeart(c, s) {
    c.beginPath(); c.moveTo(0, s * .38);
    c.bezierCurveTo(-s * .95, -s * .15, -s * .45, -s * .9, 0, -s * .38);
    c.bezierCurveTo(s * .45, -s * .9, s * .95, -s * .15, 0, s * .38); c.fill();
  }
  function paintCoin(c, s, col, flip) {
    c.save(); c.scale(flip, 1);
    const gr = c.createLinearGradient(-s, -s, s, s); gr.addColorStop(0, rgb(shade(col, 45))); gr.addColorStop(1, rgb(shade(col, -10)));
    c.fillStyle = gr; c.beginPath(); c.arc(0, 0, s, 0, TAU); c.fill();
    c.lineWidth = Math.max(.8, s * .12); c.strokeStyle = rgb(shade(col, -40), .7); c.stroke();
    c.lineWidth = Math.max(.6, s * .08); c.strokeStyle = rgb(shade(col, 70), .75);
    c.beginPath(); c.arc(0, 0, s * .62, 0, TAU); c.stroke();
    c.restore();
  }
  function paintPlus(c, s, col) {
    const t = s * .36, r = t * .45;
    c.fillStyle = rgb(col);
    for (const [w, h] of [[s, t], [t, s]]) {
      c.beginPath();
      if (c.roundRect) c.roundRect(-w / 2, -h / 2, w, h, r); else c.rect(-w / 2, -h / 2, w, h);
      c.fill();
    }
  }
  function motes(count, paint) {
    return {
      count,
      init: (st, R) => ({ x: R(0, st.W), y: R(0, st.H), r: R(.6, 2.2), v: R(.08, .3), ph: R(0, TAU) }),
      draw(c, p, st, scene, time, C) {
        p.y -= p.v; p.x += Math.sin(time * .001 + p.ph) * .2;
        if (p.y < -10) { p.y = st.H + 10; p.x = Math.random() * st.W; }
        paint(c, p, time, C, st);
      },
    };
  }

  const PRESETS = {
    leaf: {
      structure: 'branch',
      seeds: { desktop: [[.58, 1.15], [.2, .72], [.84, .6]], mobile: [[.66, .95], [.22, .6]] },
      trunk: 9, depth: 5, height: [.26, .36], speed: [2.4, 3.2], shrink: [.55, .78],
      kids: (b, rnd) => b.depth === 0 ? 3 : (rnd() > .35 ? 2 : 3),
      child: (b, i, n, R) => b.ang + (i - (n - 1) / 2) * R(.38, .7) + R(-.15, .15),
      init(b, R) { b.curl = R(-.012, .012); },
      steer(b, R) { b.ang += b.curl + (UP - b.ang) * .004 + R(-.03, .03); },
      stem(c, b, x0, y0, x1, y1, w, C) {
        c.strokeStyle = rgb(b.depth < 2 ? C.stem : C.link); c.globalAlpha = b.depth < 2 ? .92 : .8;
        c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.globalAlpha = 1;
      },
      node: {
        every: [16, 30], ends: 3,
        make: (b, R, rnd, C, k) => ({
          ang: k.end ? b.ang + R(-1.2, 1.2) : b.ang + (rnd() > .5 ? 1 : -1) * R(.6, 1.2),
          size: k.end ? R(12, 22) : R(10, 20) * (b.depth > 2 ? .8 : 1), col: C.motif[(rnd() * 6) | 0],
        }),
        paint(c, n, s, time, C, wind) { c.rotate(n.ang + Math.PI / 2 + Math.sin(time * .0016 + n.ph) * .08 + wind); paintLeaf(c, s, n.col); },
      },
      tip: {
        chance: .55, make: R => ({ r: R(3.5, 6) }),
        paint(c, tp, g, time, C, wind) {
          const r = tp.r * easeOutBack(g);
          c.rotate(tp.ph + time * .00025 + wind * .3); c.fillStyle = rgb(C.bloom);
          for (let i = 0; i < 5; i++) { c.rotate(1.2566); c.beginPath(); c.ellipse(0, -r * .8, r * .55, r * .82, 0, 0, TAU); c.fill(); }
          c.fillStyle = rgb(C.spark); c.beginPath(); c.arc(0, 0, r * .42, 0, TAU); c.fill();
        },
      },
      particles: motes([54, 26], (c, p, time, C) => {
        c.fillStyle = rgb(C.spark, .35 + .35 * Math.sin(time * .002 + p.ph));
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill();
      }),
    },

    circuit: {
      structure: 'branch',
      seeds: { desktop: [[.58, 1.2], [.22, .8], [.82, .7], [.4, .55]], mobile: [[.66, 1], [.24, .7]] },
      trunk: 3, depth: 4, height: [.22, .32], speed: [2.8, 3.4], shrink: [.6, .85],
      kids: (b, rnd) => b.depth === 0 ? 3 : (rnd() > .4 ? 2 : 1),
      child(b, i, n, R, rnd) {
        const sets = n >= 3 ? [-1, 0, 1] : [[-1, 1], [-1, 0], [0, 1]][(rnd() * 3) | 0];
        return UP + sets[i] * Math.PI / 4;
      },
      init(b, R) { b.seg = R(24, 60); b.ang = UP; },
      steer(b, R, rnd) {
        b.seg -= b.speed;
        if (b.seg > 0) return false;
        b.seg = R(26, 72);
        if (Math.abs(b.ang - UP) < .01) { if (rnd() < .55) b.ang = UP + (rnd() > .5 ? 1 : -1) * Math.PI / 4; else return false; }
        else if (rnd() < .7) b.ang = UP; else return false;
        return true;
      },
      turnUp(b) { b.ang = UP; b.seg = 40; },
      width: b => b.depth === 0 ? 3 : b.depth === 1 ? 2.2 : 1.5,
      stem(c, b, x0, y0, x1, y1, w, C) {
        c.strokeStyle = rgb(b.depth < 2 ? C.stem : C.link, b.depth < 2 ? 1 : .8);
        c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      },
      node: {
        every: [44, 80], turnChance: .45, ends: 0,
        make: (b, R, rnd, C, k) => ({ kind: k.turn ? 'via' : 'pad', size: k.turn ? R(4, 6) : R(6, 9), col: C.motif[(rnd() * 6) | 0] }),
        paint(c, n, s, time, C) {
          if (n.kind === 'via') {
            c.strokeStyle = rgb(n.col); c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, s * .6, 0, TAU); c.stroke();
            c.fillStyle = rgb(C.ground); c.beginPath(); c.arc(0, 0, s * .25, 0, TAU); c.fill();
          } else {
            c.fillStyle = rgb(n.col); c.fillRect(-s / 2, -s / 2, s, s);
            c.fillStyle = rgb(shade(n.col, -60)); c.fillRect(-s / 5, -s / 5, s / 2.5, s / 2.5);
          }
        },
      },
      tip: {
        chance: .85, make: R => ({ r: R(2.6, 4.4) }),
        paint(c, tp, g, time, C) {
          const r = tp.r * easeOutBack(g) * (1 + .1 * Math.sin(time * .004 + tp.ph));
          const gl = c.createRadialGradient(0, 0, 0, 0, 0, r * 3);
          gl.addColorStop(0, rgb(C.bloom, .28)); gl.addColorStop(1, rgb(C.bloom, 0));
          c.fillStyle = gl; c.beginPath(); c.arc(0, 0, r * 3, 0, TAU); c.fill();
          c.strokeStyle = rgb(C.bloom); c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
          c.fillStyle = rgb(C.spark); c.beginPath(); c.arc(0, 0, r * .45, 0, TAU); c.fill();
        },
      },
      particles: {
        count: [22, 10],
        init: () => ({ b: null, i: 0, v: 2 + Math.random() * 1.5 }),
        draw(c, p, st, scene, time, C) {
          if (!p.b || p.i >= p.b.pts.length - 1) {
            const pool = scene.branches.filter(b => b.pts.length > 8);
            if (!pool.length) return;
            p.b = pool[(Math.random() * pool.length) | 0]; p.i = 0;
          }
          p.i += p.v;
          for (let k = 5; k >= 0; k--) {
            const q = p.b.pts[Math.max(0, Math.floor(p.i) - k * 2)]; if (!q) continue;
            const s = k ? 2 : 3.2;
            c.fillStyle = rgb(k ? C.accent : C.bloom, k ? (1 - k / 6) * .7 : 1);
            c.fillRect(q[0] - s / 2, q[1] - s / 2, s, s);
          }
        },
      },
    },

    coin: {
      structure: 'branch',
      seeds: { desktop: [[.56, 1.15], [.22, .78], [.8, .68]], mobile: [[.64, 1], [.24, .66]] },
      trunk: 3.4, depth: 4, height: [.18, .28], speed: [2.4, 3], shrink: [.62, .82],
      kids: (b, rnd) => b.depth === 0 ? 3 : (rnd() > .45 ? 2 : 1),
      child: (b, i, n, R) => UP + (i - (n - 1) / 2) * R(.5, .85),
      init(b, R, rnd) { b.seg = R(14, 36); b.dir = rnd() > .5 ? 1 : -1; b.ang = UP + b.dir * R(.2, .6); },
      steer(b, R, rnd) {
        b.seg -= b.speed;
        if (b.seg > 0) return false;
        b.seg = R(16, 44);
        const dip = rnd() < .22 ? -.55 : 1;
        b.ang = UP + b.dir * R(.15, 1.05) * dip;
        return true;
      },
      width: b => b.depth === 0 ? 3.2 : 2,
      stem(c, b, x0, y0, x1, y1, w, C) {
        c.strokeStyle = rgb(b.depth < 1 ? C.stem : C.link, b.depth < 1 ? 1 : .85);
        c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      },
      node: {
        every: 0, turnChance: .65, ends: 0,
        make: (b, R, rnd, C) => ({ size: R(4.5, 7.5), col: C.motif[2 + ((rnd() * 3) | 0)] }),
        paint(c, n, s, time, C) { paintCoin(c, s, n.col, .55 + .45 * Math.abs(Math.cos(time * .0012 + n.ph))); },
      },
      tip: {
        chance: .75, make: R => ({ r: R(7, 11) }),
        paint(c, tp, g, time, C) {
          const r = tp.r * easeOutBack(g);
          const gl = c.createRadialGradient(0, 0, 0, 0, 0, r * 3);
          gl.addColorStop(0, rgb(C.spark, .35)); gl.addColorStop(1, rgb(C.spark, 0));
          c.fillStyle = gl; c.beginPath(); c.arc(0, 0, r * 3, 0, TAU); c.fill();
          paintCoin(c, r, C.accent, .6 + .4 * Math.abs(Math.cos(time * .001 + tp.ph)));
          const tw = .5 + .5 * Math.sin(time * .003 + tp.ph);
          c.save(); c.translate(r * .7, -r * .7); c.rotate(time * .0006); c.fillStyle = rgb(C.bloom, tw); paintStar(c, r * .55 * (.6 + tw * .5)); c.restore();
        },
      },
      particles: motes([40, 18], (c, p, time, C) => {
        const tw = .5 + .5 * Math.sin(time * .003 + p.ph);
        c.save(); c.translate(p.x, p.y); c.fillStyle = rgb(C.spark, .25 + .55 * tw); paintStar(c, p.r * 1.8 * (.5 + tw * .6)); c.restore();
      }),
    },

    bubble: {
      structure: 'branch',
      seeds: { desktop: [[.6, 1.1], [.24, .74], [.84, .62]], mobile: [[.66, .95], [.24, .62]] },
      trunk: 7, depth: 4, height: [.26, .36], speed: [2.2, 2.8], shrink: [.6, .8],
      kids: (b, rnd) => b.depth === 0 ? 3 : 2,
      child: (b, i, n, R) => b.ang + (i - (n - 1) / 2) * R(.5, .8),
      init(b, R) { b.curl = R(-.008, .008); },
      steer(b, R) { b.ang += b.curl + (UP - b.ang) * .006 + R(-.012, .012); },
      stem(c, b, x0, y0, x1, y1, w, C) {
        c.strokeStyle = rgb(b.depth < 2 ? C.stem : C.link, b.depth < 2 ? .7 : .55);
        c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      },
      node: {
        every: [24, 42], ends: 1,
        make: (b, R, rnd, C) => ({ size: R(8, 14), col: C.motif[(rnd() * 4) | 0] }),
        paint(c, n, s, time, C) { c.rotate(Math.sin(time * .0012 + n.ph) * .2); paintPlus(c, s, n.col); },
      },
      tip: {
        chance: .7, make: R => ({ r: R(6, 10) }),
        paint(c, tp, g, time, C) {
          const r = tp.r * easeOutBack(g) * (1 + .05 * Math.sin(time * .002 + tp.ph));
          c.fillStyle = rgb(C.bloom, .92); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
          c.strokeStyle = rgb(C.accent); c.lineWidth = 1.5; c.stroke();
          c.fillStyle = rgb(C.motif[4]); paintHeart(c, r * .7);
        },
      },
      particles: motes([30, 14], (c, p, time, C) => {
        c.strokeStyle = rgb(C.link, .18 + .12 * Math.sin(time * .002 + p.ph)); c.lineWidth = 1;
        c.beginPath(); c.arc(p.x, p.y, p.r * 2.6, 0, TAU); c.stroke();
      }),
    },

    skyline: {
      structure: 'stack',
      particles: motes([30, 14], (c, p, time, C, st) => {
        if (p.y > st.H * .6) return;
        c.fillStyle = rgb(C.spark, .2 + .3 * Math.sin(time * .002 + p.ph));
        c.beginPath(); c.arc(p.x, p.y, p.r * .8, 0, TAU); c.fill();
      }),
    },
  };

  function branchScene(st, P) {
    const { R, rnd, C } = st;
    const S = { branches: [], nodes: [], tips: [], parts: [] };
    const node = P.node || {};
    const mk = (b, k) => Object.assign({ x: b.x, y: b.y, t: 0, ph: R(0, TAU) }, node.make(b, R, rnd, C, k));
    const Branch = (x, y, ang, len, width, depth, speed) => {
      const b = { x, y, ang, len, width, depth, speed, grown: 0, since: R(0, 14), every: node.every ? R(node.every[0], node.every[1]) : 0, done: false, pts: [[x, y]] };
      P.init && P.init(b, R, rnd);
      return b;
    };
    const seed = (x, s) => {
      S.branches.push(Branch(x, st.H + 4, UP + R(-.18, .18), st.H * R(P.height[0], P.height[1]) * s, P.trunk * s + R(0, P.trunk * .2), 0, R(P.speed[0], P.speed[1])));
    };
    const widthOf = b => P.width ? P.width(b) : Math.max(.6, b.width * (1 - b.grown / b.len * .55));
    function grow(b) {
      if (b.done) return;
      const turned = P.steer(b, R, rnd);
      if (turned && node.turnChance && rnd() < node.turnChance) S.nodes.push(mk(b, { turn: true }));
      const nx = b.x + Math.cos(b.ang) * b.speed, ny = b.y + Math.sin(b.ang) * b.speed;
      const w = widthOf(b);
      P.stem(st.octx, b, b.x, b.y, nx, ny, w, C);
      b.x = nx; b.y = ny; b.grown += b.speed; b.since += b.speed; b.pts.push([nx, ny]);
      if (b.depth >= 1 && b.every && b.since > b.every) { b.since = 0; S.nodes.push(mk(b, {})); }
      if (b.y < st.top) b.grown = b.len;
      const edge = Math.min(b.x, st.W - b.x), outward = b.x < st.W / 2 ? Math.cos(b.ang) < -.01 : Math.cos(b.ang) > .01;
      if (edge < 90 && outward) { if (P.turnUp) P.turnUp(b); else b.ang += (UP - b.ang) * .08 * (1 - edge / 90); }
      if (edge < 34) b.grown = b.len;
      if (b.grown >= b.len) {
        b.done = true;
        if (b.depth < P.depth && b.len > 18 && b.y > st.top + 10) {
          const n = P.kids(b, rnd);
          for (let i = 0; i < n; i++) {
            const kid = Branch(b.x, b.y, 0, b.len * R(P.shrink[0], P.shrink[1]), w * .78, b.depth + 1, b.speed * R(.88, 1.02));
            kid.ang = P.child(b, i, n, R, rnd);
            S.branches.push(kid);
          }
        } else {
          for (let i = 0; i < (node.ends || 0); i++) S.nodes.push(mk(b, { end: true }));
          if (P.tip && rnd() < P.tip.chance) S.tips.push(Object.assign({ x: b.x, y: b.y, t: 0, ph: R(0, TAU), delay: R(0, .6) }, P.tip.make(R)));
        }
      }
    }
    const seeds = st.mobile ? P.seeds.mobile : P.seeds.desktop;
    seeds.forEach(([fx, s]) => seed(st.W * fx, s));
    const pc = P.particles ? P.particles.count[st.mobile ? 1 : 0] : 0;
    S.parts = Array.from({ length: pc }, () => P.particles.init(st, R));
    return {
      branches: S.branches,
      step() { const active = S.branches.filter(b => !b.done); for (let k = 0; k < 3; k++) for (const b of active) grow(b); },
      draw(c, time) {
        const wind = Math.sin(time * .0007) * .05, D = st.DPR;
        for (const n of S.nodes) {
          if (n.t < 1) n.t = Math.min(1, n.t + .03);
          const s = n.size * easeOutBack(n.t); if (s <= .2) continue;
          c.setTransform(D, 0, 0, D, 0, 0); c.translate(n.x, n.y); node.paint(c, n, s, time, C, wind);
        }
        for (const tp of S.tips) {
          if (tp.t < 1 + tp.delay) tp.t += .016;
          const g = clamp(tp.t - tp.delay, 0, 1); if (!g) continue;
          c.setTransform(D, 0, 0, D, 0, 0); c.translate(tp.x, tp.y); P.tip.paint(c, tp, g, time, C, wind);
        }
        c.setTransform(D, 0, 0, D, 0, 0);
        for (const p of S.parts) P.particles.draw(c, p, st, this, time, C);
      },
      plant(x, y) { seed(x, .35 + (1 - y / st.H) * .5); },
      finish() {
        let guard = 0;
        while (S.branches.some(b => !b.done) && guard++ < 6000) S.branches.filter(b => !b.done).forEach(grow);
        S.nodes.forEach(n => (n.t = 1)); S.tips.forEach(tp => (tp.t = 1 + tp.delay));
      },
    };
  }

  function stackScene(st, P) {
    const { R, rnd, C } = st;
    const ground = st.H, avail = ground - st.top;
    const focal = st.W * (st.mobile ? .68 : .62);
    const bump = x => (1 + .7 * Math.exp(-Math.pow((x - focal) / (st.W * .16), 2))) * (.45 + .55 * clamp((x / st.W - .1) / .45, 0, 1));
    const list = [];
    let clock = 0;
    const back = mixc(C.motif[2], C.ground, .45), back2 = mixc(C.motif[3], C.ground, .4);
    function windows(b) {
      const cols = Math.max(1, Math.floor((b.w - 8) / 9)), rows = Math.max(1, Math.floor((b.h - 12) / 13));
      const ox = (b.w - cols * 9 + 4) / 2;
      b.win = [];
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) if (rnd() < .42) b.win.push({ x: b.x + ox + k * 9, r, at: R(.1, 4.5), col: rnd() > .35 ? C.bloom : C.spark });
    }
    function add(x, w, h, opt) {
      const b = Object.assign({ x, w, h, delay: clock + R(0, .5) + Math.abs(x - focal) / st.W * .9, dur: R(1.5, 2.5), col: C.motif[[0, 1, 5][(rnd() * 3) | 0]], antenna: rnd() < .35, ph: R(0, TAU) }, opt);
      if (!b.back && b.type !== 'house') windows(b);
      list.push(b);
      return b;
    }
    for (let x = 20; x < st.W - 40;) {
      const w = R(28, 78) * (st.mobile ? .8 : 1), wx = Math.min(w, st.W - 20 - x);
      add(x, wx, Math.min(avail * .9, avail * R(.2, .44) * bump(x)), { back: true, col: rnd() > .5 ? back : back2 });
      x += w + R(-4, 6);
    }
    for (let x = 34; x < st.W - 54;) {
      const house = rnd() < .28;
      let w = house ? R(34, 56) : R(34, 92) * (st.mobile ? .8 : 1);
      w = Math.min(w, st.W - 34 - x); if (w < 22) break;
      const h = house ? avail * R(.07, .12) : Math.min(avail * .96, avail * R(.12, .42) * bump(x));
      add(x, w, h, house ? { type: 'house', roof: Math.min(w * .5, 26) } : {});
      x += w + R(5, 14);
    }
    const parts = Array.from({ length: P.particles.count[st.mobile ? 1 : 0] }, () => P.particles.init(st, R));
    let t0 = null, t = 0;
    function drawBuilding(c, b) {
      const p = easeOut(clamp((t - b.delay) / b.dur, 0, 1)); if (!p) return;
      const hh = b.h * p, y = ground - hh;
      if (b.back) { c.fillStyle = rgb(b.col); c.fillRect(b.x, y, b.w, hh); return; }
      const gr = c.createLinearGradient(0, y, 0, ground); gr.addColorStop(0, rgb(shade(b.col, 12))); gr.addColorStop(1, rgb(shade(b.col, -14)));
      c.fillStyle = gr; c.fillRect(b.x, y, b.w, hh);
      c.fillStyle = rgb(shade(b.col, 38), .55); c.fillRect(b.x, y, 2, hh);
      if (p < 1) { c.fillStyle = rgb(C.accent); c.fillRect(b.x - 3, y - 1.5, b.w + 6, 2.5); }
      const done = b.delay + b.dur;
      if (b.type === 'house') {
        const g = clamp((t - done) / .6, 0, 1);
        if (g) {
          const rh = b.roof * easeOutBack(g);
          c.fillStyle = rgb(shade(b.col, -24)); c.beginPath(); c.moveTo(b.x - 4, y); c.lineTo(b.x + b.w / 2, y - rh); c.lineTo(b.x + b.w + 4, y); c.closePath(); c.fill();
          const lit = clamp((t - done - .5) / .5, 0, 1);
          c.fillStyle = rgb(C.spark, lit); c.fillRect(b.x + b.w * .2, y + hh * .3, b.w * .22, hh * .3);
          c.fillStyle = rgb(C.bloom, lit * .9); c.fillRect(b.x + b.w * .58, y + hh * .45, b.w * .2, hh * .55);
        }
        return;
      }
      for (const wn of b.win) {
        const wy = ground - 10 - (wn.r + 1) * 13;
        if (wy < y + 4) continue;
        const a = clamp((t - done - wn.at) / .4, 0, 1); if (!a) continue;
        c.fillStyle = rgb(wn.col, a * .92); c.fillRect(wn.x, wy, 5, 7);
      }
      if (t > done && b.antenna && y > st.top + 26) {
        const ah = Math.min(24, b.h * .12);
        c.strokeStyle = rgb(shade(b.col, -20)); c.lineWidth = 1.5; c.beginPath(); c.moveTo(b.x + b.w / 2, y); c.lineTo(b.x + b.w / 2, y - ah); c.stroke();
        c.fillStyle = rgb(C.spark, .45 + .55 * Math.max(0, Math.sin(st.time * .003 + b.ph)));
        c.beginPath(); c.arc(b.x + b.w / 2, y - ah, 2.4, 0, TAU); c.fill();
      }
    }
    return {
      step(time) { if (t0 === null) t0 = time; t = (time - t0) / 1000; clock = t; st.time = time; },
      draw(c, time) {
        c.setTransform(st.DPR, 0, 0, st.DPR, 0, 0);
        for (const b of list) if (b.back) drawBuilding(c, b);
        for (const p of parts) P.particles.draw(c, p, st, this, time, C);
        for (const b of list) if (!b.back) drawBuilding(c, b);
        c.fillStyle = rgb(C.stem, .9); c.fillRect(0, ground - 2, st.W, 2);
      },
      plant(x, y) {
        const w = R(30, 60), cx = clamp(x - w / 2, 34, st.W - 34 - w);
        add(cx, w, Math.min(avail * .96, avail * (.25 + (1 - y / st.H) * .6)), { delay: t, dur: R(1.2, 1.8), antenna: true });
      },
      finish() { t0 = -1e9; t = 1e6; },
    };
  }

  function mount(box, opts = {}) {
    let canvas = box.querySelector('canvas');
    if (!canvas) { canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); box.prepend(canvas); }
    const ctx = canvas.getContext('2d');
    const off = document.createElement('canvas'), octx = off.getContext('2d');
    const reduce = opts.still || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const st = { octx };
    let P, scene, visible = true, painted = false, raf = 0, alive = true;

    function start() {
      st.W = box.clientWidth; st.H = box.clientHeight;
      if (!st.W || !st.H) return;
      st.DPR = Math.min(devicePixelRatio || 1, st.W < 760 ? 1.5 : 2);
      for (const c of [canvas, off]) { c.width = st.W * st.DPR; c.height = st.H * st.DPR; }
      octx.setTransform(st.DPR, 0, 0, st.DPR, 0, 0); octx.clearRect(0, 0, st.W, st.H);
      const name = opts.motif || box.dataset.motif || getComputedStyle(box).getPropertyValue('--motif').trim() || 'leaf';
      st.name = PRESETS[name] ? name : 'leaf';
      P = PRESETS[st.name];
      st.C = readPalette(box);
      st.rnd = mulberry(opts.seed ?? 20261110); st.R = (a, b) => a + st.rnd() * (b - a);
      st.mobile = st.W < 560;
      st.top = opts.top ?? Math.min(150, st.H * .18);
      scene = (P.structure === 'stack' ? stackScene : branchScene)(st, P);
      if (reduce) scene.finish();
      painted = false;
    }
    function frame(time) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      if (!visible || !scene || (reduce && painted)) return;
      scene.step(time);
      ctx.setTransform(st.DPR, 0, 0, st.DPR, 0, 0); ctx.clearRect(0, 0, st.W, st.H);
      ctx.drawImage(off, 0, 0, st.W, st.H);
      scene.draw(ctx, reduce ? 0 : time);
      painted = true;
    }
    const onTap = e => {
      if (opts.tap === false || e.target.closest('a,button,input,label,select,textarea')) return;
      const r = box.getBoundingClientRect();
      scene && scene.plant(e.clientX - r.left, e.clientY - r.top);
      if (reduce) { scene.finish(); painted = false; }
    };
    box.addEventListener('click', onTap);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; });
    io.observe(box);
    let lastW = 0, lastH = 0;
    const ro = new ResizeObserver(() => {
      if (Math.abs(box.clientWidth - lastW) > 60 || Math.abs(box.clientHeight - lastH) > 80) { lastW = box.clientWidth; lastH = box.clientHeight; start(); }
    });
    ro.observe(box);
    start(); lastW = st.W; lastH = st.H;
    raf = requestAnimationFrame(frame);
    return {
      reload: start,
      get motif() { return st.name; },
      plant: (x, y) => scene && scene.plant(x, y),
      destroy() { alive = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); box.removeEventListener('click', onTap); },
    };
  }

  const Motif = {
    mount,
    define(name, preset) { PRESETS[name] = preset; },
    get presets() { return Object.keys(PRESETS); },
    paint: { leaf: paintLeaf, coin: paintCoin, plus: paintPlus, star: paintStar, heart: paintHeart },
  };
  global.Motif = Motif;
  const auto = () => document.querySelectorAll('[data-motif-auto]').forEach(el => { if (!el._motif) el._motif = mount(el); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})(window);
