import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LOBBY_LAYOUT } from '../rooms/lobby/layout.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const overlaps = (a, b) =>
  a.minX < b.maxX && a.maxX > b.minX &&
  a.minZ < b.maxZ && a.maxZ > b.minZ;

test('the hotel lobby is the standalone starting room and uses Metaroom stairs', async () => {
  const [main, lobbyPlugin, lobby] = await Promise.all([
    read('../src/main.js'),
    read('../plugins/nighthotel-lobby/index.js'),
    read('../rooms/lobby/index.js')
  ]);
  assert.match(main, /import stairs from 'metaroom\/plugins\/stairs'/);
  assert.ok(main.indexOf('host.use(stairs())') < main.indexOf('host.use(nightHotelLobby())'));
  assert.match(main, /nightHotelLobby\(\)/);
  assert.match(main, /roomGroup,/);
  assert.doesNotMatch(main, /roomGroup:\s*hub/);
  assert.match(lobbyPlugin, /requires: \['stairs'\]/);
  assert.match(lobbyPlugin, /context\.plugin\('stairs'\)/);
  assert.match(lobby, /stairsApi\.addStairs\(group/);
  assert.doesNotMatch(lobby, /stairsApi\.create\(/);
  assert.doesNotMatch(main, /plugins\/stairs\/index\.js/);
});

test('Which Shoji enters and returns through the lobby, not the Sample garden', async () => {
  const shoji = await read('../plugins/which-shoji/index.js');
  assert.doesNotMatch(shoji, /rooms\/garden/);
  assert.match(shoji, /rooms: \['room', SHOJI_ROOM\]/);
  assert.match(shoji, /rooms: \[SHOJI_ROOM, 'room'\]/);
  assert.match(shoji, /portal\.setRoom\('room'\)/);
  assert.doesNotMatch(shoji, /portal\.setRoom\('garden'\)/);
});

test('lobby keeps the hotel reception, chandelier and real Shoji entrance', async () => {
  const lobby = await read('../rooms/lobby/index.js');
  assert.match(lobby, /createHotelChandelier/);
  assert.match(lobby, /createEntrance\(group/);
  assert.match(lobby, /which-shoji-lobby-entrance/);
  assert.match(lobby, /stairsApi\.addStairs\(/);
  assert.match(lobby, /staircase\.landing/);
  assert.match(lobby, /mergeStaticMeshes\(\[staticGroup\]/);
  assert.doesNotMatch(lobby, /stairCount\s*=\s*25/);
});

test('the named guest routes do not pass through lobby furniture', () => {
  for (const path of LOBBY_LAYOUT.clearPaths) {
    for (const item of LOBBY_LAYOUT.furniture) {
      assert.equal(overlaps(path, item), false, path.id + ' blocked by ' + item.id);
    }
  }
});

test('the flight remains open above and its top landing joins the east gallery', () => {
  const stair = LOBBY_LAYOUT.staircase;
  const run = stair.expectedSteps * stair.tread;
  const flight = {
    minX: stair.position[0] - stair.width / 2,
    maxX: stair.position[0] + stair.width / 2,
    minZ: stair.position[2],
    maxZ: stair.position[2] + run
  };
  for (const floor of LOBBY_LAYOUT.upperFloors.filter(area => area.id !== 'stair-landing')) {
    assert.equal(overlaps(flight, floor), false, 'stairs must not pass below ' + floor.id);
  }
  const landing = LOBBY_LAYOUT.upperFloors.find(area => area.id === 'stair-landing');
  const east = LOBBY_LAYOUT.upperFloors.find(area => area.id === 'east-gallery');
  assert.ok(overlaps(landing, east), 'the upper landing must physically join the east gallery');
  assert.ok(stair.height / stair.expectedSteps <= 0.12,
    'each step must remain within the movement step height');
  assert.ok(Math.abs(flight.maxZ - landing.minZ) < 1e-9,
    'the final riser must meet the landing without a gap');
});
