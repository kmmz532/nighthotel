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

test('the relocated north mezzanine and stair supports fit inside the 12 m lobby', async () => {
  const secondFloorText = await read('../rooms/grand-lobby/second-floor.js');
  assert.equal(L.upperY, 2.8);
  assert.equal(L.staircase.steps, 24);
  assert.equal(L.staircase.position[0], 4.65);
  assert.deepEqual(L.upperFloors.map(({ minX, maxX }) => [minX, maxX]), [[-6, 4.17], [4.17, 5.13]]);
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
