(function () {
  'use strict';
  const { $, $$ } = R;
  const cv = $('[data-cv]'), ctx = cv.getContext('2d');
  const TAU = Math.PI * 2;
  const reduce = R.reduce;

  function col(name) {
    const d = document.createElement('i'); d.style.color = `var(${name})`; document.body.append(d);
    const c = getComputedStyle(d).color; d.remove();
    return (c.match(/[\d.]+/g) || [128, 128, 128]).slice(0, 3).map(Number);
  }
  const C = { link: col('--link'), accent: col('--accent'), spark: col('--spark'), text: col('--text'), bloom: col('--bloom'), err: col('--error'), stem: col('--stem'), ground: col('--ground') };
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  let W = 0, H = 0, DPR = 1, cx = 0, cy = 0, unit = 1;
  const cam = { yaw: .6, pitch: .42, dist: 760, vyaw: 0 };
  function resize() {
    W = cv.clientWidth; H = cv.clientHeight;
    DPR = Math.min(devicePixelRatio || 1, W < 760 ? 1.5 : 2);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const mobile = W < 760;
    cx = mobile ? W / 2 : W * .5;
    cy = mobile ? H * .5 : H * .5;
    unit = Math.min(W / (mobile ? 640 : 1080), H / (mobile ? 640 : 760));
  }
  addEventListener('resize', resize);

  function proj(x, y, z) {
    const cs = Math.cos(cam.yaw), sn = Math.sin(cam.yaw);
    const X = x * cs - z * sn; let Z = x * sn + z * cs;
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const Y = y * cp - Z * sp; Z = y * sp + Z * cp;
    const s = 700 / (Z + cam.dist);
    return { x: cx + X * s * unit, y: cy + Y * s * unit, s: s * unit, z: Z };
  }

  const rnd = (() => { let a = 20261118; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
  const stars = Array.from({ length: 160 }, () => {
    const a = rnd() * TAU, b = Math.acos(rnd() * 2 - 1), r = 700 + rnd() * 500;
    return { x: r * Math.sin(b) * Math.cos(a), y: r * Math.cos(b) * .6 - 120, z: r * Math.sin(b) * Math.sin(a), tw: rnd() * TAU };
  });
  const FLOOR = 190;

  const nodes = new Map();
  let first = true, tot = null, selected = null, now = 0;
  const hx = (k, i) => parseInt(k.substr(i * 3, 3), 16) / 4095;
  function place(n) {
    const r = 150 + hx(n.k, 1) * 220;
    const a = hx(n.k, 0) * TAU + r * .004;
    n.tx = Math.cos(a) * r; n.tz = Math.sin(a) * r; n.ty = (hx(n.k, 2) - .5) * 110 - 10;
    n.ang = a; n.r = r;
  }
  const sizeOf = n => 8 + Math.min(18, Math.sqrt(n.bytes / 1e6) * 1.5);

  const packets = [];
  function pathOf(n, k) {
    const m = .55 * k;
    return [[0, 0, 0], [Math.cos(n.ang) * n.r * m, 40 * k, Math.sin(n.ang) * n.r * m], [n.x, n.y, n.z]];
  }
  function along(pts, t) {
    const seg = t < .5 ? 0 : 1, u = t < .5 ? t * 2 : (t - .5) * 2;
    const a = pts[seg], b = pts[seg + 1];
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  }
  function send(n, color, speed) { packets.push({ n, t: 0, v: speed, c: color }); }

  let last = performance.now(), radar = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = t; return; }
    const dt = Math.min(50, t - last); last = t; now = t;
    if (!drag.on) { cam.yaw += (reduce ? 0 : .00005 * dt) + cam.vyaw; cam.vyaw *= .94; }
    radar = (radar + dt * .0006) % TAU;
    ctx.clearRect(0, 0, W, H);

    for (const s of stars) {
      const p = proj(s.x, s.y, s.z); if (p.z < -cam.dist + 50) continue;
      const a = .25 + .25 * Math.sin(t * .001 + s.tw);
      ctx.fillStyle = rgba(C.text, a * Math.min(1, p.s * 1.2)); ctx.fillRect(p.x, p.y, 1.2, 1.2);
    }

    ctx.lineWidth = 1;
    for (let i = -600; i <= 600; i += 60) {
      for (const [x1, z1, x2, z2] of [[i, -600, i, 600], [-600, i, 600, i]]) {
        const a = proj(x1, FLOOR, z1), b = proj(x2, FLOOR, z2);
        const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        g.addColorStop(0, rgba(C.link, 0)); g.addColorStop(.5, rgba(C.link, .1)); g.addColorStop(1, rgba(C.link, 0));
        ctx.strokeStyle = g; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    for (const rr of [160, 320, 480]) ring3d(0, FLOOR, 0, rr, rgba(C.link, .13), 1, 64);
    const ra = proj(0, FLOOR, 0), rb = proj(Math.cos(radar) * 480, FLOOR, Math.sin(radar) * 480);
    const rg = ctx.createLinearGradient(ra.x, ra.y, rb.x, rb.y);
    rg.addColorStop(0, rgba(C.accent, 0)); rg.addColorStop(1, rgba(C.accent, .5));
    ctx.strokeStyle = rg; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ra.x, ra.y); ctx.lineTo(rb.x, rb.y); ctx.stroke();

    for (const n of nodes.values()) {
      const k = Math.max(0, Math.min(1, (t - n.born) / 1600)), e = 1 - Math.pow(1 - k, 3);
      n.x = n.tx * e; n.y = n.ty * e; n.z = n.tz * e;
      n.alpha = n.dying ? Math.max(0, 1 - (t - n.dying) / 1200) : Math.min(1, k * 1.5);
      if (n.dying && n.alpha <= 0) { nodes.delete(n.k); if (selected === n.k) select(null); }
    }

    for (const n of nodes.values()) {
      const pts = pathOf(n, 1).map(q => proj(...q));
      const hot = n.pend.length > 0;
      ctx.strokeStyle = rgba(hot ? C.accent : C.link, (hot ? .45 : .16) * n.alpha);
      ctx.lineWidth = hot ? 1.4 : 1;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y); ctx.lineTo(pts[2].x, pts[2].y); ctx.stroke();
      const fl = proj(n.x, FLOOR, n.z), np = proj(n.x, n.y, n.z);
      ctx.strokeStyle = rgba(C.link, .07 * n.alpha); ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(np.x, np.y); ctx.lineTo(fl.x, fl.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = rgba(C.link, .25 * n.alpha); ctx.fillRect(fl.x - 1.5, fl.y - 1, 3, 2);
    }

    for (let i = packets.length - 1; i >= 0; i--) {
      const pk = packets[i];
      pk.t += pk.v * dt / 1000;
      if (pk.t >= 1 || !nodes.has(pk.n.k)) { if (pk.t >= 1 && pk.c === C.accent) pk.n.flash = t; packets.splice(i, 1); continue; }
      const pts = pathOf(pk.n, 1);
      for (let j = 5; j >= 0; j--) {
        const q = proj(...along(pts, Math.max(0, pk.t - j * .018)));
        const sz = j ? 2 : 3.4;
        ctx.fillStyle = rgba(j ? pk.c : C.bloom, j ? (1 - j / 6) * .6 : 1);
        ctx.fillRect(q.x - sz / 2, q.y - sz / 2, sz, sz);
      }
    }

    drawCore(t);

    const list = [...nodes.values()].map(n => ({ n, p: proj(n.x, n.y, n.z) })).sort((a, b) => b.p.z - a.p.z);
    for (const { n, p } of list) drawNode(n, p, t);
  }

  function ring3d(x, y, z, r, style, w, seg, dash) {
    ctx.strokeStyle = style; ctx.lineWidth = w; if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU, p = proj(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    ctx.stroke(); if (dash) ctx.setLineDash([]);
  }

  function hex(x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = rot + i * TAU / 6; i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    ctx.closePath();
  }

  function drawCore(t) {
    const p = proj(0, 0, 0), top = proj(0, -90, 0), bot = proj(0, FLOOR, 0);
    const g = ctx.createLinearGradient(bot.x, bot.y, top.x, top.y);
    g.addColorStop(0, rgba(C.accent, 0)); g.addColorStop(.6, rgba(C.accent, .35)); g.addColorStop(1, rgba(C.accent, 0));
    ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bot.x, bot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const busy = tot && tot.pending > 0;
    ring3d(0, 0, 0, 46, rgba(C.link, .55), 1.2, 48, [3, 5]);
    ring3d(0, 0, 0, 70 + Math.sin(t * .002) * 3, rgba(busy ? C.accent : C.link, busy ? .5 : .25), 1, 64);
    ring3d(0, FLOOR, 0, 46, rgba(C.accent, .25), 1, 40);
    const r = 18 * p.s / .9;
    const gl = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
    gl.addColorStop(0, rgba(C.bloom, .55)); gl.addColorStop(.35, rgba(C.accent, .22)); gl.addColorStop(1, rgba(C.accent, 0));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.2, 0, TAU); ctx.fill();
    hex(p.x, p.y, r, t * .0004); ctx.strokeStyle = rgba(C.accent, .95); ctx.lineWidth = 1.6; ctx.stroke();
    hex(p.x, p.y, r * .55, -t * .0007); ctx.fillStyle = rgba(C.accent, .9); ctx.fill();
  }

  function drawNode(n, p, t) {
    const a = n.alpha; if (a <= 0) return;
    const r = sizeOf(n) * p.s;
    const hot = n.pend.length > 0, sel = selected === n.k;
    const flash = n.flash ? Math.max(0, 1 - (t - n.flash) / 900) : 0;
    const gl = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
    gl.addColorStop(0, rgba(hot || flash ? C.accent : C.link, (.32 + flash * .4) * a)); gl.addColorStop(1, rgba(C.link, 0));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(p.x, p.y, r * 3, 0, TAU); ctx.fill();
    const files = n.img + n.vid, shown = Math.min(files, 22);
    for (let i = 0; i < shown; i++) {
      const isVid = i < Math.round(shown * n.vid / Math.max(1, files));
      const orbit = sizeOf(n) + 10 + (i % 3) * 6;
      const ang = t * .0005 * (1 + (i % 3) * .3) + i / shown * TAU;
      const q = proj(n.x + Math.cos(ang) * orbit, n.y + Math.sin(ang * 2) * 3, n.z + Math.sin(ang) * orbit);
      const s = Math.max(1.6, 3.2 * q.s);
      ctx.fillStyle = rgba(isVid ? C.spark : C.link, .85 * a);
      if (isVid) { ctx.beginPath(); ctx.moveTo(q.x, q.y - s); ctx.lineTo(q.x + s, q.y + s * .8); ctx.lineTo(q.x - s, q.y + s * .8); ctx.fill(); }
      else ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s);
    }
    for (let i = 0; i < Math.min(n.viewers, 8); i++) {
      const ang = t * .0012 + i / Math.max(1, n.viewers) * TAU, orbit = sizeOf(n) + 6;
      const q = proj(n.x + Math.cos(ang) * orbit * .3, n.y + Math.sin(ang) * orbit, n.z + Math.cos(ang) * orbit);
      ctx.fillStyle = rgba(C.bloom, .9 * a); ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(1.4, 2.2 * q.s), 0, TAU); ctx.fill();
    }
    hex(p.x, p.y, r, Math.PI / 6);
    ctx.fillStyle = rgba(C.ground, .85 * a); ctx.fill();
    ctx.strokeStyle = rgba(hot ? C.accent : C.link, a); ctx.lineWidth = sel ? 2 : 1.3;
    if (n.locked) ctx.setLineDash([3, 2]);
    ctx.stroke(); ctx.setLineDash([]);
    hex(p.x, p.y, r * .45, Math.PI / 6);
    ctx.fillStyle = rgba(hot ? C.accent : C.link, (.5 + .3 * Math.sin(t * .003 + hx(n.k, 3) * 6)) * a); ctx.fill();
    if (hot) {
      const pr = n.pend.reduce((s, x) => s + x.p, 0) / n.pend.length;
      ctx.strokeStyle = rgba(C.accent, a); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 5, -Math.PI / 2, -Math.PI / 2 + pr * TAU); ctx.stroke();
      ctx.strokeStyle = rgba(C.accent, .2 * a); ctx.beginPath(); ctx.arc(p.x, p.y, r + 5, 0, TAU); ctx.stroke();
    }
    if (flash) { ctx.strokeStyle = rgba(C.accent, flash * a); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, r + (1 - flash) * 30, 0, TAU); ctx.stroke(); }
    if (sel) {
      const b = r + 12, l = 7;
      ctx.strokeStyle = rgba(C.accent, 1); ctx.lineWidth = 1.5; ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.moveTo(p.x + sx * b, p.y + sy * (b - l)); ctx.lineTo(p.x + sx * b, p.y + sy * b); ctx.lineTo(p.x + sx * (b - l), p.y + sy * b);
      }
      ctx.stroke();
    }
    n.sx = p.x; n.sy = p.y; n.sr = r;
  }

  const drag = { on: false, x: 0, y: 0, moved: 0 };
  cv.addEventListener('pointerdown', e => { drag.on = true; drag.x = e.clientX; drag.y = e.clientY; drag.moved = 0; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (!drag.on) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
    cam.yaw -= dx * .006; cam.vyaw = -dx * .0008;
    cam.pitch = Math.max(.12, Math.min(.95, cam.pitch + dy * .003));
  });
  const up = e => {
    if (!drag.on) return; drag.on = false;
    if (drag.moved > 8) return;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 1e9;
    for (const n of nodes.values()) { const d = Math.hypot(n.sx - x, n.sy - y); if (d < n.sr + 18 && d < bd) { bd = d; best = n; } }
    select(best ? best.k : null);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { drag.on = false; });
  cv.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(420, Math.min(1300, cam.dist + e.deltaY * .6)); }, { passive: false });

  const card = $('[data-node]');
  function select(k) {
    selected = k;
    card.hidden = !k;
    if (k) fillCard();
  }
  function fillCard() {
    const n = nodes.get(selected); if (!n) return select(null);
    $('[data-n-k]', card).textContent = n.k.slice(0, 6).toUpperCase();
    const pr = n.pend.length ? Math.round(n.pend.reduce((s, x) => s + x.p, 0) / n.pend.length * 100) + '%' : 'なし';
    const rows = [['写真', n.img + '枚'], ['動画', n.vid + '本'], ['保管', R.fmtBytes(n.bytes)], ['転送中', n.pend.length ? `${n.pend.length}件（${pr}）` : 'なし'], ['閲覧中', n.viewers + '人'], ['消えるまで', n.left >= 86400 ? `${Math.floor(n.left / 86400)}日${Math.floor(n.left % 86400 / 3600)}時間` : `${Math.floor(n.left / 3600)}時間${Math.floor(n.left % 3600 / 60)}分`], ['閲覧パスワード', n.locked ? 'あり' : 'なし']];
    const body = $('[data-n-body]', card); body.innerHTML = '';
    rows.forEach(([a, b]) => { const d = document.createElement('div'); d.innerHTML = '<dt></dt><dd class="mono"></dd>'; d.firstChild.textContent = a; d.lastChild.textContent = b; body.append(d); });
  }
  $('[data-n-close]').addEventListener('click', () => select(null));

  const logEl = $('[data-sx-log]');
  function log(text, kind = '') {
    const li = document.createElement('li'); li.className = kind ? 'is-' + kind : '';
    const tm = document.createElement('time'); tm.textContent = new Date().toLocaleTimeString('ja-JP', { hour12: false });
    const s = document.createElement('span'); s.textContent = text;
    li.append(tm, s); logEl.prepend(li);
    while (logEl.children.length > 40) logEl.lastChild.remove();
  }

  const shown = {};
  function setNum(key, v, fmt) {
    const el = $(`[data-t="${key}"]`); if (!el) return;
    const from = shown[key] ?? 0; shown[key] = v;
    if (reduce || from === v) { el.textContent = fmt ? fmt(v) : v; return; }
    const t0 = performance.now();
    (function step(t) { const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); const x = from + (v - from) * e; el.textContent = fmt ? fmt(x) : Math.round(x); if (k < 1) requestAnimationFrame(step); })(t0);
  }

  let fails = 0;
  async function poll() {
    const t0 = performance.now();
    try {
      const r = await R.api('space', {}, { get: true });
      R.ping(performance.now() - t0, true); fails = 0;
      apply(r);
    } catch (e) { R.ping(null, false); if (!fails++) log('サーバーとの通信が途切れました。', 'err'); }
    setTimeout(poll, document.hidden ? 8000 : 3000);
  }

  function apply(r) {
    const seen = new Set();
    for (const d of r.nodes) {
      seen.add(d.k);
      let n = nodes.get(d.k);
      if (!n) {
        n = { k: d.k, born: performance.now() + (first ? 300 + Math.random() * 1200 : 0), x: 0, y: 0, z: 0, alpha: 0, pend: [] };
        place(n); nodes.set(d.k, n);
        if (!first) { log('新しい共有ノードが生まれました。', 'ok'); }
      } else if (!first) {
        const df = (d.img + d.vid) - (n.img + n.vid);
        if (df > 0) { log(`ファイルが ${df}件 届きました（写真 ${Math.max(0, d.img - n.img)}・動画 ${Math.max(0, d.vid - n.vid)}）`, 'ok'); n.flash = performance.now(); }
        if (df < 0) log(`ファイルが ${-df}件 削除されました。`, 'err');
        if (d.pend.length > n.pend.length) log(`転送が始まりました（${R.fmtBytes(d.pend.slice(n.pend.length).reduce((s, x) => s + x.s, 0))}）`);
        if (d.viewers > n.viewers) log(`誰かが共有を開きました（閲覧中 ${d.viewers}人）`);
      }
      Object.assign(n, { img: d.img, vid: d.vid, bytes: d.bytes, pend: d.pend, viewers: d.viewers, locked: d.locked, left: d.left });
      n.dying = 0;
    }
    for (const n of nodes.values()) if (!seen.has(n.k) && !n.dying) { n.dying = performance.now(); if (!first) log('共有がひとつ消えました。', 'err'); }

    tot = r.tot;
    setNum('shares', tot.shares); setNum('files', tot.files); setNum('img', tot.img); setNum('vid', tot.vid);
    setNum('bytes', tot.bytes, v => R.fmtBytes(Math.round(v))); setNum('pending', tot.pending); setNum('viewers', tot.viewers);
    $('[data-cap-used]').textContent = R.fmtBytes(tot.bytes);
    $('[data-cap-max]').textContent = R.fmtBytes(tot.cap);
    $('[data-capbar]').style.setProperty('--p', tot.cap ? Math.min(1, tot.bytes / tot.cap).toFixed(4) : 0);
    $('[data-sx-time]').textContent = new Date().toLocaleTimeString('ja-JP', { hour12: false });
    $('[data-empty]').hidden = r.nodes.length > 0;
    if (first) log(`接続しました。共有 ${tot.shares}・ファイル ${tot.files}件を観測中。`);
    first = false;
    if (selected) fillCard();
  }

  setInterval(() => {
    if (document.hidden) return;
    for (const n of nodes.values()) if (n.pend.length && !n.dying) send(n, C.accent, .55 + Math.random() * .3);
  }, 420);
  setInterval(() => {
    if (document.hidden || !nodes.size) return;
    const arr = [...nodes.values()].filter(n => !n.dying);
    if (arr.length) send(arr[(Math.random() * arr.length) | 0], C.link, .35);
  }, 1300);

  $('[data-open-link]').addEventListener('click', () => {
    const m = R.modal(`
      <h2>共有のリンクで開く</h2>
      <p class="sub">Discord に貼られたリンク、または末尾の10文字を入れてください。</p>
      <form data-go novalidate>
        <div class="fl"><input id="o-url" type="text" placeholder=" " autocomplete="off" inputmode="url" required><label for="o-url">リンクまたは共有の番号</label></div>
        <p class="form-err" data-err hidden></p>
        <div class="modal__acts"><button class="btn btn--ghost" type="button" data-close><span>やめる</span></button><button class="btn btn--accent" type="submit"><span>開く</span></button></div>
      </form>`);
    $('[data-go]', m.el).addEventListener('submit', e => {
      e.preventDefault();
      const v = $('#o-url', m.el).value.trim();
      const id = (v.match(/[?&]d=([A-Za-z0-9]{10})/) || v.match(/^([A-Za-z0-9]{10})$/) || [])[1];
      if (!id) { const er = $('[data-err]', m.el); er.textContent = '共有のリンクではないようです。「?d=」のあとに10文字が付いたリンクを入れてください。'; er.hidden = false; return; }
      location.href = './?d=' + id;
    });
  });

  if (/[?&]deleted=1/.test(location.search)) { R.toast('共有を削除しました。'); history.replaceState(null, '', './'); }

  resize();
  requestAnimationFrame(frame);
  poll();
})();
