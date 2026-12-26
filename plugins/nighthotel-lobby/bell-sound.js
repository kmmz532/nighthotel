// 受付カウンターの呼び鈴（真鍮デスクベル）の打撃音。
// 金属のベルらしく、基音に対して非整数倍の部分音を重ね、
// 部分音ごとに減衰を変えて長めの余韻にする。立ち上がりには
// 打撃のノイズを短く混ぜる。外部アセットなしで生成する。
export const BELL_FUNDAMENTAL_HZ = 1568;
// ratio: 基音に対する比（非整数倍が金属らしさの要）、
// gain: 相対音量、decay: 減衰の時定数（秒）。
export const BELL_PARTIALS = Object.freeze([
  { ratio: 1, gain: 1, decay: 1.35 },
  { ratio: 2.02, gain: 0.62, decay: 0.95 },
  { ratio: 2.74, gain: 0.48, decay: 0.72 },
  { ratio: 3.76, gain: 0.36, decay: 0.52 },
  { ratio: 5.43, gain: 0.22, decay: 0.34 },
  { ratio: 6.79, gain: 0.14, decay: 0.24 },
  { ratio: 8.21, gain: 0.08, decay: 0.16 },
  { ratio: 10.7, gain: 0.04, decay: 0.1 }
].map((partial) => Object.freeze(partial)));
export const BELL_DURATION_SECONDS = 2.4;
export const BELL_SAMPLE_RATE = 22050;

export function createReceptionBellUrl() {
  const rate = BELL_SAMPLE_RATE;
  const length = Math.round(rate * BELL_DURATION_SECONDS);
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
  let noise = 0;
  let seed = 7919;
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    // 鋭い立ち上がり（約1ms）と、終わりのクリックを防ぐ短いフェード。
    const attack = Math.min(1, t / 0.0012);
    const tail = Math.min(1, (BELL_DURATION_SECONDS - t) / 0.08);
    let tone = 0;
    for (const partial of BELL_PARTIALS) {
      tone += partial.gain *
        Math.sin(2 * Math.PI * BELL_FUNDAMENTAL_HZ * partial.ratio * t) *
        Math.exp(-t / partial.decay);
    }
    // 打撃の瞬間の金属ノイズ。低域を削った短いバースト。
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    noise += 0.42 * (white - noise);
    const strike = (white - noise) * 0.5 * Math.exp(-t / 0.006);
    samples[i] = (tone * 0.42 + strike) * attack * tail;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  // 連打しても破綻しないよう、ピークを控えめな水準へ正規化する。
  const scale = peak > 0 ? 0.72 / peak : 1;
  for (let i = 0; i < length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i] * scale));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return 'data:audio/wav;base64,' + btoa(binary);
}

export const RECEPTION_BELL_URL = createReceptionBellUrl();
