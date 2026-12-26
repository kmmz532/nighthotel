// 「驚き」は恐怖や困り顔ではなく、目を見開き、眉を上げ、口を開く。
// 付属VRM（pixel / voxel）は mouthTriangle を使う。対応する標準表情があればそちらを優先する。
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function surpriseWeights(parts, time = 0, reduced = false) {
  const weights = {};
  if (parts.has('eyeWide')) weights.eyeWide = 1;
  if (parts.has('browUp')) weights.browUp = 1;
  // 口はへの字にせず、開いた形を保ったまま、ごく小さく呼吸させる。
  const breath = Math.sin(time * Math.PI * 2 / 1.4) * (reduced ? 0.012 : 0.045);
  const mouth = clamp(0.82 + breath, 0.76, 0.88);
  if (parts.has('mouthO')) weights.mouthO = mouth;
  else if (parts.has('mouthTriangle')) weights.mouthTriangle = mouth;
  else if (parts.has('mouthOpen')) weights.mouthOpen = clamp(0.78 + breath, 0.72, 0.84);
  return weights;
}

export function surpriseMode(parts, native) {
  if (native) return 'native';
  return ['eyeWide', 'browUp', 'mouthO', 'mouthTriangle', 'mouthOpen'].some((id) => parts.has(id)) ? 'custom' : null;
}
