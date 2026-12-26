import test from 'node:test';
import assert from 'node:assert/strict';
import * as coreExpressionState from '@metaroom/avatar/avatar-expression-state.js';

const createSharedApi = () => ({
  adjustableExpressions() { return ['eyeWide', 'browUp', 'mouthTriangle']; },
  availableExpressions() { return [{ id: 'joy', label: '笑顔' }]; },
  CUSTOM_EXPRESSION: 'custom',
  getActiveExpression() { return 'custom'; },
  getCustomExpression() { return { eyeWide: 1 }; },
  setCustomExpression() {},
  setExpression() {}
});

test('Night Hotelの表情APIはScript版Metaroomの共有状態をそのまま参照する', async () => {
  const previous = globalThis.Metaroom;
  const shared = createSharedApi();
  globalThis.Metaroom = { AvatarExpressions: shared };
  try {
    const bridge = await import('../vendor/metaroom/avatar-expression-api.js?test=shared-state');
    for (const name of Object.keys(shared)) {
      assert.strictEqual(bridge[name], shared[name], name + ' は共有APIの関数・定数をそのまま参照する');
    }
    assert.deepEqual(bridge.adjustableExpressions(), ['eyeWide', 'browUp', 'mouthTriangle']);
  } finally {
    if (previous === undefined) delete globalThis.Metaroom;
    else globalThis.Metaroom = previous;
  }
});

test('表情APIブリッジはNight Hotelの全プラグイン向け公開名を持つ', async () => {
  const previous = globalThis.Metaroom;
  const shared = createSharedApi();
  globalThis.Metaroom = { AvatarExpressions: shared };
  try {
    const bridge = await import('../vendor/metaroom/avatar-expression-api.js?test=exports');
    assert.deepEqual(
      Object.keys(bridge).sort(),
      [
        'adjustableExpressions',
        'availableExpressions',
        'CUSTOM_EXPRESSION',
        'getActiveExpression',
        'getCustomExpression',
        'setCustomExpression',
        'setExpression'
      ].sort()
    );
  } finally {
    if (previous === undefined) delete globalThis.Metaroom;
    else globalThis.Metaroom = previous;
  }
});

test('Metaroom Coreが必要とする表情APIは元のAvatarパッケージから完全に取得できる', () => {
  const requiredFunctions = [
    'adjustableExpressions',
    'availableExpressions',
    'collectExpressions',
    'collectMorphTargets',
    'getAutoBlinkEnabled',
    'getActiveExpression',
    'getCustomExpression',
    'getFaceTrackingState',
    'getLocalExpressionBindings',
    'getLocalExpressionInput',
    'isExpressionMorph',
    'limitExpressionWeights',
    'setAutoBlinkEnabled',
    'setCustomExpression',
    'setExpression',
    'setFaceTrackingWeights',
    'toggleAutoBlink'
  ];
  for (const name of requiredFunctions) {
    assert.equal(typeof coreExpressionState[name], 'function', name + ' が元のAvatarモジュールからexportされる');
  }
  assert.ok(Array.isArray(coreExpressionState.EXPRESSION_PARTS));
  assert.equal(coreExpressionState.CUSTOM_EXPRESSION, 'custom');
});
