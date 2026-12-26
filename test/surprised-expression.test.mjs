import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { surpriseMode, surpriseWeights } from '../plugins/surprised/face.js';

test('驚き顔は目を見開き、眉を上げ、口を丸く開く', () => {
  const weights = surpriseWeights(new Set(['eyeWide', 'browUp', 'browSad', 'mouthO', 'mouthFrown']));
  assert.deepEqual(weights, { eyeWide: 1, browUp: 1, mouthO: 0.82 });
  assert.equal('browSad' in weights, false);
  assert.equal('mouthFrown' in weights, false);
});

test('mouthO がないモデルでは mouthOpen を使う', () => {
  assert.deepEqual(surpriseWeights(new Set(['eyeWide', 'mouthOpen'])), {
    eyeWide: 1,
    mouthOpen: 0.78
  });
});

test('標準の驚き Expression を優先し、なければ利用可能な部位で合成する', () => {
  assert.equal(surpriseMode(new Set(['eyeWide', 'mouthO']), true), 'native');
  assert.equal(surpriseMode(new Set(['eyeWide', 'browUp', 'mouthO']), false), 'custom');
  assert.equal(surpriseMode(new Set(['browSad', 'mouthFrown']), false), null);
});

test('驚きはCoreの表情メニュー拡張APIに登録する', async () => {
  const plugin = await readFile(new URL('../plugins/surprised/index.js', import.meta.url), 'utf8');
  assert.ok(plugin.includes("context.hooks.filter('player:expression-items'"));
  assert.ok(plugin.includes("context.menu.add('expression'"));
  assert.ok(plugin.includes("mode() === 'native'"));
  assert.ok(plugin.includes("mode() === 'custom'"));
  assert.ok(plugin.includes("label: context.t('nighthotel.expression.surprised')"));
  assert.ok(plugin.includes('run: toggle'));
  assert.ok(plugin.includes('hold: breath'));
  assert.ok(!plugin.includes("items.filter((item) => item.id !== 'surprised')"));
});
test('驚きの口は自然に動き、低モーションでは振幅を抑える', () => {
  const parts = new Set(['mouthO']);
  const still = surpriseWeights(parts, 0, false).mouthO;
  const breathing = surpriseWeights(parts, 0.35, false).mouthO;
  const reduced = surpriseWeights(parts, 0.35, true).mouthO;
  assert.ok(breathing > still);
  assert.ok(reduced > still);
  assert.ok(reduced < breathing);
});

test('標準のpixel・voxelが持つmouthTriangleを驚きの口に使う', () => {
  const parts = new Set(['eyeWide', 'browUp', 'mouthTriangle', 'mouthFrown']);
  assert.deepEqual(surpriseWeights(parts), {
    eyeWide: 1,
    browUp: 1,
    mouthTriangle: 0.82
  });
  assert.equal(surpriseMode(parts, false), 'custom');
});

test('mouthTriangle も低モーション設定で穏やかに呼吸する', () => {
  const parts = new Set(['mouthTriangle']);
  const still = surpriseWeights(parts, 0, false).mouthTriangle;
  const normal = surpriseWeights(parts, 0.35, false).mouthTriangle;
  const reduced = surpriseWeights(parts, 0.35, true).mouthTriangle;
  assert.ok(normal > still);
  assert.ok(reduced > still);
  assert.ok(reduced < normal);
});
