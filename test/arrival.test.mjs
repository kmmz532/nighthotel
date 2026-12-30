import assert from 'node:assert/strict';
import test from 'node:test';
import { readArrival } from '../src/arrival.js';

test('ポータルの行き先から、入るゲームを決め、URLの値を外す', () => {
  const from = 'metaroom-from=https%3A%2F%2Fexample.com%2F';
  assert.deepEqual(readArrival(`https://example.com/w/?debug&metaroom-spawn=hotel&${from}`), { game: 'night-hotel', href: 'https://example.com/w/?debug=' });
  assert.equal(readArrival('https://example.com/?metaroom-spawn=shoji').game, 'which-shoji');
});

test('行き先が分からないときはロビーに着き、値がなければ何もしない', () => {
  assert.equal(readArrival('https://example.com/?metaroom-spawn=toString').game, null);
  assert.equal(readArrival('https://example.com/?debug'), null);
});
