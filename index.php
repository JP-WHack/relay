<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php';
require __DIR__ . '/inc/layout.php';

gc();
page_headers();

$d = $_GET['d'] ?? null;
if ($d === null || $d === '') {
    require __DIR__ . '/views/space.php';
    exit;
}

$m = is_string($d) ? read_meta($d) : null;
if (!$m) {
    http_response_code(404);
    require __DIR__ . '/views/missing.php';
} elseif (!can_view($m)) {
    http_response_code(401);
    require __DIR__ . '/views/lock.php';
} else {
    require __DIR__ . '/views/room.php';
}
