import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
// ピアノとMIDIは metaroom の標準プラグイン。script版でも届く入口exportから取る
// （'metaroom/plugins/piano' は script版の modules に無く、起動時に落ちる）。
import {
  connectMidiInput, createGrandPiano, midiPlugin, parseMidiMessage, pianoPlugin
} from 'metaroom';
import { GRAND_LOBBY_LAYOUT as L } from '../src/rooms/grand-lobby/layout.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const pianoSpot = L.spread.piano;
const makePiano = () =>
  createGrandPiano({ position: [pianoSpot.x, 0, pianoSpot.z], yaw: 0 });

// pianoPlugin の setup を受ける最小の context。登録・フック・送信を記録する。
function fakeContext({ player, plugins = {} } = {}) {
  const registered = new Map();
  const hooksOn = new Map();
  const emitted = [];
  const disposers = [];
  const context = {
    player,
    render: { scene: new THREE.Group() },
    register(type, id, def) { registered.set(`${type}:${id}`, def); },
    hooks: {
      on(name, fn, options) {
        hooksOn.set(name, [...(hooksOn.get(name) ?? []), { fn, options }]);
        return () => {};
      },
      filter() {},
      emit(name, ...args) { emitted.push([name, ...args]); }
    },
    plugin(id, { optional } = {}) {
      if (id in plugins) return plugins[id];
      if (optional) return undefined;
      throw new Error(`プラグイン ${id} は読み込まれていません`);
    },
    onDispose(fn) { disposers.push(fn); },
    invalidate() {}
  };
  return { context, registered, hooksOn, emitted, dispose: () => { for (const fn of disposers) fn(); } };
}

// ピアノ椅子に座った奏者（南に座って北を向く）。
const seatedPlayer = () => ({
  group: { position: { x: pianoSpot.x, y: 0, z: pianoSpot.benchZ } },
  sitState: { active: true },
  emote: null,
  playEmote(id, def) { this.emote = { id, t: 0 }; this.lastHands = def; }
});

function setupLobbyPiano({ player = seatedPlayer(), midiState } = {}) {
  const piano = makePiano();
  const played = [];
  const audio = { playSfx: (url, options) => { played.push({ url, options }); } };
  const plugins = { audio };
  if (midiState) {
    plugins.midi = {
      onEvent: () => () => {},
      ensureConnected() {},
      state: () => midiState
    };
  }
  const fake = fakeContext({ player, plugins });
  const api = pianoPlugin({
    id: 'grand-lobby-piano',
    piano,
    activeWhen: () => true,
    audio: (ctx) => ctx.plugin('audio', { optional: true }),
    name: () => 'グランドピアノ',
    verb: () => '弾く'
  }).setup(fake.context);
  return { piano, played, api, player, ...fake };
}

test('標準ピアノの座席・コライダーがロビーのlayoutと一致する', () => {
  const piano = makePiano();
  const declared = L.seats[10];
  assert.equal(L.seats.length, 12);
  const close = (actual, expected, label) =>
    assert.ok(Math.abs(actual - expected) < 1e-9, `${label}: ${actual} != ${expected}`);
  close(piano.seat.x, declared.x, 'seat.x');
  close(piano.seat.wz, declared.wz, 'seat.wz');
  close(piano.seat.wz, pianoSpot.benchZ, '椅子位置は従来どおり');
  assert.equal(piano.seat.seatY, 0.48, '座面高さはクッション天端');
  assert.equal(piano.seat.faceYaw, declared.faceYaw, '奏者は北を向く');
  assert.equal(piano.seat.approachYaw, declared.approachYaw, '南から接近する');
  assert.equal(piano.seat.approachDistance, declared.approachDistance);
  // 接近点はピアノ本体・椅子どちらのコライダーの外にある。
  const ax = piano.seat.x + Math.sin(piano.seat.approachYaw) * piano.seat.approachDistance;
  const az = piano.seat.wz + Math.cos(piano.seat.approachYaw) * piano.seat.approachDistance;
  for (const r of piano.colliders)
    assert.ok(ax < r.minX || ax > r.maxX || az < r.minZ || az > r.maxZ,
      `approach (${ax}, ${az}) must stay outside ${JSON.stringify(r)}`);
  // 本体と椅子のコライダーは従来の範囲と同じ。
  const [body, bench] = piano.colliders;
  const bounds = (r) => [r.minX, r.maxX, r.minZ, r.maxZ, r.topY];
  bounds(body).forEach((value, i) => { close(value,
    [pianoSpot.x - 0.74, pianoSpot.x + 0.74, pianoSpot.z - 1.0, pianoSpot.z + 0.85, 1.0][i], `body[${i}]`); });
  bounds(bench).forEach((value, i) => { close(value,
    [pianoSpot.x - 0.46, pianoSpot.x + 0.46, pianoSpot.benchZ - 0.17, pianoSpot.benchZ + 0.17, 0.48][i], `bench[${i}]`); });
  // 鍵は静的統合でまとめられないよう moving が付いている。
  let keys = 0;
  piano.group.traverse((object) => {
    if (object.name === 'grand-piano-key') {
      keys++;
      assert.equal(object.userData.moving, true);
    }
  });
  assert.ok(keys >= 60, `white+black keys: ${keys}`);
});

