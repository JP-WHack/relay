<?php
$maxFile = fmt_bytes((int)cfg('max_file'));
$days = cfg('expire_days');
$def = (int)cfg('default_expire');
$used = total_usage();
$cap = (int)cfg('max_total');
page_head(cfg('site_name') . ' — 新しい共有', ['url' => base_url() . '/upload.php', 'title' => cfg('site_name') . ' — 写真と動画を、リンクで共有。'], 'is-home', ['アップロード']);
?>
<script type="application/json" id="cfg"><?= json_encode(['maxFile' => (int)cfg('max_file'), 'maxFiles' => (int)cfg('max_files')]) ?></script>

<main class="app">
  <div class="app__main">
    <div class="pagehead">
      <h1>新しい共有</h1>
      <p class="ja">写真と動画を置いて、リンクを Discord に貼るだけ。届いたものから、みんなの画面に並びます。</p>
    </div>

    <section class="panel hud" data-composer data-state="pick" aria-labelledby="up-t">
      <header class="panel__head">
        <h2 class="panel__t" id="up-t"><span class="mark"></span>アップロード</h2>
        <ol class="flowbar mono" data-steps aria-label="進み具合">
          <li class="is-current">選ぶ</li><li>設定</li><li>転送</li><li>共有</li>
        </ol>
      </header>

      <input class="vh" type="file" id="pick" multiple accept="image/*,video/*,.heic,.heif,.mov,.mkv">
      <label class="drop" for="pick" data-zone>
        <span class="drop__motif motif" data-motif-auto aria-hidden="true"><canvas></canvas></span>
        <span class="drop__in">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <path d="M10 46a12 12 0 0 1 3-23.6A16 16 0 0 1 44 18a12 12 0 0 1 10 22"/>
            <path class="sig" d="M32 54V30"/><path d="M24 38l8-8 8 8"/>
            <rect class="nd" x="29" y="51" width="6" height="6"/>
          </svg>
          <b>ここに写真と動画を置く</b>
          <small class="ja">タップするとカメラロールから選べます。</small>
          <span class="drop__spec mono"><span>JPG / PNG / HEIC / MP4 / MOV</span><span>1ファイル <?= h($maxFile) ?> まで</span></span>
        </span>
      </label>

      <div class="queue" data-picked hidden>
        <div class="queue__head">
          <p class="queue__sum mono" data-sum></p>
          <label class="tbtn" for="pick" data-more><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg><span>さらに選ぶ</span></label>
        </div>
        <ul class="rows" data-rows></ul>
      </div>

      <form class="opts" data-opts hidden novalidate>
        <div class="opts__grid">
          <div class="fl">
            <input id="f-title" name="title" type="text" placeholder=" " maxlength="60" autocomplete="off" enterkeyhint="next">
            <label for="f-title">共有の名前（任意）</label>
          </div>
          <div class="fl">
            <input id="f-by" name="by" type="text" placeholder=" " maxlength="24" autocomplete="nickname" enterkeyhint="next">
            <label for="f-by">あなたの名前（任意）</label>
          </div>
          <div>
            <div class="fl fl--pw" data-field="password">
              <input id="f-pw" name="password" type="password" placeholder=" " minlength="4" maxlength="128" autocomplete="new-password" required enterkeyhint="next">
              <label for="f-pw">削除パスワード <em>必須</em></label>
              <button class="fl__eye" type="button" data-eye="f-pw">表示する</button>
            </div>
            <p class="fl__hint ja">消すときに使います。4文字以上。</p>
          </div>
          <div>
            <div class="fl fl--pw" data-field="view_password">
              <input id="f-vpw" name="view_password" type="password" placeholder=" " maxlength="128" autocomplete="new-password" enterkeyhint="done">
              <label for="f-vpw">閲覧パスワード（任意）</label>
              <button class="fl__eye" type="button" data-eye="f-vpw">表示する</button>
            </div>
            <p class="fl__hint ja">空欄なら、リンクを知っている人が見られます。</p>
          </div>
        </div>

        <div class="opts__row">
          <div>
            <p class="field-title">保管期間</p>
            <div class="seg" role="radiogroup" aria-label="保管期間">
              <?php foreach ($days as $dd): ?>
                <label><input type="radio" name="expire" value="<?= (int)$dd ?>" <?= $dd === $def ? 'checked' : '' ?>><?= (int)$dd ?><small>日</small></label>
              <?php endforeach; ?>
            </div>
          </div>
          <label class="sw">
            <span><b>ほかの人も追加できる</b><small class="ja">通話中のみんなが、同じ共有に足せます。</small></span>
            <input type="checkbox" name="allow_add" checked>
            <span class="sw__t" aria-hidden="true"></span>
          </label>
        </div>

        <p class="form-err" data-err role="alert" hidden></p>
        <button class="btn btn--accent btn--wide" type="submit" data-go><span>アップロードを始める</span></button>
      </form>

      <div class="share" data-share hidden>
        <div class="meter">
          <div class="meter__top">
            <p class="meter__pct mono" data-pct>0<small>%</small></p>
            <dl class="meter__kv mono">
              <div><dt>転送</dt><dd data-m-bytes>0 B</dd></div>
              <div><dt>速度</dt><dd data-m-speed>--</dd></div>
              <div><dt>残り</dt><dd data-m-eta>--</dd></div>
            </dl>
          </div>
          <div class="segbar" data-segbar aria-hidden="true"></div>
        </div>
        <div class="linkcard">
          <p class="linkcard__t" data-share-h><span class="live-dot"></span>リンクはもう使えます。先に Discord に貼ってください。</p>
          <div class="linkbox">
            <a class="linkbox__url mono" data-url href="#" target="_blank" rel="noopener"></a>
            <button class="btn btn--accent btn--small" type="button" data-copy><span>コピー</span></button>
          </div>
          <div class="share__acts">
            <a class="btn btn--primary btn--small" data-open href="#"><span>共有ページを開く</span></a>
            <button class="btn btn--ghost btn--small" type="button" data-native hidden><span>ほかのアプリで送る</span></button>
            <button class="btn btn--ghost btn--small" type="button" data-again hidden><span>新しく共有する</span></button>
          </div>
        </div>
        <p class="note ja">削除パスワードは確かめ直せません。忘れないうちにメモしておいてください。</p>
      </div>
    </section>
  </div>

  <aside class="app__side">
    <section class="panel hud" aria-labelledby="st-t">
      <header class="panel__head"><h2 class="panel__t" id="st-t"><span class="mark"></span>ストレージ</h2><span class="tag mono" data-st-state>稼働中</span></header>
      <div class="panel__body">
        <div class="gauge">
          <div class="gauge__num"><b class="mono" data-st-used><?= h(fmt_bytes($used)) ?></b><span class="mono">/ <?= h(fmt_bytes($cap)) ?></span></div>
          <div class="segbar segbar--sm" data-st-bar style="--p:<?= $cap ? round($used / $cap, 4) : 0 ?>" aria-hidden="true"></div>
        </div>
        <dl class="kv">
          <div><dt>1ファイルの上限</dt><dd class="mono"><?= h($maxFile) ?></dd></div>
          <div><dt>1回の転送単位</dt><dd class="mono"><?= h(fmt_bytes(chunk_size())) ?></dd></div>
          <div><dt>保管期間</dt><dd class="mono"><?= implode(' / ', array_map(fn($d) => $d . '日', $days)) ?></dd></div>
          <div><dt>保護</dt><dd>削除・閲覧パスワード</dd></div>
        </dl>
      </div>
    </section>

    <section class="panel hud" aria-labelledby="mine-t">
      <header class="panel__head"><h2 class="panel__t" id="mine-t"><span class="mark"></span>この端末の共有</h2><span class="tag mono" data-mine-n>0</span></header>
      <ul class="mine" data-mine></ul>
      <p class="panel__empty ja" data-mine-empty>まだありません。ここで作った共有が並びます。</p>
    </section>
  </aside>
</main>

<?php page_foot(['motif.js', 'home.js']); ?>
