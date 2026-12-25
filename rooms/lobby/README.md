# ホテルロビー

Night Hotel の受付を中心にした、吹き抜けと2階ギャラリーのあるホテルロビーです。Sample の庭園レイアウトを転用せず、ホテル専用の空間として設計しています。

## 空間と動線

- 約15m × 15m、天井高5.8m
- 正面入口から受付まで、家具を置かない中央ランナーで直進できる
- 西側の Which Shoji 入口には独立したアプローチを確保
- 東側の階段へ向かう通路は待合家具と分離
- 受付前はカウンターの客側だけを広く取り、カウンター裏は通常の通行経路にしない
- 2階は左右のギャラリーと奥側の回廊で構成。階段の上部は吹き抜けとして開け、階段の途中に上階床を重ねない
- 階段上端は専用の踊り場を介して東側ギャラリーにつなぐ

## 階段プラグイン

`plugins/stairs/index.js` は再利用可能な階段生成APIです。`host.use(stairs())` で登録し、`context.plugin('stairs').create(options)` で使います。

```js
const stair = stairsApi.create({
  parent: roomGroup,
  origin: { x: 5.15, y: 0, z: -5.35 },
  width: 1.75,
  height: 2.92,
  run: 5.4,
  steps: 25,
  direction: 'z+',
  treadMaterial: wood,
  riserMaterial: darkWood,
  railMaterial: brass,
  handrails: true,
  topLanding: { width: 2.65, depth: 1.55 }
});

colliders.push(...stair.colliders);
supports.push(...stair.supports);
```

`direction` は `z+`・`z-`・`x+`・`x-` を指定できます。段ごとの `colliders` と `supports` は同じ寸法から生成されるため、見た目と歩行判定がずれません。幅・高さ・奥行き・段数・踊り場・手すりを一度に指定でき、各段の高さは自動計算されます。

段を順番に表示する演出も組み込み済みです。

```js
const stair = stairsApi.create({
  parent: roomGroup,
  width: 1.6,
  height: 2.4,
  run: 4.2,
  steps: 20,
  animateOnCreate: true,
  animation: { duration: 1.6 }
});

// 生成後に演出を再生
stair.animateTo(0, { duration: 0.8 });
stair.animateTo(1, { duration: 1.6 });
```

アニメーション中は表示済みの段だけが支持面・当たり判定に含まれ、プラグインが毎フレーム更新と描画継続を管理します。`dispose()` で階段と更新登録を解放します。

## 実装

- `layout.js`：上階床・踊り場・入口・通路・家具の共通寸法
- `index.js`：ロビーの建築・照明・家具・階段APIの利用
- `../../plugins/stairs/index.js`：階段の形状、支持面、衝突判定、手すり、アニメーション
- `../../plugins/nighthotel-lobby/index.js`：ルーム登録と上階床下の天井高
- `../hotel-chandelier.js`：ホテル共通シャンデリア
- `../which-shoji/entrance.js`：障子の引き戸とのれん

固定建築物だけを静的メッシュ統合し、階段は独立したグループとして残します。これにより階段プラグインの演出を後から有効にできます。