test('座ったまま弾ける（seatedOk）と操作名・MIDI接続中表示', () => {
  const { registered, dispose } = setupLobbyPiano({
    midiState: { state: 'connected', inputs: ['Test Keys'] }
  });
  const interactable = registered.get('interactable:grand-lobby-piano');
  const action = interactable.action();
  assert.equal(action.seatedOk, true, '座位中も操作候補から外れない');
  // MIDI接続は初回操作で試みられ、接続中は操作名に表示される。
  action.run();
  assert.equal(interactable.action().name, 'グランドピアノ（MIDI接続中）');
  assert.equal(action.verb, '弾く');
  assert.equal(action.reach, 1.45);
  // 座った位置から操作対象に届く。
  const distance = Math.hypot(pianoSpot.x - action.target.x, pianoSpot.benchZ - action.target.z);
  assert.ok(distance <= 0.9, `seated reach ${distance}`);
  dispose();
});

test('旋律演奏: 音が共有され、鍵が沈み、重ねて始まらない', () => {
  const { piano, played, registered, emitted, dispose } = setupLobbyPiano();
  const action = registered.get('interactable:grand-lobby-piano').action();
  action.run();
  assert.equal(played.length, 1);
  assert.ok(played[0].url.startsWith('data:audio/wav;base64,'));
  // 旋律の音は共有音で送らず、開始イベントで相手側でも合成して鳴らす
  // （ピアノから離れたら停止イベントで全員の画面で止められる）。
  assert.equal(played[0].options.shared, false);
  assert.deepEqual(emitted, [['multiplayer:send', 'piano:note',
    { piano: 'grand-lobby-piano', type: 'melody' }]]);
  assert.equal(piano.isAnimating(), true);
  // 演奏中に押しても重ならない。
  action.run();
  assert.equal(played.length, 1);
  // 合成音はクリップせず、十分な音量がある。
  const bytes = Buffer.from(played[0].url.split(',')[1], 'base64');
  let peak = 0;
  for (let i = 0; i < (bytes.length - 44) / 2; i++)
    peak = Math.max(peak, Math.abs(bytes.readInt16LE(44 + i * 2) / 32768));
  assert.ok(peak <= 0.75 && peak > 0.4, `peak ${peak}`);
  dispose();
});

test('両手は交差しない（旋律でも直接演奏でも低音は左手・高音は右手）', () => {
  const { api, registered, dispose } = setupLobbyPiano();
  const hands = registered.get('avatar-action:grand-lobby-piano-hands');
  const melody = hands({ live: false });
  for (let t = 0; t <= 5.4; t += 0.1) {
    const { leftTarget, rightTarget } = melody.aim(t);
    assert.ok(leftTarget.x - rightTarget.x >= 0.16,
      `t=${t} left=${leftTarget.x} right=${rightTarget.x}`);
  }
  // 直接演奏: 低音だけ・高音だけ・両端同時でも交差しない。
  for (const notes of [[41], [100], [41, 100], [45, 48, 52], [72, 76, 79]]) {
    for (const note of notes) api.noteOn(note, 100);
    const live = hands({ live: true });
    const { leftTarget, rightTarget } = live.aim(0.5);
    assert.ok(leftTarget.x > pianoSpot.x, `left hand on bass side: ${leftTarget.x}`);
    assert.ok(rightTarget.x < pianoSpot.x, `right hand on treble side: ${rightTarget.x}`);
    assert.ok(leftTarget.x - rightTarget.x >= 0.16);
    for (const note of notes) api.noteOff(note);
  }
  dispose();
});

