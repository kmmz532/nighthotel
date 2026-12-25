import * as THREE from 'three';
import { createLobby } from '../../rooms/lobby/index.js';
import { LOBBY_LAYOUT, isUnderUpperFloor } from '../../rooms/lobby/layout.js';

export default function nightHotelLobby() {
  return {
    id: 'nighthotel-lobby',
    requires: ['stairs'],
    setup(context) {
      const { scene } = context.render;
      const roomGroup = new THREE.Group();
      roomGroup.name = 'nighthotel-lobby';
      scene.add(roomGroup);

      const stairs = context.plugin('stairs');
      const { colliders, seats, surfaceAt } = createLobby(roomGroup, stairs);
      context.register('room', 'room', {
        avatarCollision: 'soft',
        bounds: {
          minX: LOBBY_LAYOUT.minX,
          maxX: LOBBY_LAYOUT.maxX,
          minZ: LOBBY_LAYOUT.minZ,
          maxZ: LOBBY_LAYOUT.maxZ
        },
        ceilingAt: (position) =>
          isUnderUpperFloor(position) && position.y < LOBBY_LAYOUT.upperBottom
            ? LOBBY_LAYOUT.upperBottom
            : LOBBY_LAYOUT.ceiling,
        group: roomGroup,
        camera: {
          bounds: {
            minX: LOBBY_LAYOUT.minX,
            maxX: LOBBY_LAYOUT.maxX,
            minZ: LOBBY_LAYOUT.minZ - 0.75,
            maxZ: LOBBY_LAYOUT.maxZ
          }
        },
        colliders: () => colliders,
        supports: () => colliders.filter((box) =>
          box.topY !== undefined && !box.id?.startsWith('stairs-rail-')
        ),
        seats: () => seats
      });

      context.hooks.filter('floor:surface', (surface, position) =>
        context.plugin('portal').room() === 'room'
          ? surfaceAt(position.x, position.z, position.y)
          : surface
      );

      context.onDispose(() => scene.remove(roomGroup));
      return { roomGroup, seats, surfaceAt, ceiling: LOBBY_LAYOUT.ceiling };
    }
  };
}
