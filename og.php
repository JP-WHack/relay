<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php';

const OW = 1200, OH = 630;
$F = [
    'black' => __DIR__ . '/assets/fonts/ZenKakuGothicNew-Black.ttf',
    'med'   => __DIR__ . '/assets/fonts/ZenKakuGothicNew-Medium.ttf',
    'mono'  => __DIR__ . '/assets/fonts/JetBrainsMono.ttf',
    'logo'  => __DIR__ . '/assets/fonts/SpaceGrotesk.ttf',
];

$id = (string)($_GET['d'] ?? '');
$m = $id !== '' ? read_meta($id) : null;
if ($id !== '' && !$m) { http_response_code(404); exit; }
$key = $m ? $m['id'] . '-' . ($m['ver'] ?? 0) . (is_locked($m) ? 'L' : '') : 'site-' . md5((string)cfg('max_file') . cfg('site_name'));
$cacheDir = data_dir() . '/og';
if (!is_dir($cacheDir)) @mkdir($cacheDir, 0775, true);
$cache = "$cacheDir/" . preg_replace('/[^A-Za-z0-9\-]/', '', $key) . '.png';
header('Content-Type: image/png');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=300');
if (is_file($cache)) { header('Content-Length: ' . filesize($cache)); readfile($cache); exit; }

