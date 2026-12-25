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

// 階段本体のコライダーは stairs プラグイン（createStairs）が返す。ここは床と手すりだけ。
export function secondFloorColliders() {
  const colliders = [];
  for (const [id, f] of [['lobby-mezzanine', MEZZANINE], ['lobby-landing', LANDING]]) {
    colliders.push({ id, ...f, minY: f.topY - 0.18 });
  }
  // 2階の南縁（ロビー側）の手すり（下を通れるよう minY 付き）
  colliders.push({
    id: 'lobby-mezzanine-rail',
    minX: MEZZANINE.minX, maxX: MEZZANINE.maxX,
    minZ: MEZZANINE.minZ - 0.05, maxZ: MEZZANINE.minZ + 0.05,
    minY: LOBBY_FLOOR_Y, topY: LOBBY_FLOOR_Y + 0.95
  });
  return colliders;
}
