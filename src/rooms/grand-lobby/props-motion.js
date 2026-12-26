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
// 奏者は鍵盤の南側に座って北（+z）を向く。アバターの左腕は +x 側、
// 右腕は -x 側にあるため、低音は +x 側、高音は -x 側に置く。
// （以前は低音が -x 側で、左手を低音へ・右手を高音へ伸ばすと交差した）
export const PIANO_WHITE_KEYS = 36;
export const PIANO_LOWEST_WHITE_MIDI = 41; // F2 から36白鍵で E7 まで
export const PIANO_KEYBOARD_WIDTH = 1.224;
export const PIANO_WHITE_KEY_WIDTH = PIANO_KEYBOARD_WIDTH / PIANO_WHITE_KEYS;
// 白鍵 i の中心の、鍵盤中心からの x ずれ。i=0（最低音）が +x 端。
export function pianoWhiteKeyX(whiteIndex) {
  return PIANO_KEYBOARD_WIDTH / 2 - PIANO_WHITE_KEY_WIDTH * (whiteIndex + 0.5);
}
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

// 旋律中の黒鍵の沈み。キーは「その白鍵の高音側にある黒鍵」の白鍵番号。
export function pianoBlackKeyDips(melody, elapsed) {
  const dips = new Map();
  for (const note of melody) {
    const t = elapsed - note.at;
    if (t < 0 || t > 0.55) continue;
    const pos = pianoKeyPositionForMidi(note.midi);
    if (!pos.isBlack) continue;
    const depth = Math.min(1, t / 0.03) * Math.exp(-t / 0.22);
    dips.set(pos.blackAfter, Math.max(dips.get(pos.blackAfter) ?? 0, depth));
  }
  return dips;
}

// 音高から鍵の位置を引く。鍵盤の範囲外の音はオクターブ単位で
// 範囲内へ折り返す（MIDIキーボードの88鍵すべてで鍵が沈むように）。
// 戻り値は { x: 鍵盤中心からのずれ, whiteIndex, blackAfter, isBlack }。
// 黒鍵は白鍵 blackAfter の高音側（-x 側）の境目にある。
export function pianoKeyPositionForMidi(midi) {
  let folded = Math.round(midi);
  while (folded < PIANO_LOWEST_WHITE_MIDI) folded += 12;
  while (folded > 100) folded -= 12; // 最高の白鍵 E7
  const whiteIndex = whiteKeyIndexForMidi(folded);
  if (whiteIndex >= 0)
    return { x: pianoWhiteKeyX(whiteIndex), whiteIndex, blackAfter: -1, isBlack: false };
  // 黒鍵: 半音下の白鍵の右（高音側）の境目。
  const below = whiteKeyIndexForMidi(folded - 1);
  return {
    x: pianoWhiteKeyX(below) - PIANO_WHITE_KEY_WIDTH / 2,
    whiteIndex: -1, blackAfter: below, isBlack: true
  };
}

// 演奏中の両手の目標位置（鍵盤中心からの x ずれ）。
// 左手は低音側（+x）、右手は高音側（-x）を受け持ち、
// どんな音の組み合わせでも left.x - right.x >= 0.16 を保って交差しない。
// activeMidis は今鳴っている（押さえている）音高の配列。
export function pianoHandOffsets(activeMidis = [], time = 0) {
  const sway = Math.sin(time * 2.1) * 0.045;
  const bass = activeMidis.filter((midi) => midi < 60);
  const treble = activeMidis.filter((midi) => midi >= 60);
  const handX = (notes, rest, min, max) => {
    if (!notes.length) return rest;
    const xs = notes.map((midi) => pianoKeyPositionForMidi(midi).x);
    const center = xs.reduce((sum, x) => sum + x, 0) / xs.length;
    return Math.max(min, Math.min(max, center));
  };
  return {
    left: handX(bass, 0.27 + sway, 0.08, 0.56),
    right: handX(treble, -0.27 + sway, -0.56, -0.08)
  };
}

// 旋律演奏中の手の位置。左手は低音の直近の音、右手は高音の直近の音へ。
export function pianoMelodyHandOffsets(melody, elapsed) {
  const latest = (predicate) => {
    let note = null;
    for (const candidate of melody)
      if (candidate.at <= elapsed && predicate(candidate.midi) &&
          (!note || candidate.at >= note.at)) note = candidate;
    return note;
  };
  const bass = latest((midi) => midi < 60);
  const treble = latest((midi) => midi >= 60);
  const active = [bass?.midi, treble?.midi].filter((midi) => midi !== undefined);
  return pianoHandOffsets(active, elapsed);
}

// MIDI/PCキーボードで直接弾くときの鍵の状態。
// 押さえている鍵は沈み続け、ペダル中は離しても沈んだままになる。
export function createLivePianoKeys() {
  const held = new Map(); // midi -> velocity
  const sustained = new Set(); // ペダルで残っている midi
  let pedal = false;
  const sounding = () => [...new Set([...held.keys(), ...sustained])];
  return {
    press(midi, velocity = 100) {
      held.set(midi, velocity);
      sustained.delete(midi);
    },
    release(midi) {
      held.delete(midi);
      if (pedal) sustained.add(midi);
    },
    setPedal(down) {
      pedal = Boolean(down);
      if (!pedal) sustained.clear();
      return pedal;
    },
    pedalDown: () => pedal,
    isHeld: (midi) => held.has(midi),
    activeMidis: sounding,
    // 沈んでいる白鍵・黒鍵（描画側が旋律の沈みと合成する）。
    dips() {
      const white = new Map();
      const black = new Map();
      for (const midi of sounding()) {
        const pos = pianoKeyPositionForMidi(midi);
        if (pos.isBlack) black.set(pos.blackAfter, 1);
        else white.set(pos.whiteIndex, 1);
      }
      return { white, black };
    },
    clear() {
      held.clear();
      sustained.clear();
      pedal = false;
    }
  };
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
