// グランドピアノの短い旋律。外部アセットなしで、弦の倍音列
// （わずかな非調和性つき）とハンマーの打撃ノイズから合成する。
// 旋律は夜のロビー向けの自作フレーズ（へ長調の分散和音）。
import { PIANO_MELODY } from '../../rooms/grand-lobby/props-motion.js';

export { PIANO_MELODY };
export const PIANO_DURATION_SECONDS = 7;
export const PIANO_SAMPLE_RATE = 22050;
export const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export function createPianoUrl() {
  const rate = PIANO_SAMPLE_RATE;
  const length = Math.round(rate * PIANO_DURATION_SECONDS);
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
  let seed = 104729;
  const noiseAt = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  for (const note of PIANO_MELODY) {
    const f0 = midiToHz(note.midi);
    const start = Math.round(note.at * rate);
    // 低音ほど長く、高音ほど短く減衰する。
    const decay = Math.max(0.7, 2.6 - (note.midi - 41) * 0.035);
    const noteLength = Math.min(length - start, Math.round(rate * decay * 2.2));
    for (let i = 0; i < noteLength; i++) {
      const t = i / rate;
      const attack = Math.min(1, t / 0.004);
      let tone = 0;
      for (let harmonic = 1; harmonic <= 6; harmonic++) {
        // 弦の非調和性: 高い倍音ほどわずかに高くなる。
        const freq = harmonic * f0 * Math.sqrt(1 + 0.0004 * harmonic * harmonic);
        if (freq > rate / 2 - 200) break;
        tone += Math.sin(2 * Math.PI * freq * t) / harmonic ** 1.6 *
          Math.exp(-t / (decay / (1 + harmonic * 0.55)));
      }
      const hammer = noiseAt() * 0.12 * Math.exp(-t / 0.008);
      samples[start + i] += (tone * 0.5 + hammer) * note.gain * attack;
    }
  }
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const scale = peak > 0 ? 0.68 / peak : 1;
  for (let i = 0; i < length; i++) {
    const tail = Math.min(1, (PIANO_DURATION_SECONDS - i / rate) / 0.25);
    const sample = Math.max(-1, Math.min(1, samples[i] * scale * tail));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return 'data:audio/wav;base64,' + btoa(binary);
}

export const PIANO_URL = createPianoUrl();
