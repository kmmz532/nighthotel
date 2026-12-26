import test from 'node:test';
import assert from 'node:assert/strict';
import { createShojiRun } from '../src/plugins/which-shoji/game.js';
import { createPassage } from '../src/plugins/which-shoji/passage.js';

test('shoji passage keeps idle rendering alive through reach and door-open phases', () => {
  const calls = [];
  const door = {
    handle: {},
    slide(open) { calls.push(['slide', open]); },
    brush() { calls.push(['brush']); }
  };
  let approached = false, allowThrough = false;
  const passage = createPassage({
    walkTo: () => {
      if (!approached) { approached = true; return true; }
      return allowThrough;
    },
    reach: () => calls.push(['reach']),
    sound: () => calls.push(['sound'])
  });
  const leave = passage.leave(() => door, { x: 0, z: 0 }, { x: 0, z: 1 });

  assert.equal(leave(1 / 60), false);
  assert.equal(passage.walking(), true, 'reach phase must continue rendering');
  assert.equal(leave(.3), false);
  assert.ok(calls.some(([name, open]) => name === 'slide' && open === true));
  assert.equal(passage.walking(), true, 'door opening phase must continue rendering');
  assert.equal(leave(1), false);
  assert.ok(calls.some(([name]) => name === 'brush'));
  assert.equal(passage.walking(), true, 'the passage phase must continue rendering');

  allowThrough = true;
  assert.equal(leave(1 / 60), true);
  assert.equal(passage.walking(), false);
  // Without a built entrance the portal still works.
  const at = { x: 0, z: 0 };
  assert.equal(createPassage({ walkTo: () => true, reach() {}, sound() {} }).leave(() => null, at, at)(1 / 60), true);
});

// 入室操作から遷移までの順序: 扉が滑り切る前にテレポートせず、開く間は
// 扉を向く（到着側は背後で開くため、向き直さないと見えない）。
test('entry animation plays in view before the portal transition', async () => {
  const THREE = await import('three');
  const { createPortals } = await import('metaroom/plugins/portal');
  const { createEntrance } = await import('../src/rooms/which-shoji/entrance.js');
  const mat = new THREE.MeshStandardMaterial();
  const box = (p, m, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z); p.add(mesh); return mesh;
  };
  const mesh = (p, g, m, x, y, z) => {
    const created = new THREE.Mesh(g, m);
    created.position.set(x, y, z); p.add(created); return created;
  };
  const facade = createEntrance(new THREE.Group(), { box, mesh, wood: mat, paper: mat, pale: mat, cloth: mat, beyond: mat });
  facade.root.position.set(-5.985, 0, -2.4);
  facade.root.rotation.y = Math.PI / 2;
  const inside = createEntrance(new THREE.Group(), { box, mesh, wood: mat, paper: mat, pale: mat, cloth: mat, beyond: mat });
  inside.root.position.set(-80, 0, -6.51);

  const player = new THREE.Group();
  player.position.set(-4.23, 0, -2.4);
  const walkTo = (target, dt) => {
    const dx = target.x - player.position.x, dz = target.z - player.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.015) return true;
    const step = Math.min(d, dt * 1.65);
    player.position.x += dx * step / d;
    player.position.z += dz * step / d;
    return d - step < 0.015;
  };
  const faced = [];
  const passage = createPassage({
    walkTo, reach: () => {}, sound: () => {},
    face: (point) => faced.push([point.x, point.z])
  });
  const entered = [];
  const portals = createPortals({
    room: 'room', player: { group: player },
    hooks: { check: () => true, emit: (name, data) => entered.push([name, data.id]) },
    view: { firstPerson: () => false, yaw: () => 0, setYaw: () => {} },
    portals: [{
      id: 'which-shoji-entrance', rooms: ['room', 'which-shoji'],
      anchor: { x: -5.45, z: -2.4 }, reach: 1.3, teleport: true,
      destination: () => ({ x: -80.72, z: -6.93 }), facing: () => Math.PI,
      prepare: passage.leave(() => facade, { x: -5.15, z: -2.4 }, { x: -5.52, z: -2.4 }),
      finish: passage.arrive(() => inside, { x: -80.72, z: -8.3 })
    }]
  });
  assert.equal(portals.use('which-shoji-entrance'), true);

  let teleportedAt = null, leafAtTeleport = null, midwayFrames = 0;
  for (let i = 0; i < 60 * 12 && portals.current(); i++) {
    const beforeX = player.position.x;
    portals.controller.update(1 / 60);
    facade.update(1 / 60);
    inside.update(1 / 60);
    if (facade.leaf.position.x < 0.52 && facade.leaf.position.x > -0.52) midwayFrames++;
    if (teleportedAt === null && Math.abs(player.position.x - beforeX) > 1) {
      teleportedAt = i / 60;
      leafAtTeleport = facade.leaf.position.x;
    }
  }
  assert.ok(teleportedAt > 1.5, `teleport at ${teleportedAt}s, after the slide`);
  assert.ok(leafAtTeleport < -0.6, `leaf fully open before teleport (x=${leafAtTeleport})`);
  assert.ok(midwayFrames >= 30, `leaf visibly slides for ${midwayFrames} frames`);
  assert.deepEqual(entered, [['portal:enter', 'which-shoji-entrance']]);
  assert.equal(portals.room(), 'which-shoji');
  // 開く間はロビー側・到着側とも扉の方を向く。
  assert.ok(faced.some(([x, z]) => Math.abs(x + 5.985) < 0.01 && Math.abs(z + 2.4) < 0.01),
    'faces the lobby facade while it slides');
  assert.ok(faced.some(([x, z]) => Math.abs(x + 80) < 0.01 && Math.abs(z + 6.51) < 0.01),
    'faces the inside entrance while it slides on arrival');
  // 到着側の扉も滑って開き、通り抜けた後に閉まる。
  for (let i = 0; i < 90; i++) inside.update(1 / 60);
  assert.ok(Math.abs(inside.leaf.position.x - 0.72) < 0.05, 'inside door closes behind the visitor');
});

test('every door of room 001 leads on without a mistake, and only the chosen one is remembered', () => {
  for (let seed = 0; seed < 30; seed++) for (const door of [0, 1, 2]) {
    const run = createShojiRun(seed, 0, 'hard');
    assert.equal(run.plan[0].crests.indexOf(run.plan[0].clue), 1);
    assert.equal(run.select(0, door), 'correct');
    assert.deepEqual([run.next, run.mistakes, run.encounter, run.firstDoor], [1, 0, null, door]);
    const guest = createShojiRun(seed, 0, 'hard');
    assert.ok(guest.applySnapshot(run.snapshot()));
    assert.equal(guest.firstDoor, door);
  }
});
