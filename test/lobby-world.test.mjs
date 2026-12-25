import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAND_LOBBY_LAYOUT as L, isUnderGrandMezzanine } from '../rooms/grand-lobby/layout.js';
import { HOTEL_ENTRANCE } from '../rooms/grand-lobby/doorway.js';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const overlaps = (a, b) =>
  a.minX < b.maxX && a.maxX > b.minX &&
  a.minZ < b.maxZ && a.maxZ > b.minZ;

test('runtime uses the independent grand lobby and official Metaroom stairs', async () => {
  const [main, hotel, plugin, lobby] = await Promise.all([
    read('../src/main.js'),
    read('../plugins/night-hotel/index.js'),
    read('../plugins/nighthotel-lobby/index.js'),
    read('../rooms/grand-lobby/index.js')
  ]);
  assert.match(main, /rooms\/grand-lobby\/doorway\.js/);
  assert.match(hotel, /rooms\/grand-lobby\/doorway\.js/);
  assert.match(plugin, /rooms\/grand-lobby\/index\.js/);
  assert.match(plugin, /rooms\/grand-lobby\/layout\.js/);
  assert.match(main, /host\.use\(stairs\(\)\)/);
  assert.ok(main.indexOf('host.use(stairs())') < main.indexOf('host.use(nightHotelLobby())'));
  assert.match(lobby, /stairsApi\.addStairs\(root/);
  assert.doesNotMatch(lobby, /rooms\/lobby\//);
  assert.doesNotMatch(plugin, /rooms\/lobby\//);
});

test('the new lobby preserves only the established hotel and Which Shoji connection points', async () => {
  const shoji = await read('../plugins/which-shoji/index.js');
  assert.deepEqual(HOTEL_ENTRANCE, { x: 0, z: -11.99 });
  assert.deepEqual(L.hotelEntry, { x: 0, z: -11.99, width: 2.0, height: 2.65 });
  assert.deepEqual(L.shojiEntry, { z: 5.2, width: 3.2, height: 3.15 });
  assert.match(shoji, /const LOBBY_DOOR = \{ x: -10\.485, z: 5\.2 \}/);
  assert.doesNotMatch(shoji, /rooms\/garden/);
});

test('the new grand lobby has a single broad, climbable stair meeting its landing', () => {
  const stair = L.staircase;
  const flight = {
    minX: stair.position[0] - stair.width / 2,
    maxX: stair.position[0] + stair.width / 2,
    minZ: stair.position[2],
    maxZ: stair.position[2] + stair.run
  };
  const landing = L.upperFloors.find((area) => area.id === 'stair-landing');
  const mezzanine = L.upperFloors.find((area) => area.id === 'east-mezzanine');
  const bridge = L.upperFloors.find((area) => area.id === 'rear-gallery');
  assert.equal(stair.steps, 30);
  assert.ok(stair.height / stair.steps <= 0.12 + 1e-9);
  assert.ok(Math.abs(flight.maxZ - landing.minZ) < 1e-9);
  assert.equal(landing.maxX, mezzanine.minX);
  assert.equal(mezzanine.maxZ, bridge.minZ);
  assert.equal(landing.maxZ > mezzanine.minZ, true);
  assert.equal(overlaps(flight, mezzanine), false);
  assert.equal(overlaps(flight, bridge), false);
});

test('the upper walkable floors are continuous but leave the central atrium open', () => {
  const [landing, east, rear] = L.upperFloors;
  assert.equal(landing.id, 'stair-landing');
  assert.ok(landing.maxZ >= east.minZ && landing.minZ <= east.maxZ);
  assert.equal(landing.maxX, east.minX);
  assert.equal(east.maxZ, rear.minZ);
  assert.ok(Math.min(east.maxX, rear.maxX) > Math.max(east.minX, rear.minX));
  assert.equal(isUnderGrandMezzanine({ x: 0, z: 0 }), false);
  assert.equal(isUnderGrandMezzanine({ x: 0, z: 10.5 }), true);
  assert.equal(isUnderGrandMezzanine({ x: 10, z: 4 }), true);
  assert.equal(isUnderGrandMezzanine({ x: -7, z: 4 }), false);
});

test('arrival and Shoji paths stay clear of the new furniture positions', () => {
  for (const path of L.clearPaths) {
    for (const item of L.furniture) {
      assert.equal(overlaps(path, item), false, path.id + ' blocked by ' + item.id);
    }
  }
});

test('the new room stays inside the original shared world bounds', async () => {
  const plugin = await read('../plugins/nighthotel-lobby/index.js');
  assert.match(plugin, /bounds:\s*\{\s*minX:\s*L\.minX,\s*maxX:\s*L\.maxX,\s*minZ:\s*L\.minZ,\s*maxZ:\s*L\.maxZ/s);
  for (const area of L.upperFloors) {
    assert.ok(area.minX >= L.minX && area.maxX <= L.maxX);
    assert.ok(area.minZ >= L.minZ && area.maxZ <= L.maxZ);
  }
});

test('the replacement contains no dependency on the old lobby module', async () => {
  const [main, hotel, plugin] = await Promise.all([
    read('../src/main.js'),
    read('../plugins/night-hotel/index.js'),
    read('../plugins/nighthotel-lobby/index.js')
  ]);
  for (const source of [main, hotel, plugin]) {
    assert.doesNotMatch(source, /rooms\/lobby\//);
    assert.doesNotMatch(source, /rooms\/lobby'/);
  }
});

test('grand lobby uses the Shoji controller hook and complete official stair rails', async () => {
  const [lobby, shoji] = await Promise.all([
    read('../rooms/grand-lobby/index.js'),
    read('../plugins/which-shoji/index.js')
  ]);
  assert.match(lobby, /entrance\.root\.name = 'which-shoji-lobby-entrance'/);
  assert.match(shoji, /getObjectByName\('which-shoji-lobby-entrance'\)/);
  assert.match(lobby, /railing: 'both'/);
  assert.match(lobby, /const \{ topY, \.\.\.railCollider \} = collider/);
  assert.match(lobby, /return \{ \.\.\.railCollider, height: topY \}/);
  assert.match(lobby, /stairBottomZ - 0\.58/);
  assert.match(lobby, /stairBottomZ - 0\.15/);
  assert.match(lobby, /stairTopZ \+ 0\.15/);
  assert.doesNotMatch(lobby, /const stairAngle/);
  assert.doesNotMatch(lobby, /NIGHT HOTEL/);
  assert.match(lobby, /artTextures\.stone/);
  assert.match(lobby, /artTextures\.carpet/);
  assert.match(lobby, /M\.areaRug\.map = loadTexture\(artTextures\.carpet, 2, 2\)/);
  assert.match(lobby, /const woodTexture = loadTexture\(artTextures\.wood, 1\.5, 1\)/);
  assert.match(lobby, /material\.map = woodTexture/);
  assert.match(lobby, /underMezzanine \? L\.upperBottom - 0\.28 : 3\.62/);
  assert.match(lobby, /panelY = 0\.1 \+ panelHeight \/ 2/);
  assert.match(lobby, /cezanne-apples\.jpg/);
  assert.match(lobby, /vangogh-wheatfield\.jpg/);
  assert.match(lobby, /renoir-peaches\.jpg/);
});

test('lobby interactions and seats use Metaroom registries with matching object names', async () => {
  const [plugin, lobby, shoji] = await Promise.all([
    read('../plugins/nighthotel-lobby/index.js'),
    read('../rooms/grand-lobby/index.js'),
    read('../plugins/which-shoji/index.js')
  ]);
  assert.match(plugin, /context\.register\('seat'/);
  assert.match(plugin, /context\.register\('interactable', 'grand-lobby-reception-bell'/);
  assert.match(plugin, /room: 'room'/);
  assert.doesNotMatch(plugin, /seats:\s*\(\)\s*=>\s*seats/);
  assert.match(lobby, /entrance\.root\.name = 'which-shoji-lobby-entrance'/);
  assert.match(shoji, /getObjectByName\('which-shoji-lobby-entrance'\)/);
  assert.match(lobby, /x: x \+ Math\.cos\(facing\) \* offset/);
  assert.match(lobby, /wz: z - Math\.sin\(facing\) \* offset/);
  assert.match(lobby, /approachDistance: 0\.75/);
  assert.match(lobby, /sideFacing \? 1\.42 : 2\.9/);
  assert.match(lobby, /sideFacing \? 2\.9 : 1\.42/);
  assert.match(lobby, /approachDistance: 0\.72/);
  assert.match(lobby, /blocksInteraction: false/);
  assert.match(lobby, /bell\.userData\.moving = true/);
  assert.match(lobby, /createHotelChandelier/);
  assert.match(lobby, /mountArt\(architecture, 'lamp'/);
  assert.match(lobby, /mountArt\(architecture, 'plant'/);
  assert.match(lobby, /walnutDark: mat/);
  assert.match(lobby, /artTextures\.stone/);
  assert.doesNotMatch(lobby, /NIGHT HOTEL/);
});
