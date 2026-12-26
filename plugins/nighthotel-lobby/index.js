import * as THREE from 'three';
import { RECEPTION_BELL_URL } from './bell-sound.js';
import { PIANO_URL } from './piano-sound.js';
import { createGrandLobby } from '../../rooms/grand-lobby/index.js';
import {
  GRAND_LOBBY_LAYOUT as L, isUnderGrandMezzanine, isWalkableSupport
} from '../../rooms/grand-lobby/layout.js';

export default function nightHotelLobby() {
  return {
    id: 'nighthotel-lobby',
    requires: ['stairs', 'audio'],
    setup(context) {
      const { scene } = context.render;
      const { player } = context;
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
            name: '受付ベル',
            verb: '鳴らす',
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
      const piano = L.spread.piano;
      const pianoTarget = { x: piano.x, y: 0.78, z: piano.z - 0.9 };
      // 演奏中は両手が鍵盤の上を動く。相手の画面でも同じ動きになるよう
      // avatar-action として登録し、鍵盤中心だけを params で渡す。
      const pianoHands = ({ x, z }) => ({
        duration: 5.4,
        blendTime: 0.25,
        showHands: true,
        face: { x, z: z + 0.4 },
        aim(time) {
          const sway = Math.sin(time * 2.1) * 0.09;
          const bob = Math.abs(Math.sin(time * 5.2)) * 0.018;
          const fade = Math.min(1, time / 0.35, Math.max(0, (5.4 - time) / 0.5));
          return {
            leftTarget: new THREE.Vector3(x - 0.27 + sway, 0.78 + bob, z),
            rightTarget: new THREE.Vector3(x + 0.27 - sway, 0.78 + Math.abs(Math.cos(time * 4.6)) * 0.018, z),
            leftPalm: [0, -1, 0],
            rightPalm: [0, -1, 0],
            weight: fade
          };
        },
        body: () => ({ lean: 6 })
      });
      context.register('avatar-action', 'grand-lobby-piano-hands', pianoHands);
      context.register('interactable', 'grand-lobby-piano', {
        action() {
          if (context.plugin('portal').room() !== 'room') return null;
          const position = player.group.position;
          if (Math.hypot(position.x - pianoTarget.x, position.z - pianoTarget.z) > 1.45 ||
              position.y > 1.0) return null;
          return {
            target: pianoTarget,
            name: 'グランドピアノ',
            verb: '弾く',
            reach: 1.45,
            seatedOk: true,
            run() {
              const current = player.group.position;
              if (context.plugin('portal').room() !== 'room' ||
                  Math.hypot(current.x - pianoTarget.x, current.z - pianoTarget.z) > 1.45) return;
              if (!props.playPiano()) return;
              // 鍵盤は椅子の正面（ピアノ中心から南へ約0.88m、高さ0.74m）。
              const keys = { x: piano.x, z: piano.z - 0.88 };
              player.playEmote('grand-lobby-piano-hands', pianoHands(keys), keys);
              audio.playSfx(PIANO_URL, {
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
            name: '地球儀',
            verb: '回す',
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
      context.hooks.on('frame', (dt) => { updateProps(dt); });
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
