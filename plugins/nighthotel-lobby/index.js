import * as THREE from 'three';
import { createLobby } from '../../rooms/lobby/index.js';
import { LOBBY_LAYOUT, isUnderUpperFloor } from '../../rooms/lobby/layout.js';

const { half: HALF, ceiling: CEILING, upperBottom } = LOBBY_LAYOUT;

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
      const { colliders, seats, surfaceAt, stair } = createLobby(roomGroup, HALF, CEILING, stairs);
      context.register('room', 'room', {
        avatarCollision: 'soft',
        bounds: { minX: -HALF, maxX: HALF, minZ: -HALF, maxZ: HALF },
        ceilingAt: position => isUnderUpperFloor(position) && position.y < upperBottom ? upperBottom : CEILING,
        group: roomGroup,
        camera: { bounds: { minX: -HALF, maxX: HALF, minZ: -HALF - 0.65, maxZ: HALF } },
        colliders: () => colliders,
        supports: () => colliders.filter((box) => box.topY !== undefined && !box.id?.startsWith('stairs-rail-'))
      });

      context.hooks.filter('floor:surface', (surface, position) =>
        context.plugin('portal').room() === 'room'
          ? surfaceAt(position.x, position.z, position.y)
          : surface
      );

      context.onDispose(() => {
        scene.remove(roomGroup);
      });
      return { roomGroup, seats, surfaceAt, ceiling: CEILING, stair };
    }
  };
}
