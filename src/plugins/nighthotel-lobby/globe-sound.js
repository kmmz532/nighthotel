// 地球儀を手で回したときの音。手のひらが球面を擦る短い擦過音と、
// 軸受けが回る間の弱い摩擦音を重ねる。摩擦音の減衰は地球儀の
// 角速度の減衰（props-motion の exp(-0.55t)）に合わせ、回転が
// 落ち着くにつれて自然に弱まる。外部アセットなしで生成する。
export const GLOBE_SOUND_SECONDS = 2.6;
export const GLOBE_SOUND_SAMPLE_RATE = 22050;
// 角速度の減衰率。createGlobeSpin の摩擦と同じ値。
export const GLOBE_FRICTION_DECAY = 0.55;

export function createGlobeSpinUrl() {
  const rate = GLOBE_SOUND_SAMPLE_RATE;
  const length = Math.round(rate * GLOBE_SOUND_SECONDS);
  const bytes = new Uint8Array(44 + length * 2);
  const view = new DataView(bytes.buffer);
  const tag = (offset, value) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  tag(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, length * 2, true);
  const samples = new Float32Array(length);
  let peak = 0;
  let low = 0;
  let mid = 0;
  let seed = 424243;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    // 帯域を絞ったノイズで「擦れる」質感にする（低域と高域を削る）。
    low += 0.08 * (white - low);
    mid += 0.35 * (white - mid);
    const friction = (mid - low) * 1.6;
    // 手が球面をなぞる間（約0.7秒）は擦過音が強く、その後は軸の摩擦だけ残る。
    const swipe = Math.sin(Math.PI * Math.min(1, t / 0.75)) ** 1.5;
    const spin = Math.exp(-GLOBE_FRICTION_DECAY * t);
    // 台座と軸の木の共鳴。回転に合わせて弱まる。
    const wood = Math.sin(2 * Math.PI * 172 * t) * 0.16 * spin * Math.exp(-t / 0.9) +
      Math.sin(2 * Math.PI * 263 * t) * 0.07 * spin * Math.exp(-t / 0.5);
    const tail = Math.min(1, (GLOBE_SOUND_SECONDS - t) / 0.25);
    samples[i] = (friction * (0.55 * swipe + 0.2 * spin) + wood) * tail;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const scale = peak > 0 ? 0.62 / peak : 1;
  for (let i = 0; i < length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i] * scale));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return 'data:audio/wav;base64,' + btoa(binary);
}

export const GLOBE_SPIN_URL = createGlobeSpinUrl();
