<?php
page_head('見つかりません — ' . cfg('site_name'), [], 'is-missing', ['共有', '見つかりません']);
?>
<main class="gone">
  <div class="motif" data-motif-auto style="position:absolute;inset:0;z-index:-2;background:transparent"><canvas aria-hidden="true"></canvas></div>
  <section class="panel hud gone__card">
    <header class="panel__head"><h2 class="panel__t"><span class="mark"></span>共有</h2><span class="tag mono">404</span></header>
    <div class="panel__body">
      <span class="gone__code mono">信号が途切れました</span>
      <h1 class="ja">この共有は、もうありません。</h1>
      <p class="ja">期限が切れたか、削除されました。リンクが途中で切れていないかも確かめてください。</p>
      <a class="btn btn--accent btn--small" href="upload.php"><span>新しく共有する</span></a>
    </div>
  </section>
</main>
<?php page_foot(['motif.js']); ?>
