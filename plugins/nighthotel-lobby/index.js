import * as THREE from 'three';
import { createGrandLobby } from '../../rooms/grand-lobby/index.js';
import { GRAND_LOBBY_LAYOUT as L, isUnderGrandMezzanine } from '../../rooms/grand-lobby/layout.js';

export default function nightHotelLobby() {
  return {
    id: 'nighthotel-lobby',
    requires: ['stairs'],
    setup(context) {
      const { scene } = context.render;
      const { player } = context;
      const roomGroup = new THREE.Group();
      roomGroup.name = 'night-hotel-grand-lobby';
      scene.add(roomGroup);

      const stairs = context.plugin('stairs');
      const { colliders, seats, surfaceAt, bell } = createGrandLobby(roomGroup, stairs);

      context.register('room', 'room', {
        avatarCollision: 'soft',
        bounds: { minX: L.minX, maxX: L.maxX, minZ: L.minZ, maxZ: L.maxZ },
        camera: {
          bounds: {
            minX: L.minX,
            maxX: L.maxX,
            minZ: L.minZ - 0.75,
            maxZ: L.maxZ
          }
        },
        ceilingAt: (position) =>
          isUnderGrandMezzanine(position) && position.y < L.upperBottom
            ? L.upperBottom
            : L.ceiling,
        group: roomGroup,
        colliders: () => colliders,
        supports: () => colliders.filter((collider) =>
          collider.topY !== undefined && !collider.id?.startsWith('stairs-rail-')
        )
      });

      // Metaroomの座席はRoom.seatsではなくseatレジストリへ登録する。
      for (const [index, seat] of seats.entries()) {
        context.register('seat', 'grand-lobby-' + index, {
          seat: {
            ...seat,
            room: 'room',
            approachYaw: seat.approachYaw ?? seat.faceYaw,
            approachDistance: seat.approachDistance ?? 0.72
          }
        });
      }

      let bellPulse = 0;
      context.register('interactable', 'grand-lobby-reception-bell', {
        action() {
          if (context.plugin('portal').room() !== 'room') return null;
          const position = player.group.position;
          const distance = Math.hypot(position.x - 1.1, position.z - 8.48);
          if (distance > 1.3 || position.y > 0.5 || player.sitState.active) return null;
          return {
            target: { x: 1.1, y: 1.5, z: 8.48 },
            name: '受付ベル',
            verb: '鳴らす',
            reach: 1.3,
            run() {
              const current = player.group.position;
              if (context.plugin('portal').room() !== 'room' ||
                  Math.hypot(current.x - 1.1, current.z - 8.48) > 1.3) return;
              bellPulse = 0.42;
              context.ui.showToast('チリン♪');
            }
          };
        }
      });

      context.hooks.on('frame', (dt) => {
        if (bellPulse <= 0) {
          bell.rotation.z = 0;
          return;
        }
        const elapsed = 0.42 - bellPulse;
        bell.rotation.z = Math.sin(elapsed * 48) * 0.16 * Math.max(0, bellPulse / 0.42);
        bellPulse = Math.max(0, bellPulse - dt);
      });
      context.hooks.filter('render:rate', (rate) =>
        bellPulse > 0 ? Math.max(rate, 60) : rate
      );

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
