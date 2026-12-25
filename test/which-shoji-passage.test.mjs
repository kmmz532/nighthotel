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
  let allowThrough = false, walks = 0;
  const passage = createPassage({
    walkTo: () => ++walks === 1 || allowThrough,
    reach: () => calls.push(['reach']),
    sound: () => calls.push(['sound'])
  });
  const leave = passage.leave(() => door, { x: 0, z: 0 }, { x: 0, z: 1 });
  assert.equal(leave(1 / 60), false);
  assert.equal(passage.walking(), true, 'reach phase must continue rendering');
  for (let i = 0; i < 60; i++) {
    assert.equal(leave(1 / 60), false);
    assert.equal(passage.walking(), true, 'door opening phase must continue rendering');
  }
  assert.ok(calls.some(([name]) => name === 'slide'), 'door slide should start');
  allowThrough = true;
  let completed = false;
  for (let i = 0; i < 60 && !completed; i++) {
    completed = leave(1 / 60);
    if (!completed) assert.equal(passage.walking(), true, 'opening and passage phases must continue rendering');
  }
  assert.equal(completed, true, 'passage should finish after the door has fully opened');
  assert.equal(passage.walking(), false);
});
