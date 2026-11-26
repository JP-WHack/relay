(function () {
  'use strict';
  const { $, $$ } = R;
  const D = JSON.parse($('#drop').textContent);
  const ID = D.id;
  const grid = $('[data-cells]'), empty = $('[data-empty]'), board = $('.board');
  const files = new Map();
  const remote = new Map();
  const mineUp = new Map();
  const cid = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
  let ver = D.ver, expires = D.expires, skew = D.now - Date.now() / 1000, first = true, timer = 0, fails = 0, gone = false;
  let up = null, selecting = false;
  const picked = new Set();
  const selbar = $('[data-selbar]');
  const logEl = $('[data-log]');
  const hm = () => new Date().toLocaleTimeString('ja-JP', { hour12: false });
  function log(text, kind = '') {
    const li = document.createElement('li'); li.className = kind ? 'is-' + kind : '';
    const t = document.createElement('time'); t.textContent = hm();
    const s = document.createElement('span'); s.textContent = text;
    li.append(t, s); logEl.prepend(li);
    while (logEl.children.length > 60) logEl.lastChild.remove();
  }
  const who = by => by ? by + ' さん' : 'だれか';
  let lastViewers = 0;

  function setView(v) {
    grid.classList.toggle('is-list', v === 'list');
    $$('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v));
    try { localStorage.setItem('relay:view', v); } catch (e) {}
  }
  $$('[data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
  try { setView(localStorage.getItem('relay:view') || 'grid'); } catch (e) { setView('grid'); }
  const fileUrl = (id, o = '') => `file.php?d=${ID}&f=${id}${o}`;
  const thumbUrl = id => fileUrl(id, '&t=1');

  function makeCell(f, d) {
    const li = R.cell({ id: f.id, kind: f.kind, name: f.name, by: f.by, dur: f.dur, thumb: f.thumb ? thumbUrl(f.id) : '', d });
    R.cellInfo(li, f);
    return li;
  }
  function addFile(f, o = {}) {
    if (files.has(f.id)) return;
    let li = remote.get(f.id) || (mineUp.get(f.id) || {}).li;
    if (li) {
      remote.delete(f.id);
      if (f.thumb) R.cellThumb(li, thumbUrl(f.id));
      R.cellDur(li, f.dur); R.cellP(li, 1, ''); R.cellInfo(li, f); R.cellArrive(li);
    } else {
      li = makeCell(f, o.d);
      if (o.fresh) { grid.prepend(li); R.cellArrive(li); } else grid.append(li);
    }
    files.set(f.id, { f, li });
  }
  function dropFile(id) {
    const x = files.get(id); if (!x) return;
    files.delete(id); picked.delete(id);
    x.li.classList.add('is-gone'); setTimeout(() => x.li.remove(), 500);
  }
  function stats() {
    const all = [...files.values()].map(x => x.f);
    const img = all.filter(f => f.kind === 'image').length, total = all.reduce((a, f) => a + f.size, 0);
    $('[data-n-img]').textContent = img;
    $('[data-n-vid]').textContent = all.length - img;
    $('[data-total]').textContent = R.fmtBytes(total);
    $('[data-count]').textContent = all.length;
    empty.hidden = !!(all.length || remote.size || mineUp.size);
    const zip = $('[data-zip]'); zip.hidden = !all.length || total > 3.8 * 1024 ** 3;
    selUpdate();
  }
  function tick() {
    const left = expires - (Date.now() / 1000 + skew);
    const el = $('[data-left]'); el.textContent = R.fmtLeft(left); el.classList.toggle('is-soon', left < 86400);
    if (left <= 0 && !gone) showGone();
  }

  [...D.files].sort((a, b) => b.at - a.at).forEach((f, i) => addFile(f, { d: Math.min(i, 24) }));
  stats(); tick(); setInterval(tick, 1000);
  const canAdd = () => D.allow_add || !!R.batch.get(ID);
  $$('[data-add-btn]').forEach(b => { b.hidden = !canAdd(); });

  async function poll() {
    clearTimeout(timer);
    if (gone) return;
    if (document.hidden) { timer = setTimeout(poll, 4000); return; }
    try {
      const t0 = performance.now();
      const r = await R.api('live', { d: ID, v: ver, cid }, { get: true });
      R.ping(performance.now() - t0, true);
      if (fails) log('サーバーにつなぎ直しました。', 'ok');
      fails = 0; $('[data-live]').classList.remove('is-lost');
      $('[data-viewers]').textContent = r.viewers;
      if (lastViewers && r.viewers !== lastViewers) log(`閲覧中 ${lastViewers} → ${r.viewers}人`);
      lastViewers = r.viewers;
      expires = r.expires; skew = r.now - Date.now() / 1000;
      if (r.drop) sync(r.drop);
      pending(r.pending);
      $('[data-sync]').textContent = hm();
    } catch (e) {
      if (e.status === 404) return showGone();
      if (e.status === 403 && e.data && e.data.locked) return location.reload();
      if (!fails) log('通信が途切れました。つなぎ直しています。', 'err');
      fails++; $('[data-live]').classList.add('is-lost'); R.ping(null, false);
      $('[data-sync]').textContent = '再接続中';
    }
    timer = setTimeout(poll, Math.min(15000, 2500 * (1 + fails)));
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });

  function sync(d) {
    ver = d.ver;
    const t = d.title || '無題の共有';
    if ($('[data-title]').textContent !== t) $('[data-title]').textContent = t;
    D.allow_add = d.allow_add;
    const ids = new Set(d.files.map(f => f.id));
    const gonelist = [...files.keys()].filter(id => !ids.has(id));
    gonelist.forEach(dropFile);
    if (!first && gonelist.length) log(`${gonelist.length}件が削除されました。`, 'err');
    const news = d.files.filter(f => !files.has(f.id)).sort((a, b) => a.at - b.at);
    const fromOthers = news.filter(f => !mineUp.has(f.id));
    news.forEach(f => addFile(f, { fresh: true }));
    if (!first) fromOthers.forEach(f => log(`${who(f.by)}が ${f.name} を追加`, 'ok'));
    if (!first && fromOthers.length) {
      const by = {};
      fromOthers.forEach(f => { const k = f.by || 'だれか'; by[k] = (by[k] || 0) + 1; });
      Object.entries(by).forEach(([k, n]) => R.toast(`${k}${k === 'だれか' ? '' : 'さん'}が ${n}件 追加しました。`));
    }
    if (first) log(`接続しました。${d.files.length}件を保管中。`);
    first = false;
    stats();
  }

  function pending(list) {
    const seen = new Set();
    list.forEach(p => {
      if (mineUp.has(p.id) || files.has(p.id)) return;
      seen.add(p.id);
      let li = remote.get(p.id);
      if (!li) {
        li = R.cell({ id: p.id, kind: p.kind, name: p.name, by: p.by, dur: p.dur, thumb: p.thumb ? thumbUrl(p.id) : '', pending: true });
        R.cellInfo(li, { size: p.size, by: p.by, kind: p.kind, dur: p.dur });
        grid.prepend(li); remote.set(p.id, li);
        log(`${who(p.by)}が ${p.name} を転送中（${R.fmtBytes(p.size)}）`);
      }
      R.cellP(li, p.received / p.size);
    });
    [...remote.keys()].forEach(id => { if (!seen.has(id)) { const li = remote.get(id); remote.delete(id); li.classList.add('is-gone'); setTimeout(() => li.remove(), 500); } });
    stats();
  }

  function showGone() {
    gone = true; clearTimeout(timer);
    const m = R.modal('<h2>この共有は、もうありません。</h2><p class="sub">期限が切れたか、削除されました。</p><div class="modal__acts"><a class="btn btn--accent" href="upload.php" style="grid-column:1/-1"><span>新しく共有する</span></a></div>');
    R.mine.drop(ID);
    return m;
  }

  $$('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    R.toast(await R.copy(D.url) ? 'リンクをコピーしました。Discord に貼ってください。' : 'コピーできませんでした。アドレス欄から長押しでコピーしてください。');
  }));

  $('#addpick').addEventListener('change', async e => {
    const list = [...e.target.files].filter(f => R.kindOf(f)); e.target.value = '';
    if (!list.length) return R.toast('写真か動画を選んでください。', { err: true });
    const big = list.filter(f => f.size > D.maxFile);
    if (big.length) R.toast(`${big.length}件は大きすぎるため外しました。1ファイル ${R.fmtBytes(D.maxFile)} までです。`, { err: true });
    const ok = list.filter(f => f.size <= D.maxFile);
    if (!ok.length) return;
    const b = R.batch.get(ID);
    if (b && up) return send(ok);
    if (b) return begin(b, ok);
    askJoin(ok);
  });

  function askJoin(list) {
    const m = R.modal(`
      <h2>${list.length}件を追加します。</h2>
      <p class="sub">削除パスワードは、あとで自分の写真や動画を消すときに使います。</p>
      <form data-join novalidate>
        <div class="fl"><input id="j-by" type="text" placeholder=" " maxlength="24" autocomplete="nickname"><label for="j-by">名前（任意）</label></div>
        <div class="fl fl--pw"><input id="j-pw" type="password" placeholder=" " maxlength="128" autocomplete="new-password" required><label for="j-pw">削除パスワード <em>必須</em></label><button class="fl__eye" type="button" data-eye="j-pw">表示する</button></div>
        <p class="form-err" data-err hidden></p>
        <div class="modal__acts"><button class="btn btn--ghost" type="button" data-close><span>やめる</span></button><button class="btn btn--accent" type="submit"><span>送る</span></button></div>
      </form>`);
    const f = $('[data-join]', m.el), err = $('[data-err]', f);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const pw = $('#j-pw', f).value, by = $('#j-by', f).value.trim();
      if (pw.length < 4) { err.textContent = '削除パスワードを4文字以上で入れてください。'; err.hidden = false; return; }
      $('button[type=submit]', f).disabled = true;
      try {
        const r = await R.api('begin', { drop: ID, by, password: pw });
        const b = { token: r.token, by, chunk: r.chunk }; R.batch.set(ID, b);
        m.close(); begin(R.batch.get(ID) || b, list);
      } catch (ex) { err.textContent = ex.message; err.hidden = false; $('button[type=submit]', f).disabled = false; }
    });
  }

  function begin(b, list) {
    up = new R.Uploader({
      drop: ID, token: b.token, chunk: D.chunk,
      on: {
        start: it => mineUp.set(it.fid, it),
        progress: it => { R.cellP(it.li, it.sent / it.file.size); bar(); },
        done: it => { R.cellP(it.li, 1, ''); if (it.result) R.cellInfo(it.li, it.result); if (it.result) { files.set(it.result.id, { f: it.result, li: it.li }); it.li.dataset.id = it.result.id; R.cellArrive(it.li); } bar(); stats(); },
        error: (it, e) => { it.li.classList.add('is-error'); R.cellP(it.li, 0, '届きませんでした'); R.toast(`「${it.file.name}」：${e.message}`, { err: true }); if (e.status === 403) R.batch.clear(ID); bar(); },
        idle: () => { R.keepAwake(false); bar(); log('自分の転送が終わりました。', 'ok'); const bad = up.items.filter(i => i.state === 'error').length; R.toast(bad ? `${bad}件は届きませんでした。` : 'すべて届きました。', { err: !!bad }); },
      },
    });
    send(list);
  }

  function send(list) {
    R.keepAwake(true);
    const by = (R.batch.get(ID) || {}).by || '';
    const items = list.map(file => {
      const kind = R.kindOf(file);
      const li = R.cell({ id: 'local', kind, name: file.name, by, pending: true });
      R.cellInfo(li, { size: file.size, by, kind });
      R.cellP(li, 0, '待機中');
      grid.prepend(li);
      const ready = R.inspect(file).then(meta => {
        if (meta.thumb) R.cellThumb(li, URL.createObjectURL(meta.thumb));
        if (meta.dur) R.cellDur(li, meta.dur);
        return meta;
      });
      return { file, ready, li };
    });
    empty.hidden = true;
    up.add(items);
    log(`${list.length}件の転送を始めました（${R.fmtBytes(list.reduce((a, f) => a + f.size, 0))}）`);
    scrollTo({ top: board.getBoundingClientRect().top + scrollY - 120, behavior: 'smooth' });
    bar();
  }

  function bar() {
    const info = $('[data-board-info]');
    info.hidden = !up || up.idle;
    if (!up || up.idle) return;
    const done = up.items.filter(i => i.state === 'done').length;
    info.textContent = `送信中 ${done} / ${up.items.length}　${Math.floor(up.sent / (up.total || 1) * 100)}%`;
  }
  addEventListener('beforeunload', e => { if (up && !up.idle) { e.preventDefault(); e.returnValue = ''; } });

  function setSelecting(on) {
    selecting = on; picked.clear();
    board.classList.toggle('is-selecting', on);
    $$('.cell', grid).forEach(li => li.classList.remove('is-picked'));
    $('[data-select] span').textContent = on ? 'やめる' : '選ぶ'; $('[data-select]').classList.toggle('is-on', on);
    selUpdate();
  }
  function selUpdate() {
    $('[data-sel-n]').textContent = picked.size;
    selbar.classList.toggle('is-on', selecting);
    selbar.setAttribute('aria-hidden', !selecting);
    $('[data-sel-save]').disabled = $('[data-sel-del]').disabled = !picked.size;
  }
  $('[data-select]').addEventListener('click', () => setSelecting(!selecting));
  $('[data-sel-end]').addEventListener('click', () => setSelecting(false));

  grid.addEventListener('click', e => {
    const hit = e.target.closest('.cell__hit'); if (!hit) return;
    const li = hit.closest('.cell'), id = li.dataset.id;
    if (!files.has(id)) return;
    if (selecting) { picked.has(id) ? picked.delete(id) : picked.add(id); li.classList.toggle('is-picked', picked.has(id)); selUpdate(); return; }
    openLb(id);
  });

  $('[data-sel-save]').addEventListener('click', e => saveMany([...picked], e.currentTarget));
  $('[data-sel-del]').addEventListener('click', () => askDelete([...picked]));

  const blobs = new Map();
  async function fetchFile(f) {
    if (blobs.has(f.id)) return blobs.get(f.id);
    const p = fetch(fileUrl(f.id), { credentials: 'same-origin' }).then(r => { if (!r.ok) throw new Error(); return r.blob(); })
      .then(b => new File([b], f.name, { type: f.mime || b.type }));
    blobs.set(f.id, p);
    p.catch(() => blobs.delete(f.id));
    return p;
  }
  async function shareFiles(list, btn, label) {
    try { await navigator.share({ files: list }); }
    catch (e) {
      if (e.name === 'NotAllowedError') { btn.querySelector('span').textContent = 'もう一度押して保存'; btn.dataset.ready = '1'; return; }
    }
    btn.querySelector('span').textContent = label; delete btn.dataset.ready;
  }
  async function saveOne(f, btn) {
    if (R.canShareFiles() && f.size < 300 * 1024 * 1024) {
      const label = '保存する'; const s = btn.querySelector('span');
      s.textContent = '準備しています'; btn.disabled = true;
      try { const file = await fetchFile(f); btn.disabled = false; await shareFiles([file], btn, label); }
      catch (e) { btn.disabled = false; s.textContent = label; R.download(fileUrl(f.id, '&dl=1'), f.name); }
      return;
    }
    R.download(fileUrl(f.id, '&dl=1'), f.name);
  }
  async function saveMany(ids, btn) {
    const list = ids.map(id => files.get(id)).filter(Boolean).map(x => x.f);
    if (!list.length) return;
    if (list.length === 1) return saveOne(list[0], btn);
    const total = list.reduce((a, f) => a + f.size, 0);
    if (R.canShareFiles() && total < 400 * 1024 * 1024) {
      const s = btn.querySelector('span'); s.textContent = '準備しています'; btn.disabled = true;
      try { const fl = await Promise.all(list.map(fetchFile)); btn.disabled = false; if (navigator.canShare({ files: fl })) return shareFiles(fl, btn, '保存する'); }
      catch (e) {  }
      btn.disabled = false; s.textContent = '保存する';
    }
    if (total > 3.8 * 1024 ** 3) return R.toast('4GB を超えるため、まとめて保存できません。少なく選んでください。', { err: true });
    R.download(`zip.php?d=${ID}&f=${ids.join(',')}`);
  }

  function askDelete(ids, after) {
    const m = R.modal(`
      <h2>${ids.length}件を削除します。</h2>
      <p class="sub">消したものは元に戻せません。送ったときに決めた削除パスワードを入れてください。作った人のパスワードなら、誰のものでも消せます。</p>
      <form data-del novalidate>
        <div class="fl fl--pw"><input id="d-pw" type="password" placeholder=" " autocomplete="current-password" required><label for="d-pw">削除パスワード</label><button class="fl__eye" type="button" data-eye="d-pw">表示する</button></div>
        <p class="form-err" data-err hidden></p>
        <div class="modal__acts"><button class="btn btn--ghost" type="button" data-close><span>やめる</span></button><button class="btn btn--danger" type="submit"><span>削除する</span></button></div>
      </form>`);
    const f = $('[data-del]', m.el), err = $('[data-err]', f);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const pw = $('#d-pw', f).value;
      if (!pw) { err.textContent = '削除パスワードを入れてください。'; err.hidden = false; return; }
      $('button[type=submit]', f).disabled = true;
      try {
        const r = await R.api('delete', { drop: ID, password: pw, fids: ids });
        r.deleted.forEach(dropFile); stats(); log(`${r.deleted.length}件を削除しました。`, 'err');
        const left = ids.length - r.deleted.length;
        R.toast(left ? `${r.deleted.length}件を削除しました。${left}件は別の人が送ったもので、このパスワードでは消せません。` : `${r.deleted.length}件を削除しました。`, { err: !!left });
        m.close(); setSelecting(false); after && after();
      } catch (ex) { err.textContent = ex.message; err.hidden = false; $('button[type=submit]', f).disabled = false; }
    });
  }
  $('[data-delete-all]').addEventListener('click', () => {
    const m = R.modal(`
      <h2>共有ぜんぶを削除します。</h2>
      <p class="sub">写真と動画がすべて消え、リンクも使えなくなります。元に戻せません。作った人の削除パスワードを入れてください。</p>
      <form data-delall novalidate>
        <div class="fl fl--pw"><input id="a-pw" type="password" placeholder=" " autocomplete="current-password" required><label for="a-pw">作った人の削除パスワード</label><button class="fl__eye" type="button" data-eye="a-pw">表示する</button></div>
        <p class="form-err" data-err hidden></p>
        <div class="modal__acts"><button class="btn btn--ghost" type="button" data-close><span>やめる</span></button><button class="btn btn--danger" type="submit"><span>ぜんぶ削除する</span></button></div>
      </form>`);
    const f = $('[data-delall]', m.el), err = $('[data-err]', f);
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const pw = $('#a-pw', f).value;
      if (!pw) { err.textContent = '削除パスワードを入れてください。'; err.hidden = false; return; }
      $('button[type=submit]', f).disabled = true;
      try {
        await R.api('delete', { drop: ID, password: pw, all: true });
        gone = true; R.mine.drop(ID);
        location.href = './?deleted=1';
      } catch (ex) { err.textContent = ex.message; err.hidden = false; $('button[type=submit]', f).disabled = false; }
    });
  });

  let lb = null, lbList = [], lbI = 0;
  function openLb(id) {
    lbList = $$('.cell', grid).map(li => li.dataset.id).filter(i => files.has(i));
    lbI = Math.max(0, lbList.indexOf(id));
    if (!lb) buildLb();
    lb.el.hidden = false; document.documentElement.style.overflow = 'hidden';
    requestAnimationFrame(() => lb.el.classList.add('is-open'));
    history.pushState({ lb: 1 }, '');
    showLb(0);
    lb.x.focus({ preventScroll: true });
  }
  function closeLb(fromPop) {
    if (!lb || lb.el.hidden) return;
    lb.el.classList.remove('is-open'); document.documentElement.style.overflow = '';
    const v = $('video', lb.stage); v && v.pause();
    setTimeout(() => { lb.el.hidden = true; lb.stage.querySelectorAll('.lb__media').forEach(n => n.remove()); }, 400);
    if (!fromPop && history.state && history.state.lb) history.back();
  }
  addEventListener('popstate', () => closeLb(true));
  function buildLb() {
    const el = document.createElement('div');
    el.className = 'lb'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '大きく見る');
    el.innerHTML = `<div class="lb__top"><span class="lb__idx mono"></span><span class="lb__name"></span><button class="lb__x" type="button" aria-label="閉じる"></button></div>
      <div class="lb__stage"><button class="lb__nav lb__nav--prev" type="button" aria-label="前へ"></button><button class="lb__nav lb__nav--next" type="button" aria-label="次へ"></button><span class="lb__load mono" hidden>読み込んでいます</span></div>
      <div class="lb__bot"><p class="lb__info mono" style="margin:0"></p><button class="btn btn--accent" type="button" data-lb-save><span>保存する</span></button><button class="btn btn--danger" type="button" data-lb-del><span>削除する</span></button></div>`;
    document.body.append(el);
    lb = { el, stage: $('.lb__stage', el), x: $('.lb__x', el) };
    lb.x.addEventListener('click', () => closeLb());
    $('.lb__nav--prev', el).addEventListener('click', () => showLb(-1));
    $('.lb__nav--next', el).addEventListener('click', () => showLb(1));
    $('[data-lb-save]', el).addEventListener('click', e => { const x = files.get(lbList[lbI]); x && saveOne(x.f, e.currentTarget); });
    $('[data-lb-del]', el).addEventListener('click', () => { const id = lbList[lbI]; askDelete([id], () => { lbList = lbList.filter(i => i !== id); lbList.length ? showLb(lbI >= lbList.length ? -1 : 0, true) : closeLb(); }); });
    document.addEventListener('keydown', e => {
      if (lb.el.hidden || document.querySelector('.modal')) return;
      if (e.key === 'Escape') closeLb(); else if (e.key === 'ArrowLeft') showLb(-1); else if (e.key === 'ArrowRight') showLb(1);
    });
    let sx = 0, sy = 0, dx = 0, on = false, media = null;
    lb.stage.addEventListener('pointerdown', e => {
      if (e.target.closest('.lb__nav')) return;
      media = $('.lb__media', lb.stage);
      if (media && media.tagName === 'VIDEO' && e.clientY > media.getBoundingClientRect().bottom - 70) return;
      on = true; sx = e.clientX; sy = e.clientY; dx = 0;
    });
    lb.stage.addEventListener('pointermove', e => {
      if (!on || !media) return;
      dx = e.clientX - sx;
      if (Math.abs(dx) < Math.abs(e.clientY - sy)) return;
      media.classList.add('is-drag'); media.style.transform = `translateX(${dx}px)`; media.style.opacity = 1 - Math.min(.6, Math.abs(dx) / 600);
    });
    const end = () => {
      if (!on) return; on = false;
      if (!media) return;
      media.classList.remove('is-drag');
      if (Math.abs(dx) > 70 && lbList.length > 1) showLb(dx < 0 ? 1 : -1, false, dx < 0 ? 1 : -1);
      else { media.style.transform = ''; media.style.opacity = ''; }
    };
    lb.stage.addEventListener('pointerup', end); lb.stage.addEventListener('pointercancel', end);
  }
  function showLb(step, keep, dir) {
    if (!lbList.length) return closeLb();
    lbI = (lbI + step + lbList.length) % lbList.length;
    const x = files.get(lbList[lbI]); if (!x) return;
    const f = x.f;
    const old = $$('.lb__media', lb.stage);
    old.forEach(n => { if (n.tagName === 'VIDEO') n.pause(); n.style.transition = 'transform .35s, opacity .3s'; n.style.transform = `translateX(${(dir || -step || 0) * -40}%)`; n.style.opacity = 0; setTimeout(() => n.remove(), 350); });
    let m;
    const load = $('.lb__load', lb.stage);
    if (f.kind === 'video') {
      m = document.createElement('video');
      m.controls = true; m.playsInline = true; m.setAttribute('playsinline', ''); m.preload = 'metadata';
      if (f.thumb) m.poster = thumbUrl(f.id);
      m.src = fileUrl(f.id);
    } else {
      m = new Image(); m.alt = f.name; m.decoding = 'async';
      m.src = f.thumb ? thumbUrl(f.id) : fileUrl(f.id);
      if (f.thumb) {
        load.hidden = false;
        const full = new Image(); full.decoding = 'async';
        full.onload = () => { if (m.isConnected) m.src = full.src; load.hidden = true; };
        full.onerror = () => { load.textContent = 'この形式は、このブラウザでは縮小表示だけです。保存すると元の画質で見られます。'; };
        full.src = fileUrl(f.id);
        load.textContent = '読み込んでいます';
      }
      if (R.canShareFiles() && f.size < 30 * 1024 * 1024) fetchFile(f).catch(() => {});
    }
    m.className = 'lb__media';
    if (dir || step) { m.style.transform = `translateX(${(dir || step) * 40}%)`; m.style.opacity = 0; requestAnimationFrame(() => requestAnimationFrame(() => { m.style.transform = ''; m.style.opacity = ''; })); }
    lb.stage.append(m);
    $('.lb__idx', lb.el).textContent = `${lbI + 1} / ${lbList.length}`;
    $('.lb__name', lb.el).textContent = f.name;
    const info = [f.by ? f.by + ' さん' : '', R.fmtBytes(f.size), f.w && f.h ? `${f.w}×${f.h}` : '', f.dur ? R.fmtDur(f.dur) : ''].filter(Boolean).join('　');
    $('.lb__info', lb.el).textContent = info;
    const sv = $('[data-lb-save] span', lb.el); sv.textContent = '保存する';
  }

  poll();
})();
