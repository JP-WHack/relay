<?php
$pub = public_drop($m);
$nImg = count(array_filter($m['files'], fn($f) => $f['kind'] === 'image'));
$nVid = count($m['files']) - $nImg;
$daysLeft = max(1, (int)ceil(($m['expires'] - now()) / 86400));
$title = $m['title'] !== '' ? $m['title'] : '無題の共有';
$desc = ($m['files'] ? "写真 {$nImg}枚・動画 {$nVid}本" : 'これから届きます') . " ／ あと{$daysLeft}日で消えます";
$og = ['title' => $title, 'desc' => $desc, 'url' => drop_url($m['id'])];
$og['image'] = base_url() . '/og.php?d=' . $m['id'] . '&v=' . ($m['ver'] ?? 0);
$og['alt'] = $title . ' — 写真 ' . $nImg . '枚・動画 ' . $nVid . '本のデータ共有';
page_head($title . ' — ' . cfg('site_name'), $og, 'is-room', ['共有', $m['id']]);
?>
<script type="application/json" id="drop"><?= json_encode($pub + ['url' => drop_url($m['id']), 'maxFile' => (int)cfg('max_file'), 'chunk' => chunk_size()], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>

<main class="app app--room" data-room>
  <div class="app__main">
    <div class="pagehead pagehead--room">
      <div class="chips">
        <span class="chip chip--live" data-live><i class="live-dot"></i>ライブ</span>
        <span class="chip mono"><b data-viewers>1</b>人が閲覧中</span>
        <?php if (is_locked($m)): ?><span class="chip">閲覧パスワードつき</span><?php endif; ?>
        <?php if (!empty($m['allow_add'])): ?><span class="chip">誰でも追加できる</span><?php endif; ?>
      </div>
      <h1 class="ja" data-title><?= h($title) ?></h1>
      <div class="linkbox linkbox--room">
        <span class="linkbox__url mono" data-url><?= h(preg_replace('#^https?://#', '', drop_url($m['id']))) ?></span>
        <button class="btn btn--accent btn--small" type="button" data-copy><span>リンクをコピー</span></button>
      </div>
    </div>

    <dl class="metrics">
      <div class="metric"><dt>写真</dt><dd class="mono" data-n-img><?= $nImg ?></dd></div>
      <div class="metric"><dt>動画</dt><dd class="mono" data-n-vid><?= $nVid ?></dd></div>
      <div class="metric"><dt>合計サイズ</dt><dd class="mono" data-total>0 B</dd></div>
      <div class="metric"><dt>消えるまで</dt><dd class="mono" data-left>--</dd></div>
    </dl>

    <section class="panel hud files" aria-labelledby="files-t">
      <header class="panel__head toolbar" data-toolbar>
        <h2 class="panel__t" id="files-t"><span class="mark"></span>ファイル<span class="tag mono" data-count>0</span></h2>
        <div class="toolbar__acts">
          <label class="tbtn" for="addpick" data-add-btn><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg><span>追加</span></label>
          <a class="tbtn" data-zip href="zip.php?d=<?= h($m['id']) ?>"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v10M6 9l4 4 4-4M4 16h12"/></svg><span>まとめて保存</span></a>
          <button class="tbtn" type="button" data-select><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4h12v12H4zM7 10l2 2 4-4"/></svg><span>選ぶ</span></button>
          <span class="viewsw" role="group" aria-label="表示">
            <button type="button" data-view="grid" aria-pressed="true" aria-label="グリッドで表示"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z"/></svg></button>
            <button type="button" data-view="list" aria-pressed="false" aria-label="リストで表示"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14"/></svg></button>
          </span>
        </div>
        <input class="vh" type="file" id="addpick" multiple accept="image/*,video/*,.heic,.heif,.mov,.mkv">
      </header>
      <div class="board" data-board>
        <p class="board__up mono" data-board-info hidden></p>
        <ul class="cells" data-cells></ul>
        <div class="empty" data-empty hidden>
          <span class="empty__ic" aria-hidden="true"></span>
          <b>まだ何も届いていません。</b>
          <p class="ja">誰かが送り始めると、ここに進み具合ごと並びます。このまま開いておいてください。</p>
        </div>
      </div>
    </section>
  </div>

  <aside class="app__side">
    <section class="panel hud log" aria-labelledby="log-t">
      <header class="panel__head"><h2 class="panel__t" id="log-t"><span class="mark"></span>アクティビティ</h2><span class="tag mono" data-sync>--:--:--</span></header>
      <ol class="log__list mono" data-log></ol>
    </section>
    <section class="panel hud" aria-labelledby="info-t">
      <header class="panel__head"><h2 class="panel__t" id="info-t"><span class="mark"></span>この共有</h2></header>
      <dl class="kv panel__body">
        <div><dt>作成</dt><dd class="mono"><?= h(date('n/j H:i', $m['created'])) ?></dd></div>
        <div><dt>削除予定</dt><dd class="mono"><?= h(date('n/j H:i', $m['expires'])) ?></dd></div>
        <div><dt>見られる人</dt><dd><?= is_locked($m) ? 'パスワードを知っている人' : 'リンクを知っている人' ?></dd></div>
        <div><dt>追加</dt><dd><?= !empty($m['allow_add']) ? '誰でもできる' : '作った人だけ' ?></dd></div>
      </dl>
      <div class="panel__body panel__body--foot"><button class="linkbtn" type="button" data-delete-all>共有ぜんぶを削除する</button></div>
    </section>
  </aside>
</main>

<div class="selbar" data-selbar aria-hidden="true">
  <p class="selbar__n"><b data-sel-n>0</b>件を選択中</p>
  <button class="btn btn--light btn--small" type="button" data-sel-save><span>保存</span></button>
  <button class="btn btn--danger btn--small" type="button" data-sel-del><span>削除</span></button>
  <button class="btn btn--light btn--small" type="button" data-sel-end><span>やめる</span></button>
</div>

<?php page_foot(['room.js']); ?>
