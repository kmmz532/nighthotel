const rect = (id, minX, maxX, minZ, maxZ) =>
  Object.freeze({ id, minX, maxX, minZ, maxZ });

const HALF = 12;
const UPPER_Y = 4.15;
const STAIR_HEIGHT = UPPER_Y;
const STAIR_TREAD = 0.25;
const STAIR_STEPS = Math.ceil(STAIR_HEIGHT / 0.12);
const STAIR_START_Z = -7.8;
const STAIR_TOP_Z = STAIR_START_Z + STAIR_STEPS * STAIR_TREAD;

const staircase = (id, x) => {
  const width = 3.8;
  const depth = 2.1;
  const minX = x - width / 2;
  const maxX = x + width / 2;
  const minZ = STAIR_TOP_Z;
  const maxZ = minZ + depth;
  return Object.freeze({
    id,
    position: Object.freeze([x, 0, STAIR_START_Z]),
    yaw: Math.PI,
    width: 2.35,
    height: STAIR_HEIGHT,
    tread: STAIR_TREAD,
    expectedSteps: STAIR_STEPS,
    landing: Object.freeze({
      minX, maxX, minZ, maxZ, width, depth,
      centerZ: (minZ + maxZ) / 2
    })
  });
};

const westStair = staircase('west', -8.15);
const eastStair = staircase('east', 8.15);

export const LOBBY_LAYOUT = Object.freeze({
  minX: -HALF,
  maxX: HALF,
  minZ: -HALF,
  maxZ: HALF,
  ceiling: 8.6,
  upperY: UPPER_Y,
  upperBottom: UPPER_Y - 0.20,
  hotelEntry: Object.freeze({ x: 0, z: -11.99, width: 2.0, height: 2.65 }),
  shojiEntry: Object.freeze({ z: 5.2, width: 3.2, height: 3.15 }),
  staircases: Object.freeze([westStair, eastStair]),
  upperFloors: Object.freeze([
    rect('west-gallery', -11.78, -10.05, -10.3, 9.5),
    rect('west-landing', westStair.landing.minX, westStair.landing.maxX,
      westStair.landing.minZ, westStair.landing.maxZ),
    rect('east-gallery', 10.05, 11.78, -10.3, 9.5),
    rect('east-landing', eastStair.landing.minX, eastStair.landing.maxX,
      eastStair.landing.minZ, eastStair.landing.maxZ),
    rect('rear-gallery', -11.78, 11.78, 9.5, 11.78)
  ]),
  clearPaths: Object.freeze([
    rect('正面玄関から受付への中央大通路', -2.8, 2.8, -11.5, 8.35),
    rect('Which Shoji入口への西側通路', -11.55, -6.35, 4.2, 6.2),
    rect('西側階段のアプローチ', -9.6, -6.7, -11.55, -7.78),
    rect('東側階段のアプローチ', 6.7, 9.6, -11.55, -7.78),
    rect('受付前の立ち位置', -3.5, 3.5, 7.0, 8.55)
  ]),
  furniture: Object.freeze([
    rect('西手前ラウンジソファ', -6.15, -4.65, -6.2, -3.2),
    rect('東手前ラウンジソファ', 4.65, 6.15, -6.2, -3.2),
    rect('西奥ラウンジソファ', -6.15, -4.65, 0.2, 3.2),
    rect('東奥ラウンジソファ', 4.65, 6.15, 0.2, 3.2),
    rect('西手前サイドテーブル', -4.55, -3.65, -5.25, -4.35),
    rect('東手前サイドテーブル', 3.65, 4.55, -5.25, -4.35),
    rect('西奥サイドテーブル', -4.55, -3.65, 1.45, 2.35),
    rect('東奥サイドテーブル', 3.65, 4.55, 1.45, 2.35),
    rect('西玄関脇の植栽', -11.25, -10.05, -10.85, -9.55),
    rect('東玄関脇の植栽', 10.05, 11.25, -10.85, -9.55),
    rect('西奥の植栽', -11.25, -10.05, 9.05, 10.25),
    rect('東奥の植栽', 10.05, 11.25, 9.05, 10.25)
  ])
});

export function isUnderUpperFloor(position) {
  return LOBBY_LAYOUT.upperFloors.some((area) =>
    position.x >= area.minX && position.x <= area.maxX &&
    position.z >= area.minZ && position.z <= area.maxZ
  );
}