$im = imagecreatetruecolor(OW, OH);
imagealphablending($im, true);
imagesavealpha($im, false);
$P = [
    'ground' => [11, 19, 17], 'surface' => [17, 28, 25], 'subtle' => [26, 42, 38], 'deep' => [6, 10, 9],
    'text' => [220, 232, 226], 'link' => [95, 211, 184], 'accent' => [184, 242, 92], 'spark' => [255, 191, 71], 'bloom' => [234, 255, 208],
];
function c(string $n, float $a = 1.0): int
{
    global $im, $P;
    [$r, $g, $b] = $P[$n];
    return imagecolorallocatealpha($im, $r, $g, $b, (int)round(127 * (1 - max(0, min(1, $a)))));
}
function glow(int $x, int $y, int $r, string $col, float $a, int $steps = 26): void
{
    global $im;
    for ($i = 0; $i < $steps; $i++) {
        $rr = (int)($r * (1 - $i / $steps));
        imagefilledellipse($im, $x, $y, $rr * 2, $rr * 2, c($col, $a / $steps * 2.2));
    }
}
function txt(string $font, float $size, int $x, int $y, string $s, int $color, bool $bold = false): int
{
    global $im, $F;
    imagettftext($im, $size, 0, $x + 1, $y + 2, c('deep', .75), $F[$font], $s);
    imagettftext($im, $size, 0, $x, $y, $color, $F[$font], $s);
    if ($bold) imagettftext($im, $size, 0, $x + 1, $y, $color, $F[$font], $s);
    $b = imagettfbbox($size, 0, $F[$font], $s);
    return $b[2] - $b[0];
}
function num(float $size, int $x, int $y, string $s, int $color): int
{
    if (!preg_match('/^([\x20-\x7E]*)(.*)$/u', $s, $mm)) $mm = [$s, $s, ''];
    $w = $mm[1] !== '' ? txt('mono', $size, $x, $y, $mm[1], $color, true) : 0;
    if ($mm[2] !== '') $w += 3 + txt('med', $size * .62, $x + $w + 3, $y, $mm[2], $color);
    return $w;
}
function numw(float $size, string $s): int
{
    if (!preg_match('/^([\x20-\x7E]*)(.*)$/u', $s, $mm)) $mm = [$s, $s, ''];
    return ($mm[1] !== '' ? tw('mono', $size, $mm[1]) + 1 : 0) + ($mm[2] !== '' ? 3 + tw('med', $size * .62, $mm[2]) : 0);
}
function tw(string $font, float $size, string $s): int
{
    global $F;
    $b = imagettfbbox($size, 0, $F[$font], $s);
    return $b[2] - $b[0];
}
function wrap(string $font, float $size, string $s, int $max, int $lines): array
{
    $soft = fn(string $a, string $b) => (bool)preg_match('/[\p{Hiragana}、。」）！？\s]/u', $a) && !preg_match('/[\p{Hiragana}ー、。」）！？ゃゅょっぁぃぅぇぉ]/u', $b);
    $out = []; $cur = [];
    foreach (mb_str_split($s) as $ch) {
        if ($cur && tw($font, $size, implode('', $cur) . $ch) > $max && !in_array($ch, ['、', '。', '」', '）', '！', '？', 'ー'], true)) {
            $cut = count($cur);
            for ($i = count($cur) - 1; $i >= (int)(count($cur) * .45); $i--) { if ($soft($cur[$i - 1] ?? '', $cur[$i])) { $cut = $i; break; } }
            if ($cut === count($cur) && $soft(end($cur), $ch)) $cut = count($cur);
            $out[] = implode('', array_slice($cur, 0, $cut));
            $cur = array_slice($cur, $cut);
        }
        $cur[] = $ch;
    }
    if ($cur) $out[] = implode('', $cur);
    if (count($out) > $lines) {
        $out = array_slice($out, 0, $lines);
        $l = $out[$lines - 1];
        while ($l !== '' && tw($font, $size, $l . '…') > $max) $l = mb_substr($l, 0, -1);
        $out[$lines - 1] = $l . '…';
    }
    return $out;
}
function cutRect(int $x, int $y, int $w, int $h, int $cut, int $fill, ?int $stroke = null): void
{
    global $im;
    $pts = [$x, $y, $x + $w - $cut, $y, $x + $w, $y + $cut, $x + $w, $y + $h, $x + $cut, $y + $h, $x, $y + $h - $cut];
    imagefilledpolygon($im, $pts, $fill);
    if ($stroke !== null) imagepolygon($im, $pts, $stroke);
}
function mark(int $x, int $y, int $s, int $color): void { cutRect($x, $y, $s, $s, (int)round($s * .32), $color); }
function brackets(int $x, int $y, int $w, int $h, int $l, int $color): void
{
    global $im;
    imagesetthickness($im, 2);
    foreach ([[$x, $y, 1, 1], [$x + $w, $y, -1, 1], [$x, $y + $h, 1, -1], [$x + $w, $y + $h, -1, -1]] as [$px, $py, $dx, $dy]) {
        imageline($im, $px, $py, $px + $dx * $l, $py, $color);
        imageline($im, $px, $py, $px, $py + $dy * $l, $color);
    }
    imagesetthickness($im, 1);
}
function hexa(int $x, int $y, float $r, int $color, bool $fill = false): void
{
    global $im;
    $pts = [];
    for ($i = 0; $i < 6; $i++) { $a = M_PI / 6 + $i * M_PI / 3; $pts[] = (int)round($x + cos($a) * $r); $pts[] = (int)round($y + sin($a) * $r); }
    $fill ? imagefilledpolygon($im, $pts, $color) : imagepolygon($im, $pts, $color);
}
function chip(int $x, int $y, string $label, string $col, bool $dot = false): int
{
    $w = tw('med', 13, $label) + ($dot ? 46 : 28);
    cutRect($x, $y, $w, 34, 8, c($col, .08), c($col, .55));
    if ($dot) mark($x + 14, $y + 12, 10, c($col));
    txt('med', 13, $x + ($dot ? 32 : 14), $y + 23, $label, c($col));
    return $w;
}
function circuit(int $seed, int $x0, int $x1, float $a): void
{
    global $im;
    mt_srand($seed);
    imagesetthickness($im, 2);
    for ($k = 0; $k < 7; $k++) {
        $x = mt_rand($x0, $x1); $y = OH + 4; $len = mt_rand(60, 160); $dir = 0;
        $pts = [[$x, $y]];
        while ($len > 0) {
            $seg = mt_rand(24, 70); $len -= $seg;
            if ($dir === 0) { $y -= $seg; } else { $x += $dir * $seg; $y -= $seg; }
            $pts[] = [$x, $y];
            $dir = $dir === 0 ? (mt_rand(0, 1) ? 1 : -1) * (mt_rand(0, 9) > 4 ? 1 : 0) : 0;
        }
        for ($i = 1; $i < count($pts); $i++) imageline($im, $pts[$i - 1][0], $pts[$i - 1][1], $pts[$i][0], $pts[$i][1], c('link', $a));
        foreach (array_slice($pts, 1, -1) as $p) if (mt_rand(0, 2) === 0) imagefilledrectangle($im, $p[0] - 3, $p[1] - 3, $p[0] + 3, $p[1] + 3, c('link', $a * 1.4));
        $t = end($pts);
        glow($t[0], $t[1], 11, 'bloom', $a * 1.4, 8);
        imageellipse($im, $t[0], $t[1], 10, 10, c('bloom', $a * 3));
        imagefilledellipse($im, $t[0], $t[1], 4, 4, c('spark', min(1, $a * 4)));
    }
    imagesetthickness($im, 1);
}
function cover(GdImage $src, int $x, int $y, int $w, int $h): void
{
    global $im;
    $sw = imagesx($src); $sh = imagesy($src);
    $k = max($w / $sw, $h / $sh); $cw = (int)($w / $k); $ch = (int)($h / $k);
    imagecopyresampled($im, $src, $x, $y, (int)(($sw - $cw) / 2), (int)(($sh - $ch) / 2), $w, $h, $cw, $ch);
}
function durStr(float $s): string { $s = (int)round($s); return intdiv($s, 60) . ':' . str_pad((string)($s % 60), 2, '0', STR_PAD_LEFT); }

