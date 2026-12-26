import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createLivePianoKeys, pianoHandOffsets, pianoKeyPositionForMidi,
  pianoMelodyHandOffsets, PIANO_MELODY
} from '../src/rooms/grand-lobby/props-motion.js';
import {
  connectMidiInput, createPianoVoices, parseMidiMessage, pianoKeyboardNote
} from '../src/plugins/nighthotel-lobby/piano-midi.js';
import {
  midiToHz, pianoNoteUrl, pianoVelocityVolume
} from '../src/plugins/nighthotel-lobby/piano-sound.js';

// 奏者は南に座って北（+z）を向く。左腕は +x 側、右腕は -x 側。
// 左手（低音側）が常に右手（高音側）より +x にあり、交差しないこと。
test('ピアノの手は交差しない（低音は左手・高音は右手）', () => {
  const cases = [
    [], [41], [100], [60], [41, 100], [45, 48, 52], [72, 76, 79],
    [36, 96], [59, 60], [41, 42, 43, 98, 99, 100]
  ];
  for (const notes of cases) {
    for (const time of [0, 0.7, 1.3, 2.9]) {
      const { left, right } = pianoHandOffsets(notes, time);
      assert.ok(left > 0, `left=${left} notes=${notes}`);
      assert.ok(right < 0, `right=${right} notes=${notes}`);
      assert.ok(left - right >= 0.16, `left=${left} right=${right}`);
    }
  }
  // 低音だけなら左手が低音側（+x の端）へ寄り、高音だけなら右手が寄る。
  assert.ok(pianoHandOffsets([41]).left > 0.4);
  assert.ok(pianoHandOffsets([100]).right < -0.4);
});

test('決まった旋律でも手は交差しない', () => {
  for (let t = 0; t <= 5.4; t += 0.05) {
    const { left, right } = pianoMelodyHandOffsets(PIANO_MELODY, t);
    assert.ok(left - right >= 0.16, `t=${t} left=${left} right=${right}`);
  }
});

test('音高と鍵の対応: 低音が +x、高音が -x、黒鍵は白鍵の境目', () => {
  const low = pianoKeyPositionForMidi(41); // F2
  const high = pianoKeyPositionForMidi(100); // E7
  assert.ok(low.x > 0.5 && !low.isBlack);
  assert.ok(high.x < -0.5 && !high.isBlack);
  const c4 = pianoKeyPositionForMidi(60);
  const cs4 = pianoKeyPositionForMidi(61);
  assert.ok(!c4.isBlack && cs4.isBlack);
  assert.ok(cs4.x < c4.x, '黒鍵は白鍵より高音側（-x）');
  // 範囲外はオクターブで折り返す。
  assert.equal(pianoKeyPositionForMidi(29).x, pianoKeyPositionForMidi(41).x);
  assert.equal(pianoKeyPositionForMidi(112).x, pianoKeyPositionForMidi(100).x);
  assert.equal(midiToHz(69), 440);
  assert.ok(Math.abs(midiToHz(60) - 261.63) < 0.1);
});

test('ライブ鍵: 押すと沈み、ペダル中は離しても沈んだまま', () => {
  const keys = createLivePianoKeys();
  keys.press(60, 100);
  keys.press(61, 80);
  let dips = keys.dips();
  assert.ok(dips.white.size === 1 && dips.black.size === 1);
  keys.setPedal(true);
  keys.release(60);
  assert.ok(keys.activeMidis().includes(60), 'ペダル中は鳴り続ける');
  keys.setPedal(false);
  assert.ok(!keys.activeMidis().includes(60));
  keys.release(61);
  dips = keys.dips();
  assert.equal(dips.white.size + dips.black.size, 0);
});

test('MIDIメッセージの解釈: note on/off・ベロシティ0・ペダルCC64', () => {
  assert.deepEqual(parseMidiMessage(new Uint8Array([0x90, 60, 100])),
    { type: 'noteOn', channel: 0, note: 60, velocity: 100 });
  assert.equal(parseMidiMessage(new Uint8Array([0x90, 60, 0])).type, 'noteOff');
  assert.equal(parseMidiMessage(new Uint8Array([0x81, 62, 40])).type, 'noteOff');
  assert.deepEqual(parseMidiMessage(new Uint8Array([0xb0, 64, 127])),
    { type: 'pedal', channel: 0, down: true, value: 127 });
  assert.equal(parseMidiMessage(new Uint8Array([0xb0, 64, 0])).down, false);
  assert.equal(parseMidiMessage(new Uint8Array([0xc0, 5])), null);
  assert.equal(parseMidiMessage(new Uint8Array([])), null);
});

