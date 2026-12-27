import * as THREE from 'three';
import en_us from './lang/en_us.json' with { type: 'json' };
import ja_jp from './lang/ja_jp.json' with { type: 'json' };
import { RECEPTION_BELL_URL } from './bell-sound.js';
import { GLOBE_SPIN_URL } from './globe-sound.js';
import { GLOBE_HAND_SECONDS, globeHandSweep } from '../../rooms/grand-lobby/props-motion.js';
// ピアノとMIDIは metaroom の標準プラグイン。script版の modules には
// 'metaroom/plugins/piano' 等が無いため、入口export（'metaroom'）から取る。
import { midiPlugin, pianoPlugin } from 'metaroom';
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

      const { colliders, seats, surfaceAt, cameraCutaway, props, updateProps, piano } =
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

      // グランドピアノ: 造形は grand-lobby が createGrandPiano で置き、
      // 操作（旋律・seatedOk・両手）・MIDI/PCキーでの直接演奏・音高の
      // 共有（'piano:note'）は標準の pianoPlugin に任せる。
      // MIDI入力も標準プラグインをこのプラグインの子として登録する
      // （許可要求はピアノを操作したときに遅延され、未対応でも落ちない）。
      context.use(midiPlugin());
      // 描画の起床（音符・相手の演奏での invalidate）と、鍵が動いている
      // 間だけ frame を有効にする active 宣言は pianoPlugin 側が持つ。
      context.use(pianoPlugin({
        id: 'grand-lobby-piano',
        piano,
        activeWhen: (ctx) => ctx.plugin('portal').room() === 'room',
        audio: (ctx) => ctx.plugin('audio', { optional: true }),
        name: () => t('lobby.piano'),
        verb: () => t('lobby.piano.play')
      }));

      // 地球儀: 手でなぞって回し、慣性で減速して止まる（自分の画面だけの動き）。
      // 手の動きは avatar-action として登録するので相手の画面でも見える。
      const globe = L.spread.globe;
      const globeTarget = { x: globe.x, y: L.upperY + 1.02, z: globe.z };
      const globeHandDef = ({ direction = 1, from = [globe.x - 1, globe.z] } = {}) => ({
        duration: GLOBE_HAND_SECONDS,
        blendTime: 0.18,
        showHands: true,
        face: { x: globeTarget.x, z: globeTarget.z },
        aim(time) {
          const sweep = globeHandSweep({
            center: globeTarget, from: { x: from[0], z: from[1] }, direction, time
          });
          return {
            rightTarget: new THREE.Vector3(sweep.target.x, sweep.target.y, sweep.target.z),
            rightPalm: sweep.palm,
            weight: sweep.weight
          };
        },
        body: () => ({ lean: 5 })
      });
      context.register('avatar-action', 'grand-lobby-globe-hand', globeHandDef);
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
              // 立っている側から押す向きに回し、手でなぞる動きと擦過音を付ける。
              const direction = current.x <= globe.x ? 1 : -1;
              const velocity = props.spinGlobe(direction * 2.6);
              const params = { direction, from: [current.x, current.z] };
              player.playEmote?.('grand-lobby-globe-hand', globeHandDef(params), params);
              audio.playSfx(GLOBE_SPIN_URL, {
                volume: Math.min(0.18, 0.08 + Math.abs(velocity) * 0.02),
                at: globeTarget,
                shared: false
              });
              context.invalidate?.();
            }
          };
        }
      });

      // 柱時計の針と地球儀の回転を毎フレーム進める（ピアノの鍵は pianoPlugin 側）。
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
