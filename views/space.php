<?php
page_head(cfg('site_name') . ' — サーバー全体', ['url' => base_url() . '/', 'title' => cfg('site_name') . ' — 写真と動画を、リンクで共有。', 'desc' => 'Discord で送れない大きな写真や動画を、リンク一つで。届いたものから、みんなの画面に並びます。登録はいりません。'], 'is-space', ['サーバー全体']);
?>
<main class="space" data-space>
  <canvas class="space__cv" data-cv aria-label="サーバーの中の様子。中心のコアのまわりに、共有がノードとして浮かび、写真と動画がその周りを回っています。"></canvas>
  <div class="space__veil" aria-hidden="true"></div>

  <section class="sx sx--stats panel hud" aria-labelledby="sx-t">
    <header class="panel__head"><h2 class="panel__t" id="sx-t"><span class="live-dot"></span>サーバー全体</h2><span class="tag mono" data-sx-time>--:--:--</span></header>
    <dl class="sx__grid">
      <div><dt>共有</dt><dd class="mono" data-t="shares">0</dd></div>
      <div><dt>ファイル</dt><dd class="mono" data-t="files">0</dd></div>
      <div><dt>写真 / 動画</dt><dd class="mono"><span data-t="img">0</span><small> / </small><span data-t="vid">0</span></dd></div>
      <div><dt>保管中</dt><dd class="mono" data-t="bytes">0 B</dd></div>
      <div><dt>転送中</dt><dd class="mono is-acc" data-t="pending">0</dd></div>
      <div><dt>閲覧中</dt><dd class="mono" data-t="viewers">0</dd></div>
    </dl>
    <div class="sx__cap">
      <div class="segbar segbar--sm" data-capbar style="--p:0" aria-hidden="true"></div>
      <p class="mono"><span data-cap-used>0 B</span> / <span data-cap-max>--</span></p>
    </div>
  </section>

  <section class="sx sx--log panel hud" aria-labelledby="sxl-t">
    <header class="panel__head"><h2 class="panel__t" id="sxl-t"><span class="mark"></span>トラフィック</h2></header>
    <ol class="log__list mono" data-sx-log></ol>
  </section>

  <section class="sx sx--node panel hud" data-node hidden aria-live="polite">
    <header class="panel__head"><h2 class="panel__t"><span class="mark"></span>ノード <span class="mono" data-n-k></span></h2><button class="sx__x" type="button" data-n-close aria-label="閉じる"></button></header>
    <dl class="kv panel__body" data-n-body></dl>
  </section>

  <section class="sx sx--cta" aria-labelledby="cta-t">
    <p class="sx__eyebrow mono"><span class="live-dot"></span>いま、このサーバーの中</p>
    <h1 id="cta-t"><span class="nw">届いたものが、</span><span class="nw">ここに灯る。</span></h1>
    <div class="sx__btns">
      <a class="btn btn--accent" href="upload.php"><span>アップロードする</span></a>
      <button class="btn btn--light" type="button" data-open-link><span>リンクで開く</span></button>
    </div>
    <p class="sx__hint ja">ノードは共有を表します。中身やリンクはここには出ません。</p>
  </section>

  <p class="sx__empty" data-empty hidden>まだ何も保管されていません。<br>最初の共有を作ると、ここにノードが灯ります。</p>
</main>
<?php page_foot(['space.js'], false); ?>
