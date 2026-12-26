import { MEZZANINE, LANDING, STAIR, LOBBY_FLOOR_Y } from './second-floor.js';

const rect = (id, minX, maxX, minZ, maxZ) =>
  Object.freeze({ id, minX, maxX, minZ, maxZ });

export const GRAND_LOBBY_LAYOUT = Object.freeze({
  minX: -6,
  maxX: 6,
  minZ: -6,
  maxZ: 6,
  ceiling: 5.6,
  upperY: LOBBY_FLOOR_Y,
  upperBottom: LOBBY_FLOOR_Y - 0.18,
  hotelEntry: Object.freeze({ x: 2.9, z: -5.99, width: 1.48, height: 2.42 }),
  reception: Object.freeze({ x: -2.2, z: -2.5, bellX: -1.73, bellZ: -2.52, seatZ: -1.72 }),
  shojiEntry: Object.freeze({ x: -5.985, z: -2.4, width: 3.2, height: 2.62 }),
  // 12 m 空間に合わせた壁際のしつらえ（8 m 時代の座標を残さない）。
  painting: Object.freeze({ x: 0, y: 1.82, z: -5.92, width: 1.98, height: 1.17 }),
  columns: Object.freeze({
    xs: Object.freeze([-3.65, -1.25, 1.25, 3.65]),
    z: 5.85, width: 0.12, depth: 0.18, capitalTopY: 2.41
  }),
  bench: Object.freeze({
    x: -5.48, z: 0.8, seatX: -5.39,
    seatZs: Object.freeze([0.18, 1.36]),
    tableX: -4.35, tableZ: 0.77
  }),
  // 接近方向は席ごとに宣言する。受付席は北側、読書席は南側の通路から入る
  // （向きのまま接近するとカウンター／読書テーブルの中に入ってしまう）。
  seats: Object.freeze([
    { x: -2.2, wz: -1.72, seatY: 0.45, faceYaw: Math.PI, approachYaw: 0 },
    { x: -5.39, wz: 0.18, seatY: 0.625, faceYaw: Math.PI / 2, frontEdgeDistance: 0.41 },
    { x: -5.39, wz: 1.36, seatY: 0.625, faceYaw: Math.PI / 2, frontEdgeDistance: 0.41 },
    { x: -3.38, wz: 3.1, seatY: LOBBY_FLOOR_Y + 0.45, faceYaw: Math.PI / 2, approachYaw: Math.PI },
    { x: -1.82, wz: 3.1, seatY: LOBBY_FLOOR_Y + 0.45, faceYaw: -Math.PI / 2, approachYaw: Math.PI }
  ].map((seat) => Object.freeze(seat))),
  upperFloors: Object.freeze([
    rect('mezzanine', MEZZANINE.minX, MEZZANINE.maxX, MEZZANINE.minZ, MEZZANINE.maxZ),
    rect('landing', LANDING.minX, LANDING.maxX, LANDING.minZ, LANDING.maxZ)
  ]),
  staircase: Object.freeze({
    position: Object.freeze([STAIR.centerX, 0, STAIR.southEdge]),
    yaw: Math.PI,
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
