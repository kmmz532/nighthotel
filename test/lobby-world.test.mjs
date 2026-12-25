import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LOBBY_LAYOUT } from '../rooms/lobby/layout.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const overlaps = (a, b) =>
  a.minX < b.maxX && a.maxX > b.minX &&
  a.minZ < b.maxZ && a.maxZ > b.minZ;

test('the hotel lobby is the standalone starting room and registers the stair API first', async () => {
  const [main, lobby, stairPlugin] = await Promise.all([
    read('../src/main.js'),
    read('../plugins/nighthotel-lobby/index.js'),
    read('../plugins/stairs/index.js')
  ]);
  assert.match(main, /import stairs from '..\/plugins\/stairs\/index\.js'/);
  assert.ok(main.indexOf('host.use(stairs())') < main.indexOf('host.use(nightHotelLobby())'));
  assert.match(main, /nightHotelLobby\(\)/);
  assert.match(main, /roomGroup,/);
  assert.doesNotMatch(main, /roomGroup:\s*hub/);
  assert.match(lobby, /requires: \['stairs'\]/);
  assert.match(lobby, /context\.plugin\('stairs'\)/);
  assert.match(lobby, /createLobby\(roomGroup, HALF, CEILING, stairs\)/);
  assert.match(stairPlugin, /export function createStaircase/);
  assert.match(stairPlugin, /animateTo/);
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
  assert.match(lobby, /createEntrance\(staticGroup/);
  assert.match(lobby, /which-shoji-lobby-entrance/);
  assert.match(lobby, /stairsApi\.create\(/);
  assert.match(lobby, /topLanding:/);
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
  const flight = {
    minX: LOBBY_LAYOUT.staircase.origin.x - LOBBY_LAYOUT.staircase.width / 2,
    maxX: LOBBY_LAYOUT.staircase.origin.x + LOBBY_LAYOUT.staircase.width / 2,
    minZ: LOBBY_LAYOUT.staircase.origin.z,
    maxZ: LOBBY_LAYOUT.staircase.origin.z + LOBBY_LAYOUT.staircase.run
  };
  for (const floor of LOBBY_LAYOUT.upperFloors.filter(area => area.id !== 'stair-landing')) {
    assert.equal(overlaps(flight, floor), false, 'stairs must not pass below ' + floor.id);
  }
  const landing = LOBBY_LAYOUT.upperFloors.find(area => area.id === 'stair-landing');
  const east = LOBBY_LAYOUT.upperFloors.find(area => area.id === 'east-gallery');
  assert.ok(overlaps(landing, east), 'the upper landing must physically join the east gallery');
  assert.ok(Math.abs(LOBBY_LAYOUT.staircase.height / LOBBY_LAYOUT.staircase.steps - 0.12) < 1e-9,
    'each step must remain within the movement step height');
});
