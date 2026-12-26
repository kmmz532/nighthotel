// ロビーにある、2つのゲームの入口。
export const HOTEL_ENTRANCE = Object.freeze({ x: 2.9, z: -5.99 });

// Which Shoji の whichShoji({ entrance }) に渡す
const SHOJI_DOOR = { x: -5.985, z: -2.4 };
export const SHOJI_ENTRANCE = Object.freeze({
  room: 'room', object: 'which-shoji-lobby-entrance', door: SHOJI_DOOR,
  outside: { x: -5.15, z: SHOJI_DOOR.z }, outsideDoor: { x: -5.52, z: SHOJI_DOOR.z },
  gate: { x: -5.45, z: SHOJI_DOOR.z }, returnPosition: { x: -4.45, z: SHOJI_DOOR.z }
});
