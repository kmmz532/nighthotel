import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { freezeStatic, mergeStaticMeshes } from 'metaroom/static-batch.js';
import { createEntrance } from '../which-shoji/entrance.js';
import { wallSpans } from '../doorway.js';
import { GRAND_LOBBY_LAYOUT as L, isUnderGrandMezzanine } from './layout.js';

function makeTexture(paint, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  paint(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

function rod(parent, a, b, radius, material, segments = 12) {
  const direction = b.clone().sub(a);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, direction.length(), segments),
    material
  );
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function positionCollider(x, z, width, depth, minY = 0, height = 2) {
  return {
    minX: x - width / 2,
    maxX: x + width / 2,
    minZ: z - depth / 2,
    maxZ: z + depth / 2,
    minY,
    height
  };
}

export function createGrandLobby(roomGroup, stairsApi) {
  if (!stairsApi?.addStairs) throw new TypeError('Metaroom の stairs API が必要です');

  const root = new THREE.Group();
  root.name = 'night-hotel-new-grand-lobby';
  roomGroup.add(root);

  const architecture = new THREE.Group();
  architecture.name = 'grand-lobby-static-architecture';
  root.add(architecture);

  const mat = (color, options = {}) => new THREE.MeshStandardMaterial({
    color,
    roughness: 0.78,
    ...options
  });
  const M = {
    marble: mat(0xffffff),
    plaster: mat(0xeee6d9),
    plasterShadow: mat(0xd4c8b6),
    walnut: mat(0x39261e),
    walnutMid: mat(0x5b3d2c),
    walnutLight: mat(0x89613e),
    brass: mat(0xc9a66b, { metalness: 0.68, roughness: 0.34 }),
    brassDark: mat(0x82613d, { metalness: 0.62, roughness: 0.43 }),
    green: mat(0x183b36),
    greenLight: mat(0x345c50),
    burgundy: mat(0x67303b),
    rug: mat(0xffffff),
    velvet: mat(0x285047),
    velvetLight: mat(0x456b5d),
    glass: mat(0x314c54, { metalness: 0.14, roughness: 0.25 }),
    glow: mat(0xffe6bd, { emissive: 0xffc47d, emissiveIntensity: 0.58 })
  };

  M.marble.map = makeTexture((ctx) => {
    ctx.fillStyle = '#ded7cc';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 24; i++) {
      const y = (i * 89) % 512;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(130, y - 26, 312, y + 37, 512, y - 12);
      ctx.strokeStyle = i % 4 === 0 ? '#a99f9180' : '#ffffff91';
      ctx.lineWidth = i % 4 === 0 ? 2 : 1;
      ctx.stroke();
    }
  }, 8, 8);

  M.rug.map = makeTexture((ctx) => {
    ctx.fillStyle = '#542a34';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#c7a36b';
    ctx.lineWidth = 7;
    for (const inset of [15, 34, 52]) {
      ctx.strokeRect(inset, inset, 512 - inset * 2, 512 - inset * 2);
    }
    ctx.lineWidth = 2;
    for (let x = 64; x < 512; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 48);
      ctx.lineTo(x + 18, 256);
      ctx.lineTo(x, 464);
      ctx.stroke();
    }
    for (let y = 84; y < 512; y += 104) {
      for (let x = 82; x < 512; x += 104) {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#e6d0a1aa';
        ctx.fill();
      }
    }
  }, 1, 6);

  const colliders = [];
  const seats = [];
  const add = (geometry, x, y, z, material, parent = architecture) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (x, y, z, width, height, depth, material, collider = null, parent = architecture) => {
    const mesh = add(new THREE.BoxGeometry(width, height, depth), x, y, z, material, parent);
    if (collider) colliders.push({
      minX: x - width / 2,
      maxX: x + width / 2,
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      ...collider
    });
    return mesh;
  };
  const softBox = (x, y, z, width, height, depth, material, radius = 0.06, parent = architecture) =>
    add(new RoundedBoxGeometry(width, height, depth, 4, radius), x, y, z, material, parent);
  const cylinder = (x, y, z, top, bottom, height, material, segments = 24, parent = architecture) =>
    add(new THREE.CylinderGeometry(top, bottom, height, segments), x, y, z, material, parent);
  const light = (x, y, z, intensity, distance, color = 0xffd8b1) => {
    const source = new THREE.PointLight(color, intensity, distance, 2);
    source.position.set(x, y, z);
    architecture.add(source);
    return source;
  };
  const wallCollision = (minX, maxX, minZ, maxZ, minY = 0, height = L.ceiling) => {
    colliders.push({ minX, maxX, minZ, maxZ, minY, height });
  };

  // The new room is a single rectangular volume with a separate mezzanine wing.
  const width = L.maxX - L.minX;
  const depth = L.maxZ - L.minZ;
  const centerZ = (L.minZ + L.maxZ) / 2;
  box(0, -0.09, centerZ, width, 0.18, depth, M.marble);
  box(0, L.ceiling + 0.08, centerZ, width, 0.16, depth, M.plaster);

  // Main arrival runner: a wide, straight route from the entrance to reception.
  box(0, 0.018, -1.25, 4.55, 0.035, 18.1, M.rug);
  for (const x of [-2.22, 2.22]) {
    box(x, 0.041, -1.25, 0.055, 0.018, 17.9, M.brass);
  }
  box(0, 0.025, -10.75, 6.8, 0.04, 1.35, M.rug);
  box(0, 0.025, 8.05, 6.8, 0.04, 1.1, M.rug);

  // A shallow brass-and-stone medallion, flush with the carpet.
  cylinder(0, 0.026, 0.1, 2.35, 2.35, 0.035, M.brassDark, 64);
  cylinder(0, 0.047, 0.1, 2.23, 2.23, 0.018, M.green, 64);
  cylinder(0, 0.059, 0.1, 2.08, 2.08, 0.012, M.plaster, 64);
  const medallionRing = add(new THREE.TorusGeometry(1.9, 0.023, 8, 80), 0, 0.075, 0.1, M.brass);
  medallionRing.rotation.x = Math.PI / 2;

  // Wall construction is independent of the previous lobby implementation.
  const frontX0 = L.hotelEntry.x - L.hotelEntry.width / 2;
  const frontX1 = L.hotelEntry.x + L.hotelEntry.width / 2;
  const frontZ = L.minZ + 0.07;
  for (const [from, to] of [[L.minX, frontX0], [frontX1, L.maxX]]) {
    if (to <= from) continue;
    const span = to - from;
    const x = (from + to) / 2;
    box(x, L.ceiling / 2, frontZ, span, L.ceiling, 0.14, M.plaster);
    wallCollision(from, to, L.minZ, L.minZ + 0.14);
    box(x, 0.42, frontZ + 0.12, span, 0.84, 0.20, M.walnut);
  }
  box(L.hotelEntry.x, (L.hotelEntry.height + L.ceiling) / 2, frontZ,
    L.hotelEntry.width, L.ceiling - L.hotelEntry.height, 0.14, M.plaster);
  wallCollision(frontX0, frontX1, L.minZ, L.minZ + 0.14, L.hotelEntry.height, L.ceiling);
  for (const x of [frontX0 + 0.12, frontX1 - 0.12]) {
    box(x, L.hotelEntry.height / 2, frontZ + 0.16, 0.18, L.hotelEntry.height, 0.30, M.walnut);
    box(x, L.hotelEntry.height / 2, frontZ + 0.34, 0.045, L.hotelEntry.height - 0.14, 0.055, M.brass);
  }
  box(0, L.hotelEntry.height + 0.12, frontZ + 0.15, L.hotelEntry.width + 0.26, 0.24, 0.32, M.walnut);
  box(0, L.hotelEntry.height + 0.25, frontZ + 0.17, L.hotelEntry.width + 0.08, 0.035, 0.34, M.brass);

  // West wall contains the existing Shoji doorway at its established location.
  const shoji = L.shojiEntry;
  const westWallX = L.minX + 0.07;
  for (const [from, to] of wallSpans(L.minZ, L.maxZ, shoji.z, shoji.width)) {
    const span = to - from;
    const z = (from + to) / 2;
    box(westWallX, L.ceiling / 2, z, 0.14, L.ceiling, span, M.plaster);
    wallCollision(L.minX, L.minX + 0.14, from, to);
    box(L.minX + 0.18, 0.48, z, 0.11, 0.96, span, M.walnut);
    box(L.minX + 0.25, 0.99, z, 0.035, 0.045, span, M.brassDark);
  }
  box(westWallX, (shoji.height + L.ceiling) / 2, shoji.z,
    0.14, L.ceiling - shoji.height, shoji.width, M.plaster);
  wallCollision(L.minX, L.minX + 0.14, shoji.z - shoji.width / 2,
    shoji.z + shoji.width / 2, shoji.height, L.ceiling);

  const entrance = createEntrance(root, {
    box(parent, material, x, y, z, w, h, d) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    },
    mesh(parent, geometry, material, x, y, z) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    },
    wood: M.walnut,
    paper: M.plaster,
    pale: M.brass,
    cloth: M.burgundy,
    beyond: M.walnutDark
  });
  entrance.root.name = 'grand-lobby-which-shoji-door';
  entrance.root.position.set(L.minX + 0.015, 0, shoji.z);
  entrance.root.rotation.y = Math.PI / 2;

  // East facade: tall framed panels and warm wall washers under the mezzanine.
  const eastX = L.maxX - 0.07;
  box(eastX, L.ceiling / 2, centerZ, 0.14, L.ceiling, depth, M.plaster);
  wallCollision(L.maxX - 0.14, L.maxX, L.minZ, L.maxZ);
  for (const z of [-8.3, -4.2, 0.0, 4.2, 8.3]) {
    box(L.maxX - 0.19, 2.05, z, 0.10, 3.9, 2.55, M.walnut);
    box(L.maxX - 0.25, 2.05, z, 0.035, 3.62, 2.27, M.green);
    box(L.maxX - 0.28, 2.05, z, 0.025, 0.045, 2.27, M.brass);
    for (const dz of [-1.08, 1.08]) {
      box(L.maxX - 0.28, 2.05, z + dz, 0.025, 3.60, 0.045, M.brassDark);
    }
    light(L.maxX - 0.62, 2.9, z, 0.55, 3.3, 0xffd5a3);
  }

  // Rear reception wall: symmetrical Art-Deco panels around the hotel's name.
  const rearZ = L.maxZ - 0.07;
  box(0, L.ceiling / 2, rearZ, width, L.ceiling, 0.14, M.plaster);
  wallCollision(L.minX, L.maxX, L.maxZ - 0.14, L.maxZ);
  box(0, 0.52, L.maxZ - 0.20, width - 0.2, 1.04, 0.22, M.walnut);
  box(0, 1.06, L.maxZ - 0.30, width - 0.36, 0.055, 0.045, M.brass);
  box(0, 4.3, L.maxZ - 0.18, 9.1, 5.15, 0.08, M.walnutDark);
  box(0, 4.3, L.maxZ - 0.24, 8.72, 4.82, 0.05, M.green);
  for (const x of [-3.9, -2.6, -1.3, 0, 1.3, 2.6, 3.9]) {
    box(x, 4.3, L.maxZ - 0.28, 0.035, 4.58, 0.03, M.brassDark);
  }
  for (const y of [2.05, 6.5]) {
    box(0, y, L.maxZ - 0.30, 8.8, 0.035, 0.035, M.brass);
  }

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 300;
  const signCtx = signCanvas.getContext('2d');
  signCtx.textAlign = 'center';
  signCtx.fillStyle = '#e8d1a5';
  signCtx.font = '600 88px Georgia, serif';
  signCtx.fillText('NIGHT HOTEL', 512, 126);
  signCtx.fillStyle = '#f4eadb';
  signCtx.font = '28px Georgia, serif';
  signCtx.fillText('RECEPTION  ·  EST. AFTER DARK', 512, 205);
  const signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 1.55),
    new THREE.MeshBasicMaterial({
      map: signTexture,
      transparent: true,
      side: THREE.DoubleSide,
      toneMapped: false
    })
  );
  sign.position.set(0, 4.55, L.maxZ - 0.315);
  sign.rotation.y = Math.PI;
  architecture.add(sign);

  // Reception desk faces the arrival axis. A clear standing area remains in front.
  box(0, 0.62, 8.8, 6.5, 1.24, 1.16, M.walnut, {
    minY: 0, height: 1.28
  });
  softBox(0, 1.27, 8.8, 6.68, 0.14, 1.28, M.brass, 0.035);
  softBox(0, 1.36, 8.8, 6.42, 0.09, 1.15, M.plaster, 0.035);
  box(0, 0.63, 8.19, 5.9, 0.82, 0.04, M.green);
  box(0, 0.63, 8.16, 5.64, 0.67, 0.028, M.walnutDark);
  for (const x of [-2.1, -0.7, 0.7, 2.1]) {
    box(x, 0.63, 8.13, 0.035, 0.56, 0.025, M.brass);
  }
  box(-2.0, 1.46, 8.65, 0.60, 0.035, 0.34, M.burgundy);
  box(-2.0, 1.49, 8.65, 0.52, 0.018, 0.28, M.plaster);
  cylinder(1.1, 1.46, 8.48, 0.085, 0.085, 0.04, M.brass);
  add(new THREE.SphereGeometry(0.047, 16, 12), 1.1, 1.52, 8.48, M.glow);
  cylinder(2.0, 1.55, 8.78, 0.14, 0.17, 0.22, M.green, 20);
  softBox(2.0, 1.73, 8.78, 0.34, 0.11, 0.31, M.glow, 0.045);
  light(2.0, 1.82, 8.78, 0.35, 2.4);

  // Lounge furniture is arranged as two quiet alcoves, clear of both entrances.
  const createSofa = (x, z, facing) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = facing;
    architecture.add(group);
    const part = (geometry, px, py, pz, material) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(px, py, pz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    };
    part(new THREE.BoxGeometry(2.55, 0.34, 1.02), 0, 0.34, 0, M.walnut);
    part(new RoundedBoxGeometry(2.40, 0.18, 0.88, 4, 0.06), 0, 0.58, 0.05, M.velvet);
    part(new RoundedBoxGeometry(2.42, 0.78, 0.18, 4, 0.055), 0, 0.95, -0.40, M.velvet);
    for (const side of [-1, 1]) {
      part(new RoundedBoxGeometry(0.18, 0.44, 0.92, 4, 0.045), side * 1.16, 0.61, 0, M.velvetLight);
      for (const zOffset of [-0.35, 0.35]) {
        part(new THREE.BoxGeometry(0.075, 0.25, 0.075), side * 1.10, 0.14, zOffset, M.walnutDark);
      }
    }
    colliders.push(positionCollider(x, z, 1.42, 2.9, 0, 1.35));
    seats.push(
      { id: 'lounge-' + x + '-a', x: x - 0.55, wz: z, seatY: 0.66, floorY: 0, faceYaw: facing },
      { id: 'lounge-' + x + '-b', x: x + 0.55, wz: z, seatY: 0.66, floorY: 0, faceYaw: facing }
    );
  };
  const sideTable = (x, z) => {
    cylinder(x, 0.43, z, 0.34, 0.34, 0.075, M.brass);
    cylinder(x, 0.23, z, 0.09, 0.12, 0.34, M.walnut);
    cylinder(x, 0.065, z, 0.27, 0.27, 0.075, M.walnutDark);
    colliders.push(positionCollider(x, z, 0.68, 0.68, 0, 0.52));
  };
  createSofa(-6.8, -4.1, Math.PI / 2);
  sideTable(-5.0, -4.1);
  createSofa(4.35, 4.55, -Math.PI / 2);
  sideTable(5.95, 4.55);

  // One pair of sculptural columns frame the main hall without narrowing the central route.
  const column = (x, z) => {
    box(x, 0.16, z, 0.86, 0.32, 0.86, M.walnutDark);
    box(x, 0.36, z, 0.78, 0.08, 0.78, M.brass);
    cylinder(x, 1.92, z, 0.25, 0.31, 3.05, M.plaster, 24);
    cylinder(x, 0.64, z, 0.36, 0.36, 0.12, M.brassDark, 24);
    cylinder(x, 3.52, z, 0.36, 0.36, 0.12, M.brassDark, 24);
    box(x, 3.70, z, 0.88, 0.22, 0.88, M.walnutLight);
    colliders.push(positionCollider(x, z, 0.90, 0.90, 0, 3.9));
  };
  column(-4.25, -7.25);
  column(-4.25, 5.2);

  // A single broad staircase: official step geometry and movement supports, custom restrained rails.
  const stair = stairsApi.addStairs(root, {
    height: L.staircase.height,
    steps: L.staircase.steps,
    tread: L.staircase.tread,
    width: L.staircase.width,
    position: L.staircase.position,
    yaw: L.staircase.yaw,
    railing: false,
    materials: {
      body: M.walnutDark,
      tread: M.walnutLight,
      rail: M.brass
    }
  });
  colliders.push(...stair.colliders);

  const stairAngle = Math.atan2(L.staircase.height, L.staircase.run);
  const stairLength = Math.hypot(L.staircase.height, L.staircase.run);
  for (const side of [-1, 1]) {
    const x = L.staircase.position[0] + side * (L.staircase.width / 2 + 0.13);
    const stringer = add(
      new THREE.BoxGeometry(0.16, 0.34, stairLength),
      x,
      L.staircase.height / 2 + 0.10,
      L.staircase.position[2] + L.staircase.run / 2,
      M.walnutDark
    );
    stringer.rotation.x = -stairAngle;
    const postCount = 7;
    for (let index = 0; index < postCount; index++) {
      const progress = index / (postCount - 1);
      const z = L.staircase.position[2] + 0.18 + progress * (L.staircase.run - 0.36);
      const y = progress * L.staircase.height;
      const postBottom = new THREE.Vector3(x, y + 0.24, z);
      const postTop = new THREE.Vector3(x, y + 0.93, z);
      rod(architecture, postBottom, postTop, 0.027, M.brassDark, 8);
      colliders.push({
        minX: x - 0.045, maxX: x + 0.045,
        minZ: z - 0.045, maxZ: z + 0.045,
        minY: y, height: y + 1.0,
        id: 'grand-stair-post-' + side + '-' + index
      });
    }
    const railStart = new THREE.Vector3(x, 0.94, L.staircase.position[2]);
    const railEnd = new THREE.Vector3(x, L.staircase.height + 0.94,
      L.staircase.position[2] + L.staircase.run);
    rod(architecture, railStart, railEnd, 0.055, M.brass, 12);
    wallCollision(x - 0.07, x + 0.07,
      L.staircase.position[2], L.staircase.position[2] + L.staircase.run,
      0, L.staircase.height + 1.0);
  }

  // The upper floor exists only on the east wing and the rear bridge: the centre stays open.
  for (const area of L.upperFloors) {
    const w = area.maxX - area.minX;
    const d = area.maxZ - area.minZ;
    const x = (area.minX + area.maxX) / 2;
    const z = (area.minZ + area.maxZ) / 2;
    box(x, L.upperY - 0.11, z, w, 0.22, d, M.walnutDark, {
      id: 'upper-' + area.id,
      minY: L.upperBottom,
      height: L.upperY,
      topY: L.upperY
    });
    box(x, L.upperY + 0.012, z, w - 0.05, 0.025, d - 0.05, M.walnutLight);
    box(x, L.upperY + 0.028, z, w - 0.25, 0.012, d - 0.25, M.plasterShadow);
  }

  // Upper balustrades use long continuous rails and widely spaced uprights, not stair-step pickets.
  const balustrade = (axis, fixed, start, end) => {
    const postSpacing = 1.05;
    const posts = Math.max(2, Math.floor((end - start) / postSpacing) + 1);
    const points = Array.from({ length: posts }, (_, i) => start + (end - start) * i / (posts - 1));
    const point = (along, y) => axis === 'x'
      ? new THREE.Vector3(along, y, fixed)
      : new THREE.Vector3(fixed, y, along);
    for (const along of points) {
      rod(architecture, point(along, L.upperY + 0.12), point(along, L.upperY + 1.02),
        0.026, M.brassDark, 8);
    }
    rod(architecture, point(start, L.upperY + 1.02), point(end, L.upperY + 1.02), 0.052, M.brass, 12);
    rod(architecture, point(start, L.upperY + 0.48), point(end, L.upperY + 0.48), 0.022, M.brassDark, 8);
    if (axis === 'x') {
      wallCollision(start, end, fixed - 0.055, fixed + 0.055, L.upperBottom, L.upperY + 1.08);
    } else {
      wallCollision(fixed - 0.055, fixed + 0.055, start, end, L.upperBottom, L.upperY + 1.08);
    }
  };
  balustrade('z', 8.2, L.staircase.landing.maxZ + 0.10, 9.42);
  balustrade('x', 9.5, -0.8, 8.0);
  balustrade('z', -0.8, 9.7, 11.65);

  // A pair of quiet seats turns the mezzanine into a destination, not an inaccessible ledge.
  const upperBench = (x, z) => {
    box(x, L.upperY + 0.27, z, 1.55, 0.42, 0.66, M.walnut, {
      minY: L.upperY,
      height: L.upperY + 0.56
    });
    softBox(x, L.upperY + 0.52, z, 1.48, 0.12, 0.61, M.velvet, 0.05);
    seats.push({
      id: 'mezzanine-seat-' + x,
      x,
      wz: z,
      seatY: L.upperY + 0.60,
      floorY: L.upperY,
      faceYaw: Math.PI
    });
  };
  upperBench(10.0, 4.2);
  upperBench(10.0, 7.0);
  upperBench(5.7, 10.65);

  // The chandelier is a new concentric brass fixture suspended above the central atrium.
  const fixture = new THREE.Group();
  fixture.position.set(0, 7.15, 0.2);
  architecture.add(fixture);
  const ring = (radius, tube, y) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 64), M.brass);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = y;
    fixture.add(mesh);
  };
  ring(1.55, 0.055, 0);
  ring(1.08, 0.042, -0.48);
  ring(0.55, 0.032, -0.90);
  rod(fixture, new THREE.Vector3(0, 0.2, 0), new THREE.Vector3(0, -1.12, 0), 0.045, M.brass);
  for (let i = 0; i < 8; i++) {
    const angle = i / 8 * Math.PI * 2;
    const x = Math.cos(angle) * 1.55;
    const z = Math.sin(angle) * 1.55;
    rod(fixture, new THREE.Vector3(x * 0.72, 0.45, z * 0.72),
      new THREE.Vector3(x, -0.02, z), 0.022, M.brassDark, 8);
    const bulb = add(new THREE.SphereGeometry(0.12, 16, 12), x, -0.12, z, M.glow, fixture);
    bulb.scale.set(1, 1.18, 1);
    light(x, -0.10, z, 0.22, 2.1, 0xffd7a8);
  }
  for (const x of [-7.8, -3.4, 3.4, 7.8]) {
    light(x, 5.5, -1.8, 0.8, 5.0);
  }
  for (const z of [-6.2, -1.2, 3.8, 8.3]) {
    light(10.9, L.upperY + 0.9, z, 0.5, 3.0);
  }

  // Ceiling coffers and perimeter details finish the architecture without filling the floor.
  for (const x of [-10, -5, 0, 5, 10]) {
    box(x, L.ceiling - 0.14, 0, 0.08, 0.12, 21.5, M.walnutLight);
  }
  for (const z of [-10, -5, 0, 5, 10]) {
    box(0, L.ceiling - 0.14, z, 21.5, 0.12, 0.08, M.walnutLight);
  }

  freezeStatic([architecture]);
  mergeStaticMeshes([architecture], new Set());

  const surfaceAt = (x, z, y = 0) => {
    if (y > L.upperBottom && isUnderGrandMezzanine({ x, z })) return 'wood';
    return Math.abs(x) < 2.3 && z > -10.2 && z < 7.9 ? 'carpet' : 'stone';
  };

  return {
    root,
    colliders,
    seats,
    surfaceAt,
    ceiling: L.ceiling,
    upperY: L.upperY,
    isUnderUpperFloor: isUnderGrandMezzanine,
    stair
  };
}
