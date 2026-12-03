# relay

> Self-hosted file sharing — many files, one link, no database.

`PHP 8`&nbsp;&nbsp;`No database`&nbsp;&nbsp;`MIT`

───────────────

## Overview

レンタルサーバーや VPS に置くだけで動く、軽量なファイル共有アプリケーション。ファイルをアップロードすると固有の共有リンクが発行され、受け取る相手はそのリンクから一括でダウンロードできる。データベースは不要で、保存はすべてファイルシステム上で完結する。

## Features

- 複数ファイルを 1 つのスペースにまとめ、短いリンクで配布
- チャンク分割アップロード（既定で 1 ファイル最大 2GB）
- 有効期限は 1 / 3 / 7 / 30 日、期限切れは自動削除
- ZIP による一括ダウンロード
- HMAC 署名と Cookie による閲覧ロック
- 総当たり対策付きの削除パスワード
- 共有リンク用 OG 画像の自動生成

## Requirements

- PHP 8.0 以上
- Apache（`.htaccess` 対応）または同等の Web サーバー
- `data/` への書き込み権限

## Setup

```bash
git clone https://github.com/JP-WHack/relay.git
chmod -R 755 relay/data
```

公開ディレクトリに配置し、必要に応じて `inc/config.php` を編集してブラウザで開く。

## Configuration

主な設定は `inc/config.php` にまとまっている。

| キー | 内容 |
|------|------|
| `site_name` | サイト名 |
| `data_dir` | 保存先（Web から直接見えない場所を推奨） |
| `max_file` / `max_files` / `max_total` | 各種上限 |
| `expire_days` | 選択できる保存期間 |
| `base_url` | 公開 URL（空なら自動判定） |

## Security

保存先 `data/` は Web から直接参照できない場所への配置を推奨する。署名用の `data/secret.key` は初回に自動生成され、公開対象には含まれない。

## License

MIT License — 誰でも自由に利用・改変・再配布できる。詳細は [LICENSE](LICENSE) を参照。

───────────────

<sub>MIT License · JP-WHack</sub>
