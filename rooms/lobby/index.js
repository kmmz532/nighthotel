import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { freezeStatic, mergeStaticMeshes } from 'metaroom/static-batch.js';
import { createHotelChandelier } from '../hotel-chandelier.js';
import { createEntrance } from '../which-shoji/entrance.js';
import { wallSpans } from '../doorway.js';

const SHOJI_ENTRY = { z: -1.35, width: 3, height: 2.28 };
const OVERHEAD = 5.2;

function makeTexture(paint, repeat = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  paint(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  return texture;
}

export function createLobby(room, half, ceiling) {
  const group = new THREE.Group();
  group.name = 'hotel-reception-lobby';
  room.add(group);

  const material = (color, options = {}) => new THREE.MeshStandardMaterial({
    color, roughness: 0.78, ...options
  });
  const palette = {
    ivory: material(0xe8dfce),
    plaster: material(0xd6cbb8),
    walnut: material(0x51382c),
    walnutLight: material(0x76543d),
    dark: material(0x211c1a),
    brass: material(0xb9955c, { metalness: 0.72, roughness: 0.3 }),
    brassDark: material(0x76552f, { metalness: 0.68, roughness: 0.4 }),
    green: material(0x29443e),
    greenLight: material(0x49685a),
    burgundy: material(0x702d38),
    goldGlow: material(0xffe0ad, { emissive: 0xffb968, emissiveIntensity: 0.55 }),
    glass: material(0x29434a, { emissive: 0x152c36, emissiveIntensity: 0.32, roughness: 0.2 })
  };

  const marble = material(0xffffff, {
    map: makeTexture(ctx => {
      ctx.fillStyle = '#c9c1b2';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 42; i++) {
        ctx.strokeStyle = i % 4 === 0 ? '#f3ead7a0' : '#8d887d35';
        ctx.lineWidth = 1 + i % 3;
        ctx.beginPath();
        const y = (i * 83) % 512;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(120, y - 45, 340, y + 35, 512, y - 12);
        ctx.stroke();
      }
    }, 7)
  });
  const carpet = material(0xffffff, {
    map: makeTexture(ctx => {
      ctx.fillStyle = '#632b35';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#c4a16a';
      ctx.lineWidth = 5;
      for (const inset of [14, 28, 46]) ctx.strokeRect(inset, inset, 512 - inset * 2, 512 - inset * 2);
      ctx.lineWidth = 2;
      for (let x = 70; x < 512; x += 84) {
        ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x + 24, 256); ctx.lineTo(x, 448); ctx.stroke();
      }
    })
  });

  const colliders = [];
  const seats = [];
  const shadowMaterials = new Map();
  const overheadMaterial = mat => {
    if (!shadowMaterials.has(mat)) {
      const copy = mat.clone();
      copy.userData.castShadow = false;
      shadowMaterials.set(mat, copy);
    }
    return shadowMaterials.get(mat);
  };
  const add = (geometry, x, y, z, mat, top = y) => {
    const mesh = new THREE.Mesh(geometry, top > OVERHEAD ? overheadMaterial(mat) : mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (x, y, z, w, h, d, mat, solid = false, support = false) => {
    const mesh = add(new THREE.BoxGeometry(w, h, d), x, y, z, mat, y + h / 2);
    if (solid) colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minZ: z - d / 2, maxZ: z + d / 2,
      ...(support ? { topY: y + h / 2 } : {})
    });
    return mesh;
  };
  const soft = (x, y, z, w, h, d, mat, radius = 0.035) =>
    add(new RoundedBoxGeometry(w, h, d, 3, radius), x, y, z, mat, y + h / 2);
  const rod = (x, y, z, radius, length, mat, segments = 16) =>
    add(new THREE.CylinderGeometry(radius, radius, length, segments), x, y, z, mat, y + length / 2);
  const trim = (x, y, z, w, h, d) => box(x, y, z, w, h, d, palette.brass);
  const wallPanel = (x, z, width, horizontal = true) => {
    if (horizontal) {
      box(x, 0.78, z, width, 0.92, 0.045, palette.walnutLight);
      box(x, 0.78, z - 0.03, width - 0.16, 0.72, 0.025, palette.walnut);
      box(x, 0.78, z - 0.05, width - 0.24, 0.62, 0.018, palette.walnutLight);
    } else {
      box(x, 0.78, z, 0.045, 0.92, width, palette.walnutLight);
      box(x - 0.03, 0.78, z, 0.025, 0.72, width - 0.16, palette.walnut);
      box(x - 0.05, 0.78, z, 0.018, 0.62, width - 0.24, palette.walnutLight);
    }
  };

  // Floor, ceiling and a continuous perimeter plinth.
  box(0, -0.045, 0, half * 2, 0.09, half * 2, marble);
  box(0, ceiling + 0.06, 0, half * 2, 0.12, half * 2, palette.ivory);
  box(0, 0.12, half - 0.08, half * 2, 0.24, 0.16, palette.walnut);
  box(half - 0.08, 0.12, 0, 0.16, 0.24, half * 2, palette.walnut);
  box(-half + 0.08, 0.12, 0, 0.16, 0.24, half * 2, palette.walnut);

  // Back wall: a calm, symmetrical reception feature wall.
  box(0, ceiling / 2, half - 0.04, half * 2, ceiling, 0.08, palette.plaster);
  box(0, 2.32, half - 0.095, 5.8, 0.08, 0.12, palette.walnut);
  box(0, 0.34, half - 0.095, 5.8, 0.12, 0.12, palette.walnut);
  for (const x of [-3.25, -2.35, -1.45, 1.45, 2.35, 3.25]) {
    wallPanel(x, half - 0.12, 0.68, false);
    trim(x, 1.73, half - 0.16, 0.045, 1.62, 0.045);
  }
  // Central inset and backlit hotel crest, deliberately made from geometry rather than text.
  box(0, 1.55, half - 0.105, 2.35, 1.48, 0.045, palette.walnut);
  box(0, 1.55, half - 0.14, 2.16, 1.30, 0.025, palette.green);
  box(0, 2.13, half - 0.17, 1.12, 0.025, 0.018, palette.brass);
  const crest = add(new THREE.TorusGeometry(0.28, 0.018, 8, 48), 0, 1.62, half - 0.18, palette.brass);
  crest.rotation.x = Math.PI / 2;
  box(0, 1.62, half - 0.18, 0.025, 0.54, 0.025, palette.brass);
  box(0, 1.62, half - 0.18, 0.36, 0.025, 0.025, palette.brass);
  for (const x of [-1.02, 1.02]) {
    box(x, 1.55, half - 0.18, 0.018, 0.82, 0.018, palette.brassDark);
    box(x, 1.55, half - 0.18, 0.30, 0.018, 0.018, palette.brassDark);
  }

  // Side walls. The west wall has a genuine opening for the Which Shoji entrance.
  for (const side of [-1, 1]) {
    if (side < 0) {
      const spans = wallSpans(-half, half, SHOJI_ENTRY.z, SHOJI_ENTRY.width);
      for (const [a, b] of spans) {
        const center = (a + b) / 2, length = b - a;
        box(side * (half - 0.04), ceiling / 2, center, 0.08, ceiling, length, palette.plaster);
        box(side * (half - 0.10), 0.48, center, 0.08, 0.82, length, palette.walnut);
        wallPanel(side * (half - 0.15), center, length - 0.18, false);
      }
      box(side * (half - 0.04), (SHOJI_ENTRY.height + ceiling) / 2, SHOJI_ENTRY.z,
        0.08, ceiling - SHOJI_ENTRY.height, SHOJI_ENTRY.width, palette.plaster);
    } else {
      box(side * (half - 0.04), ceiling / 2, 0, 0.08, ceiling, half * 2, palette.plaster);
      box(side * (half - 0.10), 0.48, 0, 0.08, 0.82, half * 2, palette.walnut);
      for (const z of [-2.8, -0.9, 1.0, 2.9]) wallPanel(side * (half - 0.15), z, 1.45, false);
    }
  }
  // Entry-side portal remains open; paired piers and a shallow canopy frame the arrival.
  const frontZ = -half + 0.14;
  for (const x of [-6.2, -4.8, -3.4, 1.95, 3.85]) {
    box(x, 1.38, frontZ, 0.18, 2.76, 0.22, palette.walnut);
    box(x, 2.77, frontZ, 0.30, 0.10, 0.34, palette.brass);
    box(x, 0.14, frontZ, 0.30, 0.28, 0.34, palette.dark);
  }
  box(2.90, 2.76, frontZ, 2.05, 0.12, 0.28, palette.walnut);
  box(2.90, 2.68, frontZ, 1.86, 0.025, 0.30, palette.brass);

  // Reuse the actual Shoji door controller and its own visual assets.
  {
    const entrance = createEntrance(group, {
      box(parent, mat, x, y, z, w, h, d) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        mesh.position.set(x, y, z); parent.add(mesh); return mesh;
      },
      mesh(parent, geometry, mat, x, y, z) {
        const mesh = new THREE.Mesh(geometry, mat);
        mesh.position.set(x, y, z); parent.add(mesh); return mesh;
      },
      wood: palette.walnut, paper: palette.ivory, pale: palette.brass,
      cloth: palette.burgundy, beyond: palette.dark
    });
    entrance.root.name = 'which-shoji-lobby-entrance';
    entrance.root.position.set(-half + 0.015, 0, SHOJI_ENTRY.z);
    entrance.root.rotation.y = Math.PI / 2;
    entrance.root.userData.entrance = entrance;
  }

  // Reception desk is the visual anchor: broad front, layered stone top and warm brass reveal.
  box(0, 0.43, 5.30, 2.65, 0.86, 0.82, palette.walnut, true, true);
  box(0, 0.88, 5.30, 2.82, 0.09, 0.94, palette.brass);
  soft(0, 0.95, 5.30, 2.78, 0.07, 0.90, palette.dark, 0.025);
  box(0, 0.47, 4.875, 2.42, 0.58, 0.035, palette.walnutLight);
  box(0, 0.47, 4.845, 2.26, 0.44, 0.025, palette.walnut);
  for (const x of [-0.78, 0, 0.78]) {
    box(x, 0.47, 4.82, 0.018, 0.34, 0.018, palette.brass);
    box(x, 0.30, 4.82, 0.42, 0.018, 0.018, palette.brass);
    box(x, 0.64, 4.82, 0.42, 0.018, 0.018, palette.brass);
  }
  // Bell, guest ledger and a small arrangement on the counter.
  box(-0.78, 1.01, 5.27, 0.36, 0.035, 0.26, palette.burgundy);
  box(-0.78, 1.035, 5.27, 0.31, 0.018, 0.22, palette.ivory);
  rod(0.78, 1.00, 5.25, 0.065, 0.025, palette.brass, 24);
  add(new THREE.SphereGeometry(0.045, 20, 12), 0.78, 1.04, 5.25, palette.goldGlow);
  for (const x of [1.05, 1.22, 1.39]) {
    const leaf = add(new THREE.ConeGeometry(0.07, 0.25, 8), x, 1.10, 5.30, palette.greenLight);
    leaf.rotation.z = (x - 1.22) * 1.4;
  }

  // Guest waiting lounge: two compact sofas and a low table, leaving a clear central route.
  const sofa = (x, z, rotation = 0) => {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = rotation;
    group.add(root);
    const part = (geometry, px, py, pz, mat) => {
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(px, py, pz);
      mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh);
      return mesh;
    };
    part(new THREE.BoxGeometry(1.45, 0.30, 0.62), 0, 0.32, 0, palette.walnut);
    part(new RoundedBoxGeometry(1.34, 0.15, 0.54, 3, 0.07), 0, 0.53, -0.015, palette.green);
    part(new RoundedBoxGeometry(1.42, 0.66, 0.16, 3, 0.06), 0, 0.69, 0.24, palette.green);
    for (const dx of [-0.62, 0.62]) {
      part(new RoundedBoxGeometry(0.16, 0.48, 0.60, 3, 0.06), dx, 0.54, 0, palette.greenLight);
      part(new THREE.BoxGeometry(0.09, 0.25, 0.09), dx, 0.14, -0.18, palette.dark);
    }
    seats.push({ x, wz: z - 0.02, seatY: 0.62, faceYaw: rotation });
  };
  sofa(-3.8, 0.55, Math.PI / 2);
  sofa(3.8, 0.55, -Math.PI / 2);
  colliders.push(
    { minX: -4.28, maxX: -3.32, minZ: -0.22, maxZ: 1.32, topY: 0.62 },
    { minX: 3.32, maxX: 4.28, minZ: -0.22, maxZ: 1.32, topY: 0.62 }
  );
  box(0, 0.40, 0.70, 0.94, 0.08, 0.94, palette.walnut);
  soft(0, 0.47, 0.70, 1.02, 0.07, 1.02, palette.brass, 0.035);
  box(0, 0.19, 0.70, 0.72, 0.06, 0.72, palette.dark);
  for (const x of [-0.34, 0.34]) for (const z of [0.36, 1.04]) {
    box(x, 0.29, z, 0.055, 0.24, 0.055, palette.walnut);
  }
  colliders.push({ minX: -0.52, maxX: 0.52, minZ: 0.18, maxZ: 1.22, topY: 0.51 });

  // Carpet runner guides guests from the entrance to reception; marble remains visible around it.
  box(0, 0.012, -1.15, 1.82, 0.024, 11.25, carpet);
  for (const x of [-0.91, 0.91]) {
    box(x, 0.027, -1.15, 0.035, 0.018, 11.20, palette.brass);
  }

  // A two-storey gallery frames the atrium. The east gallery leaves a real stairwell opening.
  const galleryY = 2.92;
  const westGalleryX = -5.75;
  box(westGalleryX, galleryY - 0.09, 0.55, 2.65, 0.18, 11.35, palette.walnut);
  colliders.push({
    minX: -7.08, maxX: -4.42, minZ: -5.2, maxZ: 6.3,
    minY: galleryY - 0.18, height: galleryY, topY: galleryY
  });
  box(-4.36, galleryY + 0.55, 0.55, 0.09, 1.10, 11.35, palette.walnut);
  box(-4.36, galleryY + 1.08, 0.55, 0.13, 0.08, 11.35, palette.brass);
  colliders.push({
    minX: -4.42, maxX: -4.30, minZ: -5.12, maxZ: 6.22,
    minY: galleryY, height: galleryY + 1.10
  });
  for (let z = -4.8; z <= 5.8; z += 1.5) {
    box(-4.36, galleryY + 0.55, z, 0.12, 1.10, 0.12, palette.brassDark);
  }

  // East-side gallery runs along the outer wall; the central strip is left open for stairs.
  box(6.65, galleryY - 0.09, 0.55, 1.70, 0.18, 11.35, palette.walnut);
  colliders.push({
    minX: 5.80, maxX: 7.50, minZ: -5.2, maxZ: 6.3,
    minY: galleryY - 0.18, height: galleryY, topY: galleryY
  });
  box(5.80, galleryY + 0.55, 3.85, 0.09, 1.10, 5.0, palette.walnut);
  box(5.80, galleryY + 1.08, 3.85, 0.13, 0.08, 5.0, palette.brass);
  colliders.push({
    minX: 5.74, maxX: 5.86, minZ: 1.30, maxZ: 6.35,
    minY: galleryY, height: galleryY + 1.10
  });
  for (let z = 1.45; z <= 6.0; z += 1.1) {
    box(5.80, galleryY + 0.55, z, 0.12, 1.10, 0.12, palette.brassDark);
  }

  // The rear gallery joins both side wings and provides a quiet upper-floor lounge.
  box(0, galleryY - 0.09, 5.95, 14.3, 0.18, 2.05, palette.walnut);
  colliders.push({
    minX: -7.15, maxX: 7.15, minZ: 4.88, maxZ: 7.0,
    minY: galleryY - 0.18, height: galleryY, topY: galleryY
  });
  box(0, galleryY + 0.55, 4.88, 14.3, 1.10, 0.09, palette.walnut);
  box(0, galleryY + 1.08, 4.88, 14.3, 0.08, 0.13, palette.brass);
  colliders.push({ minX: -7.15, maxX: 7.15, minZ: 4.82, maxZ: 4.94, minY: galleryY, height: galleryY + 1.10 });
  for (let x = -6.8; x <= 6.8; x += 1.4) {
    box(x, galleryY + 0.55, 4.88, 0.12, 1.10, 0.12, palette.brassDark);
  }

  // Broad, shallow stairs rise through the open well. Each riser stays below 0.12 m.
  const stairCount = 25, stairRise = galleryY / stairCount, stairRun = 0.22;
  for (let i = 0; i < stairCount; i++) {
    const top = (i + 1) * stairRise;
    const z = -5.05 + i * stairRun;
    box(5.0, top - 0.06, z, 1.55, 0.12, 0.24, palette.walnut);
    colliders.push({
      minX: 4.225, maxX: 5.775, minZ: z - 0.12, maxZ: z + 0.12,
      minY: top - 0.12, height: top, topY: top
    });
  }
  for (const x of [4.15, 5.85]) {
    for (let i = 0; i <= 8; i++) {
      const progress = i / 8;
      const z = -5.05 + progress * (stairCount * stairRun);
      const base = progress * galleryY;
      box(x, base + 0.48, z, 0.08, 0.96, 0.08, palette.brassDark);
    }
    colliders.push({ minX: x - 0.06, maxX: x + 0.06, minZ: -5.10, maxZ: 0.55, minY: 0.96, height: galleryY + 0.96 });
    const start = new THREE.Vector3(x, 0.96, -5.05);
    const finish = new THREE.Vector3(x, galleryY + 0.96, -5.05 + stairCount * stairRun);
    const direction = finish.clone().sub(start);
    const rail = add(new THREE.CylinderGeometry(0.045, 0.045, direction.length(), 10),
      x < 5 ? palette.walnut : palette.brass, 0, 0, 0);
    rail.position.copy(start.clone().add(finish).multiplyScalar(0.5));
    rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  }
  // Upper-floor lounge: two armchairs, a shared table and warm gallery lanterns.
  for (const x of [-2.35, 2.35]) {
    const z = 5.55;
    box(x, galleryY + 0.19, z, 0.96, 0.30, 0.82, palette.walnut);
    soft(x, galleryY + 0.48, z - 0.04, 0.84, 0.16, 0.70, palette.green, 0.07);
    soft(x, galleryY + 0.82, z + 0.31, 0.86, 0.72, 0.16, palette.green, 0.07);
    for (const dx of [-0.40, 0.40]) {
      soft(x + dx, galleryY + 0.53, z, 0.16, 0.42, 0.72, palette.greenLight, 0.05);
    }
    colliders.push({
      minX: x - 0.52, maxX: x + 0.52, minZ: z - 0.48, maxZ: z + 0.48,
      minY: galleryY, height: galleryY + 1.20
    });
    seats.push({ x, wz: z - 0.08, seatY: galleryY + 0.56, floorY: galleryY, faceYaw: Math.PI });
  }
  box(0, galleryY + 0.20, 5.62, 0.92, 0.08, 0.72, palette.walnut);
  soft(0, galleryY + 0.27, 5.62, 0.98, 0.06, 0.78, palette.brass, 0.03);
  colliders.push({
    minX: -0.52, maxX: 0.52, minZ: 5.18, maxZ: 6.06,
    minY: galleryY, height: galleryY + 0.31, topY: galleryY + 0.31
  });
  for (const x of [-5.75, 5.75]) {
    box(x, galleryY + 0.10, 2.6, 1.35, 0.12, 0.42, palette.brass);
    box(x, galleryY + 0.55, 2.6, 0.10, 0.82, 0.10, palette.green);
    const lantern = new THREE.PointLight(0xffd4a0, 2.8, 4.5, 2);
    lantern.position.set(x, galleryY + 1.2, 2.6);
    group.add(lantern);
  }

  // Warm layered lighting and ceiling details.
  for (const x of [-3.8, 3.8]) {
    box(x, ceiling - 0.18, 0, 0.72, 0.035, 0.72, palette.brass);
    const light = add(new THREE.SphereGeometry(0.11, 20, 12), x, ceiling - 0.36, 0, palette.goldGlow);
    light.scale.set(1, 0.55, 1);
    const point = new THREE.PointLight(0xffd5a0, 5, 5, 2);
    point.position.set(x, ceiling - 0.48, 0);
    group.add(point);
  }
  createHotelChandelier(group, {
    x: 0, y: 5.12, z: -0.35, ceiling, scale: 1.05,
    metalMaterial: palette.brass, shadeMaterial: palette.goldGlow
  });

  // Wall sconces add a warm rhythm without competing with the reception feature.
  for (const z of [-2.75, 0.0, 2.75]) {
    box(half - 0.18, 1.75, z, 0.06, 0.42, 0.20, palette.brass);
    soft(half - 0.30, 1.78, z, 0.10, 0.30, 0.15, palette.goldGlow, 0.025);
    const point = new THREE.PointLight(0xffc98b, 2.2, 3.2, 2);
    point.position.set(half - 0.45, 1.82, z);
    group.add(point);
  }

  // The upper gallery receives its own lower-intensity wall lights.
  for (const z of [-4.6, -1.2, 2.2, 5.2]) {
    box(half - 0.18, 4.35, z, 0.06, 0.34, 0.18, palette.brass);
    soft(half - 0.30, 4.38, z, 0.10, 0.24, 0.13, palette.goldGlow, 0.025);
    const point = new THREE.PointLight(0xffc98b, 1.5, 3.0, 2);
    point.position.set(half - 0.45, 4.4, z);
    group.add(point);
  }

  // Decorative framed panels on the back of the reception desk.
  const frame = (x, y, z, w, h) => {
    box(x, y, z, w, h, 0.045, palette.walnut);
    box(x, y, z - 0.03, w - 0.12, h - 0.12, 0.02, palette.green);
    box(x, y + h / 2 - 0.045, z - 0.05, w - 0.20, 0.018, 0.018, palette.brass);
  };
  frame(-3.05, 1.68, half - 0.12, 0.62, 0.94);
  frame(3.05, 1.68, half - 0.12, 0.62, 0.94);

  // Static geometry is batched after all furniture and trim have been assembled.
  freezeStatic([group]);
  mergeStaticMeshes([group], new Set());

  const surfaceAt = (x, z) =>
    Math.abs(x) < 0.94 && z > -6.78 && z < 4.48 ? 'carpet' : 'stone';
  return { colliders, seats, surfaceAt };
}
