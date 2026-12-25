import test from 'node:test';
import assert from 'node:assert/strict';
import { createPassage } from '../plugins/which-shoji/passage.js';

test('shoji passage keeps idle rendering alive through reach and door-open phases', () => {
  const calls = [];
  const door = {
    handle: {},
    slide(open) { calls.push(['slide', open]); },
    brush() { calls.push(['brush']); }
  };
  let approached = false, allowThrough = false;
  const passage = createPassage({
    walkTo: () => {
      if (!approached) { approached = true; return true; }
      return allowThrough;
    },
    reach: () => calls.push(['reach']),
    sound: () => calls.push(['sound'])
  });
  const leave = passage.leave(() => door, { x: 0, z: 0 }, { x: 0, z: 1 });

  assert.equal(leave(1 / 60), false);
  assert.equal(passage.walking(), true, 'reach phase must continue rendering');
  assert.equal(leave(.3), false);
  assert.ok(calls.some(([name, open]) => name === 'slide' && open === true));
  assert.equal(passage.walking(), true, 'door opening phase must continue rendering');
  assert.equal(leave(1), false);
  assert.ok(calls.some(([name]) => name === 'brush'));
  assert.equal(passage.walking(), true, 'the passage phase must continue rendering');

  allowThrough = true;
  assert.equal(leave(1 / 60), true);
  assert.equal(passage.walking(), false);
});
