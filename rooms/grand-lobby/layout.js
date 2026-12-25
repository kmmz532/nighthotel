const rect = (id, minX, maxX, minZ, maxZ) =>
  Object.freeze({ id, minX, maxX, minZ, maxZ });

const ROOM = Object.freeze({ minX: -12, maxX: 12, minZ: -12, maxZ: 12 });
const UPPER_Y = 3.6;
const STAIR_HEIGHT = UPPER_Y;
const STAIR_TREAD = 0.25;
const STAIR_STEPS = Math.ceil(STAIR_HEIGHT / 0.12 - 1e-9);
const STAIR_START = Object.freeze([6.35, 0, -8.0]);
const STAIR_RUN = STAIR_STEPS * STAIR_TREAD;
const STAIR_TOP_Z = STAIR_START[2] + STAIR_RUN;

export const GRAND_LOBBY_LAYOUT = Object.freeze({
  ...ROOM,
  ceiling: 8.6,
  upperY: UPPER_Y,
  upperBottom: UPPER_Y - 0.2,
  hotelEntry: Object.freeze({ x: 0, z: -11.99, width: 2.0, height: 2.65 }),
  shojiEntry: Object.freeze({ z: 5.2, width: 3.2, height: 3.15 }),
  staircase: Object.freeze({
    position: STAIR_START,
    yaw: Math.PI,
    width: 2.4,
    height: STAIR_HEIGHT,
    tread: STAIR_TREAD,
    steps: STAIR_STEPS,
    run: STAIR_RUN,
    landing: rect('stair-landing', 4.5, 8.2, STAIR_TOP_Z, 1.8)
  }),
  upperFloors: Object.freeze([
    rect('stair-landing', 4.5, 8.2, STAIR_TOP_Z, 1.8),
    rect('east-mezzanine', 8.2, 11.75, STAIR_TOP_Z, 9.5),
    rect('rear-gallery', -0.8, 11.75, 9.5, 11.75)
  ]),
  clearPaths: Object.freeze([
    rect('main-arrival-axis', -2.8, 2.8, -11.5, 7.8),
    rect('shoji-approach', -11.5, -8.4, 3.4, 7.0),
    rect('stair-approach', 4.95, 7.75, -9.1, -8.0),
    rect('reception-approach', -3.8, 3.8, 7.2, 8.25)
  ]),
  furniture: Object.freeze([
    rect('west-lounge', -7.9, -5.4, -5.4, -2.7),
    rect('west-reading-chair', -5.0, -3.9, -1.8, -0.5),
    rect('east-lounge', 3.5, 5.3, 3.2, 5.8),
    rect('east-side-table', 5.4, 6.1, 4.1, 4.8)
  ])
});

export const isUnderGrandMezzanine = (position) =>
  GRAND_LOBBY_LAYOUT.upperFloors.some((area) =>
    position.x >= area.minX && position.x <= area.maxX &&
    position.z >= area.minZ && position.z <= area.maxZ
  );
