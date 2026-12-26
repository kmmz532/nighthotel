import * as THREE from 'three';
import { RECEPTION_BELL_URL } from './bell-sound.js';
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

      const { colliders, seats, surfaceAt, cameraCutaway } = createGrandLobby(roomGroup);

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
                volume: 0.8,
                at: { x: L.reception.bellX, y: 0.91, z: L.reception.bellZ },
                shared: true
              });
            }
          };
        }
      });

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