test('発音管理: ベロシティ・ダンパー・ペダル・同時発音上限・連打', () => {
  const played = [];
  const timers = [];
  const voices = createPianoVoices({
    maxVoices: 3,
    play: (note, velocity) => {
      const voice = { note, velocity, stopped: false };
      played.push(voice);
      return { stop: () => { voice.stopped = true; } };
    },
    schedule: (fn) => { timers.push(fn); return timers.length; },
    cancel: () => {}
  });
  const runTimers = () => { for (const fn of timers.splice(0)) fn(); };

  voices.noteOn(60, 40);
  voices.noteOn(64, 127);
  assert.equal(played[0].velocity, 40);
  assert.ok(pianoVelocityVolume(127) > pianoVelocityVolume(40));

  // note off はすぐには止まらず、ダンパーの遅れの後に止まる。
  voices.noteOff(60);
  assert.equal(played[0].stopped, false);
  runTimers();
  assert.equal(played[0].stopped, true);

  // ペダル中は離しても止まらず、ペダルを離すと止まる。
  voices.setPedal(true);
  voices.noteOff(64);
  runTimers();
  assert.equal(played[1].stopped, false);
  voices.setPedal(false);
  runTimers();
  assert.equal(played[1].stopped, true);

  // 同時発音の上限を超えたら一番古い音を止める。
  voices.noteOn(50, 90);
  voices.noteOn(52, 90);
  voices.noteOn(54, 90);
  voices.noteOn(55, 90);
  assert.equal(voices.voiceCount(), 3);
  assert.equal(played.find((v) => v.note === 50).stopped, true);

  // 同じ音の連打は前の音を止めてから鳴らす。
  voices.noteOn(55, 90);
  assert.equal(voices.voiceCount(), 3);
  assert.equal(played.filter((v) => v.note === 55 && v.stopped).length, 1);
});

test('MIDI未対応・権限拒否でも落ちない', async () => {
  const unsupported = await connectMidiInput({ navigatorLike: {} });
  assert.equal(unsupported.state, 'unavailable');
  const denied = await connectMidiInput({
    navigatorLike: { requestMIDIAccess: async () => { throw new Error('no'); } }
  });
  assert.equal(denied.state, 'denied');
});

test('MIDI接続: 入力へ配線し、抜き差しと破棄に追従する', async () => {
  const input = { name: 'Test Keys', state: 'connected', onmidimessage: null };
  const access = {
    inputs: new Map([['1', input]]),
    onstatechange: null
  };
  const events = [];
  const states = [];
  const connection = await connectMidiInput({
    navigatorLike: { requestMIDIAccess: async () => access },
    onEvent: (event) => events.push(event),
    onState: (state) => states.push(state)
  });
  assert.equal(connection.state, 'connected');
  assert.deepEqual(connection.inputs, ['Test Keys']);
  input.onmidimessage({ data: new Uint8Array([0x90, 65, 90]) });
  assert.deepEqual(events, [{ type: 'noteOn', channel: 0, note: 65, velocity: 90 }]);
  // 後から繋いだ機器にも配線される。
  const input2 = { name: 'Second', state: 'connected', onmidimessage: null };
  access.inputs.set('2', input2);
  access.onstatechange();
  assert.equal(typeof input2.onmidimessage, 'function');
  assert.deepEqual(states.at(-1).inputs, ['Test Keys', 'Second']);
  connection.dispose();
  assert.equal(input.onmidimessage, null);
  assert.equal(access.onstatechange, null);
});

test('PCキーボード割り当てと音ごとの合成', () => {
  assert.equal(pianoKeyboardNote('KeyA', 4), 60); // C4
  assert.equal(pianoKeyboardNote('KeyW', 4), 61);
  assert.equal(pianoKeyboardNote('KeyK', 4), 72); // C5
  assert.equal(pianoKeyboardNote('KeyA', 3), 48);
  assert.equal(pianoKeyboardNote('KeyM', 4), null);
  const url = pianoNoteUrl(60);
  assert.ok(url.startsWith('data:audio/wav;base64,'));
  assert.equal(pianoNoteUrl(60), url, '同じ音はキャッシュされる');
  assert.notEqual(pianoNoteUrl(72), url);
});

test('ピアノの音は強打ほど明るく、速い減衰の後に余韻が残り、割れない', () => {
  const decode = (url) => {
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    const samples = Float32Array.from({ length: (bytes.length - 44) / 2 },
      (_, i) => bytes.readInt16LE(44 + i * 2) / 32768);
    return { samples, rate: bytes.readUInt32LE(24) };
  };
  const level = ({ samples, rate }, from, to) => {
    let sum = 0;
    for (let i = Math.round(from * rate); i < Math.round(to * rate); i++) sum += samples[i] ** 2;
    return 10 * Math.log10(sum / ((to - from) * rate));
  };
  const component = ({ samples, rate }, frequency) => {
    let c = 0;
    let s = 0;
    for (let i = 0; i < rate * 0.3; i++) {
      c += samples[i] * Math.cos(2 * Math.PI * frequency * i / rate);
      s += samples[i] * Math.sin(2 * Math.PI * frequency * i / rate);
    }
    return Math.hypot(c, s);
  };
  const soft = decode(pianoNoteUrl(60, 40));
  const hard = decode(pianoNoteUrl(60, 120));
  const overtone = (sound) => component(sound, midiToHz(60) * 6 * Math.sqrt(1 + 35 * 0.00035)) /
    component(sound, midiToHz(60));
  assert.ok(overtone(hard) > overtone(soft) * 1.15);
  // 1秒あたりの減衰量は、はじめより後のほうが小さい
  const early = level(hard, 0, 0.2) - level(hard, 1, 1.2);
  const late = level(hard, 2.5, 2.7) - level(hard, 3.5, 3.7);
  assert.ok(early > late, `early ${early} dB, late ${late} dB`);
  for (const midi of [21, 60, 108]) {
    const { samples } = decode(pianoNoteUrl(midi));
    const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    assert.ok(peak > 0.7 && peak < 0.73, `note ${midi}: ${peak}`);
    assert.ok(Math.abs(samples.at(-1)) < 0.001);
  }
  assert.equal(pianoNoteUrl(60, 110), pianoNoteUrl(60, 120)); // 同じ段階は作り直さない
});
