import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { freezeStatic, mergeStaticMeshes } from 'metaroom/static-batch.js';
import { HOTEL_ENTRANCE } from './doorway.js';
import { GRAND_LOBBY_LAYOUT as L, grandLobbySurfaceAt } from './layout.js';
import { surface, surfaceUV } from '../../../extrapack/src/rooms/shared/surfaces.js';
import { DOOR_OPENING, wallSpans } from '../../../extrapack/src/rooms/shared/doorway.js';
import { createHotelChandelier } from '../../../extrapack/src/rooms/shared/chandelier.js';
import {
  LOBBY_FLOOR_Y, MEZZANINE, LANDING, STAIR, SECOND_FLOOR_RAIL_PATHS, secondFloorColliders
} from './second-floor.js';
import { createRailing, createStairs } from 'metaroom/plugins/stairs';
import { createEntrance } from '../../../extrapack/src/rooms/which-shoji/entrance.js';
import {
  clockAngles, createGlobeSpin, createLivePianoKeys, hasBlackKeyAfter,
  pianoBlackKeyDips, pianoKeyDips, pianoWhiteKeyX,
  PIANO_MELODY, PIANO_WHITE_KEYS, PIANO_WHITE_KEY_WIDTH
} from './props-motion.js';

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
  // 和柄の描き込み。割合は洋6.5:和3.5で、柄は縁取りや小物に控えめに効かせる。
  // 青海波: 半円を重ねた波の帯。(x, y) から幅 w・高さ h の帯に描く。
  const seigaiha = (ctx, x, y, w, h, color, r = 26) => {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = color; ctx.lineWidth = 2.4;
    // 行間隔を帯の高さで割り切れる値にして、繰り返しの継ぎ目を出さない。
    const stepY = h / Math.max(1, Math.round(h / (r * 0.52)));
    for (let row = 0; row * stepY < h + r; row++) {
      const cy = y + row * stepY;
      const offset = row % 2 ? r : 0;
      for (let cx = x - r + offset; cx < x + w + r; cx += r * 2) {
        for (const rr of [r, r * 0.68, r * 0.36]) {
          ctx.beginPath(); ctx.arc(cx, cy, rr, Math.PI, 0); ctx.stroke();
        }
      }
    }
    ctx.restore();
  };
  // 七宝: 円を重ねた輪の柄。クッション等の小物用。
  const shippo = (ctx, color, r = 44) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2.2;
    for (let row = -1; row * r < 512 + r; row++) {
      for (let col = -1; col * r < 512 + r; col++) {
        const cx = col * r + (row % 2 ? r / 2 : 0), cy = row * r * 0.86;
        ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2); ctx.stroke();
      }
    }
  };
  const GOLD = '#b9975c';
  const carpetTexture = () => canvasTexture((ctx) => {
    const rnd = seeded(31);
    ctx.fillStyle = '#6e2733'; ctx.fillRect(0, 0, 512, 512);
    for (let n = 0; n < 9000; n++) {
      ctx.fillStyle = rnd() > 0.5 ? '#7d3140' : '#5d1f2a';
      ctx.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }
    // 両縁に青海波の帯。ランナーの進行方向に沿って継ぎ目なく流れる。
    for (const x of [0, 512 - 64]) {
      ctx.fillStyle = '#4a1e28'; ctx.fillRect(x, 0, 64, 512);
      seigaiha(ctx, x, 0, 64, 512, 'rgba(185,151,92,0.6)', 30);
    }
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
    for (const x of [70, 442]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke(); }
    ctx.lineWidth = 2.5;
    ctx.save(); ctx.translate(256, 256);
    for (const [dx, dy] of [[0, 0], [0, -170], [0, 170]]) {
      ctx.beginPath();
      ctx.moveTo(dx, dy - 52); ctx.lineTo(dx + 38, dy); ctx.lineTo(dx, dy + 52); ctx.lineTo(dx - 38, dy);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(dx, dy, 9, 0, Math.PI * 2); ctx.fillStyle = GOLD; ctx.fill();
    }
    ctx.restore();
  });
  // 漆喰は斑の強い共通質感より、従来の淡い描き込みの方が壁に合う。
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
  }, 6);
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
  // 木目は他部屋と共通の質感（surfaces.js、法線マップ＋実寸UV）。
  // 箱は box() が実寸UVを付ける。階段・手すりはプラグイン側のUVが
  // メートル単位で渡るため、タイル寸法の逆数を repeat に入れた複製を使う
  // （質感テクスチャ自体は他部屋と共有されるので複製してから変える）。
  const woodSurface = (color, roughness = 0.62, metric = false) => {
    const mat = surface(material(color, { roughness }), 'wood');
    mat.normalScale.set(0.55, 0.55);
    if (metric) {
      const { tile } = mat.userData.surface;
      for (const key of ['map', 'normalMap']) {
        const source = mat[key];
        const clone = source.clone();
        clone.repeat.set(1 / tile[0], 1 / tile[1]);
        clone.needsUpdate = true;
        source.userData.ready?.then(() => { clone.needsUpdate = true; });
        mat[key] = clone;
      }
    }
    return mat;
  };
  // 木色の階層: 床は明るく、腰板・家具は濃く、階段はその中間。
  // 同じ共通木目を色替え（tint）するだけなので尺度は揃ったまま。
  const walnut = woodSurface(0x54382a);
  const dark = woodSurface(0x2e241e);
  const floorWood = woodSurface(0x9a764f, 0.55);
  const beamWood = woodSurface(0x77563c);
  const stairBody = woodSurface(0x5d3f2c, 0.62, true);
  const stairTread = woodSurface(0x45301f, 0.62, true);
  const railTop = woodSurface(0x54382a, 0.62, true);
  // 真鍮は少し燻して和に寄せる（手すり・シャンデリア・金物で共通）。
  const bronze = material(0xb28c55, { metalness: 0.62, roughness: 0.42 });
  const cream = material(0xffffff, { map: plasterTexture(), roughness: 0.95 });
  const runnerMat = material(0xffffff, { map: carpetTexture(), roughness: 0.98 });
  const fabric = material(0x344c46, { roughness: 0.92 });
  // クッションは臙脂地に七宝の和柄織物。
  const cushionAccent = material(0xffffff, { roughness: 0.92, map: canvasTexture((ctx) => {
    ctx.fillStyle = '#6d2c32'; ctx.fillRect(0, 0, 512, 512);
    shippo(ctx, 'rgba(185,151,92,0.55)');
  }) });
  const curtain = material(0x6d2c32, { roughness: 0.95 });
  // 行灯の和紙面。生成りで、少し暖かい光。
  const washi = material(0xf6ead2, { emissive: 0xffb066, emissiveIntensity: 0.62, roughness: 0.9 });
  // シャンデリアは洋の主役のまま、シェードの下縁に青海波の細い帯だけ入れる。
  const chandelierShadeTex = canvasTexture((ctx) => {
    ctx.fillStyle = '#fce1b2'; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#6d2c32'; ctx.fillRect(0, 512 - 92, 512, 92);
    seigaiha(ctx, 0, 512 - 92, 512, 92, GOLD, 30);
    ctx.fillStyle = GOLD; ctx.fillRect(0, 512 - 100, 512, 6);
  });
  const chandelierShade = material(0xffffff, {
    map: chandelierShadeTex, emissive: 0xffbc73,
    emissiveMap: chandelierShadeTex, emissiveIntensity: 0.55
  });
  // 盆栽の葉は単色の塊にせず、針葉の斑を描き込む。
  const leafTexture = (base, fleck) => canvasTexture((ctx) => {
    const rnd = seeded(61);
    ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = fleck; ctx.lineWidth = 2;
    for (let n = 0; n < 2600; n++) {
      const x = rnd() * 512, y = rnd() * 512, a = rnd() * Math.PI;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); ctx.stroke();
    }
  }, 3);
  const leafDark = material(0xffffff, { map: leafTexture('#2e4a34', '#46684a'), roughness: 0.95 });
  const leafLight = material(0xffffff, { map: leafTexture('#3d5c42', '#5d7f5e'), roughness: 0.95 });
  const terracotta = material(0x8a5540, { roughness: 0.85 });
  const colliders = [];
  const seats = [];
  // 動く置物（ピアノの鍵・地球儀・時計の針）の参照境界。
  // 静的統合でまとめられたり行列が凍ったりしないよう保護する。
  const animatedRefs = new Set();
  const movingGroup = (parent, x, y, z) => {
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.userData.moving = true;
    parent.add(holder);
    animatedRefs.add(holder);
    return holder;
  };
  // 2点間を結ぶ棒（ピアノの突き上げ棒・地球儀の腕など）。
  const rodBetween = (parent, from, to, radius, mat) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const length = a.distanceTo(b);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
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
    const geometry = new THREE.BoxGeometry(w, h, d);
    if (mat.userData?.surface) surfaceUV(geometry, mat);
    const mesh = add(geometry, x, y, z, mat, y + h / 2, parent);
    if (solid) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, ...(top ? { topY: y + h / 2 } : {}) });
    return mesh;
  }
  const soft = (x, y, z, w, h, d, mat, radius = 0.04, parent = group) => {
    const geometry = new RoundedBoxGeometry(w, h, d, 3, radius);
    if (mat.userData?.surface) {
      const { tile } = mat.userData.surface;
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile[0], uv.getY(i) * d / tile[1]);
    }
    return add(geometry, x, y, z, mat, y + h / 2, parent);
  };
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
  // 長押風の水平ライン。腰板と回り縁の間で壁の無地を区切る。
  // その壁の切り抜きグループに入れること。
  function nageshi(x, z, length, alongX, parent) {
    const y = L.wa.nageshiY;
    if (alongX) {
      box(x, y, z, length, 0.09, 0.07, walnut, false, false, parent);
      box(x, y - 0.065, z, length, 0.04, 0.05, dark, false, false, parent);
    } else {
      box(x, y, z, 0.07, 0.09, length, walnut, false, false, parent);
      box(x, y - 0.065, z, 0.05, 0.04, length, dark, false, false, parent);
    }
  }
  function cutawayWall(bounds, x, _y, z, w, _h, d, mat = cream, keepLower = true) {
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
  box(0, -0.035, 0, half * 2, 0.07, half * 2, floorWood);
  box(0, ceiling + 0.05, 0, half * 2, 0.10, half * 2, cream, false, false, roofRoot);
  // 西壁は一か所だけShoji入口として開ける。各壁面を個別に登録し、
  // 三人称カメラが通る面だけを切り抜けるようにする。
  const shoji = L.shojiEntry;
  let northWall = null;
  let eastWall = null;
  let southWallWest = null;
  let southWallEast = null;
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
        nageshi(side * (half - 0.035), z, span, false, wall);
      }
      const shojiHeader = cutawayWall({
        min: { x: side * (half + 0.04) - 0.04, y: shoji.height, z: shoji.z - shoji.width / 2 },
        max: { x: side * (half + 0.04) + 0.04, y: ceiling, z: shoji.z + shoji.width / 2 }
      }, side * (half + 0.04), (shoji.height + ceiling) / 2, shoji.z, 0.08, ceiling - shoji.height, shoji.width, cream, false);
      box(side * (half + 0.04), (shoji.height + ceiling) / 2, shoji.z,
        0.08, ceiling - shoji.height, shoji.width, cream, false, false, shojiHeader);
      nageshi(side * (half - 0.035), shoji.z, shoji.width, false, shojiHeader);
    } else {
      const wall = cutawayWall({
        min: { x: side > 0 ? half - 0.105 : -half - 0.08, y: 0, z: -half },
        max: { x: side > 0 ? half + 0.08 : -half + 0.105, y: ceiling, z: half }
      }, side * (half + 0.04), ceiling / 2, 0, 0.08, ceiling, half * 2);
      eastWall = wall;
      box(side * (half + 0.04), ceiling / 2, 0, 0.08, ceiling, half * 2, cream, false, false, wall);
      for (const y of [0.09, 0.92, ceiling - 0.05]) {
        box(side * (half - 0.045), y, 0, 0.09, 0.10, half * 2, dark, false, false, wall);
      }
      box(side * (half - 0.045), 0.48, 0, 0.075, 0.82, half * 2, walnut, false, false, wall);
      panels(side * (half - 0.09), 0, half * 2 - 0.2, false, wall);
      nageshi(side * (half - 0.035), 0, half * 2, false, wall);
    }
    if (side === 1) {
      northWall = cutawayWall({
        min: { x: -half, y: 0, z: half - 0.105 },
        max: { x: half, y: ceiling, z: half + 0.08 }
      }, 0, ceiling / 2, half + 0.04, half * 2, ceiling, 0.08);
      // 北壁は窓の実開口（上下階×2）を開けて組み立てる。窓の夜景は
      // 開口の奥に層を分けて置くので、壁が塞いでいると絵貼りになる。
      const win = L.windows;
      const winHalfW = win.width / 2, winHalfH = win.height / 2;
      const winRows = [win.lowerY, L.upperY + win.upperOffsetY];
      const solidStrips = [[-half, win.xs[0] - winHalfW],
        [win.xs[0] + winHalfW, win.xs[1] - winHalfW], [win.xs[1] + winHalfW, half]];
      for (const [from, to] of solidStrips) {
        box((from + to) / 2, ceiling / 2, side * (half + 0.04), to - from, ceiling, 0.08, cream, false, false, northWall);
      }
      for (const wx of win.xs) {
        const bands = [[0, winRows[0] - winHalfH],
          [winRows[0] + winHalfH, winRows[1] - winHalfH],
          [winRows[1] + winHalfH, ceiling]];
        for (const [from, to] of bands) {
          box(wx, (from + to) / 2, side * (half + 0.04), win.width, to - from, 0.08, cream, false, false, northWall);
        }
      }
      for (const y of [0.09, 0.92, ceiling - 0.05]) {
        box(0, y, side * (half - 0.045), half * 2, 0.10, 0.09, dark, false, false, northWall);
      }
      box(0, 0.48, side * (half - 0.045), half * 2, 0.82, 0.075, walnut, false, false, northWall);
      panels(0, side * (half - 0.09), half * 2 - 0.2, true, northWall);
      nageshi(0, side * (half - 0.035), half * 2, true, northWall);
    }
  }

  // Which Shojiの既存建具を西壁の開口へ組み込む。
  const entrance = createEntrance(group, {
    box(parent, material, x, y, z, w, h, d) {
      const geometry = new THREE.BoxGeometry(w, h, d);
      if (material.userData?.surface) surfaceUV(geometry, material);
      const mesh = new THREE.Mesh(geometry, material);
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
  // 西壁 z=-2.4 はメザニン（北側 z=2.4..6）の下ではなく、開口高 2.62 に対して
  // 建具高は 2.52 で収まるため、縮小せずそのまま組み込む。
  // ただしそのままでは鴨居の上 10 cm・柱の両脇 1.5 cm・敷居の下 17 cm が
  // 隙間になるので、枠まわりで開口に収める。入口自体は切り抜きグループ外
  // なので、枠も同じ group に入れる（長押は開口上の壁側で途切れていない）。
  const surround = L.shojiSurround;
  // 鴨居の上の詰め木。前面は鴨居前面（x=-5.645）に揃え、開口上端を越える。
  box(-half + 0.14, (surround.headerBottomY + surround.headerTopY) / 2, shoji.z,
    0.44, surround.headerTopY - surround.headerBottomY, shoji.width, walnut);
  // 柱と壁の継ぎ目を覆う縦枠。床から開口上端まで通す。
  for (const side of [-1, 1]) {
    box(-half + 0.06, shoji.height / 2, shoji.z + side * surround.jambCenterOffset,
      0.2, shoji.height, surround.jambWidth, walnut);
  }
  // 敷居の台。敷居下端（0.17）から床まで塞ぎ、柱の下も受ける。
  box(-half + 0.16, surround.sillTopY / 2, shoji.z,
    0.32, surround.sillTopY, surround.sillWidth, walnut);
  box(-half + 0.19, 0.025, shoji.z, 0.38, 0.05, surround.sillWidth + 0.06, dark);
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
    if (left === -half) southWallWest = wall;
    else southWallEast = wall;
    box(x, ceiling / 2, -half - 0.04, w, ceiling, 0.08, cream, false, false, wall);
    box(x, 0.48, -half + 0.045, w, 0.82, 0.075, walnut, false, false, wall);
    panels(x, -half + 0.09, w - 0.2, true, wall);
    nageshi(x, -half + 0.035, w, true, wall);
    for (const y of [0.09, 0.92, ceiling - 0.05]) box(x, y, -half + 0.045, w, 0.10, 0.09, dark, false, false, wall);
  }
  const southHeader = cutawayWall({
    min: { x: entryX - width / 2, y: height, z: -half - 0.08 },
    max: { x: entryX + width / 2, y: ceiling, z: -half + 0.105 }
  }, entryX, (height + ceiling) / 2, -half - 0.04, width, ceiling - height, 0.08, cream, false);
  box(entryX, (height + ceiling) / 2, -half - 0.04, width, ceiling - height, 0.08, cream, false, false, southHeader);
  box(entryX, ceiling - 0.05, -half + 0.045, width, 0.10, 0.09, dark, false, false, southHeader);
  nageshi(entryX, -half + 0.035, width, true, southHeader);
  // The casing hides where the wall layers meet the opening.
  for (const side of [-1, 1]) box(entryX + side * (width / 2 + 0.045), height / 2, -half + 0.04, 0.1, height, 0.16, dark);
  box(entryX, height + 0.055, -half + 0.04, width + 0.3, 0.12, 0.2, dark);
  // A short, dark vestibule makes the entrance look like a real passage.
  // 側壁の前面を南壁前面（z=-6）と同一平面にすると、ドア脇の縦帯が
  // zファイティングで点滅する。側壁は壁の裏（z=-6.08）より奥から始める。
  const corridorDepth = 1.8;
  const corridorZ = -half - corridorDepth / 2;
  box(entryX, -0.035, corridorZ, width, 0.07, corridorDepth, dark);
  box(entryX, ceiling + 0.05, corridorZ, width, 0.10, corridorDepth, dark);
  for (const side of [-1, 1]) {
    const x = entryX + side * (width / 2 + 0.05);
    box(x, ceiling / 2, corridorZ - 0.045, 0.10, ceiling, corridorDepth - 0.09, beamWood);
    box(x - side * 0.07, 0.44, corridorZ - 0.045, 0.06, 0.88, corridorDepth - 0.09, walnut);
  }
  box(entryX, ceiling / 2, -half - corridorDepth, width + 0.28, ceiling, 0.10, material(0x100c0b));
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
    // 縁回しに青海波の帯を入れ、内側は菱形のまま。
    ctx.fillStyle = '#4a1e28';
    ctx.fillRect(0, 0, 512, 58); ctx.fillRect(0, 454, 512, 58);
    ctx.fillRect(0, 0, 58, 512); ctx.fillRect(454, 0, 58, 512);
    seigaiha(ctx, 0, 0, 512, 58, 'rgba(185,151,92,0.6)', 34);
    seigaiha(ctx, 0, 454, 512, 58, 'rgba(185,151,92,0.6)', 34);
    seigaiha(ctx, 0, 0, 58, 512, 'rgba(185,151,92,0.6)', 34);
    seigaiha(ctx, 454, 0, 58, 512, 'rgba(185,151,92,0.6)', 34);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.strokeRect(64, 64, 384, 384);
    ctx.lineWidth = 3;
    for (let n = 0; n < 5; n++) {
      const y = 110 + n * 74;
      ctx.beginPath(); ctx.moveTo(256, y - 26); ctx.lineTo(300, y); ctx.lineTo(256, y + 26); ctx.lineTo(212, y); ctx.closePath(); ctx.stroke();
    }
  }) });
  box(0, 0.012, 0, 2.45, 0.018, 6.8, rug);
  // Shared fixture used by both the hotel lobby and Golden Hall.
  createHotelChandelier(group, {
    x: L.chandelier.x, y: L.chandelier.y, z: L.chandelier.z, ceiling,
    scale: L.chandelier.scale, lightIntensity: L.chandelier.lightIntensity,
    metalMaterial: bronze, shadeMaterial: chandelierShade
  });
  // Reception is offset from the central carpet, leaving a clear arrival axis from the entrance.
  const reception = L.reception;
  box(reception.x, 0.40, reception.z, 1.65, 0.80, 0.78, walnut, true, false);
  soft(reception.x, 0.83, reception.z, 1.78, 0.06, 0.9, dark, 0.02);
  box(reception.x, 0.05, reception.z, 1.71, 0.1, 0.84, dark);
  for (const x of [reception.x - 0.53, reception.x, reception.x + 0.53]) {
    // 職員側（北面）は框入りの鏡板のまま。
    box(x, 0.44, reception.z + 0.395, 0.42, 0.54, 0.02, walnut);
    frame(x, 0.44, reception.z + 0.395, 0.42, 0.54, 0.015, 0.03, bronze);
  }
  // 客側（南面）は実物の桟で組んだ木格子にする。奥に臙脂の面を置いて
  // 格子の影が読めるようにする。
  box(reception.x, 0.44, reception.z - 0.375, 1.5, 0.58, 0.02, curtain);
  frame(reception.x, 0.44, reception.z - 0.4, 1.5, 0.58, 0.03, 0.035, walnut);
  for (let i = 0; i <= 10; i++) {
    box(reception.x - 0.75 + i * 0.15, 0.44, reception.z - 0.4, 0.024, 0.58, 0.028, walnut);
  }
  for (const y of [0.24, 0.44, 0.64]) {
    box(reception.x, y, reception.z - 0.4, 1.5, 0.024, 0.028, walnut);
  }
  // The guest book and a brass desk bell.
  book(reception.x - 0.35, 0.86, reception.z, 0.36, 0.26, material(0x6d2c32));
  const bell = new THREE.Group();
  bell.name = 'grand-lobby-reception-bell';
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
  box(bench.x, 0.195, bench.z, 1.0, 0.39, 2.65, walnut, true);
  box(bench.x, 0.04, bench.z, 1.02, 0.08, 2.67, dark);
  for (const z of [0.18, 1.42]) {
    soft(bench.x + 0.06, 0.42, z, 0.86, 0.13, 1.22, fabric, 0.045);
    soft(bench.x - 0.34, 0.73, z, 0.17, 0.58, 1.22, fabric, 0.06).rotation.z = 0.1;
  }
  box(bench.x - 0.47, 0.66, bench.z, 0.06, 0.62, 2.65, walnut);
  for (const z of [-0.485, 2.085]) {
    box(bench.x, 0.5, z, 1.0, 0.26, 0.08, walnut);
    soft(bench.x, 0.66, z, 1.02, 0.07, 0.13, walnut, 0.025);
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
  // 1階中央の滞留空間。中央絨毯の動線は塞がず、シャンデリアの左右に対の
  // ラウンジ席（向かい合う肘掛け椅子＋ローテーブル＋ラグ＋盆栽）を置く。
  // 行灯は空きスペースへ移し、中央に詰め込まない。
  const lounge = L.lounge;
  const loungeRug = material(0xffffff, { map: canvasTexture((ctx) => {
    const rnd = seeded(71);
    ctx.fillStyle = '#2c4442'; ctx.fillRect(0, 0, 512, 512);
    for (let n = 0; n < 9000; n++) {
      ctx.fillStyle = rnd() > 0.5 ? '#35514e' : '#243a38';
      ctx.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }
    // 縁は畳縁風の帯（濃緑地に小さな菱形の繰り返し）。
    ctx.fillStyle = '#1f3532';
    ctx.fillRect(0, 0, 512, 52); ctx.fillRect(0, 460, 512, 52);
    ctx.fillRect(0, 0, 52, 512); ctx.fillRect(460, 0, 52, 512);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
    const tatamiMotif = (cx, cy) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 11); ctx.lineTo(cx + 8, cy); ctx.lineTo(cx, cy + 11); ctx.lineTo(cx - 8, cy);
      ctx.closePath(); ctx.stroke();
    };
    for (let n = 26; n < 512; n += 42) {
      tatamiMotif(n, 26); tatamiMotif(n, 486); tatamiMotif(26, n); tatamiMotif(486, n);
    }
    ctx.lineWidth = 3; ctx.strokeRect(58, 58, 396, 396);
    ctx.save(); ctx.translate(256, 256);
    for (const [dx, dy] of [[0, 0], [-140, -140], [140, -140], [-140, 140], [140, 140]]) {
      ctx.beginPath();
      ctx.moveTo(dx, dy - 44); ctx.lineTo(dx + 32, dy); ctx.lineTo(dx, dy + 44); ctx.lineTo(dx - 32, dy);
      ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }), roughness: 0.98 });
  // 肘掛け椅子。ローカル +Z が正面で、座面天端は lounge.seatY（0.48）。
  const armchair = (seat) => {
    const holder = new THREE.Group();
    holder.position.set(seat.x, 0, seat.wz);
    holder.rotation.y = seat.faceYaw;
    group.add(holder);
    for (const dx of [-0.3, 0.3]) for (const dz of [-0.3, 0.32]) {
      box(dx, 0.06, dz, 0.055, 0.12, 0.055, dark, false, false, holder);
    }
    box(0, 0.24, -0.02, 0.72, 0.24, 0.74, walnut, false, false, holder);
    soft(0, 0.41, 0.03, 0.56, 0.14, 0.55, fabric, 0.045, holder);
    box(0, 0.62, -0.36, 0.72, 0.62, 0.09, walnut, false, false, holder);
    // 背面も無地の板にせず、框入りの鏡板にする。
    box(0, 0.62, -0.41, 0.5, 0.42, 0.02, beamWood, false, false, holder);
    frame(0, 0.62, -0.41, 0.5, 0.42, 0.02, 0.03, bronze, holder);
    soft(0, 0.68, -0.28, 0.58, 0.52, 0.15, fabric, 0.05, holder).rotation.x = -0.1;
    for (const side of [-1, 1]) {
      box(side * 0.33, 0.52, 0, 0.12, 0.34, 0.74, walnut, false, false, holder);
      soft(side * 0.33, 0.71, 0, 0.14, 0.07, 0.76, fabric, 0.03, holder);
    }
    const pillow = soft(0.1, 0.58, -0.16, 0.34, 0.34, 0.12, cushionAccent, 0.05, holder);
    pillow.rotation.set(-0.18, 0, 0.14);
    colliders.push({
      minX: seat.x - lounge.chairWidth / 2, maxX: seat.x + lounge.chairWidth / 2,
      minZ: seat.wz - lounge.chairDepth / 2, maxZ: seat.wz + lounge.chairDepth / 2,
      topY: 0.75
    });
    seats.push(seat);
  };
  // 行灯。木枠の四隅の柱と上下の框の間に和紙面を張る。
  // (x, y, z) は和紙の箱の中心、w は一辺、h は高さ。
  const andon = (x, y, z, w, h, parent = group) => {
    box(x, y, z, w - 0.03, h - 0.03, w - 0.03, washi, false, false, parent);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      box(x + dx * (w / 2 - 0.016), y, z + dz * (w / 2 - 0.016), 0.032, h, 0.032, walnut, false, false, parent);
    }
    for (const s of [-1, 1]) {
      box(x, y + s * (h / 2 - 0.016), z, w + 0.03, 0.032, w + 0.03, walnut, false, false, parent);
    }
    // 中桟を一本入れて和紙面を割る。
    box(x, y, z + w / 2 - 0.008, w - 0.05, 0.018, 0.016, walnut, false, false, parent);
    box(x, y, z - w / 2 + 0.008, w - 0.05, 0.018, 0.016, walnut, false, false, parent);
  };
  const floorLamp = (x, z) => {
    box(x, 0.025, z, 0.3, 0.05, 0.3, walnut);
    rod(x, 0.62, z, 0.02, 0.024, 1.15, walnut, 10);
    andon(x, 1.42, z, 0.3, 0.44);
    colliders.push({ minX: x - 0.16, maxX: x + 0.16, minZ: z - 0.16, maxZ: z + 0.16, topY: 1.65 });
  };
  // 盆栽。低い台の上に浅い鉢、曲がった幹、葉の塊（松の棚）を置く。
  // 様式化した形が意匠として成立するようにする。
  const bonsai = (x, z, seed) => {
    const rnd = seeded(seed);
    const lean = x < 0 ? 1 : -1;
    // 台
    soft(x, 0.34, z, 0.56, 0.04, 0.42, walnut, 0.015);
    for (const dx of [-0.24, 0.24]) for (const dz of [-0.16, 0.16]) {
      box(x + dx, 0.16, z + dz, 0.04, 0.32, 0.04, dark);
    }
    // 浅い鉢と土
    const pot = rod(x, 0.43, z, 0.27, 0.21, 0.14, terracotta, 20);
    pot.scale.z = 0.72;
    const rim = rod(x, 0.505, z, 0.285, 0.285, 0.03, terracotta, 20);
    rim.scale.z = 0.72;
    const soil = rod(x, 0.515, z, 0.25, 0.25, 0.02, dark, 20);
    soil.scale.z = 0.72;
    // 幹は節ごとに角度を変えて曲げる。
    const trunkMat = woodSurface(0x4a3826);
    let px = x, py = 0.52;
    const joints = [[0.02, 0.2, 0.045], [0.1, 0.18, 0.034], [0.06, 0.16, 0.025]];
    for (const [dx, dy, r] of joints) {
      const seg = rod(px + lean * dx / 2, py + dy / 2, z, r * 0.8, r, Math.hypot(dx, dy) + 0.03, trunkMat, 8);
      seg.rotation.z = -lean * Math.atan2(dx, dy);
      px += lean * dx; py += dy;
    }
    // 葉の塊は平たい楕円体を重ねた棚にする。
    const pads = [
      [px + lean * 0.05, py + 0.1, 0, 0.2], [px - lean * 0.15, py - 0.08, 0.08, 0.16],
      [px + lean * 0.18, py - 0.16, -0.06, 0.145], [x - lean * 0.11, 0.78, -0.1, 0.13]
    ];
    for (const [cx, cy, dz, r] of pads) {
      for (let i = 0; i < 3; i++) {
        const leaf = add(new THREE.SphereGeometry(r * (1 - i * 0.22), 12, 8),
          cx + (rnd() - 0.5) * 0.06, cy + i * 0.045, z + dz + (rnd() - 0.5) * 0.06,
          i % 2 ? leafLight : leafDark);
        leaf.scale.set(1.15, 0.55, 0.95);
      }
    }
    colliders.push({ minX: x - 0.28, maxX: x + 0.28, minZ: z - 0.24, maxZ: z + 0.24, topY: 1.25 });
  };
  lounge.groups.forEach((gx, groupIndex) => {
    const sign = Math.sign(gx);
    box(gx, 0.012, lounge.centerZ, lounge.rugWidth, 0.018, lounge.rugDepth, loungeRug);
    armchair(L.seats[6 + groupIndex * 2]);
    armchair(L.seats[7 + groupIndex * 2]);
    // ローテーブル（天板天端 0.46）と、その上の本と真鍮トレイ。
    colliders.push({
      minX: gx - lounge.tableWidth / 2, maxX: gx + lounge.tableWidth / 2,
      minZ: lounge.centerZ - lounge.tableDepth / 2, maxZ: lounge.centerZ + lounge.tableDepth / 2,
      topY: lounge.tableTopY
    });
    soft(gx, 0.435, lounge.centerZ, lounge.tableWidth, 0.05, lounge.tableDepth, dark, 0.02);
    box(gx, 0.38, lounge.centerZ, lounge.tableWidth - 0.14, 0.06, lounge.tableDepth - 0.14, walnut);
    box(gx, 0.12, lounge.centerZ, lounge.tableWidth - 0.18, 0.03, lounge.tableDepth - 0.18, walnut);
    for (const dx of [-0.4, 0.4]) for (const dz of [-0.22, 0.22]) {
      box(gx + dx, 0.2, lounge.centerZ + dz, 0.05, 0.4, 0.05, dark);
    }
    book(gx - 0.18, lounge.tableTopY, lounge.centerZ + 0.02, 0.28, 0.2, material(0x344c46));
    rod(gx + 0.26, lounge.tableTopY + 0.012, lounge.centerZ - 0.05, 0.13, 0.11, 0.025, bronze, 20);
    rod(gx + 0.26, lounge.tableTopY + 0.06, lounge.centerZ - 0.05, 0.035, 0.028, 0.07, cream, 14);
    bonsai(gx + sign * lounge.bonsaiOffsetX, lounge.bonsaiZ, 131 + groupIndex * 17);
  });
  // ラウンジ席の外側を仕切る木格子スクリーン。テクスチャではなく
  // 実物の桟（縦桟は約18cm間隔、横桟は約30cm間隔）で組み、
  // 下部は腰板で受ける。両端は回り込めるので動線は塞がない。
  const latticeScreen = ({ x, z, length, height }) => {
    const holder = new THREE.Group();
    holder.position.set(x, 0, z);
    holder.rotation.y = Math.PI / 2;
    group.add(holder);
    const waist = 0.42;
    for (const s of [-1, 1]) {
      box(s * (length / 2 - 0.035), height / 2, 0, 0.07, height, 0.06, walnut, false, false, holder);
    }
    box(0, height - 0.04, 0, length, 0.08, 0.06, walnut, false, false, holder);
    box(0, waist, 0, length - 0.07, 0.05, 0.05, walnut, false, false, holder);
    box(0, waist / 2, 0, length - 0.1, waist - 0.04, 0.03, beamWood, false, false, holder);
    box(0, 0.035, 0, length - 0.07, 0.07, 0.055, walnut, false, false, holder);
    const bars = Math.floor((length - 0.14) / 0.18);
    for (let i = 0; i <= bars; i++) {
      const bx = -length / 2 + 0.07 + i * ((length - 0.14) / bars);
      box(bx, (height + waist) / 2, 0, 0.026, height - waist - 0.06, 0.03, walnut, false, false, holder);
    }
    for (let y = waist + 0.3; y < height - 0.12; y += 0.3) {
      box(0, y, 0, length - 0.12, 0.026, 0.03, walnut, false, false, holder);
    }
    colliders.push({
      id: 'grand-lobby-lattice-screen',
      minX: x - 0.045, maxX: x + 0.045,
      minZ: z - length / 2, maxZ: z + length / 2, topY: height
    });
  };
  for (const screen of L.wa.screens) latticeScreen(screen);

  // 前に作った植木（放射状の葉の観葉植物）。盆栽に置き換えた後も捨てず、
  // 空きスペースへ分散して緑を通す。baseY は2階に置くときの床の高さ。
  const ueki = (x, z, seed, baseY = 0) => {
    const rnd = seeded(seed);
    rod(x, baseY + 0.21, z, 0.24, 0.17, 0.42, terracotta, 18);
    rod(x, baseY + 0.44, z, 0.26, 0.26, 0.07, terracotta, 18);
    rod(x, baseY + 0.47, z, 0.22, 0.22, 0.03, dark, 18);
    rod(x, baseY + 0.72, z, 0.02, 0.03, 0.52, walnut, 8);
    // 葉は細長い楕円体を放射状に垂らす。単色の球にはしない。
    for (let i = 0; i < 16; i++) {
      const angle = i / 16 * Math.PI * 2 + rnd() * 0.3;
      const tilt = 0.55 + rnd() * 0.55;
      const leaf = add(new THREE.SphereGeometry(0.085, 10, 8),
        x + Math.cos(angle) * 0.2, baseY + 1.12 + rnd() * 0.22, z + Math.sin(angle) * 0.2,
        i % 2 ? leafDark : leafLight);
      leaf.scale.set(0.55, 2.7 + rnd() * 0.9, 0.55);
      leaf.rotation.set(Math.sin(angle) * tilt, 0, -Math.cos(angle) * tilt);
    }
    colliders.push({
      minX: x - 0.26, maxX: x + 0.26, minZ: z - 0.26, maxZ: z + 0.26,
      ...(baseY ? { minY: baseY } : {}), topY: baseY + 1.4
    });
  };
  // 空きスペースへの分散配置。中央の詰め込みを緩め、空いていた
  // メザニン下の北帯・入口まわり・階段脇に用途を与える。
  const spread = L.spread;
  // グランドピアノ（メザニン下の北帯、西寄り）。鍵盤は南向き、尾は北へ。
  // 輪郭（直線の背・曲線のベントサイド・尾）から押出成形し、開いた大屋根の
  // 下に金色の響板と弦・フレームを見せる。寸法は実物比（幅1.48m・奥行き
  // 1.7m・高さ1.0m）で、開いた蓋の最上部も梁底（2.44m）に届かない。
  // 奏者は南に座って北（+z）を向き、左腕は +x 側にある。低音と直線の背は
  // +x 側、高音とベントサイドは -x 側に置く（逆だと両手が交差する）。
  const piano = spread.piano;
  const pianoBlack = new THREE.MeshPhysicalMaterial({
    color: 0x2a2530, roughness: 0.2, metalness: 0.05,
    clearcoat: 0.9, clearcoatRoughness: 0.12
  });
  const pianoKeys = [];
  const pianoBlackKeys = new Map();
  const livePianoKeys = createLivePianoKeys();
  let pianoElapsed = Number.POSITIVE_INFINITY;
  let pianoKeysDipped = false;
  {
    const holder = new THREE.Group();
    holder.position.set(piano.x, 0, piano.z);
    group.add(holder);
    const hw = 0.74, front = 0.85, tail = -0.85;
    // 平面形。shape の y は南（鍵盤側）を正とし、押出後に z=-y になる。
    const outline = (scale = 1) => {
      const shape = new THREE.Shape();
      shape.moveTo(hw * scale, front * scale);
      shape.lineTo(-hw * scale, front * scale);
      shape.lineTo(-hw * scale, 0.32 * scale);
      shape.bezierCurveTo(-hw * scale, -0.28 * scale, -0.42 * scale, tail * scale, 0.02 * scale, tail * scale);
      shape.quadraticCurveTo(0.52 * scale, tail * scale, hw * scale, -0.52 * scale);
      shape.closePath();
      return shape;
    };
    const extrude = (shape, depth, bevel = 0.012) => {
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
        bevelSegments: 2, curveSegments: 28
      });
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    };
    // 本体と上縁のリム。リムは響板を覆わないよう内側をくり抜く。
    add(extrude(outline(), 0.3), 0, 0.68, 0, pianoBlack, 1.0, holder);
    const rimShape = outline(1.012);
    rimShape.holes.push(outline(0.94));
    add(extrude(rimShape, 0.028, 0.006), 0, 0.975, 0, pianoBlack, 1.02, holder);
    // 響板（金色の板に弦の扇とフレームを描き込む）と立体の支柱。
    const soundboardTex = canvasTexture((ctx) => {
      const board = ctx.createLinearGradient(0, 0, 512, 512);
      board.addColorStop(0, '#c79a4e');
      board.addColorStop(0.55, '#a87c38');
      board.addColorStop(1, '#8a6228');
      ctx.fillStyle = board; ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(90,60,20,0.35)'; ctx.lineWidth = 1;
      for (let x = 0; x < 512; x += 7) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 26, 512); ctx.stroke();
      }
      // 弦: 鍵盤側（下）から尾（上）へ扇状に張る。
      ctx.strokeStyle = 'rgba(240,226,180,0.75)'; ctx.lineWidth = 1.1;
      for (let i = 0; i < 42; i++) {
        const x0 = 36 + i * 10.6;
        ctx.beginPath(); ctx.moveTo(x0, 500);
        ctx.lineTo(256 + (x0 - 256) * 0.42, 26 + Math.abs(i - 21) * 3.4); ctx.stroke();
      }
      // 鋳鉄フレームの支柱。
      ctx.strokeStyle = '#6e5326'; ctx.lineWidth = 17; ctx.lineCap = 'round';
      for (const [x0, x1] of [[70, 150], [190, 238], [322, 330], [442, 392]]) {
        ctx.beginPath(); ctx.moveTo(x0, 492); ctx.lineTo(x1, 44); ctx.stroke();
      }
      ctx.fillStyle = '#2a2118'; ctx.fillRect(0, 462, 512, 50);
    });
    soundboardTex.repeat.set(1 / (hw * 2), 1 / 1.7);
    soundboardTex.offset.set(0.5, 0.5);
    const soundboard = material(0xffffff, { map: soundboardTex, roughness: 0.42, metalness: 0.35 });
    add(extrude(outline(0.93), 0.018, 0), 0, 0.986, 0, soundboard, 1.01, holder);
    // 大屋根。背（+x 側）の蝶番で開き、突き上げ棒で支える。
    const lidHolder = new THREE.Group();
    lidHolder.position.set(hw, 1.01, 0);
    lidHolder.rotation.z = -0.55;
    holder.add(lidHolder);
    const lid = add(extrude(outline(), 0.03), -hw, 0, 0, pianoBlack, 1.8, lidHolder);
    // 蓋の裏側は少し暖かい黒にして、真っ黒に潰れず面が読めるようにする。
    add(extrude(outline(0.97), 0.006, 0), -hw, -0.008, 0,
      material(0x3a2e28, { roughness: 0.45 }), 1.8, lidHolder);
    lid.name = 'grand-lobby-piano-lid';
    box(-hw, 0.045, -0.52, 1.4, 0.008, 0.02, dark, false, false, lidHolder);
    for (const hz of [-0.55, 0, 0.55]) {
      rod(hw - 0.01, 1.01, hz, 0.016, 0.016, 0.16, bronze, 10, holder).rotation.x = Math.PI / 2;
    }
    const lidPoint = new THREE.Vector3(-1.18, 0, 0.12)
      .applyAxisAngle(new THREE.Vector3(0, 0, 1), -0.55).add(new THREE.Vector3(hw, 1.01, 0));
    rodBetween(holder, [-0.52, 0.99, 0.12], lidPoint.toArray(), 0.013, walnut);
    // 鍵盤まわり: 鍵盤台・頬木・鍵盤蓋・譜面台と楽譜。
    box(0, 0.685, -0.79, 1.36, 0.09, 0.42, pianoBlack, false, false, holder);
    box(0, 0.63, -0.97, 1.36, 0.05, 0.05, pianoBlack, false, false, holder);
    for (const side of [-1, 1]) {
      box(side * 0.645, 0.74, -0.8, 0.07, 0.17, 0.38, pianoBlack, false, false, holder);
    }
    const fallboard = box(0, 0.86, -0.6, 1.24, 0.3, 0.035, pianoBlack, false, false, holder);
    fallboard.rotation.x = -0.42;
    const plate = box(0, 0.9, -0.655, 0.34, 0.045, 0.012, bronze, false, false, holder);
    plate.rotation.x = -0.42;
    const sheetTex = canvasTexture((ctx) => {
      ctx.fillStyle = '#f2ead8'; ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#8a8172'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(256, 24); ctx.lineTo(256, 488); ctx.stroke();
      const rnd = seeded(419);
      for (const pageX of [36, 292]) {
        for (let staff = 0; staff < 4; staff++) {
          const top = 66 + staff * 112;
          ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 1.6;
          for (let line = 0; line < 5; line++) {
            ctx.beginPath(); ctx.moveTo(pageX, top + line * 9);
            ctx.lineTo(pageX + 184, top + line * 9); ctx.stroke();
          }
          ctx.fillStyle = '#2e241e';
          for (let note = 0; note < 9; note++) {
            const nx = pageX + 14 + note * 20, ny = top + rnd() * 34;
            ctx.beginPath(); ctx.ellipse(nx, ny, 5.5, 4, -0.4, 0, Math.PI * 2); ctx.fill();
            ctx.fillRect(nx + 4.6, ny - 26, 1.8, 26);
          }
        }
      }
    });
    const deskPanel = box(0, 1.04, -0.52, 0.72, 0.46, 0.02,
      material(0xffffff, { map: sheetTex, roughness: 0.9 }), false, false, holder);
    deskPanel.rotation.x = -0.3;
    box(0, 0.83, -0.575, 0.76, 0.03, 0.06, pianoBlack, false, false, holder);
    // 白鍵36鍵と、2-3の組の黒鍵。演奏で沈むので統合から外す。
    const ivory = material(0xf6f0e2, { roughness: 0.32 });
    const ebony = material(0x141216, { roughness: 0.28 });
    const keyWidth = PIANO_WHITE_KEY_WIDTH;
    for (let i = 0; i < PIANO_WHITE_KEYS; i++) {
      const x = pianoWhiteKeyX(i);
      const key = box(x, 0.724, -0.895, keyWidth - 0.0016, 0.022, 0.15, ivory, false, false, holder);
      key.name = 'grand-lobby-piano-key';
      key.userData.moving = true;
      pianoKeys.push({ mesh: key, baseY: 0.724 });
      if (hasBlackKeyAfter(i) && i < PIANO_WHITE_KEYS - 1) {
        const black = box(x - keyWidth / 2, 0.747, -0.862, 0.019, 0.03, 0.095,
          ebony, false, false, holder);
        black.name = 'grand-lobby-piano-key';
        black.userData.moving = true;
        pianoBlackKeys.set(i, { mesh: black, baseY: 0.747 });
      }
    }
    // 脚3本（角柱のテーパー＋真鍮キャスター）とペダル柱・ペダル3つ。
    for (const [lx, lz] of [[0.6, -0.6], [-0.6, -0.6], [0.28, 0.6]]) {
      const leg = add(new THREE.CylinderGeometry(0.052, 0.07, 0.62, 4),
        lx, 0.37, lz, pianoBlack, 0.68, holder);
      leg.rotation.y = Math.PI / 4;
      rod(lx, 0.045, lz, 0.045, 0.055, 0.05, bronze, 14, holder);
      const wheel = add(new THREE.TorusGeometry(0.032, 0.013, 8, 18),
        lx, 0.032, lz, dark, 0.07, holder);
      wheel.rotation.y = Math.PI / 2;
    }
    for (const side of [-1, 1]) {
      box(side * 0.09, 0.36, -0.42, 0.035, 0.52, 0.035, pianoBlack, false, false, holder);
    }
    box(0, 0.1, -0.42, 0.3, 0.07, 0.1, pianoBlack, false, false, holder);
    for (const px of [-0.07, 0, 0.07]) {
      const pedal = box(px, 0.075, -0.5, 0.032, 0.016, 0.11, bronze, false, false, holder);
      pedal.rotation.x = 0.16;
    }
    colliders.push({
      minX: piano.x - hw, maxX: piano.x + hw,
      minZ: piano.z - 1.0, maxZ: piano.z + 0.85, topY: 1.0
    });
    // ピアノ椅子（座面天端 0.48）。席として座れる。
    const benchSeat = L.seats[10];
    seats.push(benchSeat);
    soft(benchSeat.x, 0.445, benchSeat.wz, 0.92, 0.07, 0.34, fabric, 0.025);
    box(benchSeat.x, 0.39, benchSeat.wz, 0.86, 0.05, 0.3, pianoBlack);
    for (const dx of [-0.38, 0.38]) for (const dz of [-0.11, 0.11]) {
      box(benchSeat.x + dx, 0.185, benchSeat.wz + dz, 0.045, 0.37, 0.045, pianoBlack);
    }
    colliders.push({
      minX: benchSeat.x - 0.46, maxX: benchSeat.x + 0.46,
      minZ: benchSeat.wz - 0.17, maxZ: benchSeat.wz + 0.17, topY: 0.48
    });
  }
  // 書き物机（メザニン下の北帯、東寄り。北壁の窓の下）。
  const desk = spread.writingDesk;
  {
    soft(desk.x, 0.745, desk.z, desk.width, 0.05, desk.depth, dark, 0.015);
    for (const side of [-1, 1]) {
      box(desk.x + side * (desk.width / 2 - 0.19), 0.36, desk.z, 0.34, 0.72, desk.depth - 0.06, walnut);
      for (const y of [0.22, 0.46]) {
        box(desk.x + side * (desk.width / 2 - 0.19), y, desk.z - desk.depth / 2 + 0.015,
          0.26, 0.16, 0.02, beamWood);
        rod(desk.x + side * (desk.width / 2 - 0.19), y, desk.z - desk.depth / 2 - 0.01,
          0.016, 0.016, 0.03, bronze, 10).rotation.x = Math.PI / 2;
      }
    }
    box(desk.x - 0.12, 0.775, desk.z, 0.42, 0.012, 0.3, cream);
    rod(desk.x + 0.34, 0.8, desk.z + 0.08, 0.035, 0.045, 0.07, material(0x2f4a5a), 12);
    book(desk.x + 0.42, 0.77, desk.z - 0.1, 0.24, 0.17, material(0x6d2c32));
    colliders.push({
      minX: desk.x - desk.width / 2, maxX: desk.x + desk.width / 2,
      minZ: desk.z - desk.depth / 2, maxZ: desk.z + desk.depth / 2, topY: 0.77
    });
    // 椅子（北を向き、座面天端 0.48）。背もたれは南側。
    const deskSeat = L.seats[11];
    seats.push(deskSeat);
    soft(deskSeat.x, 0.445, deskSeat.wz, 0.46, 0.07, 0.44, fabric, 0.03);
    box(deskSeat.x, 0.39, deskSeat.wz, 0.44, 0.05, 0.42, walnut);
    for (const dx of [-0.19, 0.19]) for (const dz of [-0.18, 0.18]) {
      box(deskSeat.x + dx, 0.185, deskSeat.wz + dz, 0.04, 0.37, 0.04, dark);
    }
    for (const dx of [-0.19, 0.19]) {
      box(deskSeat.x + dx, 0.72, deskSeat.wz - 0.21, 0.04, 0.62, 0.04, dark);
    }
    box(deskSeat.x, 0.98, deskSeat.wz - 0.21, 0.4, 0.09, 0.035, walnut);
    soft(deskSeat.x, 0.76, deskSeat.wz - 0.2, 0.36, 0.3, 0.05, fabric, 0.02);
    colliders.push({
      minX: deskSeat.x - 0.23, maxX: deskSeat.x + 0.23,
      minZ: deskSeat.wz - 0.23, maxZ: deskSeat.wz + 0.22, topY: 1.03
    });
  }
  // 中央から移した行灯と、空きへ分散する植木。
  for (const lamp of spread.lamps) floorLamp(lamp.x, lamp.z);
  spread.ueki.forEach((spot, i) => { ueki(spot.x, spot.z, 211 + i * 23); });
  // 荷物カート（入口まわり、東壁際）。真鍮の枠に鞄を2つ載せる。
  const cart = spread.luggageCart;
  {
    box(cart.x, 0.22, cart.z, cart.width, 0.05, cart.depth, walnut);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      rod(cart.x + dx * (cart.width / 2 - 0.03), 0.95, cart.z + dz * (cart.depth / 2 - 0.03),
        0.018, 0.018, 1.5, bronze, 10);
      const wheel = rod(cart.x + dx * (cart.width / 2 - 0.05), 0.09,
        cart.z + dz * (cart.depth / 2 - 0.08), 0.09, 0.09, 0.04, dark, 16);
      wheel.rotation.z = Math.PI / 2;
    }
    for (const dz of [-1, 1]) {
      rod(cart.x, 1.7, cart.z + dz * (cart.depth / 2 - 0.03), 0.018, 0.018,
        cart.width - 0.06, bronze, 10).rotation.z = Math.PI / 2;
    }
    rod(cart.x, 1.7, cart.z, 0.018, 0.018, cart.depth - 0.06, bronze, 10).rotation.x = Math.PI / 2;
    const caseMat = material(0x6d4a32, { roughness: 0.8 });
    soft(cart.x, 0.52, cart.z - 0.12, 0.5, 0.55, 0.72, caseMat, 0.04);
    box(cart.x, 0.52, cart.z - 0.12, 0.52, 0.08, 0.74, dark);
    soft(cart.x, 0.98, cart.z + 0.08, 0.44, 0.36, 0.56, material(0x344c46), 0.04);
    box(cart.x, 0.98, cart.z + 0.08, 0.46, 0.07, 0.58, dark);
    colliders.push({
      minX: cart.x - cart.width / 2, maxX: cart.x + cart.width / 2,
      minZ: cart.z - cart.depth / 2, maxZ: cart.z + cart.depth / 2, topY: 1.72
    });
  }
  // 傘立て（入口の東脇）。
  const umbrella = spread.umbrellaStand;
    rod(umbrella.x, 0.28, umbrella.z, 0.17, 0.14, 0.56, bronze, 18);
    rod(umbrella.x, 0.57, umbrella.z, 0.18, 0.18, 0.03, bronze, 18);
    for (const [dx, dz, color, tilt] of [[-0.05, 0.03, 0x2f4a5a, 0.1], [0.06, -0.04, 0x6d2c32, -0.13]]) {
      const canopy = add(new THREE.ConeGeometry(0.095, 0.72, 12),
        umbrella.x + dx, 0.82, umbrella.z + dz, material(color));
      canopy.rotation.z = tilt;
      rod(umbrella.x + dx - tilt * 0.4, 1.24, umbrella.z + dz, 0.011, 0.011, 0.2, walnut, 8)
        .rotation.z = tilt;
    }
    colliders.push({
      minX: umbrella.x - 0.18, maxX: umbrella.x + 0.18,
      minZ: umbrella.z - 0.18, maxZ: umbrella.z + 0.18, topY: 0.58
    });
  // 酒棚（階段脇の東側通路、東壁際）。
  const shelfWine = spread.wineShelf;
  {
    const bottleMats = [material(0x2e4a34, { roughness: 0.3 }),
      material(0x5a3a22, { roughness: 0.3 }), material(0x3a2e4a, { roughness: 0.3 })];
    const rnd = seeded(307);
    box(shelfWine.x + shelfWine.width / 2 - 0.02, shelfWine.height / 2, shelfWine.z,
      0.04, shelfWine.height, shelfWine.depth, walnut);
    for (const dz of [-1, 1]) {
      box(shelfWine.x, shelfWine.height / 2, shelfWine.z + dz * (shelfWine.depth / 2 - 0.025),
        shelfWine.width, shelfWine.height, 0.05, walnut);
    }
    // 天板は側板・背板の天端と同一平面にせず、わずかに被せて点滅を避ける。
    box(shelfWine.x, shelfWine.height - 0.02, shelfWine.z,
      shelfWine.width - 0.015, 0.05, shelfWine.depth - 0.015, dark);
    for (let row = 0; row < 3; row++) {
      const y = 0.14 + row * 0.48;
      box(shelfWine.x, y, shelfWine.z, shelfWine.width - 0.04, 0.035, shelfWine.depth - 0.08, walnut);
      for (let i = 0; i < 9; i++) {
        if ((i * 5 + row * 7) % 13 === 4) continue;
        const bz = shelfWine.z - shelfWine.depth / 2 + 0.16 + i * 0.16;
        const mat = bottleMats[Math.floor(rnd() * 3)];
        rod(shelfWine.x - 0.04, y + 0.15, bz, 0.042, 0.042, 0.26, mat, 10);
        rod(shelfWine.x - 0.04, y + 0.33, bz, 0.014, 0.03, 0.1, mat, 8);
      }
    }
    colliders.push({
      minX: shelfWine.x - shelfWine.width / 2, maxX: shelfWine.x + shelfWine.width / 2,
      minZ: shelfWine.z - shelfWine.depth / 2, maxZ: shelfWine.z + shelfWine.depth / 2,
      topY: shelfWine.height
    });
  }
  // Quiet framed landscapes, rather than destination billboards.
  // 同じ描き方で色調と稜線だけ変えた絵を壁ごとに掛ける。
  const landscape = (skyStops, layers, phase) => material(0xffffff, {
    map: canvasTexture((ctx) => {
      const sky = ctx.createLinearGradient(0, 0, 0, 512);
      sky.addColorStop(0, skyStops[0]);
      sky.addColorStop(0.55, skyStops[1]);
      sky.addColorStop(1, skyStops[2]);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 512, 512);
      // 夕月と星を少しだけ。
      ctx.fillStyle = '#e8e0ce';
      ctx.beginPath(); ctx.arc(408, 92, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = skyStops[0];
      ctx.beginPath(); ctx.arc(424, 82, 22, 0, Math.PI * 2); ctx.fill();
      for (let layer = 0; layer < 3; layer++) {
        ctx.fillStyle = layers[layer];
        ctx.beginPath();
        ctx.moveTo(0, 512);
        for (let x = 0; x <= 512; x += 16) ctx.lineTo(x,
          180 + 65 * layer + 40 * Math.sin(x * 0.012 + layer * 2 + phase) +
          24 * Math.cos(x * 0.029 + phase));
        ctx.lineTo(512, 512);
        ctx.closePath();
        ctx.fill();
      }
    })
  });
  // 壁に掛ける絵。parent はその壁の切り抜きグループ（壁と一緒に消える）。
  // yaw で向きを変え、額・金縁・キャンバスの重なりは既存絵画と揃える。
  const wallPainting = (spec, mat, parent, yaw = 0) => {
    const holder = new THREE.Group();
    holder.position.set(spec.x, spec.y, spec.z);
    holder.rotation.y = yaw;
    parent.add(holder);
    const w = spec.width, h = spec.height;
    box(0, 0, 0, w, h, 0.07, cream, false, false, holder);
    frame(0, 0, 0.02, w - 0.04, h - 0.04, 0.09, 0.12, walnut, holder);
    frame(0, 0, 0.04, w - 0.17, h - 0.17, 0.02, 0.03, bronze, holder);
    box(0, 0, 0.04, w - 0.17, h - 0.17, 0.02, mat, false, false, holder);
  };
  wallPainting(L.painting,
    landscape(['#8b9a98', '#d8bba1', '#4a5c58'], ['#83918c', '#657970', '#354d47'], 0),
    southWallWest);
  wallPainting(L.wallDecor.paintingEast,
    landscape(['#5a6a7d', '#c9a189', '#3d4a4a'], ['#6d7d84', '#4d5f5a', '#2c3d3a'], 2.1),
    southWallEast);
  // 東壁は掛け軸風の縦長。深緑の表装に絵を入れ、上下に軸棒を通す。
  {
    const spec = L.wallDecor.paintingSide;
    const holder = new THREE.Group();
    holder.position.set(spec.x, spec.y, spec.z);
    holder.rotation.y = -Math.PI / 2;
    eastWall.add(holder);
    box(0, 0, 0, spec.width, spec.height, 0.025, fabric, false, false, holder);
    box(0, spec.height / 2 - 0.09, 0.005, spec.width - 0.06, 0.1, 0.03, curtain, false, false, holder);
    box(0, 0.18, 0.02, spec.width - 0.2, spec.height - 0.62, 0.02,
      landscape(['#7d8b7a', '#e0c9a3', '#55604e'], ['#8b9a84', '#68755e', '#3d4a38'], 4.2),
      false, false, holder);
    frame(0, 0.18, 0.025, spec.width - 0.2, spec.height - 0.62, 0.015, 0.025, bronze, holder);
    for (const s of [-1, 1]) {
      rod(0, s * (spec.height / 2 + 0.01), 0.01, 0.022, 0.022, spec.width + 0.14, walnut, 12, holder)
        .rotation.z = Math.PI / 2;
      for (const e of [-1, 1]) {
        add(new THREE.SphereGeometry(0.032, 12, 8),
          e * (spec.width / 2 + 0.07), s * (spec.height / 2 + 0.01), 0.01, bronze, 0, holder);
      }
    }
  }
  // 受付背後（南壁）の鍵掛けボード。部屋番号プレートと鍵を描き込み、
  // フックと鍵タグは立体でも付けて奥行きを出す。
  const keyBoard = L.wallDecor.keyBoard;
  const keyBoardMat = material(0xffffff, { map: canvasTexture((ctx) => {
    ctx.fillStyle = '#3a2a20'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#c6a36a'; ctx.lineWidth = 4; ctx.strokeRect(14, 14, 484, 484);
    ctx.fillStyle = '#c6a36a';
    ctx.font = '600 34px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('RECEPTION', 256, 58);
    ctx.font = '600 25px Georgia, serif';
    const rooms = ['001', '002', '003', '101', '102', '103', '201', '202', '203', '301', '302', '303'];
    rooms.forEach((room, i) => {
      const cx = 86 + (i % 4) * 114, cy = 118 + Math.floor(i / 4) * 128;
      // 部屋番号プレートは木札（木地に木目と紐穴）。
      ctx.fillStyle = '#d9c49a'; ctx.fillRect(cx - 38, cy - 24, 76, 34);
      ctx.strokeStyle = 'rgba(138,106,60,0.5)'; ctx.lineWidth = 1;
      for (const gy of [-14, -4, 6]) {
        ctx.beginPath(); ctx.moveTo(cx - 36, cy + gy);
        ctx.bezierCurveTo(cx - 12, cy + gy + 3, cx + 12, cy + gy - 3, cx + 36, cy + gy);
        ctx.stroke();
      }
      ctx.strokeStyle = '#8a6a3c'; ctx.lineWidth = 2; ctx.strokeRect(cx - 38, cy - 24, 76, 34);
      ctx.fillStyle = '#3a2a20';
      ctx.beginPath(); ctx.arc(cx - 30, cy - 7, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillText(room, cx + 4, cy + 2);
      // フックと、掛かっている鍵（半分ほどの部屋は空き）。
      ctx.strokeStyle = '#c6a36a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx, cy + 22); ctx.lineTo(cx, cy + 34);
      ctx.quadraticCurveTo(cx, cy + 46, cx + 10, cy + 42); ctx.stroke();
      if (i % 5 !== 3) {
        ctx.beginPath(); ctx.arc(cx, cy + 52, 9, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy + 61); ctx.lineTo(cx, cy + 92);
        ctx.moveTo(cx, cy + 80); ctx.lineTo(cx + 12, cy + 80);
        ctx.moveTo(cx, cy + 92); ctx.lineTo(cx + 10, cy + 92); ctx.stroke();
        ctx.fillStyle = '#6d2c32'; ctx.fillRect(cx - 13, cy + 44, 26, 16);
      }
    });
  }) });
  box(keyBoard.x, keyBoard.y, keyBoard.z, keyBoard.width, keyBoard.height, 0.06,
    keyBoardMat, false, false, southWallWest);
  frame(keyBoard.x, keyBoard.y, keyBoard.z + 0.01, keyBoard.width - 0.04,
    keyBoard.height - 0.04, 0.07, 0.1, walnut, southWallWest);
  // 東壁の柱時計（文字盤は描き込み、針は実物で実時刻を指す）。
  const clock = L.wallDecor.clock;
  const clockFace = material(0xffffff, { map: canvasTexture((ctx) => {
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath(); ctx.arc(256, 256, 250, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a3c'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(256, 256, 236, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#2e241e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    ctx.font = '600 44px Georgia, serif';
    numerals.forEach((text, i) => {
      const a = i / 12 * Math.PI * 2;
      ctx.fillText(text, 256 + Math.sin(a) * 188, 256 - Math.cos(a) * 188);
    });
    // 分目盛り。針は描き込まず、実物の針が実時刻を指す。
    ctx.strokeStyle = '#2e241e';
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * Math.PI * 2;
      ctx.lineWidth = i % 5 === 0 ? 5 : 2;
      ctx.beginPath();
      ctx.moveTo(256 + Math.sin(a) * 222, 256 - Math.cos(a) * 222);
      ctx.lineTo(256 + Math.sin(a) * 234, 256 - Math.cos(a) * 234);
      ctx.stroke();
    }
  }) });
  const clockHolder = new THREE.Group();
  clockHolder.position.set(clock.x, clock.y, clock.z);
  clockHolder.rotation.y = -Math.PI / 2;
  eastWall.add(clockHolder);
  rod(0, 0, -0.02, clock.radius + 0.05, clock.radius + 0.05, 0.09, walnut, 36, clockHolder)
    .rotation.x = Math.PI / 2;
  add(new THREE.CircleGeometry(clock.radius, 36), 0, 0, 0.035, clockFace, 0, clockHolder);
  add(new THREE.TorusGeometry(clock.radius + 0.02, 0.022, 10, 40), 0, 0, 0.035, bronze, 0, clockHolder);
  // 実物の針。短針・長針・秒針がそれぞれの軸で回る。
  const clockHands = {};
  const clockHand = (name, length, width, mat, z, tail = 0.05) => {
    const pivot = movingGroup(clockHolder, 0, 0, z);
    const handMesh = box(0, (length - tail) / 2, 0, width, length + tail, 0.008,
      mat, false, false, pivot);
    handMesh.name = 'grand-lobby-clock-hand';
    clockHands[name] = pivot;
    return pivot;
  };
  clockHand('hour', 0.21, 0.032, dark, 0.045);
  clockHand('minute', 0.31, 0.022, dark, 0.055);
  clockHand('second', 0.34, 0.008, bronze, 0.065, 0.1);
  rod(0, 0, 0.06, 0.028, 0.028, 0.03, bronze, 16, clockHolder).rotation.x = Math.PI / 2;
  // 東壁南側、入口近くに置く館内案内板。
  const directory = L.wallDecor.directory;
  const directoryMat = material(0xffffff, { map: canvasTexture((ctx) => {
    // 縦書きの木札＋英字併記。右に「館内案内」の縦書き、左に英字の行。
    const rnd = seeded(83);
    ctx.fillStyle = '#4a3423'; ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(30,20,12,0.35)'; ctx.lineWidth = 2;
    for (let n = 0; n < 26; n++) {
      const x = rnd() * 512;
      ctx.beginPath(); ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 8, 170, x - 8, 340, x + 4, 512); ctx.stroke();
    }
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.strokeRect(16, 16, 480, 480);
    ctx.fillStyle = GOLD; ctx.textAlign = 'left';
    ctx.font = '600 38px Georgia, serif';
    ctx.fillText('NIGHT HOTEL', 48, 84);
    ctx.fillRect(48, 106, 300, 3);
    ctx.font = '30px Georgia, serif';
    const rows = [
      ['1F', 'Grand Lobby'], ['1F', 'Reception'], ['1F', 'Which Shoji'],
      ['2F', 'Reading Corner'], ['2F', 'Guest Rooms']
    ];
    rows.forEach(([floor, name], i) => {
      const y = 176 + i * 62;
      ctx.fillStyle = GOLD; ctx.fillText(floor, 48, y);
      ctx.fillStyle = '#e8e0ce'; ctx.fillText(name, 128, y);
    });
    // 縦書きの木札。
    ctx.fillStyle = '#d9c49a'; ctx.fillRect(404, 44, 64, 424);
    ctx.strokeStyle = '#8a6a3c'; ctx.lineWidth = 2; ctx.strokeRect(404, 44, 64, 424);
    ctx.fillStyle = '#3a2a20'; ctx.textAlign = 'center';
    ctx.font = '600 44px "Hiragino Mincho ProN", "Yu Mincho", serif';
    '館内案内'.split('').forEach((ch, i) => { ctx.fillText(ch, 436, 128 + i * 96); });
  }) });
  const directoryHolder = new THREE.Group();
  directoryHolder.position.set(directory.x, directory.y, directory.z);
  directoryHolder.rotation.y = -Math.PI / 2;
  eastWall.add(directoryHolder);
  box(0, 0, 0, directory.width, directory.height, 0.05, directoryMat, false, false, directoryHolder);
  frame(0, 0, 0.01, directory.width - 0.04, directory.height - 0.04, 0.06, 0.09, walnut, directoryHolder);
  // 燭台と窓は北壁の切り抜きグループに入れる（壁だけ消えて浮かないように）。
  // 下階の窓はメザニンの下にあるが、北壁の奥壁として燭台と合わせて成立させる。
  // カーテンロッドは梁底（y=2.44）より下に収め、梁と干渉させない。
  for (const x of [-1.25, 1.25]) {
    // 燭台は壁付けの行灯（木枠＋和紙面）。切り抜きグループは北壁。
    box(x, 1.82, 5.76, 0.07, 0.4, 0.03, walnut, false, false, northWall);
    box(x, 1.66, 5.7, 0.03, 0.03, 0.14, walnut, false, false, northWall);
    andon(x, 1.86, 5.66, 0.2, 0.34, northWall);
    // 燭台の実光。メザニン下面と梁が真っ黒に潰れないよう弱く照らす。
    const sconceLight = new THREE.PointLight(0xffc98a, 2.2, 4.5, 2);
    sconceLight.position.set(x, 1.95, 5.35);
    group.add(sconceLight);
  }
  // 窓の夜景。絵を一枚貼るのではなく、北壁の実開口の奥に層を分ける:
  // 夜空と月（最奥）→ 遠い屋根並み → 近い屋根並み → ガラスの反射。
  // 視点が動くと層の間に視差が出る。テクスチャは上下階で使い回す。
  const nightSky = canvasTexture((ctx) => {
    const rnd = seeded(97);
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#0d1b33');
    sky.addColorStop(0.6, '#1c3350');
    sky.addColorStop(1, '#2c4a63');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 512);
    for (let n = 0; n < 220; n++) {
      const x = rnd() * 512, y = rnd() * 380, r = rnd() * 1.7 + 0.4;
      ctx.fillStyle = `rgba(240,238,220,${0.35 + rnd() * 0.65})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      if (r > 1.7) {
        ctx.strokeStyle = 'rgba(240,238,220,0.5)'; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y);
        ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6); ctx.stroke();
      }
    }
    // 月とその暈。
    const halo = ctx.createRadialGradient(392, 108, 10, 392, 108, 110);
    halo.addColorStop(0, 'rgba(232,224,196,0.5)');
    halo.addColorStop(1, 'rgba(232,224,196,0)');
    ctx.fillStyle = halo; ctx.fillRect(270, 0, 242, 240);
    ctx.fillStyle = '#ece2c4';
    ctx.beginPath(); ctx.arc(392, 108, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(190,178,140,0.55)';
    for (const [dx, dy, r] of [[-12, -6, 7], [10, 12, 5], [16, -14, 4], [-4, 18, 4]]) {
      ctx.beginPath(); ctx.arc(392 + dx, 108 + dy, r, 0, Math.PI * 2); ctx.fill();
    }
  });
  // 屋根並みのシルエット層。背景は透明で、屋根と窓明かりだけを描く。
  // 遠い層は青みがかって小さく、近い層は暗く大きくする。
  const rooftops = (seed, color, topBase, roofRise, litCount) => canvasTexture((ctx) => {
    const rnd = seeded(seed);
    ctx.clearRect(0, 0, 512, 512);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, 512);
    let x = 0;
    while (x < 512) {
      const w = 52 + rnd() * 76, top = topBase + rnd() * 46;
      ctx.lineTo(x, top); ctx.lineTo(x + w / 2, top - roofRise - rnd() * 18); ctx.lineTo(x + w, top);
      x += w;
    }
    ctx.lineTo(512, 512); ctx.closePath(); ctx.fill();
    // 煙突。
    for (let n = 0; n < 5; n++) ctx.fillRect(30 + rnd() * 440, topBase - 34 - rnd() * 20, 12, 44);
    for (let n = 0; n < litCount; n++) {
      ctx.fillStyle = rnd() > 0.3 ? 'rgba(255,196,110,0.92)' : 'rgba(190,215,235,0.85)';
      ctx.fillRect(8 + rnd() * 492, topBase + 34 + rnd() * (512 - topBase - 52), 5, 7);
    }
  });
  const roofLayer = (texture) => material(0xffffff, {
    map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.5,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 1
  });
  const farRoofs = roofLayer(rooftops(131, '#263c52', 372, 20, 30));
  const nearRoofs = roofLayer(rooftops(149, '#0c1620', 424, 30, 20));
  // ガラスの映り込み。斜めの光沢帯を薄く入れて、ガラスがあることを示す。
  const glassSheen = material(0xffffff, {
    map: canvasTexture((ctx) => {
      ctx.clearRect(0, 0, 512, 512);
      ctx.save(); ctx.translate(256, 256); ctx.rotate(-0.62);
      for (const [offset, width, alpha] of [[-150, 92, 0.16], [-28, 34, 0.1], [118, 58, 0.07]]) {
        const band = ctx.createLinearGradient(offset - width / 2, 0, offset + width / 2, 0);
        band.addColorStop(0, 'rgba(235,242,248,0)');
        band.addColorStop(0.5, `rgba(235,242,248,${alpha})`);
        band.addColorStop(1, 'rgba(235,242,248,0)');
        ctx.fillStyle = band; ctx.fillRect(offset - width / 2, -420, width, 840);
      }
      ctx.restore();
    }),
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    roughness: 0.12, metalness: 0.1
  });
  const nightGlass = material(0xffffff, {
    map: nightSky, emissive: 0xffffff, emissiveMap: nightSky,
    emissiveIntensity: 0.62, roughness: 0.25
  });
  // 上下階で同じ意匠の夜窓。実開口の奥に夜空・屋根並み2層を置き、
  // ガラスは壁面より奥、桟は厚みを持ってガラスの手前に立つ。
  // 奥の層も含めてすべて northWall（切り抜き時に窓だけ浮かない）。
  const windowUnit = (x, centerY) => {
    const glass = nightGlass;
    const win = L.windows;
    box(x, centerY, win.skyZ, 1.95, 1.7, 0.04, glass, false, false, northWall);
    const farLayer = add(new THREE.PlaneGeometry(1.9, 1.65), x, centerY, win.farRoofZ, farRoofs, centerY + 0.9, northWall);
    farLayer.castShadow = false; farLayer.renderOrder = 1;
    const nearLayer = add(new THREE.PlaneGeometry(1.82, 1.58), x, centerY, win.nearRoofZ, nearRoofs, centerY + 0.9, northWall);
    nearLayer.castShadow = false; nearLayer.renderOrder = 2;
    const sheenLayer = add(new THREE.PlaneGeometry(win.width, win.height), x, centerY, win.glassZ, glassSheen, centerY + 0.9, northWall);
    sheenLayer.castShadow = false; sheenLayer.renderOrder = 3;
    // 開口の見込み（ジャンブ）。壁面からガラスの奥まで木で lining する。
    // 壁の開口端面・ガラス面と同一平面になる面を作らない（点滅防止）。
    for (const side of [-1, 1]) box(x + side * (win.width / 2 + 0.021), centerY, 6.02, 0.05, win.height, 0.26, walnut, false, false, northWall);
    for (const side of [-1, 1]) box(x, centerY + side * (win.height / 2 + 0.021), 6.02, win.width + 0.08, 0.05, 0.26, walnut, false, false, northWall);
    frame(x, centerY, 5.95, win.width, win.height, 0.09, 0.12, walnut, northWall);
    box(x, centerY, 6.01, 0.04, win.height, 0.04, walnut, false, false, northWall);
    box(x, centerY, 6.01, win.width, 0.04, 0.04, walnut, false, false, northWall);
    box(x, centerY - 0.68, 5.9, 1.74, 0.045, 0.3, walnut, false, false, northWall);
    // Curtains on a rod, drawn to the sides. Rod top stays below the beams.
    const rodY = centerY + 0.66;
    rod(x, rodY, 5.8, 0.014, 0.014, 1.86, bronze, 10, northWall).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      add(new THREE.SphereGeometry(0.028, 12, 8), x + side * 0.93, rodY, 5.8, bronze, rodY + 0.07, northWall);
      box(x + side * 0.88, rodY, 5.87, 0.02, 0.02, 0.14, bronze, false, false, northWall);
      for (let i = 0; i < 5; i++) rod(x + side * (0.87 - i * 0.052), centerY + 0.005, 5.8 + (i % 2) * 0.018, 0.032, 0.036, 1.31, curtain, 10, northWall);
    }
  };
  for (const x of [-2.2, 2.2]) windowUnit(x, 1.65);
  // ---- 2階（入口から見て奥側のメザニン＋L字方向へ上がる階段） ----
  colliders.push(...secondFloorColliders());
  const FY = LOBBY_FLOOR_Y;
  // 階段は標準 stairs プラグインで作る（段高は自動で12cm以下）
  const stairs = createStairs({
    height: FY, steps: STAIR.steps, tread: STAIR.tread, width: STAIR.width,
    position: [STAIR.centerX, 0, STAIR.southEdge], yaw: Math.PI, railing: 'both',
    runner: true, materials: { body: stairBody, tread: stairTread, railTop, rail: bronze, runner: runnerMat }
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
    // 床板の側面をスラブ側面と同一平面にすると縁が点滅するので少し内側へ。
    box(cx, FY - 0.005, cz, w - 0.024, 0.03, d - 0.024, floorWood);
    // 下面は真っ黒に潰れない中間色。梁はそれより一段濃くして構造を見せる。
    box(cx, FY - 0.22, cz, w, 0.08, d, beamWood);
    // 下面の梁と、それに直交する格子桟（格子天井らしく）。
    // 桟の底は梁底（FY-0.36）に揃え、天井判定は変えない。
    for (let bx = f.minX + 0.4; bx < f.maxX - 0.2; bx += 0.8) {
      box(bx, FY - 0.31, cz, 0.14, 0.1, d, walnut);
    }
    for (let bz = f.minZ + 0.4; bz < f.maxZ - 0.2; bz += 0.8) {
      box(cx, FY - 0.335, bz, w, 0.05, 0.09, walnut);
    }
  }
  // 2階の開いた縁すべての手すり。階段の勾配手すりと同じ経路ビルダー・同じ意匠
  // （木の上桟＋真鍮の中桟・縦棒）で、踊り場東縁・北縁、メザニン東縁・南縁、
  // 階段吹き抜け西縁を一続きに張る。踊り場からメザニンへ入る口だけ開ける。
  // 縦棒は床縁の笠木（curb）に座る。
  const secondFloorRail = createRailing(SECOND_FLOOR_RAIL_PATHS, {
    materials: { railTop, rail: bronze },
    idPrefix: 'grand-lobby-rail',
    curb: true
  });
  // 笠木天端を床・階段鼻先と同一平面にしない（4mmだけ持ち上げて点滅を避ける）。
  secondFloorRail.group.position.y = 0.004;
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
  box(upper.reading.lampX, FY + 0.025, upper.reading.lampZ, 0.3, 0.05, 0.3, walnut);
  rod(upper.reading.lampX, FY + 0.62, upper.reading.lampZ, 0.02, 0.024, 1.15, walnut, 10);
  andon(upper.reading.lampX, FY + 1.42, upper.reading.lampZ, 0.3, 0.44);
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

  // 2階の隙間: 北壁際の植木と、手すり寄りの地球儀。
  ueki(spread.upperUeki.x, spread.upperUeki.z, 401, FY);
  // 地球儀。大陸形状を経緯度ポリゴンで描き込み（日本列島を含む）、
  // 傾いた地軸・真鍮の子午線半円・挽物の台座で支える。触ると回る。
  const globeSpin = createGlobeSpin();
  let globeBall = null;
  {
    const globe = spread.globe;
    const holder = new THREE.Group();
    holder.position.set(globe.x, FY, globe.z);
    group.add(holder);
    // 挽物の台座と支柱（旋盤プロファイル）。
    const profile = [
      [0, 0], [0.27, 0], [0.28, 0.03], [0.2, 0.06], [0.1, 0.09], [0.058, 0.14],
      [0.046, 0.3], [0.062, 0.38], [0.042, 0.5], [0.058, 0.58], [0, 0.6]
    ].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(profile, 28), 0, 0, 0, walnut, 0.6, holder);
    // 大陸の描き込み。1024x512 の正距円筒図法で、経緯線と赤道も入れる。
    const globeCanvas = document.createElement('canvas');
    globeCanvas.width = 1024;
    globeCanvas.height = 512;
    const ctx = globeCanvas.getContext('2d');
    const ocean = ctx.createLinearGradient(0, 0, 0, 512);
    ocean.addColorStop(0, '#2c4f63');
    ocean.addColorStop(0.5, '#33566b');
    ocean.addColorStop(1, '#24404f');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, 1024, 512);
    const px = (lon) => (lon + 180) / 360 * 1024;
    const py = (lat) => (90 - lat) / 180 * 512;
    const continents = [
      // 北アメリカ
      [[-168, 66], [-140, 70], [-125, 71], [-110, 68], [-95, 69], [-85, 66], [-80, 62],
        [-78, 58], [-65, 50], [-60, 46], [-70, 42], [-74, 39], [-76, 35], [-80, 32],
        [-81, 26], [-84, 30], [-89, 30], [-94, 29], [-97, 26], [-97, 22], [-94, 18],
        [-90, 21], [-87, 21], [-88, 16], [-83, 9], [-79, 9], [-83, 15], [-90, 14],
        [-95, 16], [-105, 20], [-110, 24], [-114, 29], [-117, 33], [-122, 37],
        [-124, 46], [-130, 54], [-145, 60], [-158, 58], [-165, 60]],
      // グリーンランド
      [[-58, 64], [-45, 60], [-32, 68], [-22, 70], [-25, 76], [-45, 80], [-60, 76], [-62, 70]],
      // 南アメリカ
      [[-79, 9], [-72, 12], [-64, 10], [-52, 5], [-44, -3], [-35, -8], [-39, -15],
        [-40, -22], [-48, -26], [-52, -33], [-58, -39], [-62, -41], [-65, -45],
        [-68, -50], [-69, -54], [-71, -54], [-73, -46], [-73, -37], [-71, -30],
        [-70, -20], [-75, -15], [-79, -8], [-81, -4], [-80, 1], [-77, 4]],
      // アフリカ
      [[-17, 15], [-10, 31], [0, 36], [10, 37], [20, 32], [30, 31], [35, 28], [38, 22],
        [43, 12], [51, 12], [48, 5], [42, -2], [40, -10], [38, -18], [35, -24],
        [31, -29], [26, -34], [19, -35], [16, -28], [13, -18], [12, -6], [9, 0],
        [4, 6], [-3, 5], [-8, 5], [-13, 8]],
      // ユーラシア
      [[-9, 43], [-2, 49], [0, 51], [5, 53], [8, 55], [8, 57], [18, 56], [21, 60],
        [25, 66], [30, 70], [45, 68], [60, 69], [75, 72], [90, 75], [105, 77],
        [120, 73], [135, 72], [150, 70], [165, 69], [178, 66], [170, 60], [160, 55],
        [156, 51], [142, 50], [140, 40], [135, 35], [129, 33], [122, 31], [120, 25],
        [110, 20], [108, 12], [104, 8], [100, 6], [98, 10], [94, 17], [91, 22],
        [88, 22], [85, 19], [80, 15], [77, 8], [73, 18], [68, 23], [62, 25], [57, 26],
        [52, 26], [50, 29], [48, 30], [44, 29], [42, 37], [36, 36], [30, 36], [27, 37],
        [23, 36], [19, 40], [15, 38], [12, 44], [7, 44], [3, 43], [-2, 37], [-9, 37]],
      // イギリス
      [[-5, 50], [-3, 53], [-5, 55], [-3, 58], [-1, 57], [1, 52]],
      // 日本列島（北海道・本州・九州）
      [[140, 42], [143, 42], [145, 44], [142, 45], [140, 44]],
      [[130, 31], [133, 34], [137, 35], [140, 36], [141, 40], [141, 41], [139, 38],
        [136, 35], [132, 33], [130, 32]],
      [[129, 31], [131, 31], [131, 33], [129, 33]],
      // 東南アジアの島々
      [[95, 5], [100, 0], [104, -3], [106, -6], [102, -4], [97, 2]],
      [[109, 1], [113, 4], [118, 2], [119, -2], [114, -3], [110, -2]],
      [[120, 14], [122, 17], [121, 19], [120, 16]],
      [[131, -1], [138, -2], [146, -6], [150, -9], [142, -8], [134, -4]],
      // オーストラリア
      [[114, -22], [113, -26], [115, -34], [118, -35], [124, -33], [130, -32],
        [134, -33], [137, -35], [140, -38], [145, -38], [150, -37], [153, -30],
        [153, -25], [151, -20], [146, -19], [143, -15], [142, -11], [141, -13],
        [142, -17], [140, -18], [136, -15], [135, -12], [132, -11], [129, -14],
        [126, -14], [122, -17], [118, -20]],
      // ニュージーランド
      [[167, -45], [170, -43], [173, -41], [174, -41], [171, -44], [168, -46]],
      [[173, -39], [176, -38], [178, -37], [175, -36], [173, -37]]
    ];
    for (const polygon of continents) {
      ctx.beginPath();
      polygon.forEach(([lon, lat], i) => {
        if (i === 0) ctx.moveTo(px(lon), py(lat));
        else ctx.lineTo(px(lon), py(lat));
      });
      ctx.closePath();
      ctx.fillStyle = '#c9b183';
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,70,40,0.8)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    // 南極大陸
    ctx.fillStyle = '#d8d2c0';
    ctx.fillRect(0, py(-72), 1024, 512 - py(-72));
    // 経緯線と赤道。
    ctx.strokeStyle = 'rgba(240,238,220,0.28)';
    ctx.lineWidth = 1;
    for (let lon = -180; lon < 180; lon += 20) {
      ctx.beginPath(); ctx.moveTo(px(lon), 0); ctx.lineTo(px(lon), 512); ctx.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 20) {
      ctx.beginPath(); ctx.moveTo(0, py(lat)); ctx.lineTo(1024, py(lat)); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(240,238,220,0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(0, py(0)); ctx.lineTo(1024, py(0)); ctx.stroke();
    const globeTex = new THREE.CanvasTexture(globeCanvas);
    globeTex.colorSpace = THREE.SRGBColorSpace;
    globeTex.anisotropy = 4;
    // 地軸の傾き（23.4度）を持つ枠の中で球だけが回る。
    const tilt = new THREE.Group();
    tilt.position.set(0, 1.02, 0);
    tilt.rotation.z = 0.41;
    holder.add(tilt);
    globeBall = movingGroup(tilt, 0, 0, 0);
    const ball = add(new THREE.SphereGeometry(0.3, 40, 28), 0, 0, 0,
      material(0xffffff, { map: globeTex, roughness: 0.5 }), 1.35, globeBall);
    ball.name = 'grand-lobby-globe-ball';
    rod(0, 0, 0, 0.008, 0.008, 0.8, bronze, 8, tilt);
    // 真鍮の子午線半円。両極を結び、球の東側を回る。
    const meridian = add(new THREE.TorusGeometry(0.335, 0.011, 10, 48, Math.PI),
      0, 0, 0, bronze, 1.4, tilt);
    meridian.rotation.z = -Math.PI / 2;
    meridian.name = 'grand-lobby-globe-meridian';
    // 支柱の頂部から子午線の下端へ腕を伸ばす。
    const meridianFoot = new THREE.Vector3(0, -0.335, 0)
      .applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.41).add(new THREE.Vector3(0, 1.02, 0));
    rodBetween(holder, [0, 0.58, 0], meridianFoot.toArray(), 0.016, bronze);
    colliders.push({
      minX: globe.x - 0.3, maxX: globe.x + 0.3,
      minZ: globe.z - 0.3, maxZ: globe.z + 0.3, minY: FY, topY: FY + 1.35
    });
  }
  // 上階の窓（北壁）。下階と同じ意匠で、切り抜きグループも同じ。
  for (const x of [-2.2, 2.2]) windowUnit(x, FY + 1.55);
  // 置物の操作と毎フレーム更新。時計は実時刻、地球儀は慣性回転、
  // ピアノは演奏に合わせて鍵が沈む。
  const PIANO_PLAY_SECONDS = 6.8;
  const props = {
    spinGlobe(strength) { globeSpin.spin(strength); },
    playPiano() {
      if (pianoElapsed < PIANO_PLAY_SECONDS) return false;
      pianoElapsed = 0;
      return true;
    },
    // MIDI/PCキーボードで直接弾くときの鍵。音はプラグイン側で鳴らす。
    pressPianoKey(midi, velocity) { livePianoKeys.press(midi, velocity); },
    releasePianoKey(midi) { livePianoKeys.release(midi); },
    setPianoPedal(down) { return livePianoKeys.setPedal(down); },
    livePianoMidis: () => livePianoKeys.activeMidis(),
    isAnimating: () => globeSpin.spinning() || pianoElapsed < PIANO_PLAY_SECONDS ||
      livePianoKeys.activeMidis().length > 0
  };
  const updateProps = (dt, date = new Date()) => {
    const angles = clockAngles(date);
    clockHands.hour.rotation.z = -angles.hour;
    clockHands.minute.rotation.z = -angles.minute;
    clockHands.second.rotation.z = -angles.second;
    if (globeBall) globeBall.rotation.y = globeSpin.update(dt);
    if (pianoElapsed < PIANO_PLAY_SECONDS) pianoElapsed += dt;
    const live = livePianoKeys.dips();
    const melodyPlaying = pianoElapsed < PIANO_PLAY_SECONDS;
    if (melodyPlaying || live.white.size || live.black.size || pianoKeysDipped) {
      const whiteDips = melodyPlaying ? pianoKeyDips(PIANO_MELODY, pianoElapsed) : new Map();
      const blackDips = melodyPlaying ? pianoBlackKeyDips(PIANO_MELODY, pianoElapsed) : new Map();
      for (const [index, depth] of live.white)
        whiteDips.set(index, Math.max(whiteDips.get(index) ?? 0, depth));
      for (const [index, depth] of live.black)
        blackDips.set(index, Math.max(blackDips.get(index) ?? 0, depth));
      pianoKeys.forEach((key, index) => {
        key.mesh.position.y = key.baseY - (whiteDips.get(index) ?? 0) * 0.012;
      });
      for (const [index, key] of pianoBlackKeys) {
        key.mesh.position.y = key.baseY - (blackDips.get(index) ?? 0) * 0.01;
      }
      pianoKeysDipped = whiteDips.size > 0 || blackDips.size > 0;
    }
    return props.isAnimating();
  };
  // 壁カット対象と屋根は後から表示を切り替えるため、統合時にも参照境界として残す。
  // 動く置物（鍵・地球儀・時計の針）も同じく保護する。
  const cameraCutawayRefs = new Set([
    roofRoot,
    ...cameraCutaways.flatMap(({ object, lower }) => [object, lower].filter(Boolean)),
    ...animatedRefs
  ]);
  // 動かないため、素材ごとにまとめて描画の回数を減らす。
  // 参照される壁グループの内側だけを統合し、壁カット対象そのものは破棄しない。
  freezeStatic([group]);
  mergeStaticMeshes([group], cameraCutawayRefs);
  const surfaceAt = grandLobbySurfaceAt;
  return {
    colliders, seats, surfaceAt, entrance, props, updateProps,
    cameraCutaway: { parts: cameraCutaways, roof: { object: roofRoot, cameraHeight: 2.7 } }
  };
}
