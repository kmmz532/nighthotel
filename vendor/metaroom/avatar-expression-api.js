// Public expression API shared with the Script-tag Metaroom bundle.
// Core modules keep importing the full @metaroom/avatar implementation; only
// Night Hotel plugins should import this facade to avoid a second state store.
const nodeFallback =
  typeof process !== 'undefined' && Boolean(process.versions?.node);
const expressions =
  globalThis.Metaroom?.AvatarExpressions ??
  (nodeFallback ? await import('@metaroom/avatar/avatar-expression-state.js') : null);

if (!expressions) {
  throw new Error(
    'Metaroom.AvatarExpressions がありません。metaroom.min.js の読み込みとバージョンを確認してください。'
  );
}

export const adjustableExpressions = expressions.adjustableExpressions;
export const availableExpressions = expressions.availableExpressions;
export const CUSTOM_EXPRESSION = expressions.CUSTOM_EXPRESSION;
export const getActiveExpression = expressions.getActiveExpression;
export const getCustomExpression = expressions.getCustomExpression;
export const setCustomExpression = expressions.setCustomExpression;
export const setExpression = expressions.setExpression;
