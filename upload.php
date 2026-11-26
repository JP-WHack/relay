<?php
declare(strict_types=1);
require __DIR__ . '/inc/lib.php';
require __DIR__ . '/inc/layout.php';

gc();
page_headers();
require __DIR__ . '/views/upload.php';
