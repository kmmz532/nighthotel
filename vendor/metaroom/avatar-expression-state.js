// Route external ESM plugins to the expression state owned by the Script-tag Metaroom bundle.
// Never import @metaroom/avatar/avatar-expression-state.js directly in this app:
// that would instantiate a second, disconnected state module.
const expressions = globalThis.Metaroom?.AvatarExpressions;
if (!expressions) {
  throw new Error(
    'Metaroom.AvatarExpressions がありません。最新の metaroom.min.js を先に読み込んでください。'
  );
}

// Static slider definitions are not part of the script bundle's public bridge,
// but Metaroom plugins extend this shared list (face-effects.js).
export const EXPRESSION_PARTS = [
  { id: 'winkRight', vrm: 'blinkRight', group: 'eyes' },
  ...['eyeSmile', 'eyeAngry', 'eyeJito', 'eyeWide'].map((id) => ({ id, vrm: id, group: 'eyes' })),
  ...['browUp', 'browDown', 'browSad', 'browAngry'].map((id) => ({ id, vrm: id, group: 'brows' })),
  { id: 'mouthI', vrm: 'ih', group: 'mouth' },
  { id: 'mouthU', vrm: 'ou', group: 'mouth' },
  { id: 'mouthE', vrm: 'ee', group: 'mouth' },
  { id: 'mouthO', vrm: 'oh', group: 'mouth' },
  ...['mouthSmile', 'mouthGrin', 'mouthFrown', 'mouthTriangle', 'cheekPuff'].map((id) => ({ id, vrm: id, group: 'mouth' }))
];

// Keep this predicate in sync with @metaroom/avatar's preset morph patterns.
// It is intentionally stateless: expression state remains owned by Metaroom's
// script bundle through the bridge above.
const EXPRESSION_MORPH_PATTERNS = [
  /笑|にこ|ニコ|smile|joy|happy|fun|egao/i,
  /怒|angry|ikari/i,
  /悲|困|泣|sad|sorrow|cry|komari/i,
  /口[開あ]|開口|mouth.?open|jaw.?open|viseme.?aa|(^|[_\\s.-])aa($|[_\\s.-])|^あ$/i,
  /驚|びっくり|ビックリ|surprise|odoroki/i,
  /ウィンク|ｳｨﾝｸ|wink/i,
  /まばたき|瞬き|まぶた|瞼|目閉じ|閉じ目|blink|eyes?.*close|close.*eyes?/i,
  /じと|ジト|jito|半目/i
];

export function isExpressionMorph(name) {
  return EXPRESSION_MORPH_PATTERNS.some((pattern) => pattern.test(String(name ?? '')));
}

export const adjustableExpressions = expressions.adjustableExpressions;
export const availableExpressions = expressions.availableExpressions;
export const CUSTOM_EXPRESSION = expressions.CUSTOM_EXPRESSION;
export const getActiveExpression = expressions.getActiveExpression;
export const getCustomExpression = expressions.getCustomExpression;
export const setCustomExpression = expressions.setCustomExpression;
export const setExpression = expressions.setExpression;
