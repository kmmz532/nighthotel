import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createRailing, createStairs } from 'metaroom/plugins/stairs';
import { createMovement } from 'metaroom/player/movement.js';
import {
  LOBBY_FLOOR_Y as FY, MEZZANINE, LANDING, STAIR,
  SECOND_FLOOR_RAIL_PATHS, secondFloorColliders
} from '../src/rooms/grand-lobby/second-floor.js';
import { isWalkableSupport } from '../src/rooms/grand-lobby/layout.js';

// グランドロビー2階の手すり。階段の勾配手すり（createStairs）と上階の縁の
// 手すり（createRailing）が、踊り場からメザニンへ入る口だけ開けて
// 一続きに張られていることを、数値と移動シミュレーションで確かめる。
function buildRails() {
  const rail = createRailing(SECOND_FLOOR_RAIL_PATHS, {
    idPrefix: 'grand-lobby-rail', curb: true
  });
  const stairs = createStairs({
    height: FY, steps: STAIR.steps, tread: STAIR.tread, width: STAIR.width,
    position: [STAIR.centerX, 0, STAIR.southEdge], yaw: Math.PI,
    railing: 'both', runner: true
  });
  const colliders = [...secondFloorColliders(), ...stairs.colliders, ...rail.colliders];
  return { rail, stairs, colliders };
}

const contains = (collider, x, z) => {
  if (collider.polygon) {
    let inside = false;
    const points = collider.polygon;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, zi] = points[i], [xj, zj] = points[j];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi)
        inside = !inside;
    }
    return inside;
  }
  return x >= collider.minX && x <= collider.maxX && z >= collider.minZ && z <= collider.maxZ;
};

test('second floor railing paths join the stair rails and leave only the entry open', () => {
  const { rail, colliders } = buildRails();
  const [east, west] = rail.paths;

  // 経路の接続点: 階段上端の両角で勾配手すりと受け合い、角には親柱が立つ。
  assert.deepEqual(
    east.points.map((p) => [p.x, p.z, p.post]),
    [[LANDING.maxX, LANDING.minZ, true], [LANDING.maxX, LANDING.maxZ, true],
     [MEZZANINE.maxX, LANDING.maxZ, true], [MEZZANINE.maxX, MEZZANINE.maxZ, false]]);
  assert.deepEqual(
    west.points.map((p) => [p.x, p.z, p.post]),
    [[MEZZANINE.minX, MEZZANINE.minZ, false], [MEZZANINE.maxX, MEZZANINE.minZ, true],
     [MEZZANINE.maxX, LANDING.minZ, true]]);

  // 上桟の高さは全区間 床+0.95m で一定。縦棒は床（笠木）に座り上桟下面へ届く。
  for (const path of rail.paths)
    for (const point of path.points) assert.equal(point.railY, FY + 0.95);
  assert.ok(rail.balusters.length > 0);
  for (const baluster of rail.balusters) {
    assert.equal(baluster.baseY, FY);
    assert.ok(baluster.topY >= FY + 0.93 - 1e-9 && baluster.topY <= FY + 0.95);
  }

  // 開いた縁の全区間に、手すりコライダーが隙間なく連続している。
  const railColliders = colliders.filter((c) => c.id.includes('rail'));
  for (const path of rail.paths) {
    for (const segment of path.segments) {
      const steps = Math.ceil(segment.length / 0.05);
      for (let i = 0; i <= steps; i++) {
        // 角そのものは親柱が受け持つので、区間の内側を刻んで確かめる。
        const t = (i + 0.5) / (steps + 1);
        const x = segment.from.x + (segment.to.x - segment.from.x) * t;
        const z = segment.from.z + (segment.to.z - segment.from.z) * t;
        assert.ok(
          railColliders.some((c) => c.minY <= FY && c.topY >= FY + 0.95 && contains(c, x, z)),
          `rail collider must cover (${x.toFixed(2)}, ${z.toFixed(2)}) on ${path.id}`);
      }
    }
  }

  // 踊り場からメザニンへ入る口（x=3.77、z=3.36..4.0 の中央）は塞がれていない。
  const entry = { x: MEZZANINE.maxX, z: (LANDING.minZ + LANDING.maxZ) / 2 };
  assert.ok(!railColliders.some((c) => c.minY <= FY && contains(c, entry.x, entry.z)),
    'the landing-to-mezzanine entry must stay open');
});

