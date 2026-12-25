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

ビルド成果物は `dist/` に出力されます。Metaroom の配布 JS / CSS は HTML から読み込みます。
