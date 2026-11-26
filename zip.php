<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php';

$id = (string)($_GET['d'] ?? '');
$m = read_meta($id);
if (!$m || !$m['files']) { http_response_code(404); exit('Not found'); }
if (!can_view($m)) { http_response_code(403); exit('Forbidden'); }

$pick = isset($_GET['f']) ? array_filter(explode(',', (string)$_GET['f']), 'valid_fid') : null;
$files = array_values(array_filter($m['files'], fn($f) => $pick === null || in_array($f['id'], $pick, true)));
if (!$files) { http_response_code(404); exit('Not found'); }
$total = array_sum(array_column($files, 'size'));
if ($total > 3.8 * 1024 ** 3) { http_response_code(413); header('Content-Type: text/plain; charset=utf-8'); exit('4GB を超えるため、まとめて保存できません。一つずつ保存してください。'); }

$used = [];
foreach ($files as &$f) {
    $n = str_replace(['/', '\\'], '_', $f['name']);
    $base = pathinfo($n, PATHINFO_FILENAME); $ext = pathinfo($n, PATHINFO_EXTENSION);
    $i = 1;
    while (isset($used[strtolower($n)])) $n = $base . '-' . (++$i) . ($ext !== '' ? ".$ext" : '');
    $used[strtolower($n)] = true;
    $f['zipname'] = $n;
}
unset($f);

$title = $m['title'] !== '' ? $m['title'] : 'relay-' . $id;
$zipName = $title . '.zip';
@set_time_limit(0);
while (ob_get_level()) ob_end_clean();
header('Content-Type: application/zip');
header('X-Content-Type-Options: nosniff');
header("Content-Disposition: attachment; filename=\"relay-$id.zip\"; filename*=UTF-8''" . rawurlencode($zipName));
header('Cache-Control: private, no-store');

$len = 22;
foreach ($files as $f) { $nl = strlen($f['zipname']); $len += 30 + $nl + $f['size'] + 16 + 46 + $nl; }
header('Content-Length: ' . $len);

[$dosTime, $dosDate] = (function () {
    $t = getdate();
    return [($t['hours'] << 11) | ($t['minutes'] << 5) | intdiv($t['seconds'], 2), (($t['year'] - 1980) << 9) | ($t['mon'] << 5) | $t['mday']];
})();

$offset = 0;
$central = '';
foreach ($files as $f) {
    $path = drop_dir($id) . '/f/' . $f['id'];
    if (!is_file($path)) continue;
    $name = $f['zipname'];
    $size = filesize($path);
    $flags = 0x0008 | 0x0800;
    $local = pack('VvvvvvVVVvv', 0x04034b50, 20, $flags, 0, $dosTime, $dosDate, 0, 0, 0, strlen($name), 0) . $name;
    echo $local;
    $ctx = hash_init('crc32b');
    $fp = fopen($path, 'rb');
    while (!feof($fp)) {
        $buf = fread($fp, 1024 * 256);
        if ($buf === false || $buf === '') break;
        hash_update($ctx, $buf);
        echo $buf;
        flush();
        if (connection_aborted()) exit;
    }
    fclose($fp);
    $crc = hexdec(hash_final($ctx));
    echo pack('VVVV', 0x08074b50, $crc, $size, $size);
    $central .= pack('VvvvvvvVVVvvvvvVV', 0x02014b50, 20, 20, $flags, 0, $dosTime, $dosDate, $crc, $size, $size, strlen($name), 0, 0, 0, 0, 0, $offset) . $name;
    $offset += strlen($local) + $size + 16;
}
echo $central;
echo pack('VvvvvVVv', 0x06054b50, 0, 0, count($files), count($files), strlen($central), $offset, 0);