function walk(colliders, start, waypoints, seconds = 15) {
  const player = new THREE.Group();
  player.position.set(...start);
  const supports = colliders.filter(isWalkableSupport);
  const movement = createMovement({
    player, radius: 0.25,
    world: {
      clampToRoom: (pos, r) => {
        pos.x = Math.max(-6 + r, Math.min(6 - r, pos.x));
        pos.z = Math.max(-6 + r, Math.min(6 - r, pos.z));
        return true;
      },
      colliders: () => colliders,
      supports: () => supports,
      ceiling: 5.6
    },
    avatarHeight: () => 1.4,
    view: { firstPerson: () => false, secondPerson: () => false, yaw: () => 0 },
    input: {
      sprintHeld: () => false, setSprintHeld: () => {}, sneakHeld: () => false,
      showCrouch: () => {}, showProne: () => {}
    },
    sitting: { state: { active: false, phase: 'stand' }, standUp: () => {} },
    canChangePosture: () => true, canLieDown: () => false,
    advanceGait: () => {}, playFootstep: () => {}, showToast: () => {}, t: (key) => key,
    hooks: { applyFilters: (_name, value) => value },
    controllers: new Map()
  });
  const dt = 1 / 60;
  let index = 0, minY = Infinity;
  for (let i = 0; i < seconds / dt && index < waypoints.length; i++) {
    const [tx, tz] = waypoints[index];
    const dx = tx - player.position.x, dz = tz - player.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.08) { index++; continue; }
    movement.updateCrouchJump(dt);
    movement.updatePlayerMovement(dt, { forward: dz / distance, right: -dx / distance, speed: 1.6 });
    minY = Math.min(minY, player.position.y);
  }
  return { pos: player.position, reached: index >= waypoints.length, minY };
}

test('walking into the landing and mezzanine edges does not fall, and the route stays open', () => {
  const { colliders } = buildRails();
  const landingCenter = [(LANDING.minX + LANDING.maxX) / 2, FY, (LANDING.minZ + LANDING.maxZ) / 2];

  // 踊り場から東・北へ歩いても手すりで止まり、2階の高さから落ちない。
  const east = walk(colliders, landingCenter, [[5.8, landingCenter[2]]], 3);
  assert.ok(east.pos.x < LANDING.maxX - 0.25 && east.minY >= FY - 1e-6);
  const north = walk(colliders, [landingCenter[0], FY, LANDING.minZ + 0.14], [[landingCenter[0], 5.8]], 3);
  assert.ok(north.pos.z < LANDING.maxZ - 0.25 && north.minY >= FY - 1e-6);

  // メザニン東縁・南縁、階段吹き抜け西縁からも落ちられない。
  const mezzEast = walk(colliders, [3.2, FY, 5], [[5.8, 5]], 3);
  assert.ok(mezzEast.pos.x < MEZZANINE.maxX - 0.25 && mezzEast.minY >= FY - 1e-6);
  const mezzSouth = walk(colliders, [0, FY, 3], [[0, -2]], 3);
  assert.ok(mezzSouth.pos.z > MEZZANINE.minZ + 0.25 && mezzSouth.minY >= FY - 1e-6);
  const stairwell = walk(colliders, [3.2, FY, 3], [[5.8, 3]], 3);
  assert.ok(stairwell.pos.x < MEZZANINE.maxX - 0.25 && stairwell.minY >= FY - 1e-6);

  // 階段を上って踊り場からメザニンへ入り、同じ道を下りられる。
  const up = walk(colliders, [STAIR.centerX, 0, STAIR.southEdge - 0.54],
    [[STAIR.centerX, landingCenter[2]], [3.1, landingCenter[2]]]);
  assert.ok(up.reached && Math.abs(up.pos.y - FY) < 1e-6);
  const down = walk(colliders, [3.1, FY, landingCenter[2]],
    [[STAIR.centerX, landingCenter[2]], [STAIR.centerX, STAIR.southEdge - 0.54]]);
  assert.ok(down.reached && Math.abs(down.pos.y) < 1e-6);
});
