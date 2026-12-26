import test from 'node:test';
import assert from 'node:assert/strict';
import { ambientLight } from '../src/plugins/night-hotel/api/sound.js';
import { shojiLighting } from '../src/rooms/which-shoji/lighting.js';

test('ordinary hotel rooms receive a modest lighting lift', () => {
  const base = {
    reception: 7.5, ballroom: 7.8, library: 6.0, storage: 5.9,
    bedroom: 6.5, gallery: 6.9, turn: 6.6, maze: 6.3,
    corridor: 7.1, chase: 6.8, finale: 6.8
  };
  for (const [layout, value] of Object.entries(base)) {
    assert.ok(Math.abs(ambientLight(layout, 1) / value - 1.15) < 1e-10, layout);
  }
});

test('shoji ordinary lighting is brighter while horror lighting remains unchanged', () => {
  assert.equal(shojiLighting(null, 1).scale, 1.18);
  assert.equal(shojiLighting(null, 0).scale, 1.18);
  assert.equal(shojiLighting({ isBlackout: room => room === 1 }, 1).scale, 0.08);
  assert.equal(shojiLighting({ isDimmed: room => room === 1 }, 1).scale, 0.28);
  const passing = shojiLighting({ encounter: { room: 1, phase: 'passing' } }, 1);
  assert.equal(passing.scale, 0.07);
});