imagefilledrectangle($im, 0, 0, OW, OH, c('ground'));
glow(980, 70, 520, 'link', .10, 30);
glow(140, 640, 420, 'accent', .05, 24);
for ($x = 0; $x <= OW; $x += 30) imageline($im, $x, 0, $x, OH, c('link', .045));
for ($y = 0; $y <= OH; $y += 30) imageline($im, 0, $y, OW, $y, c('link', .045));
circuit($m ? crc32($m['id']) : 20261118, 20, 640, .16);

mark(60, 52, 24, c('accent'));
glow(72, 64, 26, 'accent', .25, 10);
txt('logo', 26, 96, 74, (string)cfg('site_name'), c('text'), true);
$host = preg_replace('#^https?://#', '', base_url());

if ($m && is_locked($m)) {
    $cx = 60;
    $cx += chip($cx, 108, 'データ共有', 'link') + 10;
    chip($cx, 108, '閲覧パスワードつき', 'spark', true);
    $y = 226;
    foreach (wrap('black', 44, '鍵のかかった共有です。', 580, 2) as $l) { txt('black', 44, 60, $y, $l, c('text')); $y += 76; }
    $y += 6;
    foreach (wrap('med', 17, 'リンクを開いて、共有した人から聞いた閲覧パスワードを入れると見られます。', 560, 3) as $l) { txt('med', 17, 60, $y, $l, c('text', .72)); $y += 36; }
    $px = 690; $py = 60; $pw = 450; $ph = 510;
    imagefilledrectangle($im, $px, $py, $px + $pw, $py + $ph, c('surface', .9));
    imagerectangle($im, $px, $py, $px + $pw, $py + $ph, c('text', .12));
    brackets($px, $py, $pw, $ph, 28, c('spark', .9));
    $lx = $px + $pw / 2; $ly = $py + 250;
    glow((int)$lx, (int)$ly, 190, 'spark', .16, 26);
    imagesetthickness($im, 14);
    imagearc($im, (int)$lx, (int)$ly - 40, 130, 150, 180, 360, c('spark'));
    imageline($im, (int)$lx - 65, (int)$ly - 40, (int)$lx - 65, (int)$ly, c('spark'));
    imageline($im, (int)$lx + 65, (int)$ly - 40, (int)$lx + 65, (int)$ly, c('spark'));
    imagesetthickness($im, 1);
    cutRect((int)$lx - 100, (int)$ly - 6, 200, 150, 18, c('spark'));
    imagefilledellipse($im, (int)$lx, (int)$ly + 56, 30, 30, c('deep'));
    imagefilledrectangle($im, (int)$lx - 6, (int)$ly + 60, (int)$lx + 6, (int)$ly + 100, c('deep'));
    $s = '閲覧パスワードで保護';
    txt('med', 18, (int)($lx - tw('med', 18, $s) / 2), $py + $ph - 46, $s, c('text', .8));
} elseif ($m) {
    $files = $m['files'];
    $nImg = count(array_filter($files, fn($f) => $f['kind'] === 'image'));
    $nVid = count($files) - $nImg;
    $bytes = array_sum(array_column($files, 'size'));
    $left = max(0, $m['expires'] - now());
    $leftStr = $left >= 86400 ? floor($left / 86400) . '日' : floor($left / 3600) . '時間';
    $pending = [];
    foreach (glob(drop_dir($m['id']) . '/tmp/*.json') ?: [] as $j) {
        $t = json_decode((string)@file_get_contents($j), true); $part = substr($j, 0, -5) . '.part';
        if ($t && is_file($part) && filemtime($part) > now() - 300) $pending[] = filesize($part) / max(1, $t['size']);
    }

    $cx = 60;
    $cx += chip($cx, 108, 'データ共有', 'link') + 10;
    chip($cx, 108, 'ライブで届く', 'accent', true);

    $title = $m['title'] !== '' ? $m['title'] : '無題の共有';
    $y = 222;
    $lines = wrap('black', 44, $title, 590, 2);
    foreach ($lines as $l) { txt('black', 44, 60, $y, $l, c('text')); $y += 74; }
    $by = array_values(array_unique(array_filter(array_column($files, 'by'))));
    $sub = $files ? (count($by) ? implode('・', array_slice($by, 0, 3)) . (count($by) > 3 ? ' ほか' : '') . ' さんが共有' : '写真と動画の共有') : 'これから届きます';
    txt('med', 16, 60, $y - 18, $sub, c('text', .6));

    $sy = count($lines) > 1 ? 360 : 300;
    $stats = [['写真', (string)$nImg], ['動画', (string)$nVid], ['合計', fmt_bytes($bytes)], ['消えるまで', $leftStr]];
    $bx = 60; $bw = 136;
    foreach ($stats as [$lab, $val]) {
        imagefilledrectangle($im, $bx, $sy, $bx + $bw, $sy + 96, c('surface', .85));
        imagerectangle($im, $bx, $sy, $bx + $bw, $sy + 96, c('text', .12));
        imageline($im, $bx, $sy, $bx + 16, $sy, c('accent'));
        txt('med', 12, $bx + 14, $sy + 30, $lab, c('text', .6));
        $vs = 26; while (numw($vs, $val) > $bw - 26 && $vs > 14) $vs -= 1;
        num($vs, $bx + 14, $sy + 76, $val, c($lab === '消えるまで' && $left < 86400 ? 'spark' : 'text'));
        $bx += $bw + 12;
    }

    $gy = $sy + 128;
    $prog = $pending ? array_sum($pending) / count($pending) : ($files ? 1.0 : 0.0);
    $lab = $pending ? '転送中 ' . count($pending) . '件 ' . (int)floor($prog * 100) . '%' : ($files ? '保管済み ' . count($files) . '件' : '受付中');
    txt('med', 13, 60, $gy, $lab, c($pending ? 'accent' : 'link'));
    $segs = 72; $sw = 580 / $segs;
    for ($i = 0; $i < $segs; $i++) {
        $on = $i / $segs < $prog;
        imagefilledrectangle($im, (int)(60 + $i * $sw), $gy + 12, (int)(60 + $i * $sw + $sw - 2), $gy + 24, c($on ? 'accent' : 'text', $on ? (.55 + .45 * $i / $segs) : .1));
    }
    txt('med', 15, 60, $gy + 62, 'リンクを開くと、届いたものから順に並びます。', c('text', .72));
    txt('mono', 12, 60, $gy + 92, $host . '/?d=' . $m['id'], c('link', .8));

    $px = 690; $py = 60; $pw = 450; $ph = 510;
    imagefilledrectangle($im, $px, $py, $px + $pw, $py + $ph, c('surface', .92));
    imagerectangle($im, $px, $py, $px + $pw, $py + $ph, c('text', .12));
    imagefilledrectangle($im, $px + 1, $py + 1, $px + $pw - 1, $py + 46, c('subtle', .6));
    imageline($im, $px, $py + 46, $px + $pw, $py + 46, c('text', .12));
    mark($px + 16, $py + 18, 11, c('accent'));
    txt('med', 14, $px + 36, $py + 30, 'ファイル', c('text'));
    $cnt = count($files) . '件';
    num(14, $px + $pw - 16 - numw(14, $cnt), $py + 31, $cnt, c('accent'));

    $ax = $px + 14; $ay = $py + 60; $aw = $pw - 28; $ah = $ph - 74; $g = 8;
    $show = array_slice(array_reverse($files), 0, count($files) >= 6 ? 6 : min(4, count($files)));
    $n = count($show);
    $tiles = match (true) {
        $n === 0 => [],
        $n === 1 => [[0, 0, 1, 1]],
        $n === 2 => [[0, 0, .5, 1], [.5, 0, .5, 1]],
        $n === 3 => [[0, 0, .6, 1], [.6, 0, .4, .5], [.6, .5, .4, .5]],
        $n === 4 => [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]],
        default => [[0, 0, 1 / 3, .5], [1 / 3, 0, 1 / 3, .5], [2 / 3, 0, 1 / 3, .5], [0, .5, 1 / 3, .5], [1 / 3, .5, 1 / 3, .5], [2 / 3, .5, 1 / 3, .5]],
    };
    foreach ($tiles as $i => [$fx, $fy, $fw, $fh]) {
        $f = $show[$i];
        $tx = (int)($ax + $fx * $aw + ($fx > 0 ? $g / 2 : 0)); $ty = (int)($ay + $fy * $ah + ($fy > 0 ? $g / 2 : 0));
        $tw2 = (int)($fw * $aw - ($fx > 0 ? $g / 2 : 0) - ($fx + $fw < .999 ? $g / 2 : 0));
        $th2 = (int)($fh * $ah - ($fy > 0 ? $g / 2 : 0) - ($fy + $fh < .999 ? $g / 2 : 0));
        imagefilledrectangle($im, $tx, $ty, $tx + $tw2, $ty + $th2, c('subtle'));
        $tp = drop_dir($m['id']) . '/t/' . $f['id'];
        $src = !empty($f['thumb']) && is_file($tp) ? @imagecreatefromstring((string)file_get_contents($tp)) : false;
        if ($src) { cover($src, $tx, $ty, $tw2, $th2); }
        else {
            for ($k = $tx; $k < $tx + $tw2; $k += 18) imageline($im, $k, $ty, $k, $ty + $th2, c('link', .08));
            $l = $f['kind'] === 'video' ? '動画' : '写真';
            txt('med', 14, $tx + 12, $ty + $th2 - 14, $l, c('link'));
        }
        for ($k = 0; $k < 40; $k++) imageline($im, $tx, $ty + $th2 - $k, $tx + $tw2, $ty + $th2 - $k, c('deep', .018 * (40 - $k) / 4));
        if ($f['kind'] === 'video') {
            $cxp = $tx + 18; $cyp = $ty + $th2 - 22;
            imagefilledpolygon($im, [$cxp, $cyp - 8, $cxp + 13, $cyp, $cxp, $cyp + 8], c('accent'));
            if (!empty($f['dur'])) txt('mono', 12, $cxp + 20, $cyp + 6, durStr((float)$f['dur']), c('text'), true);
        }
        mark($tx + $tw2 - 16, $ty + 8, 8, c('accent', .9));
        if ($i === $n - 1 && count($files) > $n) {
            imagefilledrectangle($im, $tx, $ty, $tx + $tw2, $ty + $th2, c('deep', .62));
            $more = '+' . (count($files) - $n);
            txt('mono', 30, (int)($tx + $tw2 / 2 - tw('mono', 30, $more) / 2), (int)($ty + $th2 / 2 + 14), $more, c('text'), true);
        }
    }
    if ($n === 0) {
        $lx = $px + $pw / 2; $ly = $py + 260;
        glow((int)$lx, (int)$ly, 170, 'link', .14, 24);
        imagesetthickness($im, 4);
        imagearc($im, (int)$lx - 40, (int)$ly, 90, 90, 90, 270, c('link'));
        imagearc($im, (int)$lx + 10, (int)$ly - 20, 130, 130, 180, 330, c('link'));
        imagearc($im, (int)$lx + 60, (int)$ly + 5, 80, 80, 270, 90, c('link'));
        imageline($im, (int)$lx - 40, (int)$ly + 45, (int)$lx + 60, (int)$ly + 45, c('link'));
        imageline($im, (int)$lx, (int)$ly + 80, (int)$lx, (int)$ly + 10, c('accent'));
        imageline($im, (int)$lx - 18, (int)$ly + 28, (int)$lx, (int)$ly + 10, c('accent'));
        imageline($im, (int)$lx + 18, (int)$ly + 28, (int)$lx, (int)$ly + 10, c('accent'));
        imagesetthickness($im, 1);
        $s = 'これから届きます';
        txt('med', 18, (int)($lx - tw('med', 18, $s) / 2), $py + $ph - 60, $s, c('text', .8));
    }
    $scan = $py + 60 + (int)(($ph - 74) * .62);
    imageline($im, $px + 14, $scan, $px + $pw - 14, $scan, c('accent', .55));
    glow($px + $pw - 40, $scan, 30, 'accent', .2, 8);
    brackets($px, $py, $pw, $ph, 28, c('accent'));
} else {
    chip(60, 108, 'データ共有', 'link');
    $y = 226;
    foreach (['写真と動画を、', 'リンクで共有。'] as $l) { txt('black', 50, 60, $y, $l, c('text')); $y += 84; }
    foreach (wrap('med', 17, 'Discord で送れない大きなファイルも、リンク一つで。届いたものから、みんなの画面に並びます。', 560, 2) as $l) { txt('med', 17, 60, $y - 8, $l, c('text', .72)); $y += 34; }
    $feats = [['1ファイル', fmt_bytes((int)cfg('max_file'))], ['登録', '不要'], ['届き方', 'ライブ'], ['期限', '自動削除']];
    $bx = 60; $sy = 470;
    foreach ($feats as [$lab, $val]) {
        imagefilledrectangle($im, $bx, $sy, $bx + 136, $sy + 86, c('surface', .85));
        imagerectangle($im, $bx, $sy, $bx + 136, $sy + 86, c('text', .12));
        imageline($im, $bx, $sy, $bx + 16, $sy, c('accent'));
        txt('med', 12, $bx + 14, $sy + 28, $lab, c('text', .6));
        $f = preg_match('/^[\x20-\x7E]+$/', $val) ? 'mono' : 'black';
        txt($f, 20, $bx + 14, $sy + 66, $val, c('text'), $f === 'mono');
        $bx += 148;
    }
    $px = 690; $py = 60; $pw = 450; $ph = 510;
    imagefilledrectangle($im, $px, $py, $px + $pw, $py + $ph, c('surface', .9));
    imagerectangle($im, $px, $py, $px + $pw, $py + $ph, c('text', .12));
    $ccx = $px + $pw / 2; $ccy = $py + $ph / 2;
    for ($k = $px; $k <= $px + $pw; $k += 30) imageline($im, $k, $py, $k, $py + $ph, c('link', .05));
    for ($k = $py; $k <= $py + $ph; $k += 30) imageline($im, $px, $k, $px + $pw, $k, c('link', .05));
    imageellipse($im, (int)$ccx, (int)$ccy + 150, 360, 70, c('link', .18));
    imageellipse($im, (int)$ccx, (int)$ccy + 150, 220, 42, c('link', .14));
    mt_srand(7);
    $nodes = [[-150, -150, 22], [140, -170, 18], [170, -20, 26], [-170, 40, 20], [-60, 160, 16], [110, 150, 22]];
    imagesetthickness($im, 2);
    foreach ($nodes as $i => [$dx, $dy, $r]) {
        $mx = $ccx + $dx * .5; $my = $ccy + $dx * 0;
        $col = $i === 2 ? c('accent', .7) : c('link', .35);
        imageline($im, (int)$ccx, (int)$ccy, (int)$mx, (int)$ccy, $col);
        imageline($im, (int)$mx, (int)$ccy, (int)($ccx + $dx), (int)($ccy + $dy), $col);
    }
    imagesetthickness($im, 1);
    foreach ($nodes as $i => [$dx, $dy, $r]) {
        $nx = (int)($ccx + $dx); $ny = (int)($ccy + $dy);
        glow($nx, $ny, $r * 3, $i === 2 ? 'accent' : 'link', .2, 12);
        hexa($nx, $ny, $r, c('ground'), true);
        hexa($nx, $ny, $r, c($i === 2 ? 'accent' : 'link'));
        hexa($nx, $ny, $r * .45, c($i === 2 ? 'accent' : 'link', .7), true);
        for ($s = 0; $s < 6; $s++) {
            $a = $s / 6 * M_PI * 2 + $i; $or = $r + 12;
            $sx = (int)($nx + cos($a) * $or); $sy2 = (int)($ny + sin($a) * $or * .55);
            $s % 3 === 0 ? imagefilledpolygon($im, [$sx, $sy2 - 4, $sx + 4, $sy2 + 3, $sx - 4, $sy2 + 3], c('spark', .9)) : imagefilledrectangle($im, $sx - 2, $sy2 - 2, $sx + 2, $sy2 + 2, c('link', .9));
        }
    }
    imageline($im, (int)$ccx, (int)$ccy + 150, (int)$ccx, (int)$ccy - 80, c('accent', .45));
    glow((int)$ccx, (int)$ccy, 110, 'accent', .3, 24);
    imageellipse($im, (int)$ccx, (int)$ccy, 130, 34, c('link', .6));
    hexa((int)$ccx, (int)$ccy, 30, c('accent'));
    hexa((int)$ccx, (int)$ccy, 16, c('accent'), true);
    foreach ([[.3, 0], [.62, 2], [.8, 2]] as [$t, $ni]) {
        [$dx, $dy] = $nodes[$ni];
        $qx = $t < .5 ? $ccx + $dx * .5 * ($t * 2) : $ccx + $dx * .5 + ($dx * .5) * (($t - .5) * 2);
        $qy = $t < .5 ? $ccy : $ccy + $dy * (($t - .5) * 2);
        imagefilledrectangle($im, (int)$qx - 4, (int)$qy - 4, (int)$qx + 4, (int)$qy + 4, c('bloom'));
        glow((int)$qx, (int)$qy, 14, 'accent', .35, 8);
    }
    brackets($px, $py, $pw, $ph, 28, c('accent'));
    txt('mono', 12, 60, 596, $host, c('link', .8));
}

for ($y = 0; $y < OH; $y += 3) imageline($im, 0, $y, OW, $y, c('deep', .1));

ob_start();
imagepng($im, null, 6);
$png = (string)ob_get_clean();
if ($m) foreach (glob("$cacheDir/" . $m['id'] . '-*.png') ?: [] as $old) @unlink($old);
@file_put_contents($cache, $png, LOCK_EX);
header('Content-Length: ' . strlen($png));
echo $png;
