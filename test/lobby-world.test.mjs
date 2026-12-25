import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LOBBY_LAYOUT, isUnderUpperFloor } from '../rooms/lobby/layout.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const overlaps = (a, b) =>
  a.minX < b.maxX && a.maxX > b.minX &&
  a.minZ < b.maxZ && a.maxZ > b.minZ;

test('the lobby is standalone and registers the official Metaroom stair plugin', async () => {
  const [main, lobbyPlugin, lobby] = await Promise.all([
    read('../src/main.js'),
    read('../plugins/nighthotel-lobby/index.js'),
    read('../rooms/lobby/index.js')
  ]);
  assert.match(main, /import stairs from 'metaroom\/plugins\/stairs'/);
  assert.ok(main.indexOf('host.use(stairs())') < main.indexOf('host.use(nightHotelLobby())'));
  assert.match(lobbyPlugin, /requires: \['stairs'\]/);
  assert.match(lobbyPlugin, /context\.plugin\('stairs'\)/);
  assert.match(lobby, /stairsApi\.addStairs\(group/);
  assert.doesNotMatch(lobby, /plugins\/stairs\/index\.js/);
  assert.doesNotMatch(lobby, /sample\/rooms\/lobby/);
});

test('Which Shoji still connects to the lobby instead of the Sample garden', async () => {
  const shoji = await read('../plugins/which-shoji/index.js');
  assert.doesNotMatch(shoji, /rooms\/garden/);
  assert.match(shoji, /rooms: \['room', SHOJI_ROOM\]/);
  assert.match(shoji, /rooms: \[SHOJI_ROOM, 'room'\]/);
  assert.match(shoji, /portal\.setRoom\('room'\)/);
  assert.doesNotMatch(shoji, /portal\.setRoom\('garden'\)/);
});

test('the rebuilt lobby keeps the real hotel and Shoji openings', async () => {
  const lobby = await read('../rooms/lobby/index.js');
  const plugin = await read('../plugins/nighthotel-lobby/index.js');
  assert.match(lobby, /createHotelChandelier/);
  assert.match(lobby, /createEntrance\(group/);
  assert.match(lobby, /which-shoji-grand-lobby-entrance/);
  assert.match(lobby, /stairsApi\.addStairs\(/);
  assert.match(lobby, /freezeStatic\(\[staticGroup\]\)/);
  assert.match(plugin, /bounds:\s*\{/);
  assert.match(plugin, /supports:\s*\(\)\s*=>/);
});

test('the guest paths remain clear of ground-floor furniture', () => {
  for (const path of LOBBY_LAYOUT.clearPaths) {
    for (const item of LOBBY_LAYOUT.furniture) {
      assert.equal(overlaps(path, item), false, path.id + ' blocked by ' + item.id);
    }
  }
});

test('the staircase meets the landing and does not pass below an upper floor', () => {
  const stair = LOBBY_LAYOUT.staircase;
  const run = stair.expectedSteps * stair.tread;
  const flight = {
    minX: stair.position[0] - stair.width / 2,
    maxX: stair.position[0] + stair.width / 2,
    minZ: stair.position[2],
    maxZ: stair.position[2] + run
  };
  const landing = LOBBY_LAYOUT.upperFloors.find((area) => area.id === 'stair-landing');
  const eastGallery = LOBBY_LAYOUT.upperFloors.find((area) => area.id === 'east-gallery');
  const rearGallery = LOBBY_LAYOUT.upperFloors.find((area) => area.id === 'rear-gallery');

  assert.ok(Math.abs(stair.height / stair.expectedSteps - 0.12) < 1e-9);
  assert.ok(Math.abs(flight.maxZ - landing.minZ) < 1e-9, 'the last tread meets the landing');
  assert.ok(Math.abs(landing.maxX - eastGallery.minX) < 1e-9, 'the landing meets the east gallery');
  assert.ok(Math.abs(eastGallery.maxZ - rearGallery.minZ) < 1e-9, 'the east gallery meets the rear gallery');
  for (const floor of [eastGallery, rearGallery]) {
    assert.equal(overlaps(flight, floor), false, 'the stair flight must stay in the open atrium');
  }
});

test('upper-floor ceiling detection follows the same walkable floor layout', () => {
  for (const area of LOBBY_LAYOUT.upperFloors) {
    const centre = {
      x: (area.minX + area.maxX) / 2,
      z: (area.minZ + area.maxZ) / 2
    };
    assert.equal(isUnderUpperFloor(centre), true, area.id + ' must have an upper floor');
  }
  assert.equal(isUnderUpperFloor({ x: 0, z: 1 }), false, 'the centre must remain a double-height atrium');
  assert.equal(isUnderUpperFloor({ x: -2.6, z: 7.9 }), false, 'the reception must remain open to the roof');
});

test('all upper floors and openings stay inside the room footprint', () => {
  for (const area of LOBBY_LAYOUT.upperFloors) {
    assert.ok(area.minX >= LOBBY_LAYOUT.minX && area.maxX <= LOBBY_LAYOUT.maxX);
    assert.ok(area.minZ >= LOBBY_LAYOUT.minZ && area.maxZ <= LOBBY_LAYOUT.maxZ);
  }
  assert.equal(LOBBY_LAYOUT.hotelEntry.z, LOBBY_LAYOUT.minZ + 0.01);
  assert.ok(LOBBY_LAYOUT.shojiEntry.z > LOBBY_LAYOUT.minZ);
  assert.ok(LOBBY_LAYOUT.shojiEntry.z < LOBBY_LAYOUT.maxZ);
});
