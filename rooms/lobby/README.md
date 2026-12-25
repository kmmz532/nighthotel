# ホテルロビー

Night Hotel の受付を中心にした、吹き抜けと2階ギャラリーのあるホテルロビーです。Sample の庭園を転用せず、ホテル専用の空間として構成しています。

## 空間と動線

- 約15m × 15m、天井高5.8m
- 正面入口から受付までは、家具のない中央ランナーで直進できる
- 西側の Which Shoji 入口には独立したアプローチを確保
- 東側の階段へ向かう通路を待合家具から分離
- 2階は左右のギャラリーと奥側の回廊。階段の上は吹き抜けにして、途中に上階の床を重ねない
- 階段の最終段は上階の踊り場と接続し、踊り場は東側ギャラリーに重ねて接続する

## Metaroom の階段プラグイン

階段生成は Night Hotel 独自実装ではなく、`metaroom/plugins/stairs` を使用します。Metaroom の移動・姿勢システムに組み込まれた階段歩行にも同じ階段コライダーが使われます。

プラグインの `addStairs(parent, options)` は、階段のメッシュと段ごとのワールド座標ポリゴンをまとめて生成します。`height` から段数を自動算出し、1段の高さを最大12cm以下にします。

```js
const stairs = host.plugins.get('stairs');
const stair = stairs.addStairs(roomGroup, {
  height: 2.92,
  width: 1.75,
  tread: 0.216,
  position: [5.15, 0, -5.35],
  yaw: Math.PI,
  railing: 'both',
  materials: {
    body: walnut,
    tread: walnutLight,
    rail: brass
  }
});

colliders.push(...stair.colliders);
```

`position` は最下段の手前端の中心です。`yaw: 0` ではローカルの -Z 方向へ上り、`yaw: Math.PI` では +Z 方向へ上ります。`railing` は `both`・`left`・`right`・`false` を指定できます。

`planStairs({ height, steps?, tread? })` で段数・踏み面・段高・全長・勾配を事前計算できます。`createStairs(options)` は Three.js グループとコライダーを返し、`addStairs(parent, options)` は親グループへの追加まで行います。

段ごとに `topY` を持つコライダーが移動システムへ渡るため、プレイヤーは段を踏んで上り下りできます。Metaroom 側ではこの勾配を歩行姿勢に反映し、階段の傾斜に応じた足の振り上げ・前傾を行います。Night Hotel 側で独自の移動アニメーションや段差判定を重複実装しません。

## 実装

- `layout.js`：上下階・踊り場・入口・通路・家具の共通寸法
- `index.js`：ロビーの建築・照明・家具とMetaroom階段APIの利用
- `../../plugins/nighthotel-lobby/index.js`：ルーム登録、天井高、床面情報
- `../hotel-chandelier.js`：ホテル共通シャンデリア
- `../which-shoji/entrance.js`：障子の引き戸とのれん

固定建築物のみ静的メッシュ統合し、障子扉と階段は独立して扱います。
