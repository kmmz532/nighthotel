import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('the hotel lobby is the standalone starting room', async () => {
  const [main, lobby] = await Promise.all([
    read('../src/main.js'),
    read('../plugins/nighthotel-lobby/index.js')
  ]);
  assert.match(main, /nightHotelLobby\(\)/);
  assert.match(main, /roomGroup,/);
  assert.doesNotMatch(main, /roomGroup:\s*hub/);
  assert.match(lobby, /context\.register\('room', 'room'/);
  assert.match(lobby, /createLobby\(roomGroup, HALF, CEILING\)/);
});

test('Which Shoji enters and returns through the lobby, not the Sample garden', async () => {
  const shoji = await read('../plugins/which-shoji/index.js');
  assert.doesNotMatch(shoji, /rooms\/garden/);
  assert.match(shoji, /rooms: \['room', SHOJI_ROOM\]/);
  assert.match(shoji, /rooms: \[SHOJI_ROOM, 'room'\]/);
  assert.match(shoji, /portal\.setRoom\('room'\)/);
  assert.doesNotMatch(shoji, /portal\.setRoom\('garden'\)/);
});

test('the lobby uses the hotel chandelier and the real Shoji sliding entrance', async () => {
  const lobby = await read('../rooms/lobby/index.js');
  assert.match(lobby, /createHotelChandelier/);
  assert.match(lobby, /createEntrance\(group/);
  assert.match(lobby, /which-shoji-lobby-entrance/);
  assert.match(lobby, /SHOJI_ENTRY = \{ z: -1\.35, width: 3/);
});
