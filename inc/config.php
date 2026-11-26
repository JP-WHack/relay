<?php
return [
    'timezone'    => 'Asia/Tokyo',

    'site_name'   => 'relay',

    'data_dir'    => __DIR__ . '/../data',

    'max_file'    => 2 * 1024 * 1024 * 1024,

    'max_files'   => 300,

    'max_total'   => 30 * 1024 * 1024 * 1024,

    'expire_days' => [1, 3, 7, 30],
    'default_expire' => 7,

    'chunk_cap'   => 8 * 1024 * 1024,

    'base_url'    => '',

    'fail_limit'  => 8,
    'fail_window' => 900,
];
