# Night Hotel

![Night Hotel のロビー](assets/screenshot.svg)

[Metaroom](https://github.com/kmmz532/metaroom) のscript版で動く、Night HotelとWhich Shojiのワールドである。公開先: https://kmmz.jp/nighthotel/

`index.html` をダブルクリックで開くと動作する。サーバーは不要である（Metaroom本体、アバター、音声、画像の取得にインターネット接続が必要）。

## 構成

| 場所 | 内容 |
| --- | --- |
| `index.html` | `metaroom.min.js` と `dist/nighthotel.js` を `<script>` で読み込む |
| `src/main.js` | 入口。部屋とプラグインを組み立てる |
| `src/rooms/grand-lobby/`、`src/plugins/nighthotel-lobby/` | ロビーの形状と仕掛け |
| `extrapack/` | ホテル、旅館、AIの仲間、驚きの表情（サブモジュール） |
| `src/error-log.js` | 起動の失敗を画面に表示する。ほかのスクリプトより先に読み込む |
| `dist/` | `src/` と `extrapack/` をまとめた配信ファイル。`npm run build` が作成する |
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

## Metaroomの版

`index.html` は、[GitHub Release](https://github.com/kmmz532/metaroom/releases)で公開された版を、番号を指定して読み込む（`https://kmmz.jp/metaroom/0.0.5/…`）。Metaroomが更新されても、番号を変更するまで動作は変わらない。更新する手順は次のとおりである。

1. `index.html` の版番号（3か所）を変更する。
2. `package.json` の `metaroom` を、その版のコミットに変更し、`npm install` を実行する。
3. `npm test` と `npm run verify` で確認する。

公開前のMetaroomは、`npm run verify -- --metaroom=../metaroom/dist-bundle` で確認できる。

## Extrapack

ホテル、旅館、AIの仲間、驚きの表情は、公式のPluginGroupである [Metaroom Extrapack](https://github.com/kmmz532/metaroom-extrapack) に含まれ、Gitのサブモジュール `extrapack/` として読み込む。取得には `git clone --recurse-submodules`、取得済みの場合は `git submodule update --init` を使用する。変更は `extrapack/` 内でコミットしてpushした後、このリポジトリで `npm run build` を実行し、`extrapack` の参照先と `dist/` をコミットする。

## 公開

GitHub Pagesが `main` のルートを公開する。`main` へのpushがそのまま公開内容になるため、push前に `npm run verify` を実行する。
