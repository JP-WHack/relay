<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php';

set_exception_handler(function (Throwable $e) {
    error_log('[relay] ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine());
    fail('サーバーで問題が起きました。少し待ってからもう一度お試しください。', 500);
});

$a = $_GET['a'] ?? '';
$body = [];
if (str_starts_with((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) {
    $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
}
$in = fn(string $k, $d = null) => $body[$k] ?? $_POST[$k] ?? $d;
$isPost = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';

if (!in_array($a, ['live', 'ping', 'space'], true)) gc();

function need_batch(string $id, $token): array
{
    $m = read_meta($id);
    if (!$m) fail('この共有は見つかりません。期限が切れたか、削除されました。', 404, ['gone' => true]);
    if (!valid_token($token) || !isset($m['batches'][$token]) || $m['batches'][$token]['exp'] < now()) {
        fail('送信の受付時間が切れました。もう一度ファイルを選んでください。', 403);
    }
    return [$m, $m['batches'][$token]];
}

function tmp_paths(string $id, string $fid): array
{
    $d = drop_dir($id) . '/tmp/' . $fid;
    return [$d . '.json', $d . '.part'];
}

function check_password(array $m, string $pw): array
{
    throttle_check();
    $owner = password_verify($pw, $m['owner']);
    if ($owner) return [true, array_column($m['files'], 'id')];
    $hit = [];
    $fids = [];
    foreach ($m['files'] as $f) {
        $hsh = $f['pw'];
        if (!array_key_exists($hsh, $hit)) $hit[$hsh] = password_verify($pw, $hsh);
        if ($hit[$hsh]) $fids[] = $f['id'];
    }
    if (!$owner && !$fids) {
        throttle_fail();
        fail('削除パスワードが違います。アップロードしたときに決めたパスワードを入力してください。', 403);
    }
    return [$owner, $fids];
}

switch ($a) {

case 'space': {
    $cache = data_dir() . '/space.cache.json';
    if (is_file($cache) && filemtime($cache) >= now() - 1) {
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('X-Robots-Tag: noindex, nofollow');
        readfile($cache);
        exit;
    }
    $nodes = [];
    $tot = ['shares' => 0, 'files' => 0, 'img' => 0, 'vid' => 0, 'bytes' => 0, 'pending' => 0, 'viewers' => 0, 'cap' => (int)cfg('max_total')];
    foreach (glob(data_dir() . '/drops/*', GLOB_ONLYDIR) ?: [] as $dir) {
        $id = basename($dir);
        $m = read_meta($id);
        if (!$m) continue;
        $img = 0; $vid = 0; $bytes = 0;
        foreach ($m['files'] as $f) { $f['kind'] === 'video' ? $vid++ : $img++; $bytes += (int)$f['size']; }
        $pend = [];
        foreach (glob("$dir/tmp/*.json") ?: [] as $j) {
            $t = json_decode((string)@file_get_contents($j), true);
            if (!$t) continue;
            $part = substr($j, 0, -5) . '.part';
            clearstatcache(true, $part);
            if (!is_file($part) || filemtime($part) < now() - 300) continue;
            $pend[] = ['p' => round(filesize($part) / max(1, $t['size']), 3), 'k' => $t['kind'], 's' => (int)$t['size']];
        }
        $viewers = 0;
        foreach (glob("$dir/p/*") ?: [] as $pp) if (@filemtime($pp) > now() - 15) $viewers++;
        $nodes[] = [
            'k' => substr(hash_hmac('sha256', $id, secret_key() . '|space'), 0, 12),
            'img' => $img, 'vid' => $vid, 'bytes' => $bytes,
            'pend' => $pend, 'viewers' => $viewers, 'locked' => is_locked($m),
            'age' => now() - (int)$m['created'], 'left' => (int)$m['expires'] - now(),
        ];
        $tot['shares']++; $tot['files'] += $img + $vid; $tot['img'] += $img; $tot['vid'] += $vid;
        $tot['bytes'] += $bytes; $tot['pending'] += count($pend); $tot['viewers'] += $viewers;
    }
    usort($nodes, fn($a, $b) => strcmp($a['k'], $b['k']));
    $out = json_encode(['ok' => true, 'now' => now(), 'tot' => $tot, 'nodes' => $nodes], JSON_UNESCAPED_SLASHES);
    @file_put_contents($cache, $out, LOCK_EX);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex, nofollow');
    echo $out;
    exit;
}

case 'ping': {
    json_out(['ok' => true, 'now' => now(), 'used' => total_usage(), 'cap' => (int)cfg('max_total')]);
}

case 'begin': {
    if (!$isPost) fail('POST で送ってください。', 405);
    $pw = (string)$in('password', '');
    if (mb_strlen($pw) < 4) fail('削除パスワードは4文字以上で決めてください。');
    if (mb_strlen($pw) > 128) fail('削除パスワードは128文字までにしてください。');
    $by = clean_text($in('by'), 24);
    $hash = password_hash($pw, PASSWORD_DEFAULT);
    $token = bin2hex(random_bytes(16));
    $batch = ['hash' => $hash, 'by' => $by, 'exp' => now() + 12 * 3600];
    $id = (string)$in('drop', '');
    $vpw = (string)$in('view_password', '');
    if ($vpw !== '' && mb_strlen($vpw) < 4) fail('閲覧パスワードは4文字以上で決めてください。空欄なら、リンクを知っている人が見られます。');
    if (mb_strlen($vpw) > 128) fail('閲覧パスワードは128文字までにしてください。');

    if (total_usage() > (int)cfg('max_total')) fail('サーバーの空き容量が足りません。古い共有が消えるまでお待ちください。', 507);

    if ($id !== '') {
        $m = read_meta($id);
        if (!$m) fail('この共有は見つかりません。期限が切れたか、削除されました。', 404, ['gone' => true]);
        need_view($m);
        if (empty($m['allow_add'])) fail('この共有には、作った人しか追加できません。', 403);
        update_meta($id, function ($m) use ($token, $batch) {
            if (!$m) return null;
            foreach ($m['batches'] as $k => $b) if ($b['exp'] < now()) unset($m['batches'][$k]);
            $m['batches'][$token] = $batch;
            return $m;
        });
    } else {
        $days = (int)$in('expire', cfg('default_expire'));
        if (!in_array($days, cfg('expire_days'), true)) $days = (int)cfg('default_expire');
        do { $id = rand_id(); } while (is_dir(drop_dir($id)));
        $dir = drop_dir($id);
        foreach (['', '/f', '/t', '/tmp', '/p'] as $s) mkdir($dir . $s, 0775, true);
        update_meta($id, fn() => [
            'id' => $id,
            'title' => clean_text($in('title'), 60),
            'created' => now(),
            'expires' => now() + $days * 86400,
            'owner' => $hash,
            'allow_add' => (bool)$in('allow_add', true),
            'view' => $vpw !== '' ? password_hash($vpw, PASSWORD_DEFAULT) : '',
            'files' => [],
            'batches' => [$token => $batch],
        ]);
        grant_view(read_meta($id));
    }
    json_out(['ok' => true, 'drop' => $id, 'token' => $token, 'url' => drop_url($id), 'chunk' => chunk_size(), 'max_file' => (int)cfg('max_file')]);
}

case 'init': {
    if (!$isPost) fail('POST で送ってください。', 405);
    $id = (string)$in('drop', '');
    [$m, $batch] = need_batch($id, $in('token'));
    $name = clean_text($in('name'), 180) ?: 'file';
    $size = (int)$in('size', 0);
    $kind = kind_from((string)$in('type', ''), $name);
    if (!$kind) fail("「{$name}」は写真か動画ではないため、送れません。");
    if ($size <= 0) fail("「{$name}」は中身が空です。");
    if ($size > (int)cfg('max_file')) fail("「{$name}」は大きすぎます。1ファイル " . fmt_bytes((int)cfg('max_file')) . " までです。");
    $pending = count(glob(drop_dir($id) . '/tmp/*.json') ?: []);
    if (count($m['files']) + $pending >= (int)cfg('max_files')) fail('この共有はいっぱいです。新しく共有を作ってください。');

    $fid = bin2hex(random_bytes(8));
    [$j, $part] = tmp_paths($id, $fid);
    $thumb = false;
    $t = $_FILES['thumb'] ?? null;
    if ($t && ($t['error'] ?? 1) === UPLOAD_ERR_OK && $t['size'] < 2 * 1024 * 1024 && is_uploaded_file($t['tmp_name'])) {
        $info = @getimagesize($t['tmp_name']);
        if ($info && in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            $thumb = move_uploaded_file($t['tmp_name'], drop_dir($id) . '/t/' . $fid);
        }
    }
    touch($part);
    file_put_contents($j, json_encode([
        'id' => $fid, 'name' => $name, 'size' => $size, 'kind' => $kind, 'token' => $in('token'),
        'w' => max(0, (int)$in('w', 0)), 'h' => max(0, (int)$in('h', 0)), 'dur' => max(0, round((float)$in('dur', 0), 1)),
        'by' => $batch['by'], 'thumb' => $thumb, 'at' => now(),
    ], JSON_UNESCAPED_UNICODE));
    json_out(['ok' => true, 'fid' => $fid, 'thumb' => $thumb]);
}

case 'chunk': {
    if (!$isPost) fail('POST で送ってください。', 405);
    $id = (string)$in('drop', '');
    $fid = (string)$in('fid', '');
    need_batch($id, $in('token'));
    if (!valid_fid($fid)) fail('ファイルの番号が正しくありません。');
    [$j, $part] = tmp_paths($id, $fid);
    $meta = is_file($j) ? json_decode((string)file_get_contents($j), true) : null;
    if (!$meta || $meta['token'] !== $in('token')) fail('送信中のファイルが見つかりません。もう一度選んでください。', 404);
    $b = $_FILES['blob'] ?? null;
    if (!$b || ($b['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file($b['tmp_name'])) {
        fail('データが届きませんでした。自動でやり直します。', 400);
    }
    $off = (int)$in('offset', -1);
    $len = (int)$b['size'];
    $fp = fopen($part, 'ab');
    flock($fp, LOCK_EX);
    clearstatcache(true, $part);
    $cur = filesize($part);
    if ($off !== $cur) {
        flock($fp, LOCK_UN); fclose($fp);
        if ($off + $len <= $cur) json_out(['ok' => true, 'received' => $cur]);
        fail('受け取った位置がずれました。続きから送り直します。', 409, ['received' => $cur]);
    }
    if ($cur + $len > $meta['size']) { flock($fp, LOCK_UN); fclose($fp); fail('ファイルの大きさが合いません。', 400); }
    $src = fopen($b['tmp_name'], 'rb');
    stream_copy_to_stream($src, $fp);
    fclose($src);
    fflush($fp);
    clearstatcache(true, $part);
    $cur = filesize($part);
    flock($fp, LOCK_UN); fclose($fp);
    json_out(['ok' => true, 'received' => $cur]);
}

case 'finish': {
    if (!$isPost) fail('POST で送ってください。', 405);
    $id = (string)$in('drop', '');
    $fid = (string)$in('fid', '');
    [, $batch] = need_batch($id, $in('token'));
    if (!valid_fid($fid)) fail('ファイルの番号が正しくありません。');
    [$j, $part] = tmp_paths($id, $fid);
    $meta = is_file($j) ? json_decode((string)file_get_contents($j), true) : null;
    if (!$meta || $meta['token'] !== $in('token')) fail('送信中のファイルが見つかりません。もう一度選んでください。', 404);
    clearstatcache(true, $part);
    $got = filesize($part);
    if ($got !== $meta['size']) fail('まだ全部届いていません。', 409, ['received' => $got]);

    $mime = sniff_mime($part);
    $kind = MEDIA_TYPES[$mime] ?? null;
    if (!$kind) {
        @unlink($part); @unlink($j); @unlink(drop_dir($id) . "/t/$fid");
        fail("「{$meta['name']}」は中身が写真や動画ではなかったため、受け取りませんでした。", 415);
    }
    if ($kind === 'image' && (!$meta['w'] || !$meta['h'])) {
        $info = @getimagesize($part);
        if ($info) { $meta['w'] = $info[0]; $meta['h'] = $info[1]; }
    }
    rename($part, drop_dir($id) . "/f/$fid");
    $file = [
        'id' => $fid, 'name' => $meta['name'], 'size' => $got, 'mime' => $mime, 'kind' => $kind,
        'w' => $meta['w'], 'h' => $meta['h'], 'dur' => $meta['dur'], 'thumb' => $meta['thumb'],
        'by' => $meta['by'], 'at' => now(), 'pw' => $batch['hash'],
    ];
    $ok = update_meta($id, function ($m) use ($file) {
        if (!$m) return null;
        $m['files'][] = $file;
        return $m;
    });
    @unlink($j);
    if (!$ok) fail('この共有は見つかりません。期限が切れたか、削除されました。', 404, ['gone' => true]);
    json_out(['ok' => true, 'file' => public_file($file)]);
}

case 'abort': {
    if (!$isPost) fail('POST で送ってください。', 405);
    $id = (string)$in('drop', '');
    $fid = (string)$in('fid', '');
    if (!valid_id($id) || !valid_fid($fid)) json_out(['ok' => true]);
    [$j, $part] = tmp_paths($id, $fid);
    $meta = is_file($j) ? json_decode((string)file_get_contents($j), true) : null;
    if ($meta && $meta['token'] === $in('token')) { @unlink($j); @unlink($part); @unlink(drop_dir($id) . "/t/$fid"); }
    json_out(['ok' => true]);
}

case 'live': {
    $id = (string)($_GET['d'] ?? '');
    $m = read_meta($id);
    if (!$m) fail('この共有は見つかりません。期限が切れたか、削除されました。', 404, ['gone' => true]);
    need_view($m);
    $dir = drop_dir($id);
    $cid = (string)($_GET['cid'] ?? '');
    if (preg_match('/^[a-f0-9]{16}$/', $cid)) @touch("$dir/p/$cid");
    $viewers = 0;
    foreach (glob("$dir/p/*") ?: [] as $p) {
        $t = @filemtime($p);
        if ($t > now() - 15) $viewers++; elseif ($t < now() - 120) @unlink($p);
    }
    $pending = [];
    foreach (glob("$dir/tmp/*.json") ?: [] as $j) {
        $t = json_decode((string)@file_get_contents($j), true);
        if (!$t) continue;
        $part = substr($j, 0, -5) . '.part';
        clearstatcache(true, $part);
        $rec = is_file($part) ? filesize($part) : 0;
        if ($rec < $t['size'] && is_file($part) && filemtime($part) < now() - 300) continue;
        $pending[] = ['id' => $t['id'], 'name' => $t['name'], 'kind' => $t['kind'], 'size' => $t['size'], 'received' => $rec,
                      'by' => $t['by'], 'thumb' => $t['thumb'], 'w' => $t['w'], 'h' => $t['h'], 'dur' => $t['dur']];
    }
    $out = ['ok' => true, 'ver' => $m['ver'], 'viewers' => max(1, $viewers), 'pending' => $pending, 'now' => now(), 'expires' => $m['expires']];
    if ((int)($_GET['v'] ?? -1) !== (int)$m['ver']) $out['drop'] = public_drop($m);
    json_out($out);
}

case 'unlock': {
    if (!$isPost) fail('POST で送ってください。', 405);
    $m = read_meta((string)$in('drop', ''));
    if (!$m) fail('この共有は見つかりません。期限が切れたか、削除されました。', 404, ['gone' => true]);
    if (!is_locked($m)) json_out(['ok' => true]);
    throttle_check();
    if (!password_verify((string)$in('password', ''), $m['view'])) {
        throttle_fail();
        fail('閲覧パスワードが違います。共有した人に確かめてください。', 403);
    }
    grant_view($m);
    json_out(['ok' => true]);
}

case 'verify': {
    if (!$isPost) fail('POST で送ってください。', 405);
    $m = read_meta((string)$in('drop', ''));
    if (!$m) fail('この共有は見つかりません。期限が切れたか、削除されました。', 404, ['gone' => true]);
    need_view($m);
    [$owner, $fids] = check_password($m, (string)$in('password', ''));
    json_out(['ok' => true, 'owner' => $owner, 'fids' => $fids]);
}

case 'delete': {
    if (!$isPost) fail('POST で送ってください。', 405);
    $id = (string)$in('drop', '');
    $m = read_meta($id);
    if (!$m) fail('この共有は見つかりません。期限が切れたか、削除されました。', 404, ['gone' => true]);
    need_view($m);
    [$owner, $can] = check_password($m, (string)$in('password', ''));
    if ($in('all')) {
        if (!$owner) fail('共有ぜんぶを消せるのは、作った人のパスワードだけです。', 403);
        rrmdir(drop_dir($id));
        json_out(['ok' => true, 'all' => true]);
    }
    $want = array_values(array_filter((array)$in('fids', []), 'valid_fid'));
    $del = array_values(array_intersect($want, $can));
    if (!$del) fail('このパスワードで消せるものが選ばれていません。', 403);
    update_meta($id, function ($m) use ($del, $id) {
        if (!$m) return null;
        $m['files'] = array_values(array_filter($m['files'], fn($f) => !in_array($f['id'], $del, true)));
        return $m;
    });
    foreach ($del as $fid) { @unlink(drop_dir($id) . "/f/$fid"); @unlink(drop_dir($id) . "/t/$fid"); }
    json_out(['ok' => true, 'deleted' => $del]);
}

default:
    fail('不明な操作です。', 404);
}
