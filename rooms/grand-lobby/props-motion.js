// 置物の動きの純粋ロジック。描画側（index.js）とテストの両方から使う。

// 柱時計の針角度。12時を0として時計回りのラジアン。
// 秒針は滑らかに、長針・短針も下位の単位を繰り込んで動く。
export function clockAngles(date = new Date()) {
  const seconds = date.getSeconds() + date.getMilliseconds() / 1000;
  const minutes = date.getMinutes() + seconds / 60;
  const hours = (date.getHours() % 12) + minutes / 60;
  return {
    hour: hours / 12 * Math.PI * 2,
    minute: minutes / 60 * Math.PI * 2,
    second: seconds / 60 * Math.PI * 2
  };
}

// 地球儀の回転。触ると角速度が乗り、摩擦で指数減速して止まる。
export function createGlobeSpin() {
  let angle = 0.6; // 日本列島が南側（手すり側）を向く初期位置
  let velocity = 0;
  return {
    angle: () => angle,
    velocity: () => velocity,
    spinning: () => Math.abs(velocity) > 0.02,
    spin(strength = 2.6) {
      velocity = Math.max(-6, Math.min(6, velocity + strength));
    },
    update(dt) {
      if (!velocity) return angle;
      angle += velocity * dt;
      velocity *= Math.exp(-0.55 * dt);
      if (Math.abs(velocity) <= 0.02) velocity = 0;
      return angle;
    }
  };
}

// ピアノの鍵盤。白鍵は中央のド（MIDI 60）を中心に並べ、
// 旋律の音高から沈める白鍵の番号を引く。
export const PIANO_WHITE_KEYS = 36;
export const PIANO_LOWEST_WHITE_MIDI = 41; // F2 から36白鍵で E7 まで
const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
export function whiteKeyIndexForMidi(midi) {
  const octave = Math.floor(midi / 12);
  const semitone = midi % 12;
  const step = WHITE_SEMITONES.indexOf(semitone);
  if (step < 0) return -1; // 黒鍵
  const lowestOctave = Math.floor(PIANO_LOWEST_WHITE_MIDI / 12);
  const lowestStep = WHITE_SEMITONES.indexOf(PIANO_LOWEST_WHITE_MIDI % 12);
  const index = (octave - lowestOctave) * 7 + step - lowestStep;
  return index >= 0 && index < PIANO_WHITE_KEYS ? index : -1;
}
// 白鍵の並びに対して黒鍵が付く位置（2-3の組）。白鍵 i の右に黒鍵があるか。
export function hasBlackKeyAfter(whiteIndex) {
  const lowestOctave = Math.floor(PIANO_LOWEST_WHITE_MIDI / 12);
  const lowestStep = WHITE_SEMITONES.indexOf(PIANO_LOWEST_WHITE_MIDI % 12);
  const step = (lowestStep + whiteIndex) % 7;
  void lowestOctave;
  // ド・レ・ファ・ソ・ラの右に黒鍵（ミ・シの右にはない）
  return [0, 1, 3, 4, 5].includes(step);
}

// ピアノ演奏中の鍵の沈み。旋律（開始秒・音高）から、各時刻に
// 沈んでいる白鍵と沈み具合（0..1）を返す。
export function pianoKeyDips(melody, elapsed) {
  const dips = new Map();
  for (const note of melody) {
    const t = elapsed - note.at;
    if (t < 0 || t > 0.55) continue;
    const index = whiteKeyIndexForMidi(note.midi);
    if (index < 0) continue;
    const depth = Math.min(1, t / 0.03) * Math.exp(-t / 0.22);
    dips.set(index, Math.max(dips.get(index) ?? 0, depth));
  }
  return dips;
}

// ピアノの旋律（夜のロビー向けの自作フレーズ、へ長調の分散和音）。
// 音合成（plugins/nighthotel-lobby/piano-sound.js）と鍵の沈みの両方で使う。
export const PIANO_MELODY = Object.freeze([
  { midi: 41, at: 0, gain: 0.5 }, { midi: 53, at: 0.42, gain: 0.32 },
  { midi: 57, at: 0.84, gain: 0.3 }, { midi: 60, at: 1.26, gain: 0.3 },
  { midi: 46, at: 1.68, gain: 0.44 }, { midi: 58, at: 2.1, gain: 0.3 },
  { midi: 62, at: 2.52, gain: 0.28 }, { midi: 60, at: 2.94, gain: 0.28 },
  { midi: 41, at: 3.36, gain: 0.48 }, { midi: 53, at: 3.78, gain: 0.3 },
  { midi: 57, at: 4.2, gain: 0.28 }, { midi: 53, at: 4.62, gain: 0.26 },
  { midi: 69, at: 0.42, gain: 0.42 }, { midi: 72, at: 0.84, gain: 0.44 },
  { midi: 77, at: 1.26, gain: 0.46 }, { midi: 76, at: 1.89, gain: 0.4 },
  { midi: 74, at: 2.31, gain: 0.42 }, { midi: 72, at: 2.73, gain: 0.4 },
  { midi: 70, at: 3.15, gain: 0.38 }, { midi: 69, at: 3.57, gain: 0.4 },
  { midi: 65, at: 4.2, gain: 0.44 }, { midi: 69, at: 4.83, gain: 0.36 }
].map((note) => Object.freeze(note)));
