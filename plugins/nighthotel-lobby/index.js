import * as THREE from 'three';
import { createLobby } from '../../rooms/lobby/index.js';

const HALF = 7.5;
const CEILING = 5.8;

export default function nightHotelLobby() {
  return {
    id: 'nighthotel-lobby',
    setup(context) {
      const { scene } = context.render;
      const roomGroup = new THREE.Group();
      roomGroup.name = 'nighthotel-lobby';
      scene.add(roomGroup);

      const { colliders, seats, surfaceAt } = createLobby(roomGroup, HALF, CEILING);
      context.register('room', 'room', {
        avatarCollision: 'soft',
        bounds: { minX: -HALF, maxX: HALF, minZ: -HALF, maxZ: HALF },
        ceilingAt: position => (position.x < -4.36 || position.x > 5.80 || position.z > 4.88) && position.y < 2.74 ? 2.74 : CEILING,
        group: roomGroup,
        camera: { bounds: { minX: -HALF, maxX: HALF, minZ: -HALF - 0.65, maxZ: HALF } },
        colliders: () => colliders,
        supports: () => colliders.filter((box) => box.topY !== undefined)
      });

      context.hooks.filter('floor:surface', (surface, { x, z }) =>
        context.plugin('portal').room() === 'room' ? surfaceAt(x, z) : surface
      );

      return { roomGroup, seats, surfaceAt, ceiling: CEILING };
    }
  };
}
