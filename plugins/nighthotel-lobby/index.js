import * as THREE from 'three';
import { createGrandLobby } from '../../rooms/grand-lobby/index.js';
import { GRAND_LOBBY_LAYOUT as L, isUnderGrandMezzanine } from '../../rooms/grand-lobby/layout.js';

export default function nightHotelLobby() {
  return {
    id: 'nighthotel-lobby',
    requires: ['stairs'],
    setup(context) {
      const { scene } = context.render;
      const roomGroup = new THREE.Group();
      roomGroup.name = 'night-hotel-grand-lobby';
      scene.add(roomGroup);

      const stairs = context.plugin('stairs');
      const { colliders, seats, surfaceAt } = createGrandLobby(roomGroup, stairs);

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
        ),
        seats: () => seats
      });

      context.hooks.filter('floor:surface', (surface, position) =>
        context.plugin('portal').room() === 'room'
          ? surfaceAt(position.x, position.z, position.y)
          : surface
      );

      context.onDispose(() => scene.remove(roomGroup));
      return { roomGroup, seats, surfaceAt, ceiling: L.ceiling };
    }
  };
}
