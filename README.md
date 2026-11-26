<div align="center">

# relay

**セルフホスト型ファイル共有サーバー — リンク一つで、まとめて渡す**

![PHP](https://img.shields.io/badge/PHP-8.0+-777BB4?style=for-the-badge&logo=php&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Storage](https://img.shields.io/badge/Storage-File_based-2D3748?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-3DA639?style=for-the-badge)

</div>

---

## 📖 概要

relay は、レンタルサーバーや VPS に置くだけで動く、軽量なファイル共有アプリケーションです。ファイルをアップロードすると固有の共有リンクが発行され、受け取る相手はそのリンクから一括ダウンロードできます。データベースは不要で、保存はすべてファイルシステム上で完結します。

---

## ✨ 主な機能

* **まとめて共有** — 複数ファイルを 1 つの共有スペースにまとめ、短いリンクで配布
* **分割アップロード** — 大きなファイルをチャンク分割して安定的に転送（既定で 1 ファイル最大 2GB）
* **有効期限** — 1 / 3 / 7 / 30 日から選択し、期限切れは自動で削除
* **ZIP 一括ダウンロード** — 共有内のファイルをまとめてダウンロード
* **閲覧パスワード** — HMAC 署名と Cookie による閲覧ロック
* **削除パスワード** — 総当たり対策付きの削除保護
* **OG 画像の自動生成** — 共有リンクの SNS プレビュー
* **テーマ対応** — CSS トークン設計による配色の切り替え

---

## 🛠️ 技術仕様

| 項目 | 詳細 |
|------|------|
| 言語 | PHP 8.0 以上 |
| フロントエンド | Vanilla JavaScript / CSS カスタムプロパティ |
| データ保存 | ファイルベース（データベース不要） |
| 署名 | HMAC-SHA256 |
| 既定の上限 | 1 ファイル 2GB / 1 共有 300 ファイル / 全体 30GB |
| 依存ライブラリ | なし |

---

## 📋 必要環境

* PHP 8.0 以上
* Apache（`.htaccess` 対応）または同等の Web サーバー
* `data/` ディレクトリへの書き込み権限

---

## 🚀 セットアップ

1. リポジトリを公開ディレクトリに配置:

```bash
git clone https://github.com/JP-WHack/relay.git
```

2. `data/` に書き込み権限を付与:

```bash
chmod -R 755 data
```

3. 必要に応じて `inc/config.php` を編集し、ブラウザでアクセスします。

---

## ⚙️ 設定

主な設定は `inc/config.php` にまとまっています。

| キー | 内容 |
|------|------|
| `site_name` | サイト名（ロゴ表示） |
| `data_dir` | 保存先（Web から直接見えない場所を推奨） |
| `max_file` | 1 ファイルの上限バイト数 |
| `max_files` | 1 共有あたりのファイル数 |
| `max_total` | サーバー全体の使用上限 |
| `expire_days` | 選択できる保存期間（日） |
| `base_url` | 公開 URL（空なら自動判定） |

---

## 📁 ディレクトリ構成

```
relay/
├── index.php          エントリポイント
├── api.php            アップロード・操作 API
├── upload.php         アップロード処理
├── zip.php            ZIP 生成
├── og.php             OG 画像生成
├── inc/               設定・共通関数・レイアウト
├── views/             各画面テンプレート
├── assets/            CSS / JS / フォント
└── data/              保存領域（.gitignore 対象）
```

---

## 🔒 セキュリティ

* 保存先 `data/` は Web から直接参照できない場所への配置を推奨します
* 署名用の `data/secret.key` は初回に自動生成され、公開対象外です
* 閲覧ロック・削除パスワードには総当たり対策が入っています

---

## 📄 ライセンス

MIT License

---

<div align="center">
  <sub><i>リンク一つで、まとめて渡す。</i></sub><br>
  <sub>© 2026 <a href="https://github.com/JP-WHack">JP-WHack</a></sub>
</div>
