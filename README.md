# Night Hotel

![Night Hotel のロビー](assets/screenshot.svg)

[Metaroom](https://github.com/kmmz532/metaroom) のscript版で動く、Night HotelとWhich Shojiのワールドである。公開先: https://kmmz.jp/nighthotel/

`index.html` をダブルクリックで開くと動作する。サーバーは不要である（Metaroom本体、アバター、音声、画像の取得にインターネット接続が必要）。

## 構成

| 場所 | 内容 |
| --- | --- |
| `index.html` | `metaroom.min.js` と `dist/nighthotel.js` を `<script>` で読み込む |
| `src/main.js` | 入口。部屋とプラグインを組み立てる |
| `src/rooms/` | 部屋の形状と配置（`grand-lobby`、`night-hotel`、`which-shoji`、共通の `shared`） |
| `src/plugins/` | ゲームの規則、画面、音、AIの仲間 |
| `src/error-log.js` | 起動の失敗を画面に表示する。ほかのスクリプトより先に読み込む |
| `dist/` | `src/` をまとめた配信ファイル。`npm run build` が作成する |
| `docs/issues.md` | 確認済みの課題 |

- `three` と `metaroom/…` は `dist/` に取り込まず、`metaroom.min.js` が持つ実体（`Metaroom.modules`）を参照する。
- 素材は `new URL('./素材', import.meta.url)` で参照する。`index.html` を直接開いた場合は、公開先の素材を使用する。追加した素材は、公開するまで直接開いた画面には表示されない。

## 開発

Node.js 22以降を使用する。

```sh
npm ci
npm run dev      # src/ の変更を dist/ に反映し続ける
npm test
npm run lint
npm run verify   # index.html を直接開き、すべての場所の起動をChromeで確認する
```

`src/` を変更したときは、`npm run build` の結果（`dist/` と `index.html`）も同じコミットに含める。CIが一致を検査する。

## 公開

GitHub Pagesが `main` のルートを公開する。`main` へのpushがそのまま公開内容になるため、push前に `npm run verify` を実行する。
