(function () {
  'use strict';
  const { $, $$ } = R;
  const cfg = JSON.parse($('#cfg').textContent);
  const comp = $('[data-composer]'), pick = $('#pick'), zone = $('[data-zone]');
  const queue = $('[data-picked]'), rows = $('[data-rows]'), sum = $('[data-sum]');
  const form = $('[data-opts]'), err = $('[data-err]'), go = $('[data-go]');
  const share = $('[data-share]');
  const STEPS = { pick: 0, ready: 1, sending: 2, done: 3 };
  let items = [], up = null, state = 'pick', link = '', raf = 0;
  const speed = R.rate();

  function setState(s) {
    state = s; comp.dataset.state = s;
    $$('li', $('[data-steps]')).forEach((li, i) => {
      li.classList.toggle('is-done', i < STEPS[s] || s === 'done');
      li.classList.toggle('is-current', i === STEPS[s] && s !== 'done');
    });
    zone.hidden = s === 'sending' || s === 'done';
    zone.classList.toggle('is-compact', s === 'ready');
    queue.hidden = !items.length;
    $('[data-more]').hidden = s !== 'ready';
    form.hidden = s !== 'ready';
    share.hidden = !(s === 'sending' || s === 'done');
    comp.classList.toggle('is-hot', s === 'done');
  }

  function summary() {
    const n = items.length, bytes = items.reduce((a, i) => a + i.file.size, 0);
    const img = items.filter(i => i.kind === 'image').length;
    sum.textContent = `${n}件　写真 ${img} · 動画 ${n - img}　${R.fmtBytes(bytes)}`;
  }

  function addFiles(list) {
    if (state === 'sending') { R.toast('転送が終わってから、次のファイルを選んでください。', { err: true }); return; }
    if (state === 'done') reset();
    let skipped = 0;
    for (const file of list) {
      const kind = R.kindOf(file);
      if (!kind) { skipped++; continue; }
      if (file.size > cfg.maxFile) { R.toast(`「${file.name}」は大きすぎます。1ファイル ${R.fmtBytes(cfg.maxFile)} までです。`, { err: true }); continue; }
      if (items.length >= cfg.maxFiles) { R.toast(`一度に送れるのは ${cfg.maxFiles}件までです。`, { err: true }); break; }
      const key = file.name + '|' + file.size + '|' + file.lastModified;
      if (items.some(i => i.key === key)) continue;
      const li = R.row({ id: key, kind, name: file.name, size: file.size });
      R.rowP(li, 0, '準備', 'idle');
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'row__x'; x.setAttribute('aria-label', `「${file.name}」を外す`);
      li.append(x);
      const it = { key, file, kind, li };
      x.addEventListener('click', () => remove(it));
      it.ready = R.inspect(file).then(meta => {
        if (meta.thumb) { it.url = URL.createObjectURL(meta.thumb); R.rowThumb(li, it.url); }
        R.rowMeta(li, { size: file.size, kind, dur: meta.dur });
        if (state === 'ready') R.rowP(li, 0, '待機');
        return meta;
      });
      items.push(it); rows.append(li);
    }
    if (skipped) R.toast(`写真と動画ではないファイルを ${skipped}件 外しました。`, { err: true });
    if (!items.length) return;
    summary(); setState('ready');
  }

  function remove(it) {
    items = items.filter(i => i !== it);
    it.li.classList.add('is-gone'); setTimeout(() => it.li.remove(), 400);
    if (it.url) setTimeout(() => URL.revokeObjectURL(it.url), 600);
    summary();
    if (!items.length) setState('pick');
  }

  function reset() {
    items.forEach(i => i.url && URL.revokeObjectURL(i.url));
    items = []; rows.innerHTML = ''; up = null; link = '';
    form.reset(); setState('pick');
    $('[data-again]').hidden = true;
    $('[data-share-h]').innerHTML = '<span class="live-dot"></span>リンクはもう使えます。先に Discord に貼ってください。';
    comp.classList.remove('is-complete');
  }

  pick.addEventListener('change', () => { addFiles([...pick.files]); pick.value = ''; });
  ['dragenter', 'dragover'].forEach(t => document.addEventListener(t, e => {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
    e.preventDefault(); zone.classList.add('is-over');
  }));
  ['dragleave', 'drop'].forEach(t => document.addEventListener(t, e => {
    if (t === 'dragleave' && e.relatedTarget) return;
    zone.classList.remove('is-over');
  }));
  document.addEventListener('drop', e => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault(); addFiles([...e.dataTransfer.files]);
  });

  function fieldErr(name, msg) {
    const f = $(`[data-field="${name}"]`, form);
    f.classList.toggle('is-invalid', !!msg);
    let p = f.nextElementSibling && f.nextElementSibling.classList.contains('fl__error') ? f.nextElementSibling : null;
    if (msg && !p) { p = document.createElement('p'); p.className = 'fl__error'; f.after(p); }
    if (p) { if (msg) p.textContent = msg; else p.remove(); }
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const pw = fd.get('password') || '', vpw = fd.get('view_password') || '';
    fieldErr('password', pw.length < 4 ? '削除パスワードを4文字以上で入れてください。' : '');
    fieldErr('view_password', vpw && vpw.length < 4 ? '閲覧パスワードは4文字以上にしてください。使わないときは空欄にします。' : '');
    if (pw.length < 4 || (vpw && vpw.length < 4)) { $('.is-invalid input', form).focus(); return; }
    err.hidden = true; go.disabled = true; go.firstElementChild.textContent = '接続しています';
    try {
      const expire = +fd.get('expire');
      const r = await R.api('begin', { title: fd.get('title'), by: fd.get('by'), password: pw, view_password: vpw, expire, allow_add: !!fd.get('allow_add') });
      start(r, { title: fd.get('title') || '', expire, by: fd.get('by') || '' });
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
    } finally { go.disabled = false; go.firstElementChild.textContent = 'アップロードを始める'; }
  });

  function start(r, o) {
    link = r.url;
    R.batch.set(r.drop, { token: r.token, by: o.by });
    const now = Math.floor(Date.now() / 1000);
    R.mine.put({ id: r.drop, title: o.title, created: now, expires: now + o.expire * 86400, count: items.length });
    renderMine();
    const a = $('[data-url]'); a.textContent = r.url.replace(/^https?:\/\//, ''); a.href = r.url;
    $('[data-open]').href = r.url;
    $('[data-native]').hidden = !navigator.share;
    $$('.row__x', rows).forEach(x => x.remove());
    items.forEach(i => R.rowP(i.li, 0, '待機', 'queued'));
    setState('sending');
    comp.scrollIntoView({ behavior: R.reduce ? 'auto' : 'smooth', block: 'start' });
    R.keepAwake(true);
    up = new R.Uploader({
      drop: r.drop, token: r.token, chunk: r.chunk,
      on: {
        start: it => R.rowP(it.li, 0, '0%', 'sending'),
        progress: it => { R.rowP(it.li, it.sent / it.file.size, Math.floor(it.sent / it.file.size * 100) + '%'); meter(); },
        done: it => { R.rowP(it.li, 1, '完了', 'done'); meter(); },
        error: (it, e) => { R.rowP(it.li, 0, '失敗', 'error'); R.toast(`「${it.file.name}」：${e.message}`, { err: true }); },
        idle: finish,
      },
    });
    up.add(items.map(i => ({ file: i.file, ready: i.ready, li: i.li })));
    meter();
  }

  function meter() {
    if (raf || !up) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const total = up.total || 1, sent = up.sent, p = sent / total, v = speed(sent);
      $('[data-pct]').innerHTML = Math.floor(p * 100) + '<small>%</small>';
      $('[data-segbar]').style.setProperty('--p', p.toFixed(4));
      $('[data-m-bytes]').textContent = R.fmtBytes(sent) + ' / ' + R.fmtBytes(total);
      $('[data-m-speed]').textContent = v > 0 && p < 1 ? R.fmtBytes(v) + '/s' : '--';
      $('[data-m-eta]').textContent = v > 0 && p < 1 ? R.fmtEta((total - sent) / v).replace('残り ', '') : p >= 1 ? '0秒' : '--';
    });
  }

  function finish() {
    R.keepAwake(false);
    const bad = up.items.filter(i => i.state === 'error').length, ok = up.items.length - bad;
    const h = $('[data-share-h]');
    h.innerHTML = '<span class="mark"></span>';
    h.append(bad ? `${ok}件が届きました。${bad}件は届きませんでした。` : `${ok}件すべて届きました。リンクを貼ってください。`);
    comp.classList.add('is-complete');
    $('[data-again]').hidden = false;
    meter();
    setState('done');
    if (!bad) R.toast('すべて届きました。');
    refresh();
  }

  addEventListener('beforeunload', e => { if (state === 'sending') { e.preventDefault(); e.returnValue = ''; } });

  $('[data-copy]').addEventListener('click', async () => R.toast(await R.copy(link) ? 'リンクをコピーしました。Discord に貼ってください。' : 'コピーできませんでした。リンクを長押ししてコピーしてください。'));
  $('[data-native]').addEventListener('click', () => navigator.share({ title: 'relay', url: link }).catch(() => {}));
  $('[data-again]').addEventListener('click', () => { reset(); scrollTo({ top: 0, behavior: 'smooth' }); });

  const sb = $('[data-segbar]');
  sb.style.setProperty('--p', 0);

  function renderMine() {
    const l = R.mine.list(), ul = $('[data-mine]');
    $('[data-mine-n]').textContent = l.length;
    $('[data-mine-empty]').hidden = !!l.length;
    ul.innerHTML = '';
    const now = Date.now() / 1000;
    l.forEach(m => {
      const li = document.createElement('li');
      li.innerHTML = '<a><span class="mine__ic" aria-hidden="true"></span><span class="mine__m"><b></b><small class="mono"></small></span><span class="mine__left mono"></span></a>';
      const a = li.firstChild; a.href = './?d=' + encodeURIComponent(m.id);
      $('b', a).textContent = m.title || '無題の共有';
      $('small', a).textContent = m.id + ' · ' + m.count + '件';
      const left = m.expires - now, d = Math.floor(left / 86400), h = Math.floor(left % 86400 / 3600);
      $('.mine__left', a).textContent = d ? `残り${d}日` : `残り${h}時間`;
      ul.append(li);
    });
  }
  renderMine();

  async function refresh() {
    const t = performance.now();
    try {
      const r = await R.api('ping', {}, { get: true });
      R.ping(performance.now() - t, true);
      $('[data-st-used]').textContent = R.fmtBytes(r.used);
      $('[data-st-bar]').style.setProperty('--p', r.cap ? Math.min(1, r.used / r.cap).toFixed(4) : 0);
      $('[data-st-state]').textContent = r.used / r.cap > .9 ? '残りわずか' : '稼働中';
    } catch (e) { R.ping(null, false); $('[data-st-state]').textContent = '応答なし'; }
  }
  refresh(); setInterval(() => { if (!document.hidden) refresh(); }, 10000);

  if (/[?&]deleted=1/.test(location.search)) { R.toast('共有を削除しました。'); history.replaceState(null, '', 'upload.php'); }
})();
