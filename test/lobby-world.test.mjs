import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HOTEL_ENTRANCE } from '../rooms/lobby/doorway.js';
import { LOBBY_LAYOUT, isUnderUpperFloor } from '../rooms/lobby/layout.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const overlaps = (a, b) =>
  a.minX < b.maxX && a.maxX > b.minX &&
  a.minZ < b.maxZ && a.maxZ > b.minZ;

test('the lobby remains standalone and uses the official Metaroom stair plugin', async () => {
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

test('the new footprint and entrances agree with the hotel and Shoji plugins', async () => {
  const [main, hotel, shoji] = await Promise.all([
    read('../src/main.js'),
    read('../plugins/night-hotel/index.js'),
    read('../plugins/which-shoji/index.js')
  ]);
  assert.equal(LOBBY_LAYOUT.minX, -12);
  assert.equal(LOBBY_LAYOUT.maxX, 12);
  assert.equal(LOBBY_LAYOUT.minZ, -12);
  assert.equal(LOBBY_LAYOUT.maxZ, 12);
  assert.equal(LOBBY_LAYOUT.ceiling, 8.6);
  assert.equal(LOBBY_LAYOUT.hotelEntry.width, 2.0);
  assert.equal(LOBBY_LAYOUT.hotelEntry.height, 2.65);
  assert.deepEqual(HOTEL_ENTRANCE, {
    x: LOBBY_LAYOUT.hotelEntry.x, z: LOBBY_LAYOUT.hotelEntry.z
  });
  assert.match(main, /spawn:\s*\[0,\s*0,\s*-10\.7\]/);
  assert.match(hotel, /returnPosition\s*=\s*\{\s*x:\s*HOTEL_ENTRANCE\.x,\s*z:\s*HOTEL_ENTRANCE\.z\s*\+\s*1\.2\s*\}/);
  assert.match(shoji, /const LOBBY_DOOR = \{ x: -10\.485, z: 5\.2 \}/);
});

test('Which Shoji still enters and returns through the lobby, not the Sample garden', async () => {
  const shoji = await read('../plugins/which-shoji/index.js');
  assert.doesNotMatch(shoji, /rooms\/garden/);
  assert.match(shoji, /rooms: \['room', SHOJI_ROOM\]/);
  assert.match(shoji, /rooms: \[SHOJI_ROOM, 'room'\]/);
  assert.match(shoji, /portal\.setRoom\('room'\)/);
  assert.doesNotMatch(shoji, /portal\.setRoom\('garden'\)/);
});

test('the rebuilt lobby keeps the real animated Shoji entrance and hotel chandelier', async () => {
  const lobby = await read('../rooms/lobby/index.js');
  const plugin = await read('../plugins/nighthotel-lobby/index.js');
  assert.match(lobby, /createHotelChandelier/);
  assert.match(lobby, /createEntrance\(group/);
  assert.match(lobby, /which-shoji-grand-lobby-entrance/);
  assert.match(lobby, /LOBBY_LAYOUT\.staircases/);
  assert.match(lobby, /stairsApi\.addStairs\(/);
  assert.match(lobby, /freezeStatic\(\[staticGroup\]\)/);
  assert.match(plugin, /bounds:\s*\{/);
  assert.match(plugin, /supports:\s*\(\)\s*=>/);
});

test('the main arrival, Shoji and stair approaches stay clear of furniture', () => {
  for (const path of LOBBY_LAYOUT.clearPaths) {
    for (const item of LOBBY_LAYOUT.furniture) {
      assert.equal(overlaps(path, item), false, path.id + ' blocked by ' + item.id);
    }
  }
});

test('both official stair flights meet their landings without overlapping upper floors', () => {
  assert.equal(LOBBY_LAYOUT.staircases.length, 2);
  for (const stair of LOBBY_LAYOUT.staircases) {
    const run = stair.expectedSteps * stair.tread;
    const flight = {
      minX: stair.position[0] - stair.width / 2,
      maxX: stair.position[0] + stair.width / 2,
      minZ: stair.position[2],
      maxZ: stair.position[2] + run
    };
    const landing = stair.landing;
    const landingFloor = LOBBY_LAYOUT.upperFloors.find(area => area.id === stair.id + '-landing');
    assert.ok(landingFloor);
    assert.equal(landing.minZ, flight.maxZ);
    assert.deepEqual(
      { minX: landing.minX, maxX: landing.maxX, minZ: landing.minZ, maxZ: landing.maxZ },
      { minX: landingFloor.minX, maxX: landingFloor.maxX, minZ: landingFloor.minZ, maxZ: landingFloor.maxZ }
    );
    assert.ok(stair.height / stair.expectedSteps <= 0.12 + 1e-9);
    for (const floor of LOBBY_LAYOUT.upperFloors) {
      assert.equal(overlaps(flight, floor), false,
        stair.id + ' stair flight intersects ' + floor.id);
    }
  }
});

test('the two galleries connect to the rear bridge through their landings', () => {
  const west = LOBBY_LAYOUT.upperFloors.find(area => area.id === 'west-gallery');
  const east = LOBBY_LAYOUT.upperFloors.find(area => area.id === 'east-gallery');
  const rear = LOBBY_LAYOUT.upperFloors.find(area => area.id === 'rear-gallery');
  const westLanding = LOBBY_LAYOUT.upperFloors.find(area => area.id === 'west-landing');
  const eastLanding = LOBBY_LAYOUT.upperFloors.find(area => area.id === 'east-landing');
  assert.equal(west.maxZ, rear.minZ);
  assert.equal(east.maxZ, rear.minZ);
  assert.ok(Math.min(west.maxX, rear.maxX) > Math.max(west.minX, rear.minX));
  assert.ok(Math.min(east.maxX, rear.maxX) > Math.max(east.minX, rear.minX));
  assert.equal(west.maxX, westLanding.minX);
  assert.equal(eastLanding.maxX, east.minX);
  assert.ok(west.minZ < westLanding.maxZ && west.maxZ > westLanding.minZ);
  assert.ok(east.minZ < eastLanding.maxZ && east.maxZ > eastLanding.minZ);
});

test('upper-floor ceiling detection matches the walkable floors', () => {
  for (const area of LOBBY_LAYOUT.upperFloors) {
    const centre = {
      x: (area.minX + area.maxX) / 2,
      z: (area.minZ + area.maxZ) / 2
    };
    assert.equal(isUnderUpperFloor(centre), true, area.id + ' must have an upper floor');
  }
  assert.equal(isUnderUpperFloor({ x: 0, z: 0 }), false);
  assert.equal(isUnderUpperFloor({ x: 0, z: 7.5 }), false);
});

test('all upper floors and room entrances stay inside the room footprint', () => {
  for (const area of LOBBY_LAYOUT.upperFloors) {
    assert.ok(area.minX >= LOBBY_LAYOUT.minX && area.maxX <= LOBBY_LAYOUT.maxX);
    assert.ok(area.minZ >= LOBBY_LAYOUT.minZ && area.maxZ <= LOBBY_LAYOUT.maxZ);
  }
  assert.equal(LOBBY_LAYOUT.hotelEntry.z, LOBBY_LAYOUT.minZ + 0.01);
  assert.ok(LOBBY_LAYOUT.shojiEntry.z > LOBBY_LAYOUT.minZ);
  assert.ok(LOBBY_LAYOUT.shojiEntry.z < LOBBY_LAYOUT.maxZ);
});
