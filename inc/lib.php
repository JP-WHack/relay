<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');

const MEDIA_TYPES = [
    'image/jpeg' => 'image', 'image/png' => 'image', 'image/gif' => 'image', 'image/webp' => 'image',
    'image/heic' => 'image', 'image/heif' => 'image', 'image/avif' => 'image',
    'video/mp4' => 'video', 'video/quicktime' => 'video', 'video/webm' => 'video', 'video/x-m4v' => 'video',
    'video/3gpp' => 'video', 'video/x-matroska' => 'video', 'video/mpeg' => 'video',
];
const MEDIA_EXT = [
    'jpg' => 'image', 'jpeg' => 'image', 'png' => 'image', 'gif' => 'image', 'webp' => 'image', 'heic' => 'image', 'heif' => 'image', 'avif' => 'image',
    'mp4' => 'video', 'mov' => 'video', 'webm' => 'video', 'm4v' => 'video', '3gp' => 'video', 'mkv' => 'video',
];

function cfg(string $k)
{
    static $c = null;
    if ($c === null) $c = require __DIR__ . '/config.php';
    return $c[$k] ?? null;
}

date_default_timezone_set((string)(cfg('timezone') ?: 'Asia/Tokyo'));

function data_dir(): string
{
    $d = rtrim(cfg('data_dir'), '/');
    if (!is_dir($d . '/drops')) {
        @mkdir($d . '/drops', 0775, true);
        @mkdir($d . '/locks', 0775, true);
        @file_put_contents($d . '/.htaccess', "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n");
        @file_put_contents($d . '/index.html', '');
    }
    return $d;
}

function drop_dir(string $id): string { return data_dir() . '/drops/' . $id; }

function secret_key(): string
{
    $p = data_dir() . '/secret.key';
    if (!is_file($p)) {
        $fp = fopen($p, 'x');
        if ($fp) { fwrite($fp, bin2hex(random_bytes(32))); fclose($fp); @chmod($p, 0600); }
    }
    return trim((string)file_get_contents($p));
}

function is_locked(array $m): bool { return !empty($m['view']); }

function view_sig(array $m): string { return hash_hmac('sha256', $m['id'] . '|' . $m['view'], secret_key()); }

function cookie_name(string $id): string { return 'rv_' . $id; }

function can_view(array $m): bool
{
    if (!is_locked($m)) return true;
    $c = $_COOKIE[cookie_name($m['id'])] ?? '';
    return is_string($c) && hash_equals(view_sig($m), $c);
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');
}

function grant_view(array $m): void
{
    if (!is_locked($m)) return;
    $path = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
    setcookie(cookie_name($m['id']), view_sig($m), [
        'expires' => (int)$m['expires'], 'path' => $path, 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Lax',
    ]);
}

function need_view(array $m): void
{
    if (!can_view($m)) fail('この共有には閲覧パスワードがかかっています。', 403, ['locked' => true]);
}
function valid_id($s): bool { return is_string($s) && preg_match('/^[A-Za-z0-9]{10}$/', $s) === 1; }
function valid_fid($s): bool { return is_string($s) && preg_match('/^[a-f0-9]{16}$/', $s) === 1; }
function valid_token($s): bool { return is_string($s) && preg_match('/^[a-f0-9]{32}$/', $s) === 1; }

function rand_id(int $n = 10): string
{
    $a = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $s = '';
    for ($i = 0; $i < $n; $i++) $s .= $a[random_int(0, strlen($a) - 1)];
    return $s;
}

