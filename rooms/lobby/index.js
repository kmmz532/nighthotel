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
    new THREE.CylinderGeometry(radius, radius, direction.length(), 12),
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
    marble: material(0xffffff),
    wall: material(0xe9dfd0),
    wallLight: material(0xf7efe3),
    walnut: material(0x3b281f),
    walnutLight: material(0x76533a),
    walnutDark: material(0x241915),
    brass: material(0xc6a266, { metalness: 0.72, roughness: 0.32 }),
    brassDark: material(0x89683e, { metalness: 0.62, roughness: 0.42 }),
    emerald: material(0x24483f),
    emeraldLight: material(0x45695c),
    burgundy: material(0x71323c),
    carpet: material(0xffffff),
    upholstery: material(0x31574b),
    upholsteryLight: material(0x557769),
    glow: material(0xffe7bd, { emissive: 0xffbd72, emissiveIntensity: 0.5 }),
    glass: material(0x4f6970, { metalness: 0.16, roughness: 0.28 })
  };

  palette.marble.map = canvasTexture((ctx) => {
    ctx.fillStyle = '#d9d1c5';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26; i++) {
      const y = (i * 83) % 512;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(115, y - 36, 320, y + 44, 512, y - 18);
      ctx.strokeStyle = i % 3 === 0 ? '#a59a8b55' : '#f8f2e899';
      ctx.lineWidth = i % 4 === 0 ? 3 : 1;
      ctx.stroke();
    }
  }, 12, 12);

  const carpetMap = canvasTexture((ctx) => {
    ctx.fillStyle = '#642f3a';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#c9aa73';
    ctx.lineWidth = 5;
    for (const inset of [16, 31, 50]) {
      ctx.strokeRect(inset, inset, 512 - inset * 2, 512 - inset * 2);
    }
    ctx.lineWidth = 2;
    for (let x = 74; x < 512; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 52);
      ctx.lineTo(x + 18, 256);
      ctx.lineTo(x, 460);
      ctx.stroke();
    }
    for (let y = 88; y < 512; y += 112) {
      for (let x = 88; x < 512; x += 112) {
        ctx.beginPath();
        ctx.moveTo(x, y - 11);
        ctx.lineTo(x + 11, y);
        ctx.lineTo(x, y + 11);
        ctx.lineTo(x - 11, y);
        ctx.closePath();
        ctx.fillStyle = '#e0c99566';
        ctx.fill();
      }
    }
  }, 1, 7);
  palette.carpet.map = carpetMap;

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
    if (collider) {
      colliders.push({
        minX: x - w / 2, maxX: x + w / 2,
        minZ: z - d / 2, maxZ: z + d / 2,
        ...collider
      });
    }
    return mesh;
  };
  const soft = (x, y, z, w, h, d, mat, radius = 0.055, parent = staticGroup) =>
    add(new RoundedBoxGeometry(w, h, d, 4, radius), x, y, z, mat, parent);
  const cylinder = (x, y, z, top, bottom, h, mat, segments = 28, parent = staticGroup) =>
    add(new THREE.CylinderGeometry(top, bottom, h, segments), x, y, z, mat, parent);
  const wallCollider = (a, b, c, d, minY = 0, height = ceiling) => {
    colliders.push({ minX: a, maxX: b, minZ: c, maxZ: d, minY, height });
  };
  const light = (x, y, z, intensity, reach, color = 0xffd9ad) => {
    const point = new THREE.PointLight(color, intensity, reach, 2);
    point.position.set(x, y, z);
    staticGroup.add(point);
    return point;
  };

  // Floor and ceiling define one coherent room volume.
  box(0, -0.09, centreZ, width, 0.18, depth, palette.marble);
  box(0, ceiling + 0.08, centreZ, width, 0.16, depth, palette.wallLight);

  // The main arrival axis stays wide and completely free of furniture.
  box(0, 0.018, -1.45, 4.9, 0.035, 18.4, palette.carpet);
  for (const x of [-2.38, 2.38]) {
    box(x, 0.042, -1.45, 0.045, 0.018, 18.22, palette.brass);
  }
  box(0, 0.022, -10.7, 7.2, 0.04, 1.55, palette.carpet);
  box(0, 0.022, 8.2, 7.2, 0.04, 1.25, palette.carpet);

  // A floor medallion anchors the centre of the tall atrium.
  cylinder(0, 0.025, -0.55, 3.0, 3.0, 0.035, palette.walnutDark, 64);
  cylinder(0, 0.05, -0.55, 2.88, 2.88, 0.018, palette.brass, 64);
  cylinder(0, 0.065, -0.55, 2.72, 2.72, 0.018, palette.emerald, 64);
  cylinder(0, 0.08, -0.55, 2.55, 2.55, 0.018, palette.wallLight, 64);
  const medallion = add(new THREE.TorusGeometry(2.36, 0.025, 10, 64), 0, 0.095, -0.55, palette.brass);
  medallion.rotation.x = Math.PI / 2;

  // Rear wall and reception feature wall.
  box(0, ceiling / 2, maxZ - 0.07, width, ceiling, 0.14, palette.wall);
  wallCollider(minX, maxX, maxZ - 0.14, maxZ);
  box(0, 0.34, maxZ - 0.20, width - 0.2, 0.68, 0.22, palette.walnut);
  box(0, 0.72, maxZ - 0.31, width - 0.28, 0.06, 0.04, palette.brass);
  box(0, 4.15, maxZ - 0.18, 8.6, 5.2, 0.08, palette.walnutDark);
  box(0, 4.15, maxZ - 0.24, 8.25, 4.86, 0.05, palette.emerald);
  for (const x of [-3.45, -2.3, -1.15, 0, 1.15, 2.3, 3.45]) {
    box(x, 4.15, maxZ - 0.28, 0.035, 4.62, 0.03, palette.brass);
  }

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 300;
  const signContext = signCanvas.getContext('2d');
  signContext.textAlign = 'center';
  signContext.fillStyle = '#e9d1a0';
  signContext.font = '600 86px Georgia, serif';
  signContext.fillText('NIGHT HOTEL', 512, 125);
  signContext.fillStyle = '#f3e9d9';
  signContext.font = '28px Georgia, serif';
  signContext.fillText('WELCOME  ·  RECEPTION', 512, 205);
  const signMap = new THREE.CanvasTexture(signCanvas);
  signMap.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 1.4),
    new THREE.MeshBasicMaterial({ map: signMap, transparent: true, side: THREE.DoubleSide, toneMapped: false })
  );
  sign.position.set(0, 5.15, maxZ - 0.32);
  sign.rotation.y = Math.PI;
  staticGroup.add(sign);

  // The west wall is split around the original, animated Which Shoji entrance.
  const shoji = LOBBY_LAYOUT.shojiEntry;
  const westX = minX + 0.07;
  for (const [start, end] of wallSpans(minZ, maxZ, shoji.z, shoji.width)) {
    if (end <= start) continue;
    const span = end - start;
    const z = (start + end) / 2;
    box(westX, ceiling / 2, z, 0.14, ceiling, span, palette.wall);
    wallCollider(minX, minX + 0.14, start, end);
    box(minX + 0.21, 0.36, z, 0.12, 0.72, span, palette.walnut);
    box(minX + 0.29, 0.75, z, 0.035, 0.06, span, palette.brass);
  }
  box(westX, (shoji.height + ceiling) / 2, shoji.z,
    0.14, ceiling - shoji.height, shoji.width, palette.wall);
  wallCollider(minX, minX + 0.14,
    shoji.z - shoji.width / 2, shoji.z + shoji.width / 2, shoji.height, ceiling);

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
  entrance.root.name = 'which-shoji-grand-lobby-entrance';
  entrance.root.position.set(minX + 0.015, 0, shoji.z);
  entrance.root.rotation.y = Math.PI / 2;
  entrance.root.userData.entrance = entrance;

  // The east wall becomes a quiet window wall with repeated brass frames.
  const eastX = maxX - 0.07;
  box(eastX, ceiling / 2, centreZ, 0.14, ceiling, depth, palette.wall);
  wallCollider(maxX - 0.14, maxX, minZ, maxZ);
  for (const z of [-8.6, -4.4, -0.2, 4.0, 8.2]) {
    box(maxX - 0.20, 2.55, z, 0.08, 4.65, 2.55, palette.walnut);
    box(maxX - 0.25, 2.55, z, 0.035, 4.36, 2.27, palette.glass);
    box(maxX - 0.29, 2.55, z, 0.035, 0.045, 2.27, palette.brass);
    for (const dz of [-1.08, 1.08]) {
      box(maxX - 0.29, 2.55, z + dz, 0.035, 4.34, 0.045, palette.brass);
    }
    light(maxX - 0.52, 3.0, z, 0.8, 3.4, 0x9bbccc);
  }

  // The front wall has one generous centred hotel entrance.
  const hotel = LOBBY_LAYOUT.hotelEntry;
  const frontZ = minZ + 0.07;
  const doorMin = hotel.x - hotel.width / 2;
  const doorMax = hotel.x + hotel.width / 2;
  for (const [start, end] of [[minX, doorMin], [doorMax, maxX]]) {
    if (end <= start) continue;
    const span = end - start;
    const x = (start + end) / 2;
    box(x, ceiling / 2, frontZ, span, ceiling, 0.14, palette.wall);
    wallCollider(start, end, minZ, minZ + 0.14);
    box(x, 0.36, frontZ + 0.13, span, 0.72, 0.20, palette.walnut);
  }
  box(hotel.x, (hotel.height + ceiling) / 2, frontZ,
    hotel.width, ceiling - hotel.height, 0.14, palette.wall);
  wallCollider(doorMin, doorMax, minZ, minZ + 0.14, hotel.height, ceiling);
  for (const x of [doorMin + 0.15, doorMax - 0.15]) {
    box(x, hotel.height / 2, frontZ + 0.18, 0.23, hotel.height, 0.34, palette.walnut);
    box(x, hotel.height / 2, frontZ + 0.38, 0.065, hotel.height - 0.16, 0.07, palette.brass);
  }
  box(hotel.x, hotel.height + 0.13, frontZ + 0.17, hotel.width + 0.28, 0.26, 0.38, palette.walnut);
  box(hotel.x, hotel.height + 0.27, frontZ + 0.19, hotel.width - 0.04, 0.04, 0.40, palette.brass);

  // Reception has its own rear zone, outside the direct arrival route.
  box(0, 0.62, 9.55, 6.5, 1.24, 1.2, palette.walnut,
    { minY: 0, height: 1.30, topY: 1.24 });
  soft(0, 1.28, 9.55, 6.68, 0.16, 1.34, palette.brass, 0.035);
  soft(0, 1.38, 9.55, 6.42, 0.09, 1.2, palette.wallLight, 0.035);
  box(0, 0.64, 8.93, 5.9, 0.82, 0.045, palette.emerald);
  box(0, 0.64, 8.90, 5.65, 0.68, 0.028, palette.walnutDark);
  for (const x of [-2.1, -0.7, 0.7, 2.1]) {
    box(x, 0.64, 8.87, 0.035, 0.58, 0.025, palette.brass);
  }
  box(-1.95, 1.47, 9.48, 0.62, 0.035, 0.36, palette.burgundy);
  box(-1.95, 1.50, 9.48, 0.54, 0.018, 0.30, palette.wallLight);
  cylinder(1.25, 1.47, 9.36, 0.09, 0.09, 0.04, palette.brass, 24);
  add(new THREE.SphereGeometry(0.05, 16, 12), 1.25, 1.53, 9.36, palette.glow);
  cylinder(2.05, 1.58, 9.54, 0.15, 0.18, 0.24, palette.emerald, 24);
  soft(2.05, 1.77, 9.54, 0.38, 0.12, 0.34, palette.glow, 0.05);
  light(2.05, 1.83, 9.54, 0.48, 2.8);

  // Four quiet seating groups occupy alcoves to either side of the central route.
  const sofa = (x, z, facing) => {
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
    part(new THREE.BoxGeometry(2.65, 0.32, 1.10), 0, 0.32, 0, palette.walnut);
    part(new RoundedBoxGeometry(2.48, 0.18, 0.94, 4, 0.07), 0, 0.57, 0.04, palette.upholstery);
    part(new RoundedBoxGeometry(2.52, 0.78, 0.20, 4, 0.06), 0, 0.94, -0.43, palette.upholstery);
    for (const side of [-1, 1]) {
      part(new RoundedBoxGeometry(0.20, 0.44, 0.98, 4, 0.05),
        side * 1.22, 0.61, 0, palette.upholsteryLight);
      for (const dz of [-0.38, 0.38]) {
        part(new THREE.BoxGeometry(0.08, 0.25, 0.08),
          side * 1.15, 0.14, dz, palette.walnutDark);
      }
    }
    colliders.push({
      minX: x - 0.70, maxX: x + 0.70,
      minZ: z - 1.45, maxZ: z + 1.45,
      minY: 0, height: 1.32, topY: 0.66
    });
    seats.push(
      { x, z: z - 0.58, wz: z - 0.58, seatY: 0.66, floorY: 0, faceYaw: facing },
      { x, z: z + 0.58, wz: z + 0.58, seatY: 0.66, floorY: 0, faceYaw: facing }
    );
  };
  const sideTable = (x, z) => {
    cylinder(x, 0.44, z, 0.34, 0.34, 0.08, palette.brass);
    cylinder(x, 0.24, z, 0.09, 0.12, 0.34, palette.walnut);
    cylinder(x, 0.07, z, 0.29, 0.29, 0.08, palette.walnutDark);
    colliders.push({
      minX: x - 0.45, maxX: x + 0.45,
      minZ: z - 0.45, maxZ: z + 0.45,
      minY: 0, height: 0.52, topY: 0.50
    });
  };
  for (const x of [-5.4, 5.4]) {
    const facing = x < 0 ? -Math.PI / 2 : Math.PI / 2;
    for (const z of [-4.7, 1.7]) {
      sofa(x, z, facing);
      sideTable(x + (x < 0 ? 1.45 : -1.45), z);
      box(x, 0.018, z, 2.25, 0.035, 3.5, palette.carpet);
      box(x, 0.04, z, 2.12, 0.018, 3.36, palette.burgundy);
    }
  }

  // Four tall columns mark the transition between the atrium and the side lounges.
  const column = (x, z) => {
    box(x, 0.17, z, 0.92, 0.34, 0.92, palette.walnutDark);
    box(x, 0.37, z, 0.82, 0.08, 0.82, palette.brass);
    cylinder(x, 2.05, z, 0.30, 0.34, 3.25, palette.wallLight, 24);
    cylinder(x, 0.72, z, 0.40, 0.40, 0.12, palette.brass, 24);
    cylinder(x, 3.72, z, 0.40, 0.40, 0.16, palette.brass, 24);
    box(x, 3.92, z, 0.94, 0.24, 0.94, palette.walnutLight);
    wallCollider(x - 0.48, x + 0.48, z - 0.48, z + 0.48, 0, 4.1);
  };
  for (const x of [-4.25, 4.25]) {
    column(x, -8.25);
    column(x, 7.2);
  }

  // Planters soften the corners without narrowing the entrance or stair approaches.
  const planter = (x, z) => {
    cylinder(x, 0.28, z, 0.42, 0.48, 0.54, palette.walnutDark, 28);
    cylinder(x, 0.57, z, 0.46, 0.46, 0.055, palette.brass, 28);
    colliders.push({
      minX: x - 0.62, maxX: x + 0.62,
      minZ: z - 0.62, maxZ: z + 0.62,
      minY: 0, height: 0.65
    });
    for (let i = 0; i < 9; i++) {
      const angle = i / 9 * Math.PI * 2;
      const leaf = add(new THREE.ConeGeometry(0.15, 1.25, 8),
        x + Math.cos(angle) * 0.28, 1.22, z + Math.sin(angle) * 0.28, palette.emeraldLight);
      leaf.rotation.z = Math.cos(angle) * 0.24;
      leaf.rotation.x = Math.sin(angle) * 0.24;
    }
  };
  planter(-10.65, -10.2);
  planter(10.65, -10.2);
  planter(-10.65, 9.65);
  planter(10.65, 9.65);

  // Upper side galleries and their stair landings create a real walkable balcony.
  for (const area of LOBBY_LAYOUT.upperFloors) {
    const w = area.maxX - area.minX;
    const d = area.maxZ - area.minZ;
    const x = (area.minX + area.maxX) / 2;
    const z = (area.minZ + area.maxZ) / 2;
    box(x, upperY - 0.10, z, w, 0.20, d, palette.walnutDark,
      { id: area.id, minY: upperBottom, height: upperY, topY: upperY });
    box(x, upperY + 0.012, z, w - 0.06, 0.026, d - 0.06, palette.walnutLight);
    box(x, upperY + 0.03, z, w - 0.28, 0.012, d - 0.28, palette.wallLight);
  }

  const galleryRail = (start, end, postPoints) => {
    addRail(staticGroup, new THREE.Vector3(...start),
      new THREE.Vector3(...end), 0.06, palette.brass);
    for (const [x, z] of postPoints) {
      addRail(staticGroup, new THREE.Vector3(x, upperY, z),
        new THREE.Vector3(x, upperY + 1.02, z), 0.032, palette.brassDark);
    }
    const minRailX = Math.min(start[0], end[0]) - 0.05;
    const maxRailX = Math.max(start[0], end[0]) + 0.05;
    const minRailZ = Math.min(start[2], end[2]) - 0.05;
    const maxRailZ = Math.max(start[2], end[2]) + 0.05;
    wallCollider(minRailX, maxRailX, minRailZ, maxRailZ, upperBottom, upperY + 1.02);
  };

  // Inner edges are guarded, but the openings from each landing into its side gallery stay open.
  for (const sign of [-1, 1]) {
    const galleryEdge = sign * 10.05;
    const landingInnerEdge = sign * 6.25;
    const postList = (x, from, to) => {
      const list = [];
      for (let z = from + 0.15; z < to; z += 0.95) list.push([x, z]);
      return list;
    };
    galleryRail(
      [galleryEdge, upperY + 1.02, -10.25],
      [galleryEdge, upperY + 1.02, 0.82],
      postList(galleryEdge, -10.25, 0.82)
    );
    galleryRail(
      [galleryEdge, upperY + 1.02, 3.18],
      [galleryEdge, upperY + 1.02, 9.42],
      postList(galleryEdge, 3.18, 9.42)
    );
    galleryRail(
      [landingInnerEdge, upperY + 1.02, 0.95],
      [landingInnerEdge, upperY + 1.02, 3.05],
      postList(landingInnerEdge, 0.95, 3.05)
    );
    const farEdge = 3.05;
    const xPosts = [];
    for (let x = sign * 10.05 + (sign < 0 ? 0.2 : -0.2);
      sign < 0 ? x <= sign * 6.25 : x >= sign * 6.25;
      x += sign < 0 ? 0.85 : -0.85) {
      xPosts.push([x, farEdge]);
    }
    galleryRail(
      [sign < 0 ? -10.05 : 6.25, upperY + 1.02, farEdge],
      [sign < 0 ? -6.25 : 10.05, upperY + 1.02, farEdge],
      xPosts
    );
  }

  const rearPosts = [];
  for (let x = -8.9; x <= 8.9; x += 1.0) rearPosts.push([x, 9.5]);
  galleryRail(
    [-9.0, upperY + 1.02, 9.5],
    [9.0, upperY + 1.02, 9.5],
    rearPosts
  );

  // Both stair flights are supplied by Metaroom; its step polygons drive collision and gait.
  const stairs = [];
  for (const plan of LOBBY_LAYOUT.staircases) {
    const stair = stairsApi.addStairs(group, {
      height: plan.height,
      width: plan.width,
      tread: plan.tread,
      position: plan.position,
      yaw: plan.yaw,
      railing: 'both',
      materials: {
        body: palette.walnutDark,
        tread: palette.walnutLight,
        rail: palette.brass
      }
    });
    stairs.push(stair);
    colliders.push(...stair.colliders);
  }

  // Four upper reading benches give the galleries a destination beyond the stairs.
  const galleryBench = (x, z) => {
    box(x, upperY + 0.28, z, 1.65, 0.42, 0.68, palette.walnut,
      { minY: upperY, height: upperY + 0.56, topY: upperY + 0.49 });
    soft(x, upperY + 0.53, z, 1.54, 0.12, 0.62, palette.upholstery, 0.05);
    seats.push({ x, z, wz: z, seatY: upperY + 0.60, floorY: upperY, faceYaw: Math.PI });
  };
  galleryBench(-10.9, 7.1);
  galleryBench(10.9, 7.1);
  galleryBench(-5.6, 10.65);
  galleryBench(5.6, 10.65);

  // Ceiling beams and three chandeliers reinforce the building's scale.
  for (const x of [-8.9, -4.45, 0, 4.45, 8.9]) {
    box(x, ceiling - 0.17, centreZ, 0.10, 0.14, depth - 0.30, palette.walnutLight);
  }
  for (const z of [-8.9, -4.45, 0, 4.45, 8.9]) {
    box(0, ceiling - 0.17, z, width - 0.30, 0.14, 0.10, palette.walnutLight);
  }
  createHotelChandelier(staticGroup, {
    x: 0, y: 7.45, z: -0.35, ceiling,
    scale: 1.7, metalMaterial: palette.brass, shadeMaterial: palette.glow
  });
  for (const x of [-5.2, 5.2]) {
    createHotelChandelier(staticGroup, {
      x, y: 6.85, z: -0.35, ceiling,
      scale: 0.88, metalMaterial: palette.brass, shadeMaterial: palette.glow
    });
  }
  for (const z of [-8.2, -3.2, 2.8, 8.0]) {
    light(minX + 0.5, 3.0, z, 0.9, 3.7);
    light(maxX - 0.5, 3.0, z, 0.9, 3.7);
  }
  light(0, 4.0, 11.1, 1.0, 5.0);

  // Only fixed architecture is batched. The moving Shoji and native stairs stay independent.
  freezeStatic([staticGroup]);
  mergeStaticMeshes([staticGroup], new Set());

  const surfaceAt = (x, z, y = 0) => {
    if (y > upperBottom && isUnderUpperFloor({ x, z })) return 'wood';
    return Math.abs(x) < 2.42 && z > -10.5 && z < 8.0 ? 'carpet' : 'stone';
  };

  return {
    colliders, seats, surfaceAt, ceiling, upperY, isUnderUpperFloor,
    stairs, stair: stairs[0]
  };
}