test('直接演奏と共有: 音高イベントだけを送り、相手の音で鍵が沈む', () => {
  const { piano, played, api, hooksOn, emitted, dispose } = setupLobbyPiano();
  assert.equal(api.noteOn(60, 96), true);
  assert.ok(piano.liveMidis().includes(60));
  assert.equal(played.at(-1).options.shared, false, '自分の音は位置つきで鳴らす');
  assert.deepEqual(emitted.at(-1), ['multiplayer:send', 'piano:note',
    { piano: 'grand-lobby-piano', type: 'noteOn', note: 60, velocity: 96 }]);
  api.noteOff(60);
  assert.ok(!piano.liveMidis().includes(60));

  // 相手の演奏イベントでこちらの鍵も沈む。別のピアノ宛は無視する。
  const [remote] = hooksOn.get('multiplayer:event');
  remote.fn('piano:note', { piano: 'grand-lobby-piano', type: 'noteOn', note: 65, velocity: 90 }, { id: 'a' });
  assert.ok(piano.liveMidis().includes(65));
  remote.fn('piano:note', { piano: 'other', type: 'noteOn', note: 67, velocity: 90 }, { id: 'a' });
  assert.ok(!piano.liveMidis().includes(67));
  remote.fn('piano:note', { piano: 'grand-lobby-piano', type: 'noteOff', note: 65 }, { id: 'a' });
  assert.ok(!piano.liveMidis().includes(65));
  dispose();
});

test('PCキーボードは座っている間だけ弾ける', () => {
  // Node には window のイベント配送が無いため、EventTarget で代用する。
  const target = new EventTarget();
  const original = {
    add: globalThis.addEventListener, remove: globalThis.removeEventListener
  };
  globalThis.addEventListener = target.addEventListener.bind(target);
  globalThis.removeEventListener = target.removeEventListener.bind(target);
  try {
  const seated = setupLobbyPiano();
  const key = (type, code) => {
    const event = new Event(type);
    event.code = code;
    target.dispatchEvent(event);
  };
  key('keydown', 'KeyA'); // C4
  assert.ok(seated.piano.liveMidis().includes(60));
  key('keyup', 'KeyA');
  assert.ok(!seated.piano.liveMidis().includes(60));
  seated.dispose();

  // 立っている間は移動キーと競合しないよう無効。
  const standing = seatedPlayer();
  standing.sitState.active = false;
  const stood = setupLobbyPiano({ player: standing });
  key('keydown', 'KeyA');
  assert.equal(stood.piano.liveMidis().length, 0);
  stood.dispose();
  } finally {
    globalThis.addEventListener = original.add;
    globalThis.removeEventListener = original.remove;
  }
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

test('MIDI未対応・権限拒否でも落ちない（接続は操作時まで遅延）', async () => {
  const unsupported = await connectMidiInput({ navigatorLike: {} });
  assert.equal(unsupported.state, 'unavailable');
  const denied = await connectMidiInput({
    navigatorLike: { requestMIDIAccess: async () => { throw new Error('no'); } }
  });
  assert.equal(denied.state, 'denied');

  const fake = fakeContext();
  const midi = midiPlugin({ navigatorLike: {} }).setup(fake.context);
  assert.equal(midi.state().state, 'idle', '登録時には許可要求しない');
  assert.equal(await midi.ensureConnected(), 'unavailable');
  assert.equal(midi.connected(), false);
  fake.dispose();
});

test('MIDI接続: 入力へ配線し、抜き差しと破棄に追従する', async () => {
  const input = { name: 'Test Keys', state: 'connected', onmidimessage: null };
  const access = { inputs: new Map([['1', input]]), onstatechange: null };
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
  const input2 = { name: 'Second', state: 'connected', onmidimessage: null };
  access.inputs.set('2', input2);
  access.onstatechange();
  assert.equal(typeof input2.onmidimessage, 'function');
  assert.deepEqual(states.at(-1).inputs, ['Test Keys', 'Second']);
  connection.dispose();
  assert.equal(input.onmidimessage, null);
  assert.equal(access.onstatechange, null);
});

test('ロビーは標準プラグインで配線し、旧自前実装を持たない', async () => {
  const [lobby, room] = await Promise.all([
    read('../src/plugins/nighthotel-lobby/index.js'),
    read('../src/rooms/grand-lobby/index.js')
  ]);
  assert.match(lobby, /import \{ midiPlugin, pianoPlugin \} from 'metaroom';/);
  assert.match(lobby, /context\.use\(midiPlugin\(\)\)/);
  assert.match(lobby, /id: 'grand-lobby-piano'/);
  assert.match(lobby, /activeWhen: \(ctx\) => ctx\.plugin\('portal'\)\.room\(\) === 'room'/);
  assert.doesNotMatch(lobby, /nighthotel:piano|piano-midi|piano-sound/);
  assert.match(room, /import \{ createGrandPiano \} from 'metaroom';/);
  assert.match(room, /animatedRefs\.add\(grandPiano\.group\)/);
  assert.doesNotMatch(room, /grand-lobby-piano-key|livePianoKeys/);
});
