<?php
const ASSET_V = '20261118c';

function page_head(string $title, array $og = [], string $bodyClass = '', array $crumb = []): void
{
    $desc = $og['desc'] ?? 'Discord で送れない写真や動画を、リンク一つで共有。届いたそばから、みんなの画面に並びます。';
    $v = ASSET_V;
    ?><!doctype html>
<html lang="ja" data-theme="cyber">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0b1311">
<meta name="robots" content="noindex,nofollow">
<meta name="referrer" content="same-origin">
<title><?= h($title) ?></title>
<meta name="description" content="<?= h($desc) ?>">
<meta property="og:type" content="website">
<meta property="og:site_name" content="<?= h(cfg('site_name')) ?>">
<meta property="og:title" content="<?= h($og['title'] ?? $title) ?>">
<meta property="og:description" content="<?= h($desc) ?>">
<?php if (!empty($og['url'])): ?><meta property="og:url" content="<?= h($og['url']) ?>">
<?php endif; $ogImg = $og['image'] ?? (base_url() . '/og.php'); ?>
<meta property="og:image" content="<?= h($ogImg) ?>">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="<?= h($og['alt'] ?? (cfg('site_name') . ' — 写真と動画のデータ共有')) ?>">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="<?= h($ogImg) ?>">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%230b1311'/%3E%3Cpath d='M7 7h12l6 6v12H13l-6-6z' fill='%23b8f25c'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&display=swap">
<link rel="stylesheet" href="assets/css/tokens.css?v=<?= $v ?>">
<link rel="stylesheet" href="assets/css/cyber.css?v=<?= $v ?>">
<link rel="stylesheet" href="assets/css/bundle.css?v=<?= $v ?>">
<link rel="stylesheet" href="assets/css/app.css?v=<?= $v ?>">
</head>
<body class="<?= h($bodyClass) ?>">
<header class="bar" data-hdr>
  <a class="logo" href="./" aria-label="<?= h(cfg('site_name')) ?> サーバー全体へ"><span class="mark"></span><?= h(cfg('site_name')) ?></a>
  <nav class="crumb mono" aria-label="現在地">
    <?php foreach ($crumb as $i => $c): ?><span class="crumb__sep">/</span><span class="crumb__i<?= $i === count($crumb) - 1 ? ' is-here' : '' ?>"><?= h($c) ?></span><?php endforeach; ?>
  </nav>
  <div class="bar__r">
    <span class="pill" data-ping title="サーバーとの通信"><i class="live-dot"></i><span data-ping-t>接続中</span><b class="mono" data-ping-ms></b></span>
    <span class="bar__clock mono" data-clock aria-hidden="true">--:--:--</span>
  </div>
</header>
<?php
}

function page_foot(array $scripts = [], bool $footer = true): void
{
    $v = ASSET_V;
    if ($footer): ?>
<footer class="foot mono">
  <span><span class="mark"></span><?= h(cfg('site_name')) ?></span>
  <span>期限が来たファイルは自動で消えます</span>
  <span>1ファイル <?= h(fmt_bytes((int)cfg('max_file'))) ?> まで</span>
</footer>
<?php endif; ?>
<div class="toasts" data-toasts aria-live="polite"></div>
<script src="assets/js/core.js?v=<?= $v ?>"></script>
<?php foreach ($scripts as $s): ?><script src="assets/js/<?= h($s) ?>?v=<?= $v ?>"></script>
<?php endforeach; ?>
</body>
</html>
<?php
}
