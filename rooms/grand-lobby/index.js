import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { freezeStatic, mergeStaticMeshes } from 'metaroom/static-batch.js';
import { HOTEL_ENTRANCE } from './doorway.js';
import { GRAND_LOBBY_LAYOUT as L } from './layout.js';
import { DOOR_OPENING, wallSpans } from '../doorway.js';
import { createHotelChandelier } from '../hotel-chandelier.js';
import {
  LOBBY_FLOOR_Y, MEZZANINE, LANDING, STAIR, SECOND_FLOOR_RAIL_PATHS, secondFloorColliders
} from './second-floor.js';
import { createRailing, createStairs } from 'metaroom/plugins/stairs';
import { createEntrance } from '../which-shoji/entrance.js';

function canvasTexture(paint, repeat = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  paint(canvas.getContext('2d', { willReadFrequently: true }));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  return texture;
}

export function createGrandLobby(roomGroup) {
  const half = (L.maxX - L.minX) / 2;
  const ceiling = L.ceiling;
  const group = new THREE.Group();
  group.name = 'night-hotel-lobby-architecture';
  roomGroup.add(group);
  // Keep cutaway groups separate from the merged meshes, but inside the room
  // group so they follow room visibility when portals change rooms.
  const wallRoot = new THREE.Group();
  wallRoot.name = 'grand-lobby-camera-cutaway-walls';
  const roofRoot = new THREE.Group();
  roofRoot.name = 'grand-lobby-camera-cutaway-roof';
  roomGroup.add(wallRoot, roofRoot);
  const cameraCutaways = [];
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...options });

  // 描き込みテクスチャ（木目・絨毯・漆喰・本の背）。乱数は種固定で毎回同じ絵にする
  const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function woodTexture(base, streak, light, seed = 7) {
    return canvasTexture((ctx) => {
      const rnd = seeded(seed);
      ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512);
      for (let plank = 0; plank < 4; plank++) {
        const y0 = plank * 128;
        ctx.fillStyle = plank % 2 ? '#00000014' : '#ffffff10';
        ctx.fillRect(0, y0, 512, 128);
        for (let n = 0; n < 46; n++) {
          ctx.strokeStyle = n % 3 ? streak : light;
          ctx.globalAlpha = 0.12 + rnd() * 0.3;
          ctx.lineWidth = 0.6 + rnd() * 2.2;
          const y = y0 + rnd() * 128, amp = 2 + rnd() * 7, ph = rnd() * 9;
          ctx.beginPath(); ctx.moveTo(0, y);
          for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.02 + ph) * amp);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // 節
        for (let k = 0; k < 2; k++) {
          const kx = rnd() * 512, ky = y0 + 20 + rnd() * 88;
          for (let r = 9; r > 1; r -= 2) {
            ctx.strokeStyle = streak; ctx.globalAlpha = 0.35;
            ctx.beginPath(); ctx.ellipse(kx, ky, r * 1.7, r, 0, 0, Math.PI * 2); ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#00000055'; ctx.fillRect(0, y0, 512, 3);
        ctx.fillRect((plank * 197) % 512, y0, 3, 128);
      }
    });
  }
  const carpetTexture = () => canvasTexture((ctx) => {
    const rnd = seeded(31);
    ctx.fillStyle = '#6e2733'; ctx.fillRect(0, 0, 512, 512);
    for (let n = 0; n < 9000; n++) {
      ctx.fillStyle = rnd() > 0.5 ? '#7d3140' : '#5d1f2a';
      ctx.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }
    ctx.strokeStyle = '#c6a36a'; ctx.lineWidth = 6;
    ctx.strokeRect(26, 26, 460, 460);
    ctx.lineWidth = 2; ctx.strokeRect(48, 48, 416, 416);
    ctx.save(); ctx.translate(256, 256);
    for (const [dx, dy] of [[0, 0], [-150, -150], [150, -150], [-150, 150], [150, 150]]) {
      ctx.beginPath();
      ctx.moveTo(dx, dy - 52); ctx.lineTo(dx + 38, dy); ctx.lineTo(dx, dy + 52); ctx.lineTo(dx - 38, dy);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(dx, dy, 9, 0, Math.PI * 2); ctx.fillStyle = '#c6a36a'; ctx.fill();
    }
    ctx.restore();
  });
  const plasterTexture = () => canvasTexture((ctx) => {
    const rnd = seeded(53);
    ctx.fillStyle = '#e8e0ce'; ctx.fillRect(0, 0, 512, 512);
    for (let n = 0; n < 2600; n++) {
      ctx.fillStyle = rnd() > 0.5 ? '#ded2ba' : '#f2ead8';
      ctx.globalAlpha = 0.25 + rnd() * 0.4;
      ctx.beginPath(); ctx.arc(rnd() * 512, rnd() * 512, 1 + rnd() * 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 0.08; ctx.strokeStyle = '#8b8172';
    for (let n = 0; n < 14; n++) {
      ctx.beginPath();
      const y = rnd() * 512; ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + 24 - rnd() * 48, 340, y - 24 + rnd() * 48, 512, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, 3);
  const parquetTexture = () => canvasTexture((ctx) => {
    const rnd = seeded(97);
    const tones = ['#8a6242', '#7a5436', '#966e4a', '#6e4a30'];
    for (let row = 0; row < 8; row++) for (let col = 0; col < 4; col++) {
      const x = col * 128 + (row % 2) * 64 - 64, y = row * 64;
      ctx.fillStyle = tones[(row * 4 + col) % 4];
      ctx.fillRect(x, y, 128, 64);
      for (let n = 0; n < 16; n++) {
        ctx.strokeStyle = n % 3 ? '#5d3d24' : '#b08256';
        ctx.globalAlpha = 0.15 + rnd() * 0.3; ctx.lineWidth = 0.7 + rnd() * 1.6;
        const gy = y + rnd() * 64;
        ctx.beginPath(); ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + 40, gy + 3 - rnd() * 6, x + 90, gy - 3 + rnd() * 6, x + 128, gy);
        ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.strokeStyle = '#3d2817'; ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 128, 64);
    }
  }, 2);
  const spineCache = new Map();
  function spineMaterial(color) {
    if (!spineCache.has(color)) {
      const hex = `#${color.toString(16).padStart(6, '0')}`;
      spineCache.set(color, material(0xffffff, { map: canvasTexture((ctx) => {
        ctx.fillStyle = hex; ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = '#00000030'; ctx.fillRect(0, 0, 46, 512); ctx.fillRect(466, 0, 46, 512);
        ctx.strokeStyle = '#c6a36a'; ctx.lineWidth = 7;
        for (const y of [70, 110, 402, 442]) { ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(452, y); ctx.stroke(); }
        ctx.fillStyle = '#e8e0ce';
        for (let n = 0; n < 4; n++) ctx.fillRect(150 + (n % 2) * 30, 170 + n * 46, 212 - (n % 2) * 60, 17);
      }) }));
    }
    return spineCache.get(color);
  }
  const walnut = material(0xffffff, { map: woodTexture('#73503b', '#4e3421', '#9a7350', 7) });
  const dark = material(0xffffff, { map: woodTexture('#312721', '#1c1410', '#57463a', 13) });
  const bronze = material(0xc6a36a, { metalness: 0.72, roughness: 0.34 });
  const cream = material(0xffffff, { map: plasterTexture() });
  const parquet = material(0xffffff, { map: parquetTexture(), roughness: 0.55 });
  const runnerMat = material(0xffffff, { map: carpetTexture(), roughness: 0.98 });
  const fabric = material(0x344c46);
  const curtain = material(0x6d2c32, { roughness: 0.95 });
  const lamp = material(0xfce1b2, { emissive: 0xffbc73, emissiveIntensity: 0.7 });
  const stone = canvasTexture((ctx) => {
    ctx.fillStyle = '#cfc9b9';
    ctx.fillRect(0, 0, 512, 512);
    for (let n = 0; n < 36; n++) {
      ctx.strokeStyle = n % 3 ? '#a8a39728' : '#f8f3df70';
      ctx.lineWidth = 1 + n % 4;
      ctx.beginPath();
      const y = (n * 101) % 512;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(130, y - 30, 340, y + 60, 512, y + 17);
      ctx.stroke();
    }
    ctx.strokeStyle = '#8b8172';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 512, 512);
  }, 8);
  const colliders = [];
  const seats = [];
  // 影の光源は天井より上にあるため、頭より高い物（天井・壁・照明）が影を作ると、部屋全体が陰になる。
  // 影を作らない素材（shaders プラグインが userData.castShadow を見る）に替える
  const OVERHEAD = 2.2;
  const shadowless = new Map();
  function overhead(mat) {
    if (!shadowless.has(mat)) {
      const copy = mat.clone();
      copy.userData.castShadow = false;
      shadowless.set(mat, copy);
    }
    return shadowless.get(mat);
  }
  function add(geometry, x, y, z, mat, top = y, parent = group) {
    const mesh = new THREE.Mesh(geometry, top > OVERHEAD ? overhead(mat) : mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function box(x, y, z, w, h, d, mat, solid = false, top = false, parent = group) {
    const mesh = add(new THREE.BoxGeometry(w, h, d), x, y, z, mat, y + h / 2, parent);
    if (solid) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, ...(top ? { topY: y + h / 2 } : {}) });
    return mesh;
  }
  const soft = (x, y, z, w, h, d, mat, radius = 0.04) => add(new RoundedBoxGeometry(w, h, d, 3, radius), x, y, z, mat, y + h / 2);
  const rod = (x, y, z, top, bottom, h, mat, segments = 16, parent = group) =>
    add(new THREE.CylinderGeometry(top, bottom, h, segments), x, y, z, mat, y + h / 2, parent);
  // A wooden frame around an opening or picture facing Z.
  function frame(x, y, z, w, h, bar, depth, mat, parent = group) {
    for (const s of [-1, 1]) {
      box(x + s * (w + bar) / 2, y, z, bar, h + 2 * bar, depth, mat, false, false, parent);
      box(x, y + s * (h + bar) / 2, z, w, bar, depth, mat, false, false, parent);
    }
  }
  // Raised panels along a wainscot: centred at (x, z), running along X or Z.
  function panels(x, z, length, alongX, parent = group) {
    const count = Math.max(1, Math.round(length / 0.8)), step = length / count;
    for (let i = 0; i < count && length > 0.4; i++) {
      const t = (i + 0.5) * step - length / 2;
      if (alongX) box(x + t, 0.5, z, step - 0.16, 0.56, 0.03, walnut, false, false, parent);
      else box(x, 0.5, z + t, 0.03, 0.56, step - 0.16, walnut, false, false, parent);
    }
  }
  function cutawayWall(bounds, x, y, z, w, h, d, mat = cream, keepLower = true) {
    const object = new THREE.Group();
    object.name = 'grand-lobby-wall-cutaway';
    wallRoot.add(object);
    let lower = null;
    if (keepLower) {
      lower = new THREE.Group();
      lower.name = 'grand-lobby-wall-lower';
      lower.visible = false;
      wallRoot.add(lower);
      box(x, 0.14, z, w, 0.28, d, mat, false, false, lower);
    }
    cameraCutaways.push({ object, lower, bounds });
    return object;
  }
  // A closed book with its pages showing.
  function book(x, y, z, w, d, cover) {
    box(x, y + 0.004, z, w, 0.008, d, cover);
    box(x - 0.004, y + 0.02, z, w - 0.02, 0.024, d - 0.016, cream);
    box(x, y + 0.036, z, w, 0.008, d, cover);
    box(x + w / 2 - 0.004, y + 0.02, z, 0.008, 0.04, d, cover);
  }
  box(0, -0.035, 0, half * 2, 0.07, half * 2, material(0xffffff, { map: stone }));
  box(0, ceiling + 0.05, 0, half * 2, 0.10, half * 2, cream, false, false, roofRoot);
  // 西壁は一か所だけShoji入口として開ける。各壁面を個別に登録し、
  // 三人称カメラが通る面だけを切り抜けるようにする。
  const shoji = L.shojiEntry;
  let northWall = null;
  for (const side of [-1, 1]) {
    if (side === -1) {
      for (const [from, to] of wallSpans(-half, half, shoji.z, shoji.width)) {
        const span = to - from;
        const z = (from + to) / 2;
        const wall = cutawayWall({
          min: { x: side > 0 ? half - 0.105 : -half - 0.08, y: 0, z: from },
          max: { x: side > 0 ? half + 0.08 : -half + 0.105, y: ceiling, z: to }
        }, side * (half + 0.04), ceiling / 2, z, 0.08, ceiling, span);
        box(side * (half + 0.04), ceiling / 2, z, 0.08, ceiling, span, cream, false, false, wall);
        for (const y of [0.09, 0.92, ceiling - 0.05]) {
          box(side * (half - 0.045), y, z, 0.09, 0.10, span, dark, false, false, wall);
        }
        box(side * (half - 0.045), 0.48, z, 0.075, 0.82, span, walnut, false, false, wall);
        panels(side * (half - 0.09), z, span - 0.2, false, wall);
      }
      const shojiHeader = cutawayWall({
        min: { x: side * (half + 0.04) - 0.04, y: shoji.height, z: shoji.z - shoji.width / 2 },
        max: { x: side * (half + 0.04) + 0.04, y: ceiling, z: shoji.z + shoji.width / 2 }
      }, side * (half + 0.04), (shoji.height + ceiling) / 2, shoji.z, 0.08, ceiling - shoji.height, shoji.width, cream, false);
      box(side * (half + 0.04), (shoji.height + ceiling) / 2, shoji.z,
        0.08, ceiling - shoji.height, shoji.width, cream, false, false, shojiHeader);
    } else {
      const wall = cutawayWall({
        min: { x: side > 0 ? half - 0.105 : -half - 0.08, y: 0, z: -half },
        max: { x: side > 0 ? half + 0.08 : -half + 0.105, y: ceiling, z: half }
      }, side * (half + 0.04), ceiling / 2, 0, 0.08, ceiling, half * 2);
      box(side * (half + 0.04), ceiling / 2, 0, 0.08, ceiling, half * 2, cream, false, false, wall);
      for (const y of [0.09, 0.92, ceiling - 0.05]) {
        box(side * (half - 0.045), y, 0, 0.09, 0.10, half * 2, dark, false, false, wall);
      }
      box(side * (half - 0.045), 0.48, 0, 0.075, 0.82, half * 2, walnut, false, false, wall);
      panels(side * (half - 0.09), 0, half * 2 - 0.2, false, wall);
    }
    if (side === 1) {
      northWall = cutawayWall({
        min: { x: -half, y: 0, z: half - 0.105 },
        max: { x: half, y: ceiling, z: half + 0.08 }
      }, 0, ceiling / 2, half + 0.04, half * 2, ceiling, 0.08);
      box(0, ceiling / 2, side * (half + 0.04), half * 2, ceiling, 0.08, cream, false, false, northWall);
      for (const y of [0.09, 0.92, ceiling - 0.05]) {
        box(0, y, side * (half - 0.045), half * 2, 0.10, 0.09, dark, false, false, northWall);
      }
      box(0, 0.48, side * (half - 0.045), half * 2, 0.82, 0.075, walnut, false, false, northWall);
      panels(0, side * (half - 0.09), half * 2 - 0.2, true, northWall);
    }
  }

  // Which Shojiの既存建具を西壁の開口へ組み込む。
  const entrance = createEntrance(group, {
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
    wood: walnut,
    paper: cream,
    pale: bronze,
    cloth: curtain,
    beyond: dark
  });
  entrance.root.name = 'which-shoji-lobby-entrance';
  entrance.root.position.set(-half + 0.015, 0, shoji.z);
  entrance.root.rotation.y = Math.PI / 2;
  // メザニン下の扉上部が床スラブに触れないよう、床からの高さを維持して僅かに縮小する。
  entrance.root.scale.y = 0.98;
  // A real opening through every wall layer, including the wainscot and trims.
  const { x: entryX } = HOTEL_ENTRANCE;
  const { width, height } = DOOR_OPENING;
  for (const [left, right] of wallSpans(-half, half, entryX, width)) {
    const x = (left + right) / 2;
    const w = right - left;
    const wall = cutawayWall({
      min: { x: left, y: 0, z: -half - 0.08 },
      max: { x: right, y: ceiling, z: -half + 0.105 }
    }, x, ceiling / 2, -half - 0.04, w, ceiling, 0.08);
    box(x, ceiling / 2, -half - 0.04, w, ceiling, 0.08, cream, false, false, wall);
    box(x, 0.48, -half + 0.045, w, 0.82, 0.075, walnut, false, false, wall);
    panels(x, -half + 0.09, w - 0.2, true, wall);
    for (const y of [0.09, 0.92, ceiling - 0.05]) box(x, y, -half + 0.045, w, 0.10, 0.09, dark, false, false, wall);
  }
  const southHeader = cutawayWall({
    min: { x: entryX - width / 2, y: height, z: -half - 0.08 },
    max: { x: entryX + width / 2, y: ceiling, z: -half + 0.105 }
  }, entryX, (height + ceiling) / 2, -half - 0.04, width, ceiling - height, 0.08, cream, false);
  box(entryX, (height + ceiling) / 2, -half - 0.04, width, ceiling - height, 0.08, cream, false, false, southHeader);
  box(entryX, ceiling - 0.05, -half + 0.045, width, 0.10, 0.09, dark, false, false, southHeader);
  // The casing hides where the wall layers meet the opening.
  for (const side of [-1, 1]) box(entryX + side * (width / 2 + 0.045), height / 2, -half + 0.04, 0.1, height, 0.16, dark);
  box(entryX, height + 0.055, -half + 0.04, width + 0.3, 0.12, 0.2, dark);
  // A short, dark vestibule makes the entrance look like a real passage.
  const corridorDepth = 1.8;
  const corridorZ = -half - corridorDepth / 2;
  box(entryX, -0.035, corridorZ, width, 0.07, corridorDepth, dark);
  box(entryX, ceiling + 0.05, corridorZ, width, 0.10, corridorDepth, dark);
  for (const side of [-1, 1]) {
    const x = entryX + side * (width / 2 + 0.05);
    box(x, ceiling / 2, corridorZ, 0.10, ceiling, corridorDepth, cream);
    box(x - side * 0.07, 0.44, corridorZ, 0.06, 0.88, corridorDepth, walnut);
  }
  box(entryX, ceiling / 2, -half - corridorDepth, width + 0.2, ceiling, 0.10, material(0x100c0b));
  // Pilasters against the north wall; the capital sits below the mezzanine beams.
  for (const x of L.columns.xs) {
    box(x, ceiling / 2, L.columns.z, L.columns.width, ceiling, L.columns.depth, dark, false, false, northWall);
    box(x, 0.12, L.columns.z - 0.01, 0.17, 0.24, 0.23, dark, false, false, northWall);
    box(x, 2.3, L.columns.z - 0.02, 0.17, 0.06, 0.23, bronze, false, false, northWall);
    box(x, L.columns.capitalTopY - 0.04, L.columns.z - 0.03, 0.21, 0.08, 0.26, dark, false, false, northWall);
  }
  // Inlaid rug and central chandelier.
  const rug = material(0xffffff, { map: canvasTexture((ctx) => {
    ctx.fillStyle = '#792b36'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#c6a36a'; ctx.lineWidth = 5;
    for (const margin of [16, 29, 47]) ctx.strokeRect(margin, margin, 512 - margin * 2, 512 - margin * 2);
    for (let n = 0; n < 5; n++) {
      const y = 70 + n * 90;
      ctx.beginPath(); ctx.moveTo(256, y - 30); ctx.lineTo(306, y); ctx.lineTo(256, y + 30); ctx.lineTo(206, y); ctx.closePath(); ctx.stroke();
    }
  }) });
  box(0, 0.012, 0, 2.45, 0.018, 6.8, rug);
  // Shared fixture used by both the hotel lobby and Golden Hall.
  createHotelChandelier(group, {
    x: L.chandelier.x, y: L.chandelier.y, z: L.chandelier.z, ceiling,
    scale: L.chandelier.scale, lightIntensity: L.chandelier.lightIntensity,
    metalMaterial: bronze, shadeMaterial: lamp
  });
  // Reception is offset from the central carpet, leaving a clear arrival axis from the entrance.
  const reception = L.reception;
  box(reception.x, 0.40, reception.z, 1.65, 0.80, 0.78, walnut, true, false);
  soft(reception.x, 0.83, reception.z, 1.78, 0.06, 0.9, dark, 0.02);
  box(reception.x, 0.05, reception.z, 1.71, 0.1, 0.84, dark);
  for (const x of [reception.x - 0.53, reception.x, reception.x + 0.53]) {
    // Both long sides carry framed panels.
    for (const side of [-1, 1]) {
      box(x, 0.44, reception.z + side * 0.395, 0.42, 0.54, 0.02, walnut);
      frame(x, 0.44, reception.z + side * 0.395, 0.42, 0.54, 0.015, 0.03, bronze);
    }
  }
  // The guest book and a brass desk bell.
  book(reception.x - 0.35, 0.86, reception.z, 0.36, 0.26, material(0x6d2c32));
  const bell = new THREE.Group();
  bell.name = 'grand-lobby-reception-bell';
  bell.userData.moving = true;
  bell.position.set(reception.bellX, 0, reception.bellZ);
  group.add(bell);
  rod(0, 0.87, 0, 0.07, 0.075, 0.02, dark, 24, bell);
  add(new THREE.SphereGeometry(0.06, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    0, 0.885, 0, bronze, 0.945, bell);
  rod(0, 0.955, 0, 0.009, 0.009, 0.03, bronze, 10, bell);
  const seat = L.seats[0];
  seats.push(seat);
  box(seat.x, 0.385, seat.wz, 0.46, 0.06, 0.46, walnut);
  soft(seat.x, 0.44, seat.wz - 0.01, 0.47, 0.08, 0.45, fabric, 0.03);
  for (const dx of [-0.2, 0.2]) {
    box(seat.x + dx, 0.18, seat.wz - 0.2, 0.045, 0.36, 0.045, dark);
    // The rear legs continue up as the uprights of the backrest.
    box(seat.x + dx, 0.51, seat.wz + 0.22, 0.045, 1.02, 0.045, dark);
    box(seat.x + dx, 0.2, seat.wz, 0.025, 0.03, 0.4, dark);
  }
  box(seat.x, 0.97, seat.wz + 0.22, 0.38, 0.09, 0.035, walnut);
  box(seat.x, 0.58, seat.wz + 0.22, 0.38, 0.05, 0.035, walnut);
  soft(seat.x, 0.765, seat.wz + 0.21, 0.36, 0.33, 0.05, fabric, 0.02);
  // Lounge bench along the west wall, clear of the shoji entrance.
  const bench = L.bench;
  box(bench.x, 0.28, bench.z, 1.0, 0.56, 2.65, walnut, true);
  box(bench.x, 0.04, bench.z, 1.02, 0.08, 2.67, dark);
  for (const z of [0.18, 1.42]) {
    soft(bench.x + 0.06, 0.59, z, 0.86, 0.13, 1.22, fabric, 0.045);
    soft(bench.x - 0.34, 0.9, z, 0.17, 0.58, 1.22, fabric, 0.06).rotation.z = 0.1;
  }
  box(bench.x - 0.47, 0.83, bench.z, 0.06, 0.62, 2.65, walnut);
  for (const z of [-0.485, 2.085]) {
    box(bench.x, 0.67, z, 1.0, 0.26, 0.08, walnut);
    soft(bench.x, 0.83, z, 1.02, 0.07, 0.13, walnut, 0.025);
  }
  seats.push(L.seats[1], L.seats[2]);
  // Low table between the two bench seats: the collider is its full outline, the frame is open.
  colliders.push({
    minX: bench.tableX - 0.34, maxX: bench.tableX + 0.34,
    minZ: bench.tableZ - 0.34, maxZ: bench.tableZ + 0.34, topY: 0.48
  });
  soft(bench.tableX, 0.455, bench.tableZ, 0.80, 0.05, 0.80, dark, 0.02);
  box(bench.tableX, 0.40, bench.tableZ, 0.66, 0.06, 0.66, walnut);
  box(bench.tableX, 0.13, bench.tableZ, 0.64, 0.03, 0.64, walnut);
  for (const dx of [-0.31, 0.31]) for (const dz of [-0.31, 0.31]) {
    box(bench.tableX + dx, 0.215, bench.tableZ + dz, 0.055, 0.43, 0.055, dark);
  }
  book(bench.tableX - 0.05, 0.48, bench.tableZ, 0.27, 0.2, material(0x2f4a5a));
  book(bench.tableX - 0.03, 0.52, bench.tableZ - 0.01, 0.22, 0.17, material(0x8a6a3c));
  // Quiet framed landscape, rather than destination billboards.
  const art = material(0xffffff, { map: canvasTexture((ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#8b9a98');
    sky.addColorStop(0.55, '#d8bba1');
    sky.addColorStop(1, '#4a5c58');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 512);
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = ['#83918c', '#657970', '#354d47'][layer];
      ctx.beginPath();
      ctx.moveTo(0, 512);
      for (let x = 0; x <= 512; x += 16) ctx.lineTo(x,
        180 + 65 * layer + 40 * Math.sin(x * 0.012 + layer * 2) + 24 * Math.cos(x * 0.029));
      ctx.lineTo(512, 512);
      ctx.closePath();
      ctx.fill();
    }
  }) });
  box(L.painting.x, L.painting.y, L.painting.z, L.painting.width, L.painting.height, 0.07, cream);
  frame(L.painting.x, L.painting.y, L.painting.z + 0.02, 1.94, 1.13, 0.09, 0.12, walnut);
  frame(L.painting.x, L.painting.y, L.painting.z + 0.04, 1.81, 1.00, 0.02, 0.03, bronze);
  box(L.painting.x, L.painting.y, L.painting.z + 0.04, 1.81, 1.00, 0.02, art);
  // Sconces on the two middle pilasters.
  for (const x of [-1.25, 1.25]) {
    box(x, 1.8, 5.745, 0.09, 0.34, 0.03, bronze);
    rod(x, 1.72, 5.675, 0.05, 0.02, 0.05, bronze);
    box(x, 1.71, 5.715, 0.02, 0.02, 0.08, bronze);
    rod(x, 1.83, 5.675, 0.075, 0.05, 0.17, lamp, 20);
  }
  // Night windows with sills and curtains.
  for (const x of [-2.2, 2.2]) {
    const glass = material(0x1e3945, { emissive: 0x315568, emissiveIntensity: 0.38, roughness: 0.2 });
    box(x, 1.65, 5.95, 1.46, 1.25, 0.06, glass, false, false, northWall);
    frame(x, 1.65, 5.93, 1.46, 1.25, 0.09, 0.14, walnut, northWall);
    box(x, 1.65, 5.91, 0.035, 1.25, 0.04, walnut, false, false, northWall);
    box(x, 1.65, 5.91, 1.46, 0.035, 0.04, walnut, false, false, northWall);
    box(x, 0.97, 5.87, 1.74, 0.045, 0.24, walnut, false, false, northWall);
    // Curtains on a rod, drawn to the sides.
    rod(x, 2.43, 5.8, 0.014, 0.014, 1.86, bronze, 10, northWall).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      add(new THREE.SphereGeometry(0.028, 12, 8), x + side * 0.93, 2.43, 5.8, bronze, 2.5, northWall);
      box(x + side * 0.88, 2.43, 5.87, 0.02, 0.02, 0.14, bronze, false, false, northWall);
      for (let i = 0; i < 5; i++) rod(x + side * (0.87 - i * 0.052), 1.715, 5.8 + (i % 2) * 0.018, 0.032, 0.036, 1.43, curtain, 10, northWall);
    }
  }
  // ---- 2階（入口から見て奥側のメザニン＋L字方向へ上がる階段） ----
  colliders.push(...secondFloorColliders());
  const FY = LOBBY_FLOOR_Y;
  // 階段は標準 stairs プラグインで作る（段高は自動で12cm以下）
  const stairs = createStairs({
    height: FY, steps: STAIR.steps, tread: STAIR.tread, width: STAIR.width,
    position: [STAIR.centerX, 0, STAIR.southEdge], yaw: Math.PI, railing: 'both',
    runner: true, materials: { body: walnut, tread: dark, rail: bronze, runner: runnerMat }
  });
  group.add(stairs.group);
  colliders.push(...stairs.colliders);
  // 手すり・支柱・端部装飾は階段プラグインに一本化する。
  // 以前のロビー独自支柱はプラグインの支柱と重複していた。
  // 2階の床スラブ（下面は梁付き）
  for (const f of [MEZZANINE, LANDING]) {
    const w = f.maxX - f.minX, d = f.maxZ - f.minZ;
    const cx = (f.minX + f.maxX) / 2, cz = (f.minZ + f.maxZ) / 2;
    box(cx, FY - 0.09, cz, w, 0.18, d, walnut);
    box(cx, FY - 0.005, cz, w, 0.03, d, parquet);
    box(cx, FY - 0.22, cz, w, 0.08, d, dark);
    // 下面の梁
    for (let bx = f.minX + 0.4; bx < f.maxX - 0.2; bx += 0.8) {
      box(bx, FY - 0.31, cz, 0.14, 0.1, d, dark);
    }
  }
  // 2階の開いた縁すべての手すり。階段の勾配手すりと同じ経路ビルダー・同じ意匠
  // （木の上桟＋真鍮の中桟・縦棒）で、踊り場東縁・北縁、メザニン東縁・南縁、
  // 階段吹き抜け西縁を一続きに張る。踊り場からメザニンへ入る口だけ開ける。
  // 縦棒は床縁の笠木（curb）に座る。
  const secondFloorRail = createRailing(SECOND_FLOOR_RAIL_PATHS, {
    materials: { railTop: walnut, rail: bronze },
    idPrefix: 'grand-lobby-rail',
    curb: true
  });
  group.add(secondFloorRail.group);
  colliders.push(...secondFloorRail.colliders);
  // 2階のしつらえ: 西端は北壁際の本棚を背にした読書コーナー、中央北壁は
  // 低い展示台、東端は踊り場入口の動線より北に席とサイドテーブルを置く。
  // 家具はすべて北壁側に寄せ、南側（手すり沿い）の通路を空ける。
  const upper = L.upper;
  const bookColors = [0x6d2c32, 0x2f4a5a, 0x8a6a3c, 0x344c46, 0x73503b, 0x4a3a5a];
  // 東西を向く椅子。side は背もたれのある側（-1 西、+1 東）。
  const upperChair = (cx, cz, side) => {
    box(cx, FY + 0.4, cz, 0.44, 0.05, 0.44, walnut);
    soft(cx, FY + 0.45, cz, 0.45, 0.07, 0.43, fabric, 0.03);
    for (const dx of [-0.18, 0.18]) for (const dz of [-0.18, 0.18]) {
      box(cx + dx, FY + 0.19, cz - dz, 0.04, 0.38, 0.04, dark);
    }
    box(cx + side * 0.21, FY + 0.72, cz, 0.04, 0.6, 0.44, walnut);
  };
  // 西端の読書コーナー: 本棚は北壁際で背後に通れない。
  const shelf = upper.bookshelf;
  box(upper.reading.rugX, FY + 0.02, upper.reading.rugZ,
    upper.reading.rugWidth, 0.02, upper.reading.rugDepth, rug);
  colliders.push({
    minX: shelf.x - shelf.width / 2, maxX: shelf.x + shelf.width / 2,
    minZ: shelf.z - shelf.depth / 2 - 0.03, maxZ: shelf.z + shelf.depth / 2 + 0.03,
    minY: FY, topY: FY + shelf.height
  });
  box(shelf.x, FY + shelf.height / 2, shelf.z, shelf.width, shelf.height, shelf.depth, walnut);
  for (let row = 0; row < 4; row++) {
    const y = FY + 0.28 + row * 0.44;
    box(shelf.x, y - 0.14, shelf.z - 0.17, 2.05, 0.035, 0.24, dark);
    for (let i = 0; i < 16; i++) {
      if ((i * 7 + row * 3) % 11 === 5) continue;
      box(shelf.x - 0.95 + i * 0.125, y, shelf.z - 0.14, 0.085,
        0.26 + ((i + row) % 3) * 0.03, 0.17,
        spineMaterial(bookColors[(i + row * 2) % bookColors.length]));
    }
  }
  colliders.push({
    minX: upper.reading.tableX - 0.45, maxX: upper.reading.tableX + 0.45,
    minZ: upper.reading.tableZ - 0.35, maxZ: upper.reading.tableZ + 0.35,
    minY: FY, topY: FY + 0.46
  });
  soft(upper.reading.tableX, FY + 0.44, upper.reading.tableZ, 0.9, 0.05, 0.7, dark, 0.02);
  for (const dx of [-0.38, 0.38]) for (const dz of [-0.28, 0.28]) {
    box(upper.reading.tableX + dx, FY + 0.21, upper.reading.tableZ - dz, 0.05, 0.42, 0.05, dark);
  }
  book(upper.reading.tableX - 0.05, FY + 0.47, upper.reading.tableZ, 0.27, 0.2, material(0x6d2c32));
  for (const side of [-1, 1]) {
    const seat = L.seats[side < 0 ? 3 : 4];
    seats.push(seat);
    upperChair(seat.x, seat.wz, side);
  }
  rod(upper.reading.lampX, FY + 0.75, upper.reading.lampZ, 0.03, 0.05, 1.5, bronze, 10);
  rod(upper.reading.lampX, FY + 1.58, upper.reading.lampZ, 0.13, 0.2, 0.24, lamp, 20);
  colliders.push({
    minX: upper.reading.lampX - 0.15, maxX: upper.reading.lampX + 0.15,
    minZ: upper.reading.lampZ - 0.15, maxZ: upper.reading.lampZ + 0.15,
    minY: FY, topY: FY + 1.7
  });
  // 中央北壁の展示台: 柱と柱の間に収め、天板に本を置く。
  const display = upper.console;
  colliders.push({
    minX: display.x - display.width / 2, maxX: display.x + display.width / 2,
    minZ: display.z - display.depth / 2, maxZ: display.z + display.depth / 2,
    minY: FY, topY: FY + display.height
  });
  box(display.x, FY + display.height / 2, display.z,
    display.width, display.height, display.depth, walnut);
  soft(display.x, FY + display.height + 0.025, display.z,
    display.width + 0.08, 0.05, display.depth + 0.08, dark, 0.02);
  box(display.x, FY + 0.05, display.z, display.width + 0.04, 0.1, display.depth + 0.04, dark);
  for (const x of [display.x - 0.45, display.x + 0.45]) {
    box(x, FY + 0.47, display.z - display.depth / 2 - 0.01, 0.66, 0.58, 0.02, walnut);
    frame(x, FY + 0.47, display.z - display.depth / 2 - 0.01, 0.66, 0.58, 0.015, 0.03, bronze);
  }
  book(display.x - 0.45, FY + display.height + 0.05, display.z, 0.34, 0.24, material(0x2f4a5a));
  book(display.x - 0.43, FY + display.height + 0.09, display.z - 0.01, 0.27, 0.19, material(0x8a6a3c));
  book(display.x + 0.42, FY + display.height + 0.05, display.z, 0.3, 0.22, material(0x6d2c32));
  // 東端の席: 入口の動線（z=3.36..4.0）より北で、部屋側（西）を向く。
  const nook = upper.eastNook;
  box(nook.rugX, FY + 0.02, nook.rugZ, nook.rugWidth, 0.02, nook.rugDepth, rug);
  colliders.push({
    minX: nook.tableX - nook.tableWidth / 2, maxX: nook.tableX + nook.tableWidth / 2,
    minZ: nook.tableZ - nook.tableDepth / 2, maxZ: nook.tableZ + nook.tableDepth / 2,
    minY: FY, topY: FY + 0.46
  });
  soft(nook.tableX, FY + 0.44, nook.tableZ, nook.tableWidth, 0.05, nook.tableDepth, dark, 0.02);
  for (const dx of [-0.24, 0.24]) for (const dz of [-0.18, 0.18]) {
    box(nook.tableX + dx, FY + 0.21, nook.tableZ - dz, 0.05, 0.42, 0.05, dark);
  }
  book(nook.tableX - 0.04, FY + 0.47, nook.tableZ, 0.27, 0.2, material(0x344c46));
  seats.push(L.seats[5]);
  upperChair(L.seats[5].x, L.seats[5].wz, 1);
  // 上階の窓（南壁）
  for (const x of [-2.2, 2.2]) {
    const glass = material(0x1e3945, { emissive: 0x315568, emissiveIntensity: 0.38, roughness: 0.2 });
    box(x, FY + 1.55, 5.95, 1.46, 1.25, 0.06, glass);
    frame(x, FY + 1.55, 5.93, 1.46, 1.25, 0.09, 0.14, walnut);
    box(x, FY + 1.55, 5.91, 0.035, 1.25, 0.04, walnut);
    box(x, FY + 0.87, 5.87, 1.74, 0.045, 0.24, walnut);
  }
  // 動かないため、素材ごとにまとめて描画の回数を減らす
  freezeStatic([group]);
  mergeStaticMeshes([group], new Set());
  const surfaceAt = (x, z) => (Math.abs(x) < 1.23 && Math.abs(z) < 3.4 ? 'carpet' : 'stone');
  return {
    colliders, seats, surfaceAt, bell, entrance,
    cameraCutaway: { parts: cameraCutaways, roof: { object: roofRoot, cameraHeight: 2.7 } }
  };
}
