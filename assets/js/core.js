(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const touch = matchMedia('(pointer: coarse)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function fmtBytes(b) {
    const u = ['B', 'KB', 'MB', 'GB']; let i = 0; let n = b;
    while (n >= 1024 && i < 3) { n /= 1024; i++; }
    return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + ' ' + u[i];
  }
  const fmtDur = s => { s = Math.round(s || 0); const m = Math.floor(s / 60); return (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
  function fmtLeft(sec) {
    if (sec <= 0) return '0:00:00';
    const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = Math.floor(sec % 60);
    const hms = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return d ? d + '日 ' + hms : hms;
  }
  const fmtEta = s => !isFinite(s) || s <= 0 ? '' : s < 60 ? '残り ' + Math.ceil(s) + '秒' : '残り ' + Math.ceil(s / 60) + '分';

  function toast(msg, o = {}) {
    const box = $('[data-toasts]'); if (!box) return;
    const t = document.createElement('div');
    t.className = 'toast' + (o.err ? ' is-err' : '');
    t.innerHTML = '<span class="mark"></span><span></span>';
    t.lastChild.textContent = msg;
    box.append(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { t.classList.add('is-out'); setTimeout(() => t.remove(), 450); }, o.ms || (o.err ? 5200 : 3200));
  }

  class ApiError extends Error { constructor(msg, status, data) { super(msg); this.status = status; this.data = data || {}; } }
  async function api(action, data, o = {}) {
    const init = { method: o.get ? 'GET' : 'POST', credentials: 'same-origin', headers: {} };
    let url = 'api.php?a=' + action;
    if (o.get) url += '&' + new URLSearchParams(data).toString();
    else if (data instanceof FormData) init.body = data;
    else { init.body = JSON.stringify(data || {}); init.headers['Content-Type'] = 'application/json'; }
    let res;
    try { res = await fetch(url, init); } catch (e) { throw new ApiError('通信が切れました。電波のよいところで、もう一度お試しください。', 0); }
    let j = null;
    try { j = await res.json(); } catch (e) {  }
    if (!res.ok || !j || !j.ok) {
      const msg = j && j.error ? j.error : res.status === 413 ? '一度に送る量がサーバーの上限を超えました。' : 'サーバーから正しい返事がありませんでした。（' + res.status + '）';
      throw new ApiError(msg, res.status, j);
    }
    return j;
  }
  function upload(action, fd, onProgress, signal) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', 'api.php?a=' + action);
      x.responseType = 'json';
      x.upload.onprogress = e => onProgress && onProgress(e.loaded, e.total);
      x.onload = () => {
        const j = x.response;
        if (x.status >= 200 && x.status < 300 && j && j.ok) resolve(j);
        else reject(new ApiError(j && j.error ? j.error : 'サーバーから正しい返事がありませんでした。（' + x.status + '）', x.status, j));
      };
      x.onerror = () => reject(new ApiError('通信が切れました。', 0));
      x.ontimeout = () => reject(new ApiError('時間がかかりすぎました。', 0));
      x.timeout = 180000;
      if (signal) signal.addEventListener('abort', () => x.abort());
      x.send(fd);
    });
  }

  const VID = /\.(mp4|mov|m4v|webm|3gp|mkv|mpe?g)$/i, IMG = /\.(jpe?g|png|gif|webp|heic|heif|avif)$/i;
  const kindOf = f => (f.type || '').startsWith('video/') || VID.test(f.name) ? 'video' : (f.type || '').startsWith('image/') || IMG.test(f.name) ? 'image' : null;
  let slots = 2; const waiters = [];
  const acquire = () => slots > 0 ? (slots--, Promise.resolve()) : new Promise(r => waiters.push(r));
  const release = () => { const w = waiters.shift(); w ? w() : slots++; };
  const toJpeg = (src, sw, sh) => new Promise(res => {
    const max = 640, k = Math.min(1, max / Math.max(sw, sh));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
    try { c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); c.toBlob(b => res(b), 'image/jpeg', .8); } catch (e) { res(null); }
  });
  function withTimeout(p, ms) { return Promise.race([p, sleep(ms).then(() => { throw new Error('timeout'); })]); }
  async function inspect(file) {
    const kind = kindOf(file);
    const out = { kind, thumb: null, w: 0, h: 0, dur: 0 };
    if (!kind) return out;
    await acquire();
    const url = URL.createObjectURL(file);
    try {
      if (kind === 'image') {
        const img = new Image(); img.decoding = 'async'; img.src = url;
        await withTimeout(img.decode(), 15000);
        out.w = img.naturalWidth; out.h = img.naturalHeight;
        out.thumb = await toJpeg(img, out.w, out.h);
      } else {
        const v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = url;
        await withTimeout(new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; }), 9000);
        out.w = v.videoWidth; out.h = v.videoHeight; out.dur = isFinite(v.duration) ? v.duration : 0;
        const at = Math.min(1, out.dur * .1 || 0);
        if (at > 0) { v.currentTime = at; await withTimeout(new Promise(r => { v.onseeked = r; }), 5000).catch(() => {}); }
        if (out.w) out.thumb = await toJpeg(v, out.w, out.h);
        v.removeAttribute('src'); v.load();
      }
    } catch (e) {  }
    finally { URL.revokeObjectURL(url); release(); }
    return out;
  }

  class Uploader {
    constructor(o) { Object.assign(this, { drop: o.drop, token: o.token, chunk: o.chunk, on: o.on || {}, items: [], active: 0, conc: 2, ctl: new AbortController() }); }
    add(list) { for (const it of list) { it.sent = 0; it.state = 'queued'; this.items.push(it); } this.t0 = this.t0 || performance.now(); this.pump(); }
    get total() { return this.items.reduce((a, i) => a + (i.state === 'error' ? 0 : i.file.size), 0); }
    get sent() { return this.items.reduce((a, i) => a + (i.state === 'error' ? 0 : i.state === 'done' ? i.file.size : i.sent), 0); }
    get idle() { return this.items.every(i => i.state === 'done' || i.state === 'error'); }
    pump() {
      while (this.active < this.conc) {
        const it = this.items.find(i => i.state === 'queued'); if (!it) break;
        this.active++; it.state = 'sending';
        this.send(it).then(() => { it.state = 'done'; this.on.done && this.on.done(it); })
          .catch(e => { it.state = 'error'; it.error = e.message; this.on.error && this.on.error(it, e); })
          .finally(() => { this.active--; this.pump(); if (this.idle && !this.active) this.on.idle && this.on.idle(); });
      }
    }
    async send(it) {
      const meta = await it.ready;
      const base = () => { const fd = new FormData(); fd.append('drop', this.drop); fd.append('token', this.token); return fd; };
      const fd = base();
      fd.append('name', it.file.name); fd.append('size', it.file.size); fd.append('type', it.file.type || '');
      fd.append('w', meta.w || 0); fd.append('h', meta.h || 0); fd.append('dur', meta.dur || 0);
      if (meta.thumb) fd.append('thumb', meta.thumb, 'thumb.jpg');
      const r = await this.retry(() => api('init', fd), 3);
      it.fid = r.fid; it.hasThumb = r.thumb;
      this.on.start && this.on.start(it);
      let off = 0, tries = 0;
      while (off < it.file.size) {
        if (this.ctl.signal.aborted) throw new ApiError('止めました。', 0);
        const end = Math.min(it.file.size, off + this.chunk);
        const c = base(); c.append('fid', it.fid); c.append('offset', off); c.append('blob', it.file.slice(off, end), 'blob');
        try {
          const res = await upload('chunk', c, l => { it.sent = off + Math.min(l, end - off); this.on.progress && this.on.progress(it); }, this.ctl.signal);
          off = res.received; tries = 0;
        } catch (e) {
          if (e.data && typeof e.data.received === 'number') { off = e.data.received; continue; }
          if (e.status === 413 && this.chunk > 262144) { this.chunk = Math.max(262144, Math.floor(this.chunk / 2)); continue; }
          if ([403, 404, 415].includes(e.status) || ++tries > 6) throw e;
          await sleep(800 * tries);
        }
        it.sent = off; this.on.progress && this.on.progress(it);
      }
      const f = base(); f.append('fid', it.fid);
      const done = await this.retry(() => api('finish', f), 3, e => e.status === 409 || e.status === 415);
      it.result = done.file;
    }
    async retry(fn, n, stop) {
      for (let i = 0; ; i++) {
        try { return await fn(); } catch (e) {
          if (i >= n || [400, 403, 404, 413, 415, 429, 507].includes(e.status) || (stop && stop(e))) throw e;
          await sleep(900 * (i + 1));
        }
      }
    }
    abort() { this.ctl.abort(); }
  }

  function rate() {
    let last = 0, lastT = 0, v = 0;
    return (bytes) => {
      const t = performance.now();
      if (lastT && t - lastT > 400) { const inst = (bytes - last) / ((t - lastT) / 1000); v = v ? v * .75 + inst * .25 : inst; last = bytes; lastT = t; }
      if (!lastT) { last = bytes; lastT = t; }
      return v;
    };
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
      const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0';
      document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) {} t.remove(); return ok;
    }
  }

  const MINE = 'relay:mine';
  const mine = {
    list() { try { const now = Date.now() / 1000; return (JSON.parse(localStorage.getItem(MINE)) || []).filter(m => m.expires > now); } catch (e) { return []; } },
    put(m) { try { const l = this.list().filter(x => x.id !== m.id); l.unshift(m); localStorage.setItem(MINE, JSON.stringify(l.slice(0, 30))); } catch (e) {} },
    drop(id) { try { localStorage.setItem(MINE, JSON.stringify(this.list().filter(x => x.id !== id))); } catch (e) {} },
  };
  const batch = {
    get(id) { try { const b = JSON.parse(sessionStorage.getItem('relay:b:' + id)); return b && b.exp > Date.now() ? b : null; } catch (e) { return null; } },
    set(id, b) { try { sessionStorage.setItem('relay:b:' + id, JSON.stringify({ ...b, exp: Date.now() + 11 * 3600e3 })); } catch (e) {} },
    clear(id) { try { sessionStorage.removeItem('relay:b:' + id); } catch (e) {} },
  };

  let lock = null;
  async function keepAwake(on) {
    try {
      if (on && !lock && 'wakeLock' in navigator) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
      if (!on && lock) { await lock.release(); lock = null; }
    } catch (e) {}
  }

  function modal(html, o = {}) {
    const m = document.createElement('div');
    m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="modal__scrim"></div><div class="modal__panel hud">' + html + '</div>';
    document.body.append(m);
    const prev = document.activeElement;
    requestAnimationFrame(() => requestAnimationFrame(() => m.classList.add('is-open')));
    const close = () => { m.classList.remove('is-open'); document.removeEventListener('keydown', key); setTimeout(() => m.remove(), 500); prev && prev.focus && prev.focus(); o.onClose && o.onClose(); };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    m.querySelector('.modal__scrim').addEventListener('click', close);
    m.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
    setTimeout(() => { const f = m.querySelector('input,button'); f && f.focus({ preventScroll: true }); }, 350);
    eyes(m);
    return { el: m, close };
  }

  function eyes(root = document) {
    $$('[data-eye]', root).forEach(b => b.addEventListener('click', () => {
      const i = document.getElementById(b.dataset.eye); const show = i.type === 'password';
      i.type = show ? 'text' : 'password'; b.textContent = show ? '隠す' : '表示する';
    }));
  }

  function phrase(root = document) {
    if (!('Segmenter' in Intl)) return;
    const seg = new Intl.Segmenter('ja', { granularity: 'word' });
    const HIRA = /[ぁ-ゟ、。」）！？ー]$/, OPEN = /^[^ぁ-ゟ、。」）！？ーぁぃぅぇぉっゃゅょ]/;
    $$('.ja', root).forEach(el => {
      if (el.dataset.ph) return; el.dataset.ph = 1;
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const nodes = [];
      while (walk.nextNode()) nodes.push(walk.currentNode);
      nodes.forEach(n => {
        const parts = [...seg.segment(n.textContent)].map(s => s.segment);
        if (parts.length < 2) return;
        const f = document.createDocumentFragment(); let prev = '';
        parts.forEach(p => { if (prev && HIRA.test(prev) && OPEN.test(p)) f.append(document.createElement('wbr')); f.append(p); prev = p; });
        n.replaceWith(f);
      });
    });
  }

  function clock() {
    const c = $('[data-clock]'); if (!c) return;
    const tick = () => { c.textContent = new Date().toLocaleTimeString('ja-JP', { hour12: false }); };
    tick(); setInterval(tick, 1000);
  }
  function ping(ms, ok) {
    const p = $('[data-ping]'); if (!p) return;
    p.classList.toggle('is-lost', !ok);
    $('[data-ping-t]', p).textContent = ok ? '稼働中' : 'つなぎ直し中';
    $('[data-ping-ms]', p).textContent = ok && ms != null ? Math.round(ms) + 'ms' : '';
  }

  const canShareFiles = () => touch && navigator.canShare && navigator.canShare({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] });
  function download(href, name) { const a = document.createElement('a'); a.href = href; if (name) a.download = name; document.body.append(a); a.click(); a.remove(); }

  function cell(o) {
    const li = document.createElement('li');
    li.className = 'cell' + (o.pending ? ' is-pending' : '');
    li.dataset.id = o.id; li.dataset.kind = o.kind;
    if (o.d != null) li.style.setProperty('--d', o.d);
    li.innerHTML = '<button class="cell__hit" type="button"></button><span class="cell__ph mono"></span><span class="cell__sharp"></span>'
      + '<span class="cell__scan"></span><span class="cell__pct mono"></span><i class="cell__node"></i><span class="cell__check"></span>'
      + '<span class="cell__meta"><span class="cell__by"></span></span>';
    $('.cell__ph', li).textContent = o.kind === 'video' ? '動画' : '写真';
    $('.cell__hit', li).setAttribute('aria-label', (o.kind === 'video' ? '動画' : '写真') + '「' + (o.name || '') + '」を開く');
    if (o.by) $('.cell__by', li).textContent = o.by;
    if (o.thumb) cellThumb(li, o.thumb);
    if (o.dur) cellDur(li, o.dur);
    cellInfo(li, { name: o.name, kind: o.kind, by: o.by, dur: o.dur });
    return li;
  }
  function cellThumb(li, src) {
    if ($('.cell__img', li)) return;
    const img = new Image(); img.className = 'cell__img'; img.alt = ''; img.decoding = 'async'; img.loading = 'lazy';
    img.dataset.wait = ''; img.onload = () => img.removeAttribute('data-wait'); img.onerror = () => img.remove();
    img.src = src;
    li.prepend(img);
    const s = new Image(); s.alt = ''; s.src = src; $('.cell__sharp', li).replaceChildren(s);
    const ph = $('.cell__ph', li); ph && ph.remove();
  }
  function cellDur(li, dur) {
    if ($('.cell__dur', li) || !dur) return;
    const d = document.createElement('span'); d.className = 'cell__dur mono'; d.textContent = fmtDur(dur);
    $('.cell__meta', li).append(d);
  }
  function cellP(li, p, label) {
    li.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(4));
    $('.cell__pct', li).textContent = label != null ? label : Math.floor(p * 100) + '%';
  }
  function cellInfo(li, f) {
    let box = $('.cell__info', li);
    if (!box) { box = document.createElement('span'); box.className = 'cell__info'; box.innerHTML = '<b class="cell__name"></b><span class="cell__sub mono"></span>'; li.append(box); }
    if (f.name) $('.cell__name', box).textContent = f.name;
    $('.cell__sub', box).textContent = [fmtBytes(f.size || 0), f.kind === 'video' ? '動画' + (f.dur ? ' ' + fmtDur(f.dur) : '') : '写真', f.by || '', f.at ? new Date(f.at * 1000).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) : ''].filter(Boolean).join(' · ');
  }
  function cellArrive(li) {
    li.classList.remove('is-pending', 'is-error'); li.classList.add('is-arrive');
    setTimeout(() => li.classList.remove('is-arrive'), 1800);
  }

  function row(o) {
    const li = document.createElement('li');
    li.className = 'row'; li.dataset.id = o.id; li.dataset.kind = o.kind; li.dataset.state = o.state || 'idle';
    li.innerHTML = '<span class="row__th"><span class="row__ph mono"></span></span><span class="row__main"><b class="row__name"></b><span class="row__meta mono"></span></span>'
      + '<span class="row__st mono"></span><i class="row__bar"></i>';
    $('.row__ph', li).textContent = o.kind === 'video' ? '動画' : '写真';
    $('.row__name', li).textContent = o.name || '';
    rowMeta(li, o);
    if (o.thumb) rowThumb(li, o.thumb);
    if (o.hit) { const b = document.createElement('button'); b.type = 'button'; b.className = 'row__hit'; b.setAttribute('aria-label', '「' + (o.name || '') + '」を開く'); li.prepend(b); }
    return li;
  }
  function rowMeta(li, o) {
    $('.row__meta', li).textContent = [fmtBytes(o.size || 0), o.kind === 'video' ? '動画' + (o.dur ? ' ' + fmtDur(o.dur) : '') : '写真', o.by || '', o.at ? new Date(o.at * 1000).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) : ''].filter(Boolean).join(' · ');
  }
  function rowThumb(li, src) {
    const th = $('.row__th', li); if ($('img', th)) return;
    const img = new Image(); img.alt = ''; img.decoding = 'async'; img.loading = 'lazy'; img.onerror = () => img.remove(); img.src = src;
    th.append(img);
  }
  function rowP(li, p, label, state) {
    li.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(4));
    if (label != null) $('.row__st', li).textContent = label;
    if (state) li.dataset.state = state;
  }

  window.R = { $, $$, sleep, esc, touch, reduce, fmtBytes, fmtDur, fmtLeft, fmtEta, toast, api, ApiError, upload, inspect, kindOf, Uploader, rate, copy, mine, batch, keepAwake, modal, eyes, phrase, ping, row, rowMeta, rowThumb, rowP, canShareFiles, download, cell, cellThumb, cellDur, cellP, cellArrive, cellInfo };

  clock(); eyes(); phrase();
  if (document.body.matches('.is-lock,.is-missing')) {
    const t = performance.now();
    api('ping', {}, { get: true }).then(() => ping(performance.now() - t, true), () => ping(null, false));
  }
})();
