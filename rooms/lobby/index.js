import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { freezeStatic, mergeStaticMeshes } from 'metaroom/static-batch.js';
import { createHotelChandelier } from '../hotel-chandelier.js';
import { createEntrance } from '../which-shoji/entrance.js';
import { wallSpans } from '../doorway.js';
import { LOBBY_LAYOUT, isUnderUpperFloor } from './layout.js';

function texture(paint, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  return map;
}

function addRail(parent, start, end, radius, material) {
  const direction = end.clone().sub(start);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 10), material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createLobby(room, half = LOBBY_LAYOUT.half, ceiling = LOBBY_LAYOUT.ceiling, stairsApi) {
  if (!stairsApi?.addStairs) throw new TypeError('Metaroom の stairs API が必要です');
  const group = new THREE.Group();
  group.name = 'hotel-reception-lobby';
  room.add(group);

  // Fixed architecture is batched; the native staircase stays a separate group.
  const staticGroup = new THREE.Group();
  staticGroup.name = 'hotel-lobby-static-architecture';
  group.add(staticGroup);

  const upperY = LOBBY_LAYOUT.upperY;
  const upperBottom = LOBBY_LAYOUT.upperBottom;
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({
    color, roughness: 0.82, ...options
  });
  const palette = {
    floor: material(0xffffff),
    wall: material(0xe3d8c8),
    wallLight: material(0xf2e9dc),
    walnut: material(0x3c2a21),
    walnutLight: material(0x76543b),
    walnutDark: material(0x251b17),
    brass: material(0xc39c5d, { metalness: 0.7, roughness: 0.34 }),
    brassDark: material(0x89683b, { metalness: 0.62, roughness: 0.42 }),
    emerald: material(0x25453d),
    emeraldLight: material(0x4c6b5e),
    burgundy: material(0x713640),
    upholstery: material(0x31564b),
    upholsteryLight: material(0x557568),
    goldGlow: material(0xffe4bb, { emissive: 0xffb969, emissiveIntensity: 0.58 })
  };

  palette.floor.map = texture((ctx) => {
    ctx.fillStyle = '#d7cdbd';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 38; i++) {
      ctx.strokeStyle = i % 4 === 0 ? '#f8f0e299' : '#91877733';
      ctx.lineWidth = i % 5 === 0 ? 2 : 1;
      ctx.beginPath();
      const y = (i * 89) % 512;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(130, y - 28, 340, y + 34, 512, y - 10);
      ctx.stroke();
    }
  }, 3, 3);
  const runnerMap = texture((ctx) => {
    ctx.fillStyle = '#632f39';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#c7a66f';
    ctx.lineWidth = 5;
    for (const inset of [14, 28, 45]) {
      ctx.strokeRect(inset, inset, 512 - inset * 2, 512 - inset * 2);
    }
    ctx.lineWidth = 2;
    for (let x = 72; x < 512; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 20, 256);
      ctx.lineTo(x, 448);
      ctx.stroke();
    }
    ctx.fillStyle = '#d7bd8955';
    for (let y = 84; y < 512; y += 112) {
      for (let x = 84; x < 512; x += 112) {
        ctx.beginPath();
        ctx.moveTo(x, y - 12);
        ctx.lineTo(x + 12, y);
        ctx.lineTo(x, y + 12);
        ctx.lineTo(x - 12, y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }, 1, 5);
  const runnerMaterial = material(0xffffff, { map: runnerMap, roughness: 0.96 });
  const loungeRugMaterial = material(0xffffff, { map: runnerMap, roughness: 0.96 });

  const colliders = [];
  const seats = [];
  const add = (geometry, x, y, z, mat, parent = staticGroup) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (x, y, z, w, h, d, mat, collider = null, parent = staticGroup) => {
    const mesh = add(new THREE.BoxGeometry(w, h, d), x, y, z, mat, parent);
    if (collider) colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minZ: z - d / 2, maxZ: z + d / 2,
      ...collider
    });
    return mesh;
  };
  const soft = (x, y, z, w, h, d, mat, radius = 0.045) =>
    add(new RoundedBoxGeometry(w, h, d, 3, radius), x, y, z, mat);
  const cylinder = (x, y, z, topRadius, bottomRadius, height, mat, segments = 24) =>
    add(new THREE.CylinderGeometry(topRadius, bottomRadius, height, segments), x, y, z, mat);
  const wallCollider = (minX, maxX, minZ, maxZ, minY = 0, height = ceiling) =>
    colliders.push({ minX, maxX, minZ, maxZ, minY, height });
  const light = (x, y, z, intensity, reach, color = 0xffd5a0) => {
    const point = new THREE.PointLight(color, intensity, reach, 2);
    point.position.set(x, y, z);
    staticGroup.add(point);
    return point;
  };

  // Open entrance hall. Only the walls and furniture have collision; decorative trim does not.
  box(0, -0.055, 0, half * 2, 0.11, half * 2, palette.floor);
  box(0, ceiling + 0.06, 0, half * 2, 0.12, half * 2, palette.wallLight);

  // Rear wall behind the reception counter.
  box(0, ceiling / 2, half - 0.045, half * 2, ceiling, 0.09, palette.wall);
  wallCollider(-half, half, half - 0.11, half);
  box(0, 0.22, half - 0.12, half * 2 - 0.2, 0.26, 0.16, palette.walnut);
  box(0, 0.37, half - 0.17, 8.2, 0.055, 0.06, palette.brass);
  box(0, 2.65, half - 0.14, 8.3, 3.05, 0.06, palette.emerald);
  box(0, 1.12, half - 0.18, 8.3, 0.09, 0.07, palette.walnut);
  box(0, 4.16, half - 0.18, 8.3, 0.09, 0.07, palette.walnut);
  for (const x of [-4.0, -2.7, 2.7, 4.0]) {
    box(x, 2.65, half - 0.19, 0.045, 2.95, 0.05, palette.brass);
  }
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 256;
  const signContext = signCanvas.getContext('2d');
  signContext.textAlign = 'center';
  signContext.fillStyle = '#e7c995';
  signContext.font = '600 92px Georgia, serif';
  signContext.fillText('NIGHT HOTEL', 512, 112);
  signContext.fillStyle = '#f2e5d1';
  signContext.font = '28px Georgia, serif';
  signContext.fillText('RECEPTION  ·  WELCOME', 512, 190);
  const signMap = new THREE.CanvasTexture(signCanvas);
  signMap.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.02),
    new THREE.MeshBasicMaterial({ map: signMap, transparent: true, side: THREE.DoubleSide, toneMapped: false }));
  sign.position.set(0, 2.68, half - 0.235);
  staticGroup.add(sign);
  const crest = add(new THREE.TorusGeometry(0.27, 0.025, 10, 40), -2.35, 2.68, half - 0.23, palette.brass);
  crest.rotation.x = Math.PI / 2;
  box(-2.35, 2.68, half - 0.25, 0.035, 0.52, 0.035, palette.brass);
  box(-2.35, 2.68, half - 0.25, 0.34, 0.035, 0.035, palette.brass);

  // West wall: split around the real Which Shoji doorway.
  const shoji = LOBBY_LAYOUT.shojiEntry;
  const westX = -half + 0.045;
  for (const [start, end] of wallSpans(-half, half, shoji.z, shoji.width)) {
    const centre = (start + end) / 2;
    const length = end - start;
    box(westX, ceiling / 2, centre, 0.09, ceiling, length, palette.wall);
    wallCollider(-half, -half + 0.09, start, end);
    box(-half + 0.14, 0.46, centre, 0.09, 0.9, length, palette.walnut);
    box(-half + 0.19, 0.47, centre, 0.025, 0.68, Math.max(0.15, length - 0.22), palette.emerald);
  }
  box(westX, (shoji.height + ceiling) / 2, shoji.z, 0.09, ceiling - shoji.height, shoji.width, palette.wall);
  wallCollider(-half, -half + 0.09, shoji.z - shoji.width / 2, shoji.z + shoji.width / 2,
    shoji.height, ceiling);

  // East wall is continuous; evenly spaced panels and sconces keep it calm rather than cluttered.
  box(half - 0.045, ceiling / 2, 0, 0.09, ceiling, half * 2, palette.wall);
  wallCollider(half - 0.09, half, -half, half);
  for (const z of [-4.8, -2.3, 0.5, 3.2, 5.7]) {
    box(half - 0.13, 1.16, z, 0.04, 1.48, 1.25, palette.walnutLight);
    box(half - 0.16, 1.16, z, 0.035, 1.30, 1.07, palette.emerald);
    box(half - 0.21, 2.05, z, 0.08, 0.30, 0.16, palette.brass);
    soft(half - 0.30, 2.05, z, 0.08, 0.20, 0.11, palette.goldGlow, 0.02);
    light(half - 0.43, 2.10, z, 1.05, 3.1);
  }

  // Front wall contains the full-width Hotel doorway. The opening aligns with the return spawn.
  const frontZ = -half + 0.045;
  const hotel = LOBBY_LAYOUT.hotelEntry;
  const doorMin = hotel.x - hotel.width / 2;
  const doorMax = hotel.x + hotel.width / 2;
  for (const [start, end] of [[-half, doorMin], [doorMax, half]]) {
    const width = end - start;
    const centre = (start + end) / 2;
    box(centre, ceiling / 2, frontZ, width, ceiling, 0.09, palette.wall);
    wallCollider(start, end, -half, -half + 0.09);
    box(centre, 0.50, frontZ + 0.09, width, 0.98, 0.13, palette.walnut);
  }
  box(hotel.x, (hotel.height + ceiling) / 2, frontZ,
    hotel.width, ceiling - hotel.height, 0.09, palette.wall);
  wallCollider(doorMin, doorMax, -half, -half + 0.09, hotel.height, ceiling);
  for (const x of [doorMin + 0.16, doorMax - 0.16]) {
    box(x, 1.42, frontZ + 0.15, 0.18, 2.84, 0.25, palette.walnut);
    box(x, 2.88, frontZ + 0.15, 0.30, 0.10, 0.34, palette.brass);
  }
  box(hotel.x, 2.86, frontZ + 0.15, hotel.width - 0.25, 0.13, 0.28, palette.walnut);
  box(hotel.x, 2.77, frontZ + 0.15, hotel.width - 0.42, 0.025, 0.30, palette.brass);

  // Which Shoji's original sliding door and curtain remain at the west opening.
  const entrance = createEntrance(group, {
    box(parent, mat, x, y, z, w, h, d) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    },
    mesh(parent, geometry, mat, x, y, z) {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    },
    wood: palette.walnut, paper: palette.wallLight, pale: palette.brass,
    cloth: palette.burgundy, beyond: palette.walnutDark
  });
  entrance.root.name = 'which-shoji-lobby-entrance';
  entrance.root.position.set(-half + 0.015, 0, shoji.z);
  entrance.root.rotation.y = Math.PI / 2;
  entrance.root.userData.entrance = entrance;

  // Reception is the visual focus. Guests approach its public side along the open runner.
  box(0, 0.47, 5.10, 3.75, 0.94, 0.92, palette.walnut,
    { minY: 0, height: 1.0 });
  box(0, 0.99, 5.10, 3.95, 0.12, 1.08, palette.brass);
  soft(0, 1.065, 5.10, 3.86, 0.06, 1.00, palette.wallLight, 0.025);
  box(0, 0.48, 4.615, 3.40, 0.68, 0.04, palette.emerald);
  box(0, 0.48, 4.585, 3.20, 0.53, 0.025, palette.walnut);
  for (const x of [-1.15, 0, 1.15]) {
    box(x, 0.48, 4.56, 0.025, 0.43, 0.02, palette.brass);
    box(x, 0.25, 4.56, 0.52, 0.025, 0.02, palette.brass);
    box(x, 0.70, 4.56, 0.52, 0.025, 0.02, palette.brass);
  }
  // Ledger, bell, desk lamp and a little greenery on top of the counter.
  box(-1.08, 1.105, 5.14, 0.44, 0.035, 0.28, palette.burgundy);
  box(-1.08, 1.13, 5.14, 0.38, 0.018, 0.23, palette.wallLight);
  cylinder(0.88, 1.115, 5.08, 0.075, 0.075, 0.035, palette.brass, 24);
  add(new THREE.SphereGeometry(0.045, 16, 12), 0.88, 1.16, 5.08, palette.goldGlow);
  cylinder(1.35, 1.17, 5.15, 0.13, 0.17, 0.25, palette.emerald, 20);
  soft(1.35, 1.36, 5.15, 0.32, 0.13, 0.32, palette.goldGlow, 0.06);
  light(1.35, 1.42, 5.15, 0.45, 2.5, 0xffca86);

  // Matched lounge chairs sit to either side of the runner, not in the route to either door.
  const chair = (x, z, facing = 0) => {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = facing;
    staticGroup.add(root);
    const part = (geometry, px, py, pz, mat) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(px, py, pz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    };
    part(new THREE.BoxGeometry(0.92, 0.30, 0.86), 0, 0.34, 0, palette.walnut);
    part(new RoundedBoxGeometry(0.82, 0.16, 0.74, 3, 0.06), 0, 0.55, 0.02, palette.upholstery);
    part(new RoundedBoxGeometry(0.86, 0.82, 0.17, 3, 0.055), 0, 0.90, -0.33, palette.upholstery);
    for (const dx of [-0.40, 0.40]) {
      part(new RoundedBoxGeometry(0.14, 0.42, 0.73, 3, 0.04), dx, 0.59, 0, palette.upholsteryLight);
      part(new THREE.BoxGeometry(0.07, 0.22, 0.07), dx, 0.13, -0.30, palette.walnutDark);
      part(new THREE.BoxGeometry(0.07, 0.22, 0.07), dx, 0.13, 0.30, palette.walnutDark);
    }
    colliders.push({
      minX: x - 0.50, maxX: x + 0.50,
      minZ: z - 0.48, maxZ: z + 0.48,
      minY: 0, height: 1.32, topY: 0.63
    });
    seats.push({ x, z, wz: z, seatY: 0.63, floorY: 0, faceYaw: facing });
  };
  const sideTable = (x, z) => {
    cylinder(x, 0.44, z, 0.30, 0.30, 0.075, palette.brass);
    cylinder(x, 0.24, z, 0.075, 0.105, 0.34, palette.walnut);
    cylinder(x, 0.07, z, 0.26, 0.26, 0.08, palette.walnutDark);
    colliders.push({
      minX: x - 0.30, maxX: x + 0.30, minZ: z - 0.30, maxZ: z + 0.30,
      round: true, minY: 0, height: 0.50, topY: 0.50
    });
  };
  for (const x of [-3.85, 3.85]) {
    box(x, 0.012, 2.35, 2.10, 0.024, 1.70, loungeRugMaterial);
    box(x, 0.027, 2.35, 1.96, 0.014, 1.56, palette.burgundy);
    box(x, 0.037, 2.35, 1.84, 0.012, 1.44, palette.walnutLight);
  }
  chair(-3.85, 2.35);
  chair(3.85, 2.35);
  sideTable(-3.85, 0.88);
  sideTable(3.85, 0.88);

  // Planters are pushed into the rear corners, well outside the main circulation routes.
  const planter = (x, z) => {
    cylinder(x, 0.25, z, 0.25, 0.28, 0.48, palette.walnut);
    cylinder(x, 0.50, z, 0.26, 0.26, 0.045, palette.brass);
    colliders.push({
      minX: x - 0.30, maxX: x + 0.30, minZ: z - 0.30, maxZ: z + 0.30,
      minY: 0, height: 0.55
    });
    for (let index = 0; index < 7; index++) {
      const angle = index / 7 * Math.PI * 2;
      const leaf = add(new THREE.ConeGeometry(0.10, 0.76, 7),
        x + Math.cos(angle) * 0.18, 0.97, z + Math.sin(angle) * 0.18, palette.emeraldLight);
      leaf.rotation.z = Math.cos(angle) * 0.22;
      leaf.rotation.x = Math.sin(angle) * 0.22;
    }
  };
  planter(-6.55, 4.55);
  planter(6.55, 4.55);

  // Runner defines the direct path from the hotel door to the reception desk.
  box(0, 0.012, -1.32, 2.55, 0.024, 11.0, runnerMaterial);
  for (const x of [-1.26, 1.26]) {
    box(x, 0.027, -1.32, 0.035, 0.016, 10.94, palette.brass);
  }
  // A separate threshold mat makes the entrance read as a deliberate arrival point.
  box(hotel.x, 0.014, -6.75, 3.7, 0.028, 1.08, loungeRugMaterial);

  // Two upper galleries and a rear bridge. The stairwell itself remains open to the ceiling.
  const upperAreas = LOBBY_LAYOUT.upperFloors.filter((area) => area.id !== 'stair-landing');
  for (const area of upperAreas) {
    const width = area.maxX - area.minX;
    const depth = area.maxZ - area.minZ;
    const x = (area.minX + area.maxX) / 2;
    const z = (area.minZ + area.maxZ) / 2;
    box(x, upperY - 0.09, z, width, 0.18, depth, palette.walnut,
      { minY: upperBottom, height: upperY, topY: upperY });
  }
  // Inner rails overlook the atrium. Side-wall edges remain open for sight lines, not walking.
  const rail = (start, end, baseY = upperY) => {
    addRail(staticGroup, new THREE.Vector3(...start), new THREE.Vector3(...end), 0.045, palette.brass);
    const minX = Math.min(start[0], end[0]) - 0.05;
    const maxX = Math.max(start[0], end[0]) + 0.05;
    const minZ = Math.min(start[2], end[2]) - 0.05;
    const maxZ = Math.max(start[2], end[2]) + 0.05;
    wallCollider(minX, maxX, minZ, maxZ, upperBottom, baseY + 1.02);
  };
  for (const x of [-5.25, 6.0]) {
    const zStart = x < 0 ? -5.45 : 1.35;
    rail([x, upperY + 0.98, zStart], [x, upperY + 0.98, 5.48]);
    for (let z = zStart; z <= 5.4; z += 1.35) {
      addRail(staticGroup, new THREE.Vector3(x, upperY, z), new THREE.Vector3(x, upperY + 0.98, z),
        0.035, palette.brassDark);
    }
  }
  rail([-7.2, upperY + 0.98, 5.45], [7.2, upperY + 0.98, 5.45]);
  for (let x = -7.1; x <= 7.1; x += 1.4) {
    addRail(staticGroup, new THREE.Vector3(x, upperY, 5.45),
      new THREE.Vector3(x, upperY + 0.98, 5.45), 0.035, palette.brassDark);
  }

  // Metaroom's native stair builder computes a safe number of risers (<= 12 cm)
  // and returns the same world-space polygons used by the movement/support system.
  const stair = stairsApi.addStairs(group, {
    height: LOBBY_LAYOUT.staircase.height,
    width: LOBBY_LAYOUT.staircase.width,
    tread: LOBBY_LAYOUT.staircase.tread,
    position: LOBBY_LAYOUT.staircase.position,
    yaw: LOBBY_LAYOUT.staircase.yaw,
    railing: 'both',
    materials: {
      body: palette.walnut,
      tread: palette.walnutLight,
      rail: palette.brass
    }
  });
  colliders.push(...stair.colliders);

  // The landing starts exactly at the top edge of the final tread and overlaps
  // the east gallery, making the upper-floor connection physically continuous.
  const landing = LOBBY_LAYOUT.staircase.landing;
  box(
    LOBBY_LAYOUT.staircase.position[0],
    upperY - 0.09,
    landing.centerZ,
    landing.width,
    0.18,
    landing.depth,
    palette.walnutLight,
    { minY: upperBottom, height: upperY, topY: upperY }
  );

  // A small upper-floor reading area; it sits beyond the stair landing and keeps the route open.
  for (const x of [-2.8, 0.0, 2.8]) {
    box(x, upperY + 0.20, 6.35, 0.72, 0.40, 0.58, palette.walnut);
    soft(x, upperY + 0.47, 6.31, 0.64, 0.14, 0.50, palette.upholstery);
    colliders.push({
      minX: x - 0.40, maxX: x + 0.40, minZ: 6.02, maxZ: 6.68,
      minY: upperY, height: upperY + 0.74, topY: upperY + 0.54
    });
    seats.push({ x, z: 6.25, wz: 6.25, seatY: upperY + 0.55, floorY: upperY, faceYaw: Math.PI });
  }

  // A few warm light sources define the hierarchy: chandelier first, then wall and desk lights.
  createHotelChandelier(staticGroup, {
    x: 0, y: 5.05, z: -0.30, ceiling,
    scale: 1.08, metalMaterial: palette.brass, shadeMaterial: palette.goldGlow
  });
  for (const x of [-4.2, 4.2]) {
    box(x, ceiling - 0.18, 0.0, 0.64, 0.035, 0.64, palette.brass);
    const shade = add(new THREE.SphereGeometry(0.105, 18, 12), x, ceiling - 0.34, 0, palette.goldGlow);
    shade.scale.y = 0.55;
    light(x, ceiling - 0.48, 0, 1.8, 4.2);
  }
  for (const z of [-4.6, -1.0, 2.8, 5.1]) {
    light(-half + 0.45, 2.0, z, 0.8, 2.7);
  }

  // Batch only fixed architecture. Stair walking animation is handled by Metaroom's gait system.
  freezeStatic([staticGroup]);
  mergeStaticMeshes([staticGroup], new Set());

  const surfaceAt = (x, z, y = 0) => {
    if (y > upperBottom) return 'wood';
    return Math.abs(x) < 1.30 && z > -6.85 && z < 4.20 ? 'carpet' : 'stone';
  };
  return { colliders, seats, surfaceAt, stair, ceiling, upperY, isUnderUpperFloor };
}
