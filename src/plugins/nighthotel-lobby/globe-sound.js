// 地球儀を手で回したときの音。実物の地球儀は、なめらかな球面を
// 手のひらが滑る柔らかい擦れ音が短く聞こえるだけで、木の共鳴の
// ような音程のある音は鳴らない。そこで音程成分は入れず、低域寄りの
// ノイズだけを、手がなぞる間（約0.6秒）だけ弱く鳴らす。その後は
// 軸受けの摩擦がごく弱く残り、回転の減衰（props-motion の
// exp(-0.55t)）に合わせて消える。外部アセットなしで生成する。
export const GLOBE_SOUND_SECONDS = 1.7;
export const GLOBE_SOUND_SAMPLE_RATE = 22050;
// 角速度の減衰率。createGlobeSpin の摩擦と同じ値。
export const GLOBE_FRICTION_DECAY = 0.55;
// ピーク音量。効果音として控えめな水準に抑える。
export const GLOBE_SOUND_PEAK = 0.14;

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
  let lower = 0;
  let grip = 0.7;
  let seed = 424243;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    // 手のひらの擦れは高域のシャリシャリではなく、数百Hz中心の
    // 柔らかいノイズ。二段のローパスの差でその帯域だけ残す。
    low += 0.1 * (white - low);
    lower += 0.015 * (white - lower);
    const rustle = low - lower;
    // 滑りと引っかかりが不規則に繰り返すため、音量が細かく揺れる。
    grip += 0.004 * ((seed % 1000) / 1000 - grip);
    const uneven = 0.55 + grip;
    // 手が球面をなぞる間だけ擦れ音が聞こえ、離れると軸の摩擦だけ残る。
    const swipe = Math.sin(Math.PI * Math.min(1, t / 0.65)) ** 2;
    const spin = Math.exp(-GLOBE_FRICTION_DECAY * t);
    const tail = Math.min(1, (GLOBE_SOUND_SECONDS - t) / 0.3);
    samples[i] = rustle * uneven * (swipe + 0.12 * spin) * tail;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const scale = peak > 0 ? GLOBE_SOUND_PEAK / peak : 1;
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
