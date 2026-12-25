import { MEZZANINE, LANDING, STAIR, LOBBY_FLOOR_Y } from './second-floor.js';

const rect = (id, minX, maxX, minZ, maxZ) =>
  Object.freeze({ id, minX, maxX, minZ, maxZ });

export const GRAND_LOBBY_LAYOUT = Object.freeze({
  minX: -4,
  maxX: 4,
  minZ: -4,
  maxZ: 4,
  ceiling: 5.6,
  upperY: LOBBY_FLOOR_Y,
  upperBottom: LOBBY_FLOOR_Y - 0.18,
  hotelEntry: Object.freeze({ x: 2.9, z: -3.99, width: 1.48, height: 2.42 }),
  shojiEntry: Object.freeze({ x: -3.985, z: -2.4, width: 3.2, height: 2.72 }),
  upperFloors: Object.freeze([
    rect('mezzanine', MEZZANINE.minX, MEZZANINE.maxX, MEZZANINE.minZ, MEZZANINE.maxZ),
    rect('landing', LANDING.minX, LANDING.maxX, LANDING.minZ, LANDING.maxZ)
  ]),
  staircase: Object.freeze({
    position: Object.freeze([STAIR.centerX, 0, STAIR.southEdge]),
    width: STAIR.width,
    height: LOBBY_FLOOR_Y,
    tread: STAIR.tread,
    steps: STAIR.steps,
    run: STAIR.steps * STAIR.tread
  })
});

export const isUnderGrandMezzanine = (position) =>
  GRAND_LOBBY_LAYOUT.upperFloors.some((area) =>
    position.x >= area.minX && position.x <= area.maxX &&
    position.z >= area.minZ && position.z <= area.maxZ
  );
