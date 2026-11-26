<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php';

function deny(int $code): never { http_response_code($code); header('Content-Type: text/plain; charset=utf-8'); echo $code === 404 ? 'Not found' : 'Forbidden'; exit; }

$id = (string)($_GET['d'] ?? '');
$fid = (string)($_GET['f'] ?? '');
if (!valid_id($id) || !valid_fid($fid)) deny(404);
$m = read_meta($id);
if (!$m) deny(404);
if (!can_view($m)) deny(403);

$thumb = isset($_GET['t']);
$file = null;
foreach ($m['files'] as $f) if ($f['id'] === $fid) { $file = $f; break; }

if ($thumb) {
    $path = drop_dir($id) . "/t/$fid";
    if (!is_file($path)) deny(404);
    $info = @getimagesize($path);
    $mime = $info['mime'] ?? 'image/jpeg';
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) deny(404);
    $name = 'thumb.jpg';
} else {
    if (!$file) deny(404);
    $path = drop_dir($id) . "/f/$fid";
    if (!is_file($path)) deny(404);
    $mime = isset(MEDIA_TYPES[$file['mime']]) ? $file['mime'] : 'application/octet-stream';
    $name = $file['name'];
}

$size = filesize($path);
$etag = '"' . $fid . ($thumb ? 't' : '') . dechex($size) . '"';
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; sandbox");
header('Cache-Control: private, max-age=86400');
header('ETag: ' . $etag);
header('Accept-Ranges: bytes');
header('Content-Type: ' . $mime);
$ascii = preg_replace('/[^A-Za-z0-9._-]/', '_', $name);
$disp = isset($_GET['dl']) ? 'attachment' : 'inline';
header("Content-Disposition: $disp; filename=\"$ascii\"; filename*=UTF-8''" . rawurlencode($name));

if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }

$start = 0; $end = $size - 1;
if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $r)) {
    if ($r[1] === '' && $r[2] !== '') { $start = max(0, $size - (int)$r[2]); }
    else { $start = (int)$r[1]; if ($r[2] !== '') $end = min((int)$r[2], $size - 1); }
    if ($start > $end || $start >= $size) { http_response_code(416); header("Content-Range: bytes */$size"); exit; }
    http_response_code(206);
    header("Content-Range: bytes $start-$end/$size");
}
$len = $end - $start + 1;
header('Content-Length: ' . $len);
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD') exit;

@set_time_limit(0);
while (ob_get_level()) ob_end_clean();
$fp = fopen($path, 'rb');
fseek($fp, $start);
$left = $len;
while ($left > 0 && !feof($fp) && !connection_aborted()) {
    $buf = fread($fp, (int)min(1024 * 256, $left));
    if ($buf === false) break;
    echo $buf;
    flush();
    $left -= strlen($buf);
}
fclose($fp);
