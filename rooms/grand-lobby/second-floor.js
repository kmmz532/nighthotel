// ロビー2階の寸法。段高は歩いて上れる上限（12cm）以下に収める。
export const LOBBY_FLOOR_Y = 2.8;
export const LOBBY_CEILING = 5.6;
export const STAIR = {
  steps: 24,
  tread: 0.28,
  width: 0.96,
  centerX: 4.25,
  southEdge: -3.36
};
export const stepHeight = LOBBY_FLOOR_Y / STAIR.steps;

export function stairSteps() {
  return Array.from({ length: STAIR.steps }, (_, i) => ({
    index: i,
    topY: (i + 1) * stepHeight,
    centerX: STAIR.centerX,
    centerZ: STAIR.southEdge + STAIR.tread / 2 + i * STAIR.tread,
    width: STAIR.width,
    depth: STAIR.tread
  }));
}

// 2階は入口から見て奥側（北側）へ配置。階段レーン（x >= 3.77）は床を張らず、踊り場で接続する。
export const MEZZANINE = { minX: -6, maxX: 3.77, minZ: 2.4, maxZ: 6, topY: LOBBY_FLOOR_Y };
export const LANDING = { minX: 3.77, maxX: 4.73, minZ: 3.36, maxZ: 4, topY: LOBBY_FLOOR_Y };

// 2階の開いた縁すべての手すり経路（stairs プラグインの createRailing で作る）。
// 点の y は歩行面（2階床）の高さで、上桟中心はそこから 0.95 m。
// 東経路: 階段東側手すりの上端 → 踊り場東縁 → 踊り場北縁 → メザニン東縁 → 北壁。
// 西経路: 西壁 → メザニン南縁 → 階段吹き抜け西縁 → 階段西側手すりの上端。
// 踊り場からメザニンへ入る口は、両経路の端の親柱の間
// （x = MEZZANINE.maxX、z = LANDING.minZ..LANDING.maxZ）だけ開ける。
// 中間の点と階段上端の点には親柱が立ち、勾配手すりと水平手すりをそこで受ける。
export const SECOND_FLOOR_RAIL_PATHS = Object.freeze([
  Object.freeze({
    id: 'grand-lobby-rail-east',
    points: Object.freeze([
      Object.freeze({ x: LANDING.maxX, y: LOBBY_FLOOR_Y, z: LANDING.minZ, post: true }),
      Object.freeze({ x: LANDING.maxX, y: LOBBY_FLOOR_Y, z: LANDING.maxZ }),
      Object.freeze({ x: MEZZANINE.maxX, y: LOBBY_FLOOR_Y, z: LANDING.maxZ }),
      Object.freeze({ x: MEZZANINE.maxX, y: LOBBY_FLOOR_Y, z: MEZZANINE.maxZ, post: false })
    ])
  }),
  Object.freeze({
    id: 'grand-lobby-rail-west',
    points: Object.freeze([
      Object.freeze({ x: MEZZANINE.minX, y: LOBBY_FLOOR_Y, z: MEZZANINE.minZ, post: false }),
      Object.freeze({ x: MEZZANINE.maxX, y: LOBBY_FLOOR_Y, z: MEZZANINE.minZ }),
      Object.freeze({ x: MEZZANINE.maxX, y: LOBBY_FLOOR_Y, z: LANDING.minZ, post: true })
    ])
  })
]);

// 階段本体と手すりのコライダーは stairs プラグインが返す。ここは床だけ。
export function secondFloorColliders() {
  const colliders = [];
  for (const [id, f] of [['lobby-mezzanine', MEZZANINE], ['lobby-landing', LANDING]]) {
    colliders.push({ id, ...f, minY: f.topY - 0.18 });
  }
  return colliders;
}
