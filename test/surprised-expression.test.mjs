import test from 'node:test';
import assert from 'node:assert/strict';
import { surpriseMode, surpriseWeights } from '../src/plugins/surprised/face.js';
import surprised from '../src/plugins/surprised/index.js';
import { createPluginHost, menuItems } from 'metaroom';
import { registerPlayerMenu } from 'metaroom/player/player-menu.js';
import {
  collectExpressions,
  CUSTOM_EXPRESSION,
  getActiveExpression,
  getLocalExpressionInput,
  setCustomExpression
} from '@metaroom/avatar/avatar-expression-state.js';

const translate = (key) => ({
  'nighthotel.expression.surprised': '驚き',
  'nighthotel.expression.surprisedUnavailable': '驚き（このアバターでは非対応）'
}[key] ?? key.split('.').at(-1));

const knownParts = new Set([
  'a', 'i', 'u', 'e', 'o', 'blink', 'blink_l', 'blink_r',
  'joy', 'angry', 'sorrow', 'fun',
  'eyeSmile', 'eyeAngry', 'eyeJito', 'eyeWide',
  'browUp', 'browDown', 'browSad', 'browAngry',
  'mouthSmile', 'mouthGrin', 'mouthFrown', 'mouthTriangle',
  'cheekPuff', 'blush', 'pale', 'sweat'
]);

function createExpressionMenu(expressionNames) {
  collectExpressions({}, {
    expressionManager: {
      getExpression: (name) => expressionNames.has(name) ? {} : null
    }
  });
  setCustomExpression({});

  const host = createPluginHost({
    t: translate,
    input: { controls: { run() {} } }
  });
  const player = { controller: { eyes: { time: 0 } } };
  host.use(surprised({ player }));
  const disposePlayerMenu = registerPlayerMenu({
    host,
    t: translate,
    avatar: {
      heightScale: 1,
      baseHeight: 1.56,
      defaultIds: [],
      defaultName: (id) => id,
      choice: 'legacy',
      availableParts: () => [],
      setHeightScale() {},
      reset() {},
      pickFiles() {},
      togglePart() {}
    },
    movement: { SPEED_LEVELS: [], state: { speedLevel: 0 }, setSpeedLevel() {} },
    view: { state: { mode: 'third' }, setMode() {} },
    photo: { toggle() {} },
    facePreview: { state: { enabled: false }, toggle() {} },
    emote: { id: null },
    emotes: () => null,
    playEmote() {},
    armControl: null,
    sitState: { active: false },
    sitting: { standUp() {}, sitOnFloor() {} },
    keyboardLock: { state: { locked: false } },
    toggleFullscreen() {}
  });
  const expressionItem = menuItems(host.menu, 'root').find((item) => item.label === 'expression');
  return {
    host,
    disposePlayerMenu,
    expressionItem
  };
}

function resetExpressionState() {
  collectExpressions(null, null);
  setCustomExpression({});
}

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

test('pixel・voxel相当のVRM表情を読み込み、実際のCore表情メニューに驚きを出す', () => {
  const menu = createExpressionMenu(knownParts);
  try {
    assert.ok(menu.expressionItem);
    assert.equal(menu.expressionItem.visible(), true);
    const item = menu.expressionItem.children().find((candidate) => candidate.label === '驚き');
    assert.ok(item, 'Coreの表情メニュー内に驚きが登録される');
    assert.equal(item.disabled, false);
    item.run();
    assert.equal(getActiveExpression(), CUSTOM_EXPRESSION);
    assert.deepEqual(getLocalExpressionInput().face, {
      eyeWide: 1,
      browUp: 1,
      mouthTriangle: 0.82
    });
    item.run();
    assert.equal(getActiveExpression(), null);
  } finally {
    menu.disposePlayerMenu();
    menu.host.dispose();
    resetExpressionState();
  }
});

test('表情モーフがないアバターでも項目を隠さず非対応と表示する', () => {
  const menu = createExpressionMenu(new Set());
  try {
    assert.ok(menu.expressionItem);
    assert.equal(menu.expressionItem.visible(), true);
    const item = menu.expressionItem.children().find((candidate) =>
      candidate.label === '驚き（このアバターでは非対応）'
    );
    assert.ok(item);
    assert.equal(item.disabled, true);
  } finally {
    menu.disposePlayerMenu();
    menu.host.dispose();
    resetExpressionState();
  }
});

test('ネイティブ驚き表情はCore標準項目を使い、重複項目を作らない', () => {
  const menu = createExpressionMenu(new Set([...knownParts, 'surprised']));
  try {
    const children = menu.expressionItem.children();
    const items = children.filter((candidate) => candidate.id === 'surprised');
    assert.equal(items.length, 1);
    items[0].run();
    assert.equal(getActiveExpression(), 'surprised');
  } finally {
    menu.disposePlayerMenu();
    menu.host.dispose();
    resetExpressionState();
  }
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
