# Night Hotel グランドロビー

Night Hotel の玄関は、Metaroom Sample に既にあるロビー実装をベースにしています。独自の巨大アトリウムは使用しません。

## 空間

- Metaroom Sample と同じ 12m × 12m、天井高 5.6m
- 木目の床・腰板、赤い絨毯、漆喰、真鍮の装飾
- 既存のシャンデリア、受付カウンター、椅子、ソファ、読書スペース
- 2階メザニン、読書席、公式 stairs プラグインの階段
- 南側の Night Hotel 入口と、西側の Which Shoji 入口

## 実装

- ロビー本体・家具・テクスチャ・階段の構成は Metaroom Sample の `sample/rooms/lobby` を移植
- Sample フォルダーへの実行時依存はありません。このリポジトリ内にコピーして管理します
- 座席は Metaroom の `seat` レジストリへ登録
- 受付ベルは `interactable` レジストリへ登録
- 階段の形状は Metaroom 公式 stairs モジュールの `createStairs`、歩行アニメーションは stairs プラグインを使用
- Which Shoji の扉は既存の共通建具を再利用
