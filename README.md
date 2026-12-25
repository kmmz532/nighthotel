# Night Hotel

Metaroom をエンジンとして利用する、Night Hotel と Which Shoji の独立プロジェクトです。

## 方針

- Sample の Hotel・Shoji の rooms / plugins / 素材をこのリポジトリへコピーして管理します。
- 実行時・公開時に Metaroom の Sample ディレクトリは参照しません。
- Metaroom 本体は配布済みの `metaroom.min.js` / `metaroom.min.css` を読み込みます。
- ブラウザー標準の ES Modules と Import Maps を使い、Vite のビルド工程を設けません。
- Three.js は Metaroom ランタイムと同じ実体を利用します。別インスタンスを生成する構成にはしません。
- Sample 側の既存実装は移植完了と比較検証が済むまで保持します。

## 開発

Node.js 22 以降を用意し、依存関係をインストールします。

```sh
npm install
npm test
npm run lint
```

ブラウザーで動作確認する場合は、リポジトリのルートで静的 HTTP サーバーを起動します。

```sh
python -m http.server 8000
```

その後、`http://localhost:8000/` を開きます。HTML を直接 `file://` で開く方法は ES Modules の制約により使用できません。

## GitHub Pages への公開（Actions 不使用）

Pages のデプロイは GitHub Actions に依存させません。ビルドせず、リポジトリのソースを専用の `gh-pages` ブランチへ反映します。

初回のみ GitHub リポジトリの **Settings → Pages → Build and deployment → Source** を **Deploy from a branch** にし、Branch を `gh-pages`、Folder を `/ (root)` に設定してください。

以降、リポジトリを clone した作業環境で次を実行します。

```sh
npm run publish:pages
```

`publish:pages` は現在のコミットをそのまま `gh-pages` に反映し、`.nojekyll` を追加します。`main` のソースコードは変更しません。公開ブランチは公開用コピーとして扱います。

GitHub Actions の CI は単体テスト・静的解析・必須ファイルの確認を行い、Pages の公開処理は行いません。
