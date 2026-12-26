import test from 'node:test';
import assert from 'node:assert/strict';
import { surpriseMode, surpriseWeights } from '../plugins/surprised/face.js';

test('驚き顔は目を見開き、眉を上げ、口を丸く開く', () => {
  const weights = surpriseWeights(new Set(['eyeWide', 'browUp', 'browSad', 'mouthO', 'mouthFrown']));
  assert.deepEqual(weights, { eyeWide: 1, browUp: 1, mouthO: 0.88 });
  assert.equal('browSad' in weights, false);
  assert.equal('mouthFrown' in weights, false);
});

test('mouthO がないモデルでは mouthOpen を使う', () => {
  assert.deepEqual(surpriseWeights(new Set(['eyeWide', 'mouthOpen'])), {
    eyeWide: 1,
    mouthOpen: 0.82
  });
});

test('標準の驚き Expression を優先し、なければ利用可能な部位で合成する', () => {
  assert.equal(surpriseMode(new Set(['eyeWide', 'mouthO']), true), 'native');
  assert.equal(surpriseMode(new Set(['eyeWide', 'browUp', 'mouthO']), false), 'custom');
  assert.equal(surpriseMode(new Set(['browSad', 'mouthFrown']), false), null);
});
