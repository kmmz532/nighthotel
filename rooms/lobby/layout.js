// Night Hotel lobby floor plan. Geometry, collision and navigation tests share these dimensions.
export const LOBBY_LAYOUT = Object.freeze({
  half: 7.5,
  ceiling: 5.8,
  upperY: 2.92,
  upperBottom: 2.74,
  shojiEntry: Object.freeze({ z: -1.35, width: 3, height: 2.28 }),
  hotelEntry: Object.freeze({ x: 2.9, z: -7.49, width: 3.8, height: 2.8 }),
  stairs: Object.freeze({
    x: 5.25,
    width: 1.5,
    startZ: -5.3,
    count: 25,
    run: 0.22,
    landing: Object.freeze({ minX: 4.5, maxX: 7.42, minZ: 0.04, maxZ: 2.15 })
  }),
  upperFloors: Object.freeze([
    Object.freeze({ minX: -7.42, maxX: -5.15, minZ: -5.45, maxZ: 5.55 }),
    Object.freeze({ minX: 6.05, maxX: 7.42, minZ: -5.45, maxZ: 0.04 }),
    Object.freeze({ minX: 4.5, maxX: 7.42, minZ: 0.04, maxZ: 2.15 }),
    Object.freeze({ minX: 6.05, maxX: 7.42, minZ: 2.15, maxZ: 5.55 }),
    Object.freeze({ minX: -7.42, maxX: 7.42, minZ: 5.55, maxZ: 7.25 })
  ]),
  clearPaths: Object.freeze([
    Object.freeze({ id: '受付への中央通路', minX: -1.2, maxX: 1.2, minZ: -6.9, maxZ: 4.35 }),
    Object.freeze({ id: 'Which Shoji入口への通路', minX: -6.8, maxX: -3.9, minZ: -2.75, maxZ: 0.1 }),
    Object.freeze({ id: 'Night Hotel入口への通路', minX: 1.1, maxX: 4.45, minZ: -7.2, maxZ: -5.7 }),
    Object.freeze({ id: '階段への通路', minX: 4.72, maxX: 5.82, minZ: -5.55, maxZ: 0.1 })
  ]),
  furniture: Object.freeze([
    Object.freeze({ id: '左ラウンジ椅子1', minX: -4.72, maxX: -3.78, minZ: 2.18, maxZ: 3.12 }),
    Object.freeze({ id: '左ラウンジ椅子2', minX: -3.02, maxX: -2.08, minZ: 2.18, maxZ: 3.12 }),
    Object.freeze({ id: '右ラウンジ椅子1', minX: 2.08, maxX: 3.02, minZ: 2.18, maxZ: 3.12 }),
    Object.freeze({ id: '右ラウンジ椅子2', minX: 3.78, maxX: 4.72, minZ: 2.18, maxZ: 3.12 }),
    Object.freeze({ id: '左サイドテーブル', minX: -3.58, maxX: -3.02, minZ: 2.37, maxZ: 2.93 }),
    Object.freeze({ id: '右サイドテーブル', minX: 3.02, maxX: 3.58, minZ: 2.37, maxZ: 2.93 })
  ])
});

export function isUnderUpperFloor(position) {
  return LOBBY_LAYOUT.upperFloors.some((area) =>
    position.x >= area.minX && position.x <= area.maxX &&
    position.z >= area.minZ && position.z <= area.maxZ
  );
}
