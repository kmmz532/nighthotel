import * as THREE from 'three';
import en_us from './lang/en_us.json' with { type: 'json' };
import ja_jp from './lang/ja_jp.json' with { type: 'json' };
import { RECEPTION_BELL_URL } from './bell-sound.js';
import { pianoMelodyUrl, pianoNoteUrl, pianoVelocityVolume } from './piano-sound.js';
import {
  connectMidiInput, createPianoVoices, pianoKeyboardNote
} from './piano-midi.js';
import {
  pianoHandOffsets, pianoMelodyHandOffsets, PIANO_MELODY
} from '../../rooms/grand-lobby/props-motion.js';
import { createGrandLobby } from '../../rooms/grand-lobby/index.js';
import {
  GRAND_LOBBY_LAYOUT as L, isUnderGrandMezzanine, isWalkableSupport
} from '../../rooms/grand-lobby/layout.js';

export const lang = { ja_jp, en_us };

export default function nightHotelLobby() {
  return {
    id: 'nighthotel-lobby',
    requires: ['stairs', 'audio'],
    setup(context) {
      const { scene } = context.render;
      const { player, t } = context;
      const audio = context.plugin('audio');
      const roomGroup = new THREE.Group();
      roomGroup.name = 'night-hotel-lobby';
      scene.add(roomGroup);

      const { colliders, seats, surfaceAt, cameraCutaway, props, updateProps } =
        createGrandLobby(roomGroup);

      context.register('room', 'room', {
        avatarCollision: 'soft',
        bounds: { minX: L.minX, maxX: L.maxX, minZ: L.minZ, maxZ: L.maxZ },
        // Keep the orbit camera free to pass outside the wall; the room's
        // cameraCutaway hides only the wall sections between camera and avatar.
        camera: {
          // 3人称の最大ズーム距離（4.2 m）にFOV補正を加えても、壁際でカメラを止めない。
          margin: 6,
          bounds: {
            minX: L.minX,
            maxX: L.maxX,
            minZ: L.minZ - 0.65,
            maxZ: L.maxZ
          }
        },
        cameraCutaway,
        ceilingAt: (position) =>
          isUnderGrandMezzanine(position) && position.y < L.upperBottom
            ? L.beamBottomY
            : L.ceiling,
        group: roomGroup,
        colliders: () => colliders,
        supports: () => colliders.filter(isWalkableSupport)
      });

      // ロビー内の椅子を Metaroom の seat レジストリへ登録する。
      for (const [index, seat] of seats.entries()) {
        context.register('seat', 'grand-lobby-' + index, {
          seat: {
            ...seat,
            room: 'room',
            approachYaw: seat.approachYaw ?? seat.faceYaw,
            approachDistance: seat.approachDistance ?? 0.42
          }
        });
      }

      context.register('interactable', 'grand-lobby-reception-bell', {
        action() {
          if (context.plugin('portal').room() !== 'room') return null;
          const position = player.group.position;
          if (Math.hypot(position.x - L.reception.bellX, position.z - L.reception.bellZ) > 1.3 ||
              position.y > 0.5 || player.sitState.active) return null;
          return {
            target: { x: L.reception.bellX, y: 0.98, z: L.reception.bellZ },
            name: t('lobby.bell'),
            verb: t('lobby.bell.ring'),
            reach: 1.3,
            run() {
              const current = player.group.position;
              if (context.plugin('portal').room() !== 'room' ||
                  Math.hypot(current.x - L.reception.bellX, current.z - L.reception.bellZ) > 1.3) return;
              audio.playSfx(RECEPTION_BELL_URL, {
                volume: 0.55,
                at: { x: L.reception.bellX, y: 0.91, z: L.reception.bellZ },
                shared: true
              });
            }
          };
        }
      });

      // グランドピアノ: 触ると短い旋律が鳴り、鍵が沈む。
      // ピアノ椅子に座ったまま弾けるよう seatedOk を付ける（付けないと
      // 座位中は操作候補から外れ、座って弾けない）。
      // 座っている間は MIDIキーボード／PCキーボード（A〜K）でも直接弾ける。
      const piano = L.spread.piano;
      const pianoTarget = { x: piano.x, y: 0.78, z: piano.z - 0.9 };
      const pianoKeysCenter = { x: piano.x, z: piano.z - 0.88 };
      const atPiano = () => {
        if (context.plugin('portal').room() !== 'room') return false;
        const position = player.group.position;
        return Math.hypot(position.x - pianoTarget.x, position.z - pianoTarget.z) <= 1.45 &&
          position.y <= 1.0;
      };
      const seatedAtPiano = () => atPiano() && player.sitState.active;
      // 演奏中は両手が鍵盤の上を動く。相手の画面でも同じ動きになるよう
      // avatar-action として登録し、鍵盤中心だけを params で渡す。
      // 奏者は南に座って北を向き、左腕は +x 側・右腕は -x 側にある。
      // 左手は低音側（+x）、右手は高音側（-x）を受け持ち、交差しない
      // （pianoHandOffsets が左右の間隔を保証する）。
      const pianoHands = ({ x, z, live = false }) => {
        const duration = live ? 12 : 5.4;
        let shown = null;
        let shownAt = 0;
        return {
          duration,
          blendTime: 0.25,
          showHands: true,
          face: { x, z: z + 0.4 },
          aim(time) {
            const offsets = live
              ? pianoHandOffsets(props.livePianoMidis(), time)
              : pianoMelodyHandOffsets(PIANO_MELODY, time);
            // 音が跳んでも手は滑らかに追う（再開時はその場へ）。
            if (!shown || time < shownAt) {
              shown = { ...offsets };
            } else {
              const k = 1 - Math.exp(-10 * Math.max(0, time - shownAt));
              shown.left += (offsets.left - shown.left) * k;
              shown.right += (offsets.right - shown.right) * k;
            }
            shownAt = time;
            const bob = Math.abs(Math.sin(time * 5.2)) * 0.018;
            const fade = Math.min(1, time / 0.35, Math.max(0, (duration - time) / 0.5));
            return {
              leftTarget: new THREE.Vector3(x + shown.left, 0.78 + bob, z),
              rightTarget: new THREE.Vector3(x + shown.right, 0.78 + Math.abs(Math.cos(time * 4.6)) * 0.018, z),
              leftPalm: [0, -1, 0],
              rightPalm: [0, -1, 0],
              weight: fade
            };
          },
          body: () => ({ lean: 6 })
        };
      };
      context.register('avatar-action', 'grand-lobby-piano-hands', pianoHands);
      const startPianoHands = (live) => {
        const params = { ...pianoKeysCenter, live };
        // 直接演奏中は途中で始め直さない（blend が切れて手が落ちるため）。
        if (live && player.emote?.id === 'grand-lobby-piano-hands' &&
            player.emote.t < 10.5) return;
        player.playEmote('grand-lobby-piano-hands', pianoHands(params), params);
      };

      // 直接弾く音。自分の画面では位置つきで鳴らし、周囲へは小さい
      // イベント（音高とベロシティだけ）を送って相手側で合成する。
      // 音そのもの（data URL）を共有音で送ると長すぎて届かないため。
      const pianoVoices = createPianoVoices({
        play: (note, velocity) => audio.playSfx(pianoNoteUrl(note, velocity), {
          volume: pianoVelocityVolume(velocity),
          at: { x: piano.x, y: 1.0, z: piano.z },
          shared: false
        })
      });
      const remoteVoices = new Map(); // 参加者id -> voices
      const voicesFor = (id) => {
        if (!remoteVoices.has(id)) {
          remoteVoices.set(id, createPianoVoices({
            play: (note, velocity) => audio.playSfx(pianoNoteUrl(note, velocity), {
              volume: pianoVelocityVolume(velocity),
              at: { x: piano.x, y: 1.0, z: piano.z },
              shared: false
            })
          }));
        }
        return remoteVoices.get(id);
      };
      const sendPianoEvent = (data) =>
        context.hooks.emit('multiplayer:send', 'nighthotel:piano', data);
      const liveNoteOn = (note, velocity) => {
        if (!atPiano()) return;
        context.invalidate();
        props.pressPianoKey(note, velocity);
        pianoVoices.noteOn(note, velocity);
        startPianoHands(true);
        sendPianoEvent({ type: 'noteOn', note, velocity });
      };
      const liveNoteOff = (note) => {
        props.releasePianoKey(note);
        pianoVoices.noteOff(note);
        sendPianoEvent({ type: 'noteOff', note });
      };
      const livePedal = (down) => {
        props.setPianoPedal(down);
        pianoVoices.setPedal(down);
        sendPianoEvent({ type: 'pedal', down });
      };
      context.hooks.on('multiplayer:event', (name, data, meta = {}) => {
        if (name !== 'nighthotel:piano' || !data) return;
        context.invalidate();
        const voices = voicesFor(meta.id ?? 'remote');
        if (data.type === 'noteOn' && Number.isFinite(data.note)) {
          props.pressPianoKey(data.note, data.velocity ?? 100);
          voices.noteOn(data.note, data.velocity ?? 100);
        } else if (data.type === 'noteOff' && Number.isFinite(data.note)) {
          props.releasePianoKey(data.note);
          voices.noteOff(data.note);
        } else if (data.type === 'pedal') {
          props.setPianoPedal(Boolean(data.down));
          voices.setPedal(Boolean(data.down));
        }
      });

      // MIDI接続。ピアノを操作したとき（ユーザー操作の文脈）に一度だけ試みる。
      // 使えない環境では状態だけ記録し、旋律演奏はそのまま使える。
      let midiState = { state: 'idle', inputs: [] };
      let midiConnection = null;
      let midiTried = false;
      const ensureMidi = () => {
        if (midiTried) return;
        midiTried = true;
        connectMidiInput({
          onEvent(event) {
            if (event.type === 'noteOn') liveNoteOn(event.note, event.velocity);
            else if (event.type === 'noteOff') liveNoteOff(event.note);
            else if (event.type === 'pedal' && atPiano()) livePedal(event.down);
          },
          onState(state) { midiState = state; }
        }).then((connection) => { midiConnection = connection; })
          .catch(() => { midiState = { state: 'denied', inputs: [] }; });
      };

      // PCキーボード。座っている間だけ有効（移動キーと競合させない）。
      let keyboardOctave = 4;
      const keyboardHeld = new Map(); // code -> note
      const onKeyDown = (event) => {
        if (!seatedAtPiano() || event.repeat || event.metaKey || event.ctrlKey ||
            event.altKey) return;
        const target = event.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' ||
            target.isContentEditable)) return;
        if (event.code === 'KeyZ' || event.code === 'KeyX') {
          keyboardOctave = Math.max(1, Math.min(7,
            keyboardOctave + (event.code === 'KeyX' ? 1 : -1)));
          return;
        }
        if (event.code === 'Space') {
          event.preventDefault();
          livePedal(true);
          return;
        }
        const note = pianoKeyboardNote(event.code, keyboardOctave);
        if (note === null || keyboardHeld.has(event.code)) return;
        keyboardHeld.set(event.code, note);
        liveNoteOn(note, 96);
      };
      const onKeyUp = (event) => {
        if (event.code === 'Space') {
          livePedal(false);
          return;
        }
        const note = keyboardHeld.get(event.code);
        if (note === undefined) return;
        keyboardHeld.delete(event.code);
        liveNoteOff(note);
      };
      globalThis.addEventListener?.('keydown', onKeyDown);
      globalThis.addEventListener?.('keyup', onKeyUp);
      // 座ったままピアノから離れたら、残った音と鍵を片付ける。
      context.hooks.on('frame', () => {
        if (!atPiano() && (keyboardHeld.size || props.livePianoMidis().length)) {
          for (const note of keyboardHeld.values()) liveNoteOff(note);
          keyboardHeld.clear();
          livePedal(false);
        }
      }, { active: () => false }); // 移動中は描画が続くため、これだけのために描き続けない
      context.onDispose(() => {
        globalThis.removeEventListener?.('keydown', onKeyDown);
        globalThis.removeEventListener?.('keyup', onKeyUp);
        midiConnection?.dispose();
        pianoVoices.stopAll();
        for (const voices of remoteVoices.values()) voices.stopAll();
      });

      context.register('interactable', 'grand-lobby-piano', {
        action() {
          if (!atPiano()) return null;
          return {
            target: pianoTarget,
            name: t(midiState.state === 'connected' && midiState.inputs.length ? 'lobby.pianoMidi' : 'lobby.piano'),
            verb: t('lobby.piano.play'),
            reach: 1.45,
            seatedOk: true,
            run() {
              if (!atPiano()) return;
              ensureMidi();
              if (!props.playPiano()) return;
              startPianoHands(false);
              audio.playSfx(pianoMelodyUrl(), {
                volume: 0.5,
                at: { x: piano.x, y: 1.0, z: piano.z },
                shared: true
              });
            }
          };
        }
      });

      // 地球儀: 触ると回り、慣性で減速して止まる（自分の画面だけの動き）。
      const globe = L.spread.globe;
      const globeTarget = { x: globe.x, y: L.upperY + 1.02, z: globe.z };
      context.register('interactable', 'grand-lobby-globe', {
        action() {
          if (context.plugin('portal').room() !== 'room') return null;
          const position = player.group.position;
          if (Math.hypot(position.x - globeTarget.x, position.z - globeTarget.z) > 1.25 ||
              Math.abs(position.y - L.upperY) > 0.6 || player.sitState.active) return null;
          return {
            target: globeTarget,
            name: t('lobby.globe'),
            verb: t('lobby.globe.spin'),
            reach: 1.25,
            run() {
              const current = player.group.position;
              if (context.plugin('portal').room() !== 'room' ||
                  Math.hypot(current.x - globeTarget.x, current.z - globeTarget.z) > 1.25) return;
              // 立っている側から押す向きに回す。
              props.spinGlobe(current.x <= globe.x ? 2.6 : -2.6);
            }
          };
        }
      });

      // 柱時計の針・地球儀の回転・ピアノの鍵を毎フレーム進める。
      // 動いている間はアイドル描画でもフレームを止めない。
      context.hooks.on('frame', (dt) => { updateProps(dt); }, { active: props.isAnimating });
      // ほかに動く物がないときも、秒針だけは1秒ごとに進める
      const clock = setInterval(() => {
        if (context.plugin('portal').room() === 'room') context.invalidate();
      }, 1000);
      context.onDispose(() => clearInterval(clock));
      context.hooks.filter('render:rate', (rate) =>
        props.isAnimating() ? Math.max(rate, 60) : rate);

      context.hooks.filter('floor:surface', (surface, position) =>
        context.plugin('portal').room() === 'room'
          ? surfaceAt(position.x, position.z, position.y)
          : surface
      );

      context.onDispose(() => {
        roomGroup.userData.hotelDisposed = true;
        scene.remove(roomGroup);
      });
      return { roomGroup, seats, surfaceAt, ceiling: L.ceiling };
    }
  };
}
