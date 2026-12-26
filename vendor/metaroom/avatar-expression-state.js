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

export const adjustableExpressions = expressions.adjustableExpressions;
export const availableExpressions = expressions.availableExpressions;
export const CUSTOM_EXPRESSION = expressions.CUSTOM_EXPRESSION;
export const getActiveExpression = expressions.getActiveExpression;
export const getCustomExpression = expressions.getCustomExpression;
export const setCustomExpression = expressions.setCustomExpression;
export const setExpression = expressions.setExpression;
