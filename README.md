# Night Hotel

![Night Hotel のロビー](assets/screenshot.svg)

Metaroom をエンジンとして利用する、Night Hotel と Which Shoji の独立プロジェクトです。

## 方針

- Sample の rooms / plugins / 素材は必要なものをこのリポジトリへコピーして管理します。
- 実行時・公開時に Metaroom の Sample ディレクトリは参照しません。
- AIプレイヤー本体もこのリポジトリ内に保持し、Metaroom Sample のAI実装には依存しません。
- Metaroom 本体は配布済みの `metaroom.min.js` / `metaroom.min.css` を読み込みます。
- ブラウザー標準の ES Modules と Import Maps を使い、Vite のビルド工程を設けません。
- Three.js は Metaroom ランタイムと同じ実体を利用します。別インスタンスを生成する構成にはしません。
- Metaroom 本体の Vite 設定には変更を加えません。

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

## GitHub Pages（Actions・ビルド不要）

GitHub リポジトリの **Settings → Pages → Build and deployment** で次のように設定します。

- Source：**Deploy from a branch**
- Branch：**main**
- Folder：**/ (root)**

Night Hotel は `main` のルートにある `index.html` から起動するため、専用の公開ブランチ、ビルド、公開用スクリプトは不要です。以降は `main` への push が公開内容になります。

GitHub Actions の CI は単体テストと静的解析のみを行い、Pages の公開処理は行いません。
