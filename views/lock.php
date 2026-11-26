<?php
page_head('閲覧パスワードのかかった共有 — ' . cfg('site_name'), ['title' => '閲覧パスワードのかかった共有', 'desc' => '見るには、共有した人から聞いたパスワードが必要です。', 'url' => drop_url($m['id']), 'image' => base_url() . '/og.php?d=' . $m['id'] . '&v=' . ($m['ver'] ?? 0), 'alt' => '閲覧パスワードで保護されたデータ共有'], 'is-lock', ['共有', $m['id'], '認証']);
?>
<main class="gone" data-lock="<?= h($m['id']) ?>">
  <div class="motif" data-motif-auto style="position:absolute;inset:0;z-index:-2;background:transparent"><canvas aria-hidden="true"></canvas></div>
  <section class="panel hud gone__card" aria-labelledby="lock-t">
    <header class="panel__head"><h2 class="panel__t"><span class="mark"></span>アクセス制限</h2><span class="tag mono">認証が必要</span></header>
    <form class="panel__body" data-unlock novalidate>
      <h1 id="lock-t" class="ja">この共有には、鍵がかかっています。</h1>
      <p class="ja">共有した人から聞いた閲覧パスワードを入れてください。通ると、この端末では期限まで見られます。</p>
      <div class="fl fl--pw">
        <input id="u-pw" name="password" type="password" placeholder=" " autocomplete="current-password" required enterkeyhint="go">
        <label for="u-pw">閲覧パスワード</label>
        <button class="fl__eye" type="button" data-eye="u-pw">表示する</button>
      </div>
      <p class="form-err" data-err role="alert" hidden></p>
      <button class="btn btn--accent btn--wide" type="submit" style="margin-top:12px;padding-block:16px;font-size:1rem"><span>パスワードを確かめる</span></button>
    </form>
  </section>
</main>
<?php page_foot(['motif.js', 'lock.js']); ?>
