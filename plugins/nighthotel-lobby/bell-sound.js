// A short, resonant brass desk-bell strike. Generated once so no external asset is needed.
export function createReceptionBellUrl() {
  const rate = 12000;
  const length = Math.round(rate * 0.82);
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
  for (let i = 0; i < length; i++) {
    const t = i / rate;
    const attack = Math.min(1, t / 0.002);
    const tone =
      0.58 * Math.sin(2 * Math.PI * 880 * t) * Math.exp(-t / 0.62) +
      0.29 * Math.sin(2 * Math.PI * 1768 * t) * Math.exp(-t / 0.39) +
      0.17 * Math.sin(2 * Math.PI * 2635 * t) * Math.exp(-t / 0.25) +
      0.09 * Math.sin(2 * Math.PI * 3525 * t) * Math.exp(-t / 0.16);
    const sample = Math.max(-1, Math.min(1, tone * attack * 0.82));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return 'data:audio/wav;base64,' + btoa(binary);
}

export const RECEPTION_BELL_URL = createReceptionBellUrl();