function page_headers(): void
{
    header('Content-Type: text/html; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header('X-Robots-Tag: noindex, nofollow');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
    header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
    header('Cache-Control: no-store');
}

function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

function json_out(array $a, int $code = 200): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex, nofollow');
    echo json_encode($a, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $msg, int $code = 400, array $extra = []): never
{
    json_out(['ok' => false, 'error' => $msg] + $extra, $code);
}

function ini_bytes(string $v): int
{
    $v = trim($v);
    if ($v === '' || $v === '-1') return PHP_INT_MAX;
    $n = (float)$v;
    switch (strtolower(substr($v, -1))) {
        case 'g': $n *= 1024;
        case 'm': $n *= 1024;
        case 'k': $n *= 1024;
    }
    return (int)$n;
}

function chunk_size(): int
{
    $lim = min(ini_bytes((string)ini_get('upload_max_filesize')), ini_bytes((string)ini_get('post_max_size')));
    $c = min((int)cfg('chunk_cap'), $lim - 128 * 1024);
    return max(256 * 1024, $c);
}

function now(): int { return time(); }

function read_meta(string $id): ?array
{
    if (!valid_id($id)) return null;
    $p = drop_dir($id) . '/meta.json';
    if (!is_file($p)) return null;
    $m = json_decode((string)file_get_contents($p), true);
    if (!is_array($m)) return null;
    if (($m['expires'] ?? 0) < now()) { rrmdir(drop_dir($id)); return null; }
    return $m;
}

function update_meta(string $id, callable $fn)
{
    $p = drop_dir($id) . '/meta.json';
    $fp = @fopen($p, 'c+');
    if (!$fp) fail('保存先に書き込めません。管理者に data フォルダの権限を確かめてもらってください。', 500);
    flock($fp, LOCK_EX);
    $raw = stream_get_contents($fp);
    $m = $raw ? json_decode($raw, true) : null;
    $out = $fn(is_array($m) ? $m : null);
    if (is_array($out)) {
        $out['ver'] = ($out['ver'] ?? 0) + 1;
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($out, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        fflush($fp);
    }
    flock($fp, LOCK_UN);
    fclose($fp);
    return $out;
}

function rrmdir(string $d): void
{
    if (!is_dir($d)) return;
    foreach (scandir($d) ?: [] as $f) {
        if ($f === '.' || $f === '..') continue;
        $p = "$d/$f";
        is_dir($p) && !is_link($p) ? rrmdir($p) : @unlink($p);
    }
    @rmdir($d);
}

function gc(bool $force = false): void
{
    if (!$force && random_int(1, 25) !== 1) return;
    $base = data_dir() . '/drops';
    foreach (scandir($base) ?: [] as $id) {
        if (!valid_id($id)) continue;
        $m = read_meta($id);
        if (!$m) {
            if (is_dir("$base/$id") && filemtime("$base/$id") < now() - 3600 && !is_file("$base/$id/meta.json")) rrmdir("$base/$id");
            continue;
        }
        foreach (glob("$base/$id/tmp/*.json") ?: [] as $j) {
            $part = substr($j, 0, -5) . '.part';
            $t = is_file($part) ? filemtime($part) : filemtime($j);
            if ($t < now() - 6 * 3600) {
                $fid = basename($j, '.json');
                @unlink($j); @unlink($part); @unlink("$base/$id/t/$fid");
            }
        }
    }
    foreach (glob(data_dir() . '/locks/*.json') ?: [] as $l) if (filemtime($l) < now() - 86400) @unlink($l);
    foreach (glob(data_dir() . '/og/*.png') ?: [] as $o) {
        $oid = strstr(basename($o), '-', true);
        if ($oid !== 'site' && !is_dir($base . '/' . $oid)) @unlink($o);
    }
}

function client_ip(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'); }

function lock_path(): string { return data_dir() . '/locks/' . hash('sha256', client_ip() . '|relay') . '.json'; }

function throttle_check(): void
{
    $p = lock_path();
    if (!is_file($p)) return;
    $l = json_decode((string)file_get_contents($p), true) ?: [];
    $win = (int)cfg('fail_window');
    $recent = array_filter($l, fn($t) => $t > now() - $win);
    if (count($recent) >= (int)cfg('fail_limit')) {
        $wait = (int)ceil((min($recent) + $win - now()) / 60);
        fail("パスワードの間違いが続いたため、いったん止めています。{$wait}分後にもう一度お試しください。", 429);
    }
}

function throttle_fail(): void
{
    $p = lock_path();
    $l = is_file($p) ? (json_decode((string)file_get_contents($p), true) ?: []) : [];
    $l[] = now();
    $l = array_values(array_filter($l, fn($t) => $t > now() - (int)cfg('fail_window')));
    file_put_contents($p, json_encode($l), LOCK_EX);
}

function base_url(): string
{
    $b = (string)cfg('base_url');
    if ($b !== '') return rtrim($b, '/');
    $https = is_https();
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $host = preg_replace('/[^A-Za-z0-9.\-:\[\]]/', '', $host);
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
    return ($https ? 'https' : 'http') . '://' . $host . $dir;
}

function drop_url(string $id): string { return base_url() . '/?d=' . $id; }

function public_file(array $f): array
{
    return [
        'id' => $f['id'], 'name' => $f['name'], 'size' => $f['size'], 'mime' => $f['mime'], 'kind' => $f['kind'],
        'w' => $f['w'] ?? 0, 'h' => $f['h'] ?? 0, 'dur' => $f['dur'] ?? 0, 'thumb' => !empty($f['thumb']),
        'by' => $f['by'] ?? '', 'at' => $f['at'],
    ];
}

function public_drop(array $m): array
{
    return [
        'id' => $m['id'], 'title' => $m['title'], 'created' => $m['created'], 'expires' => $m['expires'],
        'allow_add' => !empty($m['allow_add']), 'locked' => is_locked($m), 'ver' => $m['ver'] ?? 0, 'now' => now(),
        'files' => array_map('public_file', $m['files'] ?? []),
    ];
}

function total_usage(): int
{
    $sum = 0;
    foreach (glob(data_dir() . '/drops/*/meta.json') ?: [] as $p) {
        $m = json_decode((string)file_get_contents($p), true);
        foreach ($m['files'] ?? [] as $f) $sum += (int)$f['size'];
    }
    return $sum;
}

function clean_text($s, int $max): string
{
    $s = is_string($s) ? $s : '';
    $s = preg_replace('/[\x00-\x1F\x7F]/u', '', $s) ?? '';
    $s = trim($s);
    return mb_substr($s, 0, $max);
}

function fmt_bytes(int $b): string
{
    $u = ['B', 'KB', 'MB', 'GB'];
    $i = 0; $n = (float)$b;
    while ($n >= 1024 && $i < 3) { $n /= 1024; $i++; }
    return ($i ? preg_replace('/\.0$/', '', number_format($n, $n < 10 ? 1 : 0)) : (string)$b) . ' ' . $u[$i];
}

function kind_from(string $mime, string $name): ?string
{
    if (isset(MEDIA_TYPES[$mime])) return MEDIA_TYPES[$mime];
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    return MEDIA_EXT[$ext] ?? null;
}

function sniff_mime(string $path): string
{
    $fi = new finfo(FILEINFO_MIME_TYPE);
    $m = (string)$fi->file($path);
    if ($m === 'application/octet-stream' || $m === 'video/mp4' || $m === '') {
        $head = (string)file_get_contents($path, false, null, 0, 32);
        if (substr($head, 4, 4) === 'ftyp') {
            $brand = substr($head, 8, 4);
            if (in_array($brand, ['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1'], true)) return 'image/heic';
            if ($brand === 'avif') return 'image/avif';
            if ($brand === 'qt  ') return 'video/quicktime';
            if ($m === '') return 'video/mp4';
        }
    }
    return $m;
}
