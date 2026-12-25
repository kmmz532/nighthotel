// Shared lobby plan. The same measurements drive geometry, walkable floors and navigation tests.
export const LOBBY_LAYOUT = Object.freeze({
  half: 7.5,
  ceiling: 5.8,
  upperY: 2.92,
  upperBottom: 2.74,
  shojiEntry: Object.freeze({ z: -1.35, width: 3, height: 2.28 }),
  hotelEntry: Object.freeze({ x: 2.9, z: -7.49, width: 3.9, height: 2.8 }),
  staircase: Object.freeze({
    origin: Object.freeze({ x: 5.15, y: 0, z: -5.35 }),
    width: 1.75,
    height: 2.92,
    run: 5.4,
    steps: 25,
    direction: 'z+',
    topLanding: Object.freeze({ width: 2.65, depth: 1.55, thickness: 0.16 })
  }),
  upperFloors: Object.freeze([
    Object.freeze({ id: 'west-gallery', minX: -7.25, maxX: -5.25, minZ: -5.45, maxZ: 5.55 }),
    Object.freeze({ id: 'east-gallery', minX: 6.0, maxX: 7.25, minZ: 1.35, maxZ: 5.55 }),
    Object.freeze({ id: 'rear-gallery', minX: -7.25, maxX: 7.25, minZ: 5.45, maxZ: 7.25 }),
    Object.freeze({ id: 'stair-landing', minX: 3.825, maxX: 6.475, minZ: 0.05, maxZ: 1.60 })
  ]),
  clearPaths: Object.freeze([
    Object.freeze({ id: '中央受付通路', minX: -1.25, maxX: 1.25, minZ: -6.9, maxZ: 4.05 }),
    Object.freeze({ id: 'ホテル入口通路', minX: 1.0, maxX: 4.85, minZ: -7.2, maxZ: -5.55 }),
    Object.freeze({ id: 'Which Shoji入口通路', minX: -6.75, maxX: -4.65, minZ: -2.75, maxZ: 0.1 }),
    Object.freeze({ id: '階段アプローチ', minX: 4.15, maxX: 6.15, minZ: -5.55, maxZ: 0.1 })
  ]),
  furniture: Object.freeze([
    Object.freeze({ id: '左ラウンジチェア', minX: -4.45, maxX: -3.35, minZ: 1.8, maxZ: 2.9 }),
    Object.freeze({ id: '右ラウンジチェア', minX: 3.35, maxX: 4.45, minZ: 1.8, maxZ: 2.9 }),
    Object.freeze({ id: '左サイドテーブル', minX: -3.95, maxX: -3.45, minZ: 0.65, maxZ: 1.15 }),
    Object.freeze({ id: '右サイドテーブル', minX: 3.45, maxX: 3.95, minZ: 0.65, maxZ: 1.15 }),
    Object.freeze({ id: '左植栽', minX: -6.85, maxX: -6.15, minZ: 4.1, maxZ: 4.8 }),
    Object.freeze({ id: '右植栽', minX: 6.05, maxX: 6.75, minZ: 4.1, maxZ: 4.8 })
  ])
});

export function isUnderUpperFloor(position) {
  return LOBBY_LAYOUT.upperFloors.some((area) =>
    position.x >= area.minX && position.x <= area.maxX &&
    position.z >= area.minZ && position.z <= area.maxZ
  );
}
