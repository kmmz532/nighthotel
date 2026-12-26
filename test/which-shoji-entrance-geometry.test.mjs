import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

test('closed shoji entrance backing reaches the floor behind the threshold', async () => {
  const source = await readFile(new URL('../src/rooms/which-shoji/entrance.js', import.meta.url), 'utf8');
  assert.match(source, /box\(root, beyond, 0, 1\.28, \.004, 2\.9, 2\.56, \.008\);/);
  // Center 1.28 minus half-height 1.28 = 0: no exposed strip below the backing.
  assert.equal(1.28 - 2.56 / 2, 0);
});
