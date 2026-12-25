# Night Hotel

Metaroom をエンジンとして利用する、Night Hotel と Which Shoji の独立プロジェクトです。

## 方針

- Sample の Hotel・Shoji の rooms / plugins / 素材をこのリポジトリへコピーして管理します。
- 実行時・ビルド時に Metaroom の Sample ディレクトリは参照しません。
- Metaroom 本体は配布済みの `metaroom.min.js` / `metaroom.min.css` を読み込みます。
- Metaroom の公開補助モジュールは npm/GitHub パッケージから利用し、Three.js はランタイムの `Metaroom.THREE` に統一します。
- Sample 側の既存実装は移植完了と比較検証が済むまで保持します。

## 開発

```sh
npm install
npm run dev
```

## 検証・ビルド

```sh
npm run lint
npm test
npm run build
```

## GitHub Pages への公開（Actions 不使用）

Pages のデプロイは GitHub Actions に依存させません。ローカルでビルドし、生成物だけを専用の `gh-pages` ブランチへ push します。

初回のみ GitHub リポジトリの **Settings → Pages → Build and deployment → Source** を **Deploy from a branch** にし、Branch を `gh-pages`、Folder を `/ (root)` に設定してください。

以降、リポジトリを clone した作業環境で次を実行します。

```sh
npm install
npm run publish:pages
```

`publish:pages` は `npm run build` を実行し、`dist/` の内容と `.nojekyll` だけを `gh-pages` に反映します。`main` のソースコードは変更しません。公開ブランチは生成物専用として扱い、更新時はそのブランチを生成物で置き換えます。

GitHub Actions の CI はテストとビルド検証専用です。Pages の公開処理は行いません。
