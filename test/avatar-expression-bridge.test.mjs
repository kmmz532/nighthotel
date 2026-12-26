import test from 'node:test';
import assert from 'node:assert/strict';

test('外部ES Moduleの表情APIはScript版Metaroomと同じ共有状態を使う', async () => {
  const previous = globalThis.Metaroom;
  const shared = {
    adjustableExpressions() { return ['eyeWide', 'browUp', 'mouthTriangle']; },
    availableExpressions() { return [{ id: 'joy', label: '笑顔' }]; },
    CUSTOM_EXPRESSION: 'custom',
    getActiveExpression() { return 'custom'; },
    getCustomExpression() { return { eyeWide: 1 }; },
    setCustomExpression() {},
    setExpression() {}
  };
  globalThis.Metaroom = { AvatarExpressions: shared };
  try {
    const bridge = await import('../vendor/metaroom/avatar-expression-state.js?test=shared-state');
    for (const name of Object.keys(shared)) {
      assert.strictEqual(bridge[name], shared[name], name + ' はScript版Coreの関数・定数をそのまま参照する');
    }
    assert.deepEqual(bridge.adjustableExpressions(), ['eyeWide', 'browUp', 'mouthTriangle']);
  } finally {
    if (previous === undefined) delete globalThis.Metaroom;
    else globalThis.Metaroom = previous;
  }
});

test('表情ブリッジは衣装・表情プラグインが使う追加APIを公開する', async () => {
  const previous = globalThis.Metaroom;
  globalThis.Metaroom = {
    AvatarExpressions: {
      adjustableExpressions() { return []; },
      availableExpressions() { return []; },
      CUSTOM_EXPRESSION: 'custom',
      getActiveExpression() { return null; },
      getCustomExpression() { return {}; },
      setCustomExpression() {},
      setExpression() {}
    }
  };
  try {
    const bridge = await import('../vendor/metaroom/avatar-expression-state.js?test=exports');
    assert.ok(bridge.EXPRESSION_PARTS.length > 0);
    for (const name of ['smile', '怒り', 'sad', 'mouthOpen', 'surprised', 'wink', 'blink', 'ジト目']) {
      assert.equal(bridge.isExpressionMorph(name), true, name);
    }
    assert.equal(bridge.isExpressionMorph('hair_swing'), false);
  } finally {
    if (previous === undefined) delete globalThis.Metaroom;
    else globalThis.Metaroom = previous;
  }
});
