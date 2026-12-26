// Route external ESM plugins to the expression state owned by the Script-tag Metaroom bundle.
// Never import @metaroom/avatar/avatar-expression-state.js directly in this app:
// that would instantiate a second, disconnected state module.
const expressions = globalThis.Metaroom?.AvatarExpressions;
if (!expressions) {
  throw new Error(
    'Metaroom.AvatarExpressions がありません。最新の metaroom.min.js を先に読み込んでください。'
  );
}

export const adjustableExpressions = expressions.adjustableExpressions;
export const availableExpressions = expressions.availableExpressions;
export const CUSTOM_EXPRESSION = expressions.CUSTOM_EXPRESSION;
export const getActiveExpression = expressions.getActiveExpression;
export const getCustomExpression = expressions.getCustomExpression;
export const setCustomExpression = expressions.setCustomExpression;
export const setExpression = expressions.setExpression;
