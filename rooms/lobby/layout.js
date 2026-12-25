const rect = (id, minX, maxX, minZ, maxZ) => Object.freeze({ id, minX, maxX, minZ, maxZ });

export const LOBBY_LAYOUT = Object.freeze({
  minX: -9,
  maxX: 9,
  minZ: -7.5,
  maxZ: 10.5,
  ceiling: 6.4,
  upperY: 3.12,
  upperBottom: 2.90,
  shojiEntry: Object.freeze({ z: -1.35, width: 3, height: 2.28 }),
  hotelEntry: Object.freeze({ x: 2.9, z: -7.49, width: 3.9, height: 2.8 }),
  staircase: Object.freeze({
    position: Object.freeze([5.35, 0, -5.88]),
    yaw: Math.PI,
    width: 1.6,
    height: 3.12,
    tread: 0.23,
    expectedSteps: 26,
    landing: Object.freeze({
      minX: 3.55,
      maxX: 7.15,
      minZ: 0.10,
      maxZ: 2.30
    })
  }),
  upperFloors: Object.freeze([
    rect('stair-landing', 3.55, 7.15, 0.10, 2.30),
    rect('east-gallery', 7.15, 8.82, 0.10, 8.65),
    rect('rear-gallery', 4.10, 8.82, 8.65, 10.32)
  ]),
  clearPaths: Object.freeze([
    rect('ホテル入口からの進入路', 1.0, 4.8, -7.30, -4.20),
    rect('中央吹き抜け通路', -1.25, 1.25, -4.8, 6.5),
    rect('受付へのアプローチ', -4.5, -1.25, 5.0, 7.2),
    rect('Which Shoji入口への通路', -8.7, -4.0, -2.8, 0.2),
    rect('階段へのアプローチ', 4.45, 6.25, -6.5, -5.9)
  ]),
  furniture: Object.freeze([
    rect('受付カウンター', -4.9, -0.3, 7.25, 8.55),
    rect('西側ラウンジソファ', -7.35, -6.05, 3.0, 5.3),
    rect('ラウンジテーブル', -5.7, -5.0, 3.75, 4.55),
    rect('西奥の植栽', -8.55, -7.75, 8.6, 9.5)
  ])
});

export function isUnderUpperFloor(position) {
  return LOBBY_LAYOUT.upperFloors.some((area) =>
    position.x >= area.minX && position.x <= area.maxX &&
    position.z >= area.minZ && position.z <= area.maxZ
  );
}
