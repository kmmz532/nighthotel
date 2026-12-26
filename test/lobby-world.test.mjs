import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAND_LOBBY_LAYOUT as L, isUnderGrandMezzanine } from '../rooms/grand-lobby/layout.js';
import { HOTEL_ENTRANCE } from '../rooms/grand-lobby/doorway.js';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Night Hotel keeps the 12 m lobby footprint and registers its own room interactions', async () => {
  const [main, plugin, lobby, shoji] = await Promise.all([
    read('../src/main.js'),
    read('../plugins/nighthotel-lobby/index.js'),
    read('../rooms/grand-lobby/index.js'),
    read('../plugins/which-shoji/index.js')
  ]);
  assert.deepEqual([L.minX, L.maxX, L.minZ, L.maxZ, L.ceiling], [-6, 6, -6, 6, 5.6]);
  assert.deepEqual(HOTEL_ENTRANCE, { x: 2.9, z: -5.99 });
  assert.deepEqual(L.reception, { x: -2.2, z: -2.5, bellX: -1.73, bellZ: -2.52, seatZ: -1.72 });
  assert.match(main, /spawn: \[0, 0, 2\]/);
  assert.match(plugin, /createGrandLobby\(roomGroup\)/);
  assert.match(plugin, /cameraCutaway,/);
  assert.match(plugin, /margin: 2\.5/);
  assert.match(lobby, /cameraCutaways\.push\(\{ object, lower, bounds \}\)/);
  assert.match(lobby, /roof: \{ object: roofRoot, cameraHeight: 2\.7 \}/);
  assert.match(lobby, /createHotelChandelier/);
  assert.match(lobby, /createStairs\(/);
  assert.match(lobby, /freezeStatic\(\[group\]\)/);
  assert.match(lobby, /mergeStaticMeshes\(\[group\]/);
  assert.match(lobby, /createEntrance\(group/);
  assert.match(lobby, /which-shoji-lobby-entrance/);
  assert.match(shoji, /const LOBBY_DOOR = \{ x: -5\.985, z: -2\.4 \}/);
  assert.match(plugin, /context\.register\('seat'/);
  assert.match(plugin, /context\.register\('interactable', 'grand-lobby-reception-bell'/);
});

test('grand lobby furnishings sit against the 12 m walls and every seat approach is clear', async () => {
  const plugin = await read('../plugins/nighthotel-lobby/index.js');
  assert.match(plugin, /approachDistance: seat\.approachDistance \?\? 0\.42/);

  // 接近点（metaroom seatFront と同じ式）が同じ階の家具コライダー内に入らない。
  const groundFurniture = [
    // 受付カウンター
    { minX: L.reception.x - 0.825, maxX: L.reception.x + 0.825, minZ: L.reception.z - 0.39, maxZ: L.reception.z + 0.39 },
    // ベンチ本体
    { minX: L.bench.x - 0.5, maxX: L.bench.x + 0.5, minZ: L.bench.z - 1.325, maxZ: L.bench.z + 1.325 },
    // ローテーブル
    { minX: L.bench.tableX - 0.34, maxX: L.bench.tableX + 0.34, minZ: L.bench.tableZ - 0.34, maxZ: L.bench.tableZ + 0.34 }
  ];
  const upperFurniture = [
    // 読書テーブルと本棚
    { minX: -3.05, maxX: -2.15, minZ: 2.75, maxZ: 3.45 },
    { minX: -3.9, maxX: -1.7, minZ: 3.62, maxZ: 3.95 }
  ];
  assert.equal(L.seats.length, 5);
  for (const seat of L.seats) {
    const yaw = seat.approachYaw ?? seat.faceYaw;
    const distance = seat.approachDistance ?? 0.42;
    const front = { x: seat.x + Math.sin(yaw) * distance, z: seat.wz + Math.cos(yaw) * distance };
    const furniture = seat.seatY > L.upperY ? upperFurniture : groundFurniture;
    for (const rect of furniture) {
      assert.ok(
        front.x < rect.minX || front.x > rect.maxX || front.z < rect.minZ || front.z > rect.maxZ,
        `approach (${front.x}, ${front.z}) must stay outside ${JSON.stringify(rect)}`
      );
    }
    assert.ok(front.x > L.minX && front.x < L.maxX && front.z > L.minZ && front.z < L.maxZ);
  }

  // 絵画は南壁際で、入口の開口と重ならない。
  assert.ok(L.painting.z - 0.035 >= L.minZ && L.painting.z <= L.minZ + 0.1);
  assert.ok(L.painting.x + L.painting.width / 2 < L.hotelEntry.x - L.hotelEntry.width / 2);

  // 柱は北壁際で、本棚・窓と重ならず、柱頭はメザニン梁（底 2.44）の下に収まる。
  assert.ok(L.columns.z + L.columns.depth / 2 <= L.maxZ && L.columns.z >= L.maxZ - 0.2);
  assert.ok(L.columns.capitalTopY < L.upperY - 0.36);
  for (const x of L.columns.xs) {
    const span = [x - L.columns.width / 2, x + L.columns.width / 2];
    for (const windowX of [-2.2, 2.2]) {
      assert.ok(span[1] < windowX - 0.73 || span[0] > windowX + 0.73, `column ${x} must clear the window`);
    }
    assert.ok(L.columns.z - L.columns.depth / 2 > 3.95, 'column must clear the bookshelf');
  }

  // ベンチは西壁際、テーブルは2席の中央。
  assert.ok(L.bench.x - 0.5 >= L.minX && L.bench.x - 0.5 <= L.minX + 0.1);
  assert.equal(L.bench.tableZ, (L.bench.seatZs[0] + L.bench.seatZs[1]) / 2);
  assert.ok(L.bench.tableX - 0.4 > L.bench.x + 0.5, 'low table must clear the bench front');
});

test('the relocated north mezzanine and stair supports fit inside the 12 m lobby', async () => {
  const secondFloorText = await read('../rooms/grand-lobby/second-floor.js');
  assert.equal(L.upperY, 2.8);
  assert.equal(L.staircase.steps, 24);
  assert.equal(L.staircase.position[0], 4.25);
  assert.deepEqual(L.upperFloors.map(({ minX, maxX }) => [minX, maxX]), [[-6, 3.77], [3.77, 4.73]]);
  assert.ok(L.staircase.height / L.staircase.steps <= 0.12);
  for (const area of L.upperFloors) {
    assert.ok(area.minX >= L.minX && area.maxX <= L.maxX);
    assert.ok(area.minZ >= L.minZ && area.maxZ <= L.maxZ);
  }
  assert.match(secondFloorText, /STAIR =/);
  assert.equal(isUnderGrandMezzanine({ x: 0, z: 3 }), true);
  assert.equal(isUnderGrandMezzanine({ x: 0, z: 0 }), false);
  assert.equal(isUnderGrandMezzanine({ x: 3.5, z: 3.5 }), true);
});
