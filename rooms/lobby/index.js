import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { freezeStatic, mergeStaticMeshes } from 'metaroom/static-batch.js';
import { createHotelChandelier } from '../hotel-chandelier.js';
import { createEntrance } from '../which-shoji/entrance.js';
import { wallSpans } from '../doorway.js';
import { LOBBY_LAYOUT, isUnderUpperFloor } from './layout.js';

function canvasTexture(paint, repeatX = 1, repeatY = 1) {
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
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, direction.length(), 10),
    material
  );
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createLobby(room, stairsApi) {
  if (!stairsApi?.addStairs) throw new TypeError('Metaroom の stairs API が必要です');

  const { minX, maxX, minZ, maxZ, ceiling, upperY, upperBottom } = LOBBY_LAYOUT;
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const centreZ = (minZ + maxZ) / 2;
  const group = new THREE.Group();
  group.name = 'night-hotel-grand-lobby';
  room.add(group);

  const staticGroup = new THREE.Group();
  staticGroup.name = 'night-hotel-lobby-architecture';
  group.add(staticGroup);

  const material = (color, options = {}) => new THREE.MeshStandardMaterial({
    color, roughness: 0.78, ...options
  });
  const palette = {
    stone: material(0xffffff),
    wall: material(0xe7dfd2),
    wallShade: material(0xc9bda9),
    ceiling: material(0xddd2bf),
    walnut: material(0x493226),
    walnutLight: material(0x79583e),
    walnutDark: material(0x241b17),
    brass: material(0xc7a36a, { metalness: 0.72, roughness: 0.32 }),
    brassDark: material(0x8b6a3f, { metalness: 0.64, roughness: 0.4 }),
    emerald: material(0x1d3935),
    emeraldLight: material(0x43645a),
    burgundy: material(0x66313a),
    velvet: material(0x31564d),
    velvetLight: material(0x55796d),
    glass: material(0x243d4a, { emissive: 0x17394c, emissiveIntensity: 0.72, roughness: 0.22, metalness: 0.18 }),
    lamp: material(0xffe7c5, { emissive: 0xffbd77, emissiveIntensity: 0.72 })
  };

  palette.stone.map = canvasTexture((ctx) => {
    ctx.fillStyle = '#d6d0c4';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 34; i++) {
      ctx.strokeStyle = i % 4 === 0 ? '#f8f1e388' : '#827b7040';
      ctx.lineWidth = i % 5 === 0 ? 2 : 1;
      ctx.beginPath();
      const y = (i * 97) % 512;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(120, y - 34, 340, y + 38, 512, y - 12);
      ctx.stroke();
    }
  }, 7, 7);

  const carpetMap = canvasTexture((ctx) => {
    ctx.fillStyle = '#4c292f';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#c5a46e';
    ctx.lineWidth = 7;
    for (const inset of [16, 31, 49]) {
      ctx.strokeRect(inset, inset, 512 - inset * 2, 512 - inset * 2);
    }
    ctx.lineWidth = 2;
    for (let x = 80; x < 512; x += 112) {
      ctx.beginPath();
      ctx.moveTo(x, 52);
      ctx.lineTo(x + 28, 256);
      ctx.lineTo(x, 460);
      ctx.stroke();
    }
  }, 1, 4);
  const carpet = material(0xffffff, { map: carpetMap, roughness: 0.98 });

  const colliders = [];
  const seats = [];
  const overheadMaterials = new Map();
  const overhead = (mat) => {
    if (!overheadMaterials.has(mat)) {
      const copy = mat.clone();
      copy.userData.castShadow = false;
      overheadMaterials.set(mat, copy);
    }
    return overheadMaterials.get(mat);
  };

  const add = (geometry, x, y, z, mat, parent = staticGroup, topY = y) => {
    const mesh = new THREE.Mesh(geometry, topY > 2.45 ? overhead(mat) : mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const box = (x, y, z, w, h, d, mat, collider = null, parent = staticGroup) => {
    const mesh = add(new THREE.BoxGeometry(w, h, d), x, y, z, mat, parent, y + h / 2);
    if (collider) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        ...collider
      });
    }
    return mesh;
  };
  const soft = (x, y, z, w, h, d, mat, radius = 0.05, parent = staticGroup) =>
    add(new RoundedBoxGeometry(w, h, d, 4, radius), x, y, z, mat, parent, y + h / 2);
  const cylinder = (x, y, z, topRadius, bottomRadius, height, mat, segments = 24, parent = staticGroup) =>
    add(new THREE.CylinderGeometry(topRadius, bottomRadius, height, segments), x, y, z, mat, parent, y + height / 2);
  const wallCollider = (a, b, c, d, minY = 0, height = ceiling) => {
    colliders.push({ minX: a, maxX: b, minZ: c, maxZ: d, minY, height });
  };
  const light = (x, y, z, intensity, reach, color = 0xffd5ad) => {
    const point = new THREE.PointLight(color, intensity, reach, 2);
    point.position.set(x, y, z);
    staticGroup.add(point);
    return point;
  };

  // Floor and ceiling establish one clear, rectangular volume before furniture is added.
  box(0, -0.08, centreZ, width, 0.16, depth, palette.stone);
  box(0, ceiling + 0.08, centreZ, width, 0.16, depth, palette.ceiling);

  // A broad central carpet and a brass compass ring give the empty floor a deliberate centre.
  box(0, 0.012, 0.9, 3.0, 0.024, 10.4, carpet);
  for (const z of [-4.25, 6.05]) {
    box(0, 0.028, z, 3.08, 0.014, 0.045, palette.brass);
  }
  const floorRing = add(new THREE.TorusGeometry(2.05, 0.022, 10, 80), 0, 0.035, 1.2, palette.brass);
  floorRing.rotation.x = Math.PI / 2;
  const innerRing = add(new THREE.TorusGeometry(1.92, 0.012, 8, 72), 0, 0.036, 1.2, palette.brassDark);
  innerRing.rotation.x = Math.PI / 2;

  // Perimeter walls. The two real openings are cut through the full wall, including trim.
  const frontZ = LOBBY_LAYOUT.hotelEntry.z;
  const westX = minX + 0.05;
  const eastX = maxX - 0.05;
  const rearZ = maxZ - 0.05;

  for (const [start, end] of wallSpans(minZ, maxZ, LOBBY_LAYOUT.shojiEntry.z, LOBBY_LAYOUT.shojiEntry.width)) {
    const span = end - start;
    const z = (start + end) / 2;
    box(westX, ceiling / 2, z, 0.1, ceiling, span, palette.wall);
    wallCollider(minX, minX + 0.1, start, end);
    box(minX + 0.16, 0.55, z, 0.08, 1.08, span, palette.walnut);
    box(minX + 0.21, 0.56, z, 0.035, 0.78, Math.max(0.1, span - 0.2), palette.emerald);
  }
  const shoji = LOBBY_LAYOUT.shojiEntry;
  box(westX, (shoji.height + ceiling) / 2, shoji.z,
    0.1, ceiling - shoji.height, shoji.width, palette.wall);
  wallCollider(minX, minX + 0.1, shoji.z - shoji.width / 2, shoji.z + shoji.width / 2,
    shoji.height, ceiling);

  // East wall is a quiet night-facing window wall. Glass is backed by a solid collision wall.
  box(eastX, ceiling / 2, centreZ, 0.1, ceiling, depth, palette.wall);
  wallCollider(maxX - 0.1, maxX, minZ, maxZ);
  for (const z of [-4.6, -1.2, 2.2, 5.6, 8.8]) {
    box(maxX - 0.18, 2.45, z, 0.045, 4.25, 2.2, palette.walnut);
    box(maxX - 0.215, 2.45, z, 0.035, 3.94, 1.88, palette.glass);
    box(maxX - 0.24, 2.45, z, 0.025, 0.04, 1.88, palette.brass);
    box(maxX - 0.24, 2.45, z, 0.025, 3.94, 0.04, palette.brass);
    light(maxX - 0.55, 2.9, z, 0.55, 3.0, 0x8fc1d3);
  }

  // Rear wall and reception feature panel.
  box(0, ceiling / 2, rearZ, width, ceiling, 0.1, palette.wall);
  wallCollider(minX, maxX, maxZ - 0.1, maxZ);
  box(-2.65, 3.0, maxZ - 0.16, 6.1, 4.95, 0.08, palette.walnut);
  box(-2.65, 3.0, maxZ - 0.22, 5.7, 4.55, 0.045, palette.emerald);
  for (const x of [-5.3, -4.0, -2.65, -1.3, 0.0]) {
    box(x, 3.0, maxZ - 0.27, 0.045, 4.35, 0.045, palette.brassDark);
  }
  box(-2.65, 0.52, maxZ - 0.28, 5.9, 0.11, 0.07, palette.brass);
  box(-2.65, 5.23, maxZ - 0.28, 5.9, 0.11, 0.07, palette.brass);

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 320;
  const signContext = signCanvas.getContext('2d');
  signContext.textAlign = 'center';
  signContext.fillStyle = '#e9d1a0';
  signContext.font = '600 88px Georgia, serif';
  signContext.fillText('NIGHT HOTEL', 512, 132);
  signContext.fillStyle = '#eee5d6';
  signContext.font = '28px Georgia, serif';
  signContext.fillText('A QUIET PLACE ABOVE THE CITY', 512, 210);
  const signMap = new THREE.CanvasTexture(signCanvas);
  signMap.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.45, 1.42),
    new THREE.MeshBasicMaterial({ map: signMap, transparent: true, side: THREE.DoubleSide, toneMapped: false })
  );
  sign.position.set(-2.65, 3.1, maxZ - 0.31);
  staticGroup.add(sign);

  // The front wall remains open only at the hotel portal.
  const hotel = LOBBY_LAYOUT.hotelEntry;
  const doorMin = hotel.x - hotel.width / 2;
  const doorMax = hotel.x + hotel.width / 2;
  for (const [start, end] of [[minX, doorMin], [doorMax, maxX]]) {
    const span = end - start;
    const x = (start + end) / 2;
    box(x, ceiling / 2, frontZ, span, ceiling, 0.1, palette.wall);
    wallCollider(start, end, minZ, minZ + 0.1);
    box(x, 0.54, frontZ + 0.08, span, 1.08, 0.12, palette.walnut);
  }
  box(hotel.x, (hotel.height + ceiling) / 2, frontZ,
    hotel.width, ceiling - hotel.height, 0.1, palette.wall);
  wallCollider(doorMin, doorMax, minZ, minZ + 0.1, hotel.height, ceiling);
  for (const x of [doorMin + 0.13, doorMax - 0.13]) {
    box(x, 1.62, frontZ + 0.14, 0.19, 3.24, 0.25, palette.walnut);
    box(x, 1.62, frontZ + 0.28, 0.045, 3.12, 0.035, palette.brass);
  }
  box(hotel.x, 3.18, frontZ + 0.14, hotel.width + 0.12, 0.17, 0.25, palette.walnut);
  box(hotel.x, 3.18, frontZ + 0.28, hotel.width - 0.15, 0.045, 0.035, palette.brass);

  // Which Shoji remains a live, movable doorway and is not merged into static geometry.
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
    wood: palette.walnut,
    paper: palette.wall,
    pale: palette.brass,
    cloth: palette.burgundy,
    beyond: palette.walnutDark
  });
  entrance.root.name = 'which-shoji-grand-lobby-entrance';
  entrance.root.position.set(minX + 0.015, 0, shoji.z);
  entrance.root.rotation.y = Math.PI / 2;
  entrance.root.userData.entrance = entrance;

  // A low, wide reception desk sits to the left of the open central route.
  box(-2.6, 0.53, 7.88, 4.6, 1.06, 1.12, palette.walnut,
    { minY: 0, height: 1.12 });
  box(-2.6, 1.10, 7.88, 4.78, 0.12, 1.22, palette.brass);
  soft(-2.6, 1.18, 7.88, 4.68, 0.065, 1.15, palette.wall, 0.035);
  box(-2.6, 0.55, 7.295, 4.1, 0.78, 0.035, palette.emerald);
  box(-2.6, 0.55, 7.265, 3.8, 0.65, 0.025, palette.walnutDark);
  for (const x of [-4.0, -2.6, -1.2]) {
    box(x, 0.55, 7.24, 0.028, 0.55, 0.025, palette.brass);
  }
  // Guest book and bell, kept small enough that the counter remains readable.
  box(-3.85, 1.225, 7.9, 0.48, 0.035, 0.34, palette.burgundy);
  box(-3.85, 1.25, 7.9, 0.42, 0.018, 0.29, palette.wall);
  cylinder(-1.35, 1.23, 7.75, 0.075, 0.075, 0.035, palette.brass);
  add(new THREE.SphereGeometry(0.045, 16, 12), -1.35, 1.28, 7.75, palette.lamp);
  cylinder(-0.95, 1.29, 8.05, 0.12, 0.16, 0.24, palette.emerald, 20);
  soft(-0.95, 1.48, 8.05, 0.30, 0.12, 0.30, palette.lamp, 0.045);
  light(-0.95, 1.56, 8.05, 0.35, 2.0);

  // A single calm lounge zone is tucked against the west wall, away from both door routes.
  const lounge = new THREE.Group();
  lounge.position.set(-6.7, 0, 4.15);
  lounge.rotation.y = Math.PI / 2;
  staticGroup.add(lounge);
  const loungePart = (geometry, x, y, z, mat) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    lounge.add(mesh);
    return mesh;
  };
  loungePart(new THREE.BoxGeometry(1.9, 0.34, 0.92), 0, 0.34, 0, palette.walnut);
  loungePart(new RoundedBoxGeometry(1.82, 0.16, 0.84, 4, 0.06), 0, 0.56, 0.08, palette.velvet);
  loungePart(new RoundedBoxGeometry(1.9, 0.76, 0.18, 4, 0.05), 0, 0.90, -0.36, palette.velvet);
  for (const x of [-0.82, 0.82]) {
    loungePart(new RoundedBoxGeometry(0.20, 0.42, 0.84, 4, 0.05), x, 0.59, 0, palette.velvetLight);
    loungePart(new THREE.BoxGeometry(0.075, 0.24, 0.075), x, 0.15, -0.31, palette.walnutDark);
    loungePart(new THREE.BoxGeometry(0.075, 0.24, 0.075), x, 0.15, 0.31, palette.walnutDark);
  }
  colliders.push({
    minX: -7.35, maxX: -6.05, minZ: 3.0, maxZ: 5.3,
    minY: 0, height: 1.30
  });
  seats.push(
    { id: 'lobby-sofa-left', x: -6.76, wz: 3.72, seatY: 0.64, faceYaw: Math.PI / 2 },
    { id: 'lobby-sofa-right', x: -6.76, wz: 4.58, seatY: 0.64, faceYaw: Math.PI / 2 }
  );

  // The small round table is outside the Shoji approach and the central aisle.
  cylinder(-5.35, 0.43, 4.15, 0.34, 0.34, 0.07, palette.brass);
  cylinder(-5.35, 0.23, 4.15, 0.08, 0.11, 0.34, palette.walnut);
  cylinder(-5.35, 0.07, 4.15, 0.28, 0.28, 0.08, palette.walnutDark);
  colliders.push({
    minX: -5.7, maxX: -5.0, minZ: 3.75, maxZ: 4.55,
    minY: 0, height: 0.52
  });

  // One substantial planter adds scale at the back of the lounge without narrowing circulation.
  cylinder(-8.15, 0.28, 9.05, 0.29, 0.32, 0.54, palette.walnut);
  cylinder(-8.15, 0.56, 9.05, 0.31, 0.31, 0.05, palette.brass);
  colliders.push({
    minX: -8.55, maxX: -7.75, minZ: 8.6, maxZ: 9.5,
    minY: 0, height: 0.62
  });
  for (let index = 0; index < 8; index++) {
    const angle = index / 8 * Math.PI * 2;
    const leaf = add(new THREE.ConeGeometry(0.12, 0.9, 7),
      -8.15 + Math.cos(angle) * 0.19, 1.08, 9.05 + Math.sin(angle) * 0.19, palette.emeraldLight);
    leaf.rotation.z = Math.cos(angle) * 0.24;
    leaf.rotation.x = Math.sin(angle) * 0.24;
  }

  // Upper level is an L-shaped gallery only: the reception and main atrium stay open to the roof.
  for (const area of LOBBY_LAYOUT.upperFloors) {
    const w = area.maxX - area.minX;
    const d = area.maxZ - area.minZ;
    const x = (area.minX + area.maxX) / 2;
    const z = (area.minZ + area.maxZ) / 2;
    box(x, upperY - 0.11, z, w, 0.22, d, palette.walnut,
      { id: area.id, minY: upperBottom, height: upperY, topY: upperY });
    box(x, upperY - 0.015, z, w - 0.06, 0.025, d - 0.06, palette.walnutLight);
  }

  const railing = (start, end, posts) => {
    addRail(staticGroup, new THREE.Vector3(...start), new THREE.Vector3(...end), 0.045, palette.brass);
    for (const [x, z] of posts) {
      addRail(staticGroup,
        new THREE.Vector3(x, upperY, z),
        new THREE.Vector3(x, upperY + 1.02, z),
        0.028, palette.brassDark);
    }
    const minRailX = Math.min(start[0], end[0]) - 0.05;
    const maxRailX = Math.max(start[0], end[0]) + 0.05;
    const minRailZ = Math.min(start[2], end[2]) - 0.05;
    const maxRailZ = Math.max(start[2], end[2]) + 0.05;
    wallCollider(minRailX, maxRailX, minRailZ, maxRailZ, upperBottom, upperY + 1.02);
  };

  const galleryX = LOBBY_LAYOUT.upperFloors.find((area) => area.id === 'east-gallery').minX;
  const galleryZ = LOBBY_LAYOUT.upperFloors.find((area) => area.id === 'rear-gallery').minZ;
  const eastPosts = [];
  for (let z = 0.35; z <= 8.35; z += 1.0) eastPosts.push([galleryX, z]);
  railing([galleryX, upperY + 1.02, 0.1], [galleryX, upperY + 1.02, galleryZ], eastPosts);
  const rearPosts = [];
  for (let x = 4.25; x <= galleryX - 0.2; x += 0.85) rearPosts.push([x, galleryZ]);
  railing([4.1, upperY + 1.02, galleryZ], [galleryX, upperY + 1.02, galleryZ], rearPosts);

  const landing = LOBBY_LAYOUT.staircase.landing;
  const landingPosts = [];
  for (let z = landing.minZ + 0.18; z <= landing.maxZ - 0.1; z += 0.72) {
    landingPosts.push([landing.minX, z]);
  }
  railing(
    [landing.minX, upperY + 1.02, landing.minZ],
    [landing.minX, upperY + 1.02, landing.maxZ],
    landingPosts
  );
  const rearLandingPosts = [];
  for (let x = landing.minX + 0.2; x < landing.maxX - 0.1; x += 0.8) {
    rearLandingPosts.push([x, landing.maxZ]);
  }
  railing(
    [landing.minX, upperY + 1.02, landing.maxZ],
    [landing.maxX, upperY + 1.02, landing.maxZ],
    rearLandingPosts
  );

  // The official Metaroom stair API supplies both tread meshes and world-space movement supports.
  const stair = stairsApi.addStairs(group, {
    height: LOBBY_LAYOUT.staircase.height,
    width: LOBBY_LAYOUT.staircase.width,
    tread: LOBBY_LAYOUT.staircase.tread,
    position: LOBBY_LAYOUT.staircase.position,
    yaw: LOBBY_LAYOUT.staircase.yaw,
    railing: 'both',
    materials: {
      body: palette.walnutDark,
      tread: palette.walnutLight,
      rail: palette.brass
    }
  });
  colliders.push(...stair.colliders);

  // Warm ceiling details frame the chandelier but do not intrude into the walkable volume.
  for (const x of [-7.5, -3.8, 0, 3.8, 7.5]) {
    box(x, ceiling - 0.16, centreZ, 0.075, 0.10, depth - 0.3, palette.walnutLight);
  }
  for (const z of [-6.0, -2.2, 1.6, 5.4, 9.3]) {
    box(0, ceiling - 0.16, z, width - 0.3, 0.10, 0.075, palette.walnutLight);
  }
  createHotelChandelier(staticGroup, {
    x: 0,
    y: 5.15,
    z: 1.2,
    ceiling,
    scale: 1.28,
    metalMaterial: palette.brass,
    shadeMaterial: palette.lamp
  });
  for (const x of [-7.3, -3.0, 1.2, 6.2]) {
    light(x, 5.45, -2.2, 1.7, 5.4);
  }
  for (const z of [1.4, 4.8, 8.2]) {
    light(7.9, upperY + 0.45, z, 0.9, 3.0, 0xffd8a8);
  }
  light(-2.6, 3.85, maxZ - 0.7, 1.1, 4.0);

  // Only fixed architecture is batched. The sliding Shoji and native staircase stay independent.
  freezeStatic([staticGroup]);
  mergeStaticMeshes([staticGroup], new Set());

  const surfaceAt = (x, z, y = 0) => {
    if (y > upperBottom && isUnderUpperFloor({ x, z })) return 'wood';
    return Math.abs(x) < 1.52 && z > -6.0 && z < 6.15 ? 'carpet' : 'stone';
  };

  return { colliders, seats, surfaceAt, ceiling, upperY, isUnderUpperFloor, stair };
}
