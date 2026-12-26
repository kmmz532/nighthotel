// ピアノを直接弾くための入力（MIDIキーボードとPCキーボード）。
// 音を鳴らす・鍵を沈める・周囲へ送るのは呼び出し側（ロビープラグイン）で、
// ここは「note on/off・ベロシティ・ペダル」のイベントへ変換し、
// 同時発音とダンパー（離した音の止め方）を管理するだけ。
// MIDIが使えない環境でも例外を投げず、状態を返すだけにする。

// MIDIメッセージ（Uint8Array）をイベントへ。関係ないメッセージは null。
export function parseMidiMessage(data) {
  if (!data || data.length < 2) return null;
  const status = data[0] & 0xf0;
  const channel = data[0] & 0x0f;
  const note = data[1] & 0x7f;
  const value = data.length > 2 ? data[2] & 0x7f : 0;
  if (status === 0x90 && value > 0)
    return { type: 'noteOn', channel, note, velocity: value };
  if (status === 0x80 || (status === 0x90 && value === 0))
    return { type: 'noteOff', channel, note, velocity: value };
  if (status === 0xb0 && note === 64)
    return { type: 'pedal', channel, down: value >= 64, value };
  return null;
}

// PCキーボードの割り当て。A〜Kが白鍵、W・E・T・Y・Uが黒鍵（C4起点）。
export const PIANO_KEYBOARD_MAP = Object.freeze({
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6,
  KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12,
  KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16
});
export function pianoKeyboardNote(code, octave = 4) {
  const offset = PIANO_KEYBOARD_MAP[code];
  if (offset === undefined) return null;
  return (octave + 1) * 12 + offset; // C4 = 60
}

// ダンパーが弦に触れてから音が消えるまでの秒数。
const DAMPER_FADE_SECONDS = 0.18;

// 発音中の音の管理。play(note, velocity) は { stop() } を返す想定。
// - 同時発音は maxVoices まで。超えたら一番古い音を止める。
// - note off はダンパーとして少し遅れて止める（即止めのクリックを避ける）。
// - ペダル中は note off で止めず、ペダルを離したときにまとめて止める。
export function createPianoVoices({
  play,
  maxVoices = 24,
  damperDelayMs = 140,
  schedule = (fn, ms) => setTimeout(fn, ms),
  cancel = (id) => clearTimeout(id)
} = {}) {
  const voices = new Map(); // note -> { handle, held, stopTimer }
  let pedal = false;
  const stopVoice = (note) => {
    const voice = voices.get(note);
    if (!voice) return;
    if (voice.stopTimer !== null) cancel(voice.stopTimer);
    voices.delete(note);
    try { voice.handle?.stop?.(DAMPER_FADE_SECONDS); } catch { /* 鳴り終わっていたら何もしない */ }
  };
  const damp = (note) => {
    const voice = voices.get(note);
    if (!voice || voice.stopTimer !== null) return;
    voice.stopTimer = schedule(() => stopVoice(note), damperDelayMs);
  };
  return {
    noteOn(note, velocity = 100) {
      stopVoice(note); // 同じ音の連打は前の音を止めてから
      while (voices.size >= maxVoices) stopVoice(voices.keys().next().value);
      const handle = play(note, velocity);
      voices.set(note, { handle, held: true, stopTimer: null });
    },
    noteOff(note) {
      const voice = voices.get(note);
      if (!voice) return;
      voice.held = false;
      if (!pedal) damp(note);
    },
    setPedal(down) {
      pedal = Boolean(down);
      if (!pedal)
        for (const [note, voice] of voices) if (!voice.held) damp(note);
      return pedal;
    },
    pedalDown: () => pedal,
    activeNotes: () => [...voices.keys()],
    voiceCount: () => voices.size,
    stopAll() {
      for (const note of [...voices.keys()]) stopVoice(note);
      pedal = false;
    }
  };
}

// Web MIDI への接続。navigatorLike はテストで差し替えられる。
// 戻り値: { state: 'connected'|'unavailable'|'denied', inputs: [名前], dispose() }
// onEvent には parseMidiMessage の結果と入力名が渡る。
// 機器の抜き差し（statechange）にも追従する。
export async function connectMidiInput({ navigatorLike, onEvent, onState } = {}) {
  const nav = navigatorLike ?? globalThis.navigator;
  if (!nav || typeof nav.requestMIDIAccess !== 'function') {
    onState?.({ state: 'unavailable', inputs: [] });
    return { state: 'unavailable', inputs: [], dispose() {} };
  }
  let access;
  try {
    access = await nav.requestMIDIAccess({ sysex: false });
  } catch {
    onState?.({ state: 'denied', inputs: [] });
    return { state: 'denied', inputs: [], dispose() {} };
  }
  const attached = new Set();
  const names = () => [...access.inputs.values()]
    .filter((input) => input.state !== 'disconnected')
    .map((input) => input.name || 'MIDI');
  const attach = () => {
    for (const input of access.inputs.values()) {
      if (attached.has(input)) continue;
      attached.add(input);
      input.onmidimessage = (message) => {
        const event = parseMidiMessage(message.data);
        if (event) onEvent?.(event, input.name || 'MIDI');
      };
    }
    onState?.({ state: 'connected', inputs: names() });
  };
  access.onstatechange = attach;
  attach();
  return {
    state: 'connected',
    inputs: names(),
    dispose() {
      access.onstatechange = null;
      for (const input of attached) input.onmidimessage = null;
      attached.clear();
    }
  };
}
