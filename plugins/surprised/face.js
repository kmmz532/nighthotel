// 「驚き」は恐怖や困り顔ではなく、目を見開き、眉を上げ、口を丸く開く。
// 対応する部位がないアバターでは、標準の驚き Expression を使う。
export function surpriseWeights(parts) {
  const weights = {};
  if (parts.has('eyeWide')) weights.eyeWide = 1;
  if (parts.has('browUp')) weights.browUp = 1;
  if (parts.has('mouthO')) weights.mouthO = 0.88;
  else if (parts.has('mouthOpen')) weights.mouthOpen = 0.82;
  return weights;
}

export function surpriseMode(parts, native) {
  if (native) return 'native';
  return ['eyeWide', 'browUp', 'mouthO', 'mouthOpen'].some((id) => parts.has(id)) ? 'custom' : null;
}
