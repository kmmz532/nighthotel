import test from 'node:test';
import assert from 'node:assert/strict';
import { approachCap, createDoorApproach } from '../src/plugins/which-shoji/approach.js';
import { createPassage } from '../src/plugins/which-shoji/passage.js';

// Triggering the door from a distance must walk to the standing point in
// front of it before the portal starts, so the sliding animation plays in
// view instead of the transition happening from across the lobby.
test('door approach walks to the door before the portal transition', async () => {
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

  // Across the lobby from the door, well outside the portal's reach.
  const player = new THREE.Group();
  player.position.set(2.5, 0, 1.5);
  const walkTo = (target, dt, speed = 1.65) => {
    const dx = target.x - player.position.x, dz = target.z - player.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.015) return true;
    const step = Math.min(d, dt * speed);
    player.position.x += dx * step / d;
    player.position.z += dz * step / d;
    return d - step < 0.015;
  };
  const passage = createPassage({ walkTo, reach: () => {}, sound: () => {}, face: () => {} });
  const portals = createPortals({
    room: 'room', player: { group: player },
    hooks: { check: () => true, emit: () => {} },
    view: { firstPerson: () => false, yaw: () => 0, setYaw: () => {} },
    portals: [{
      id: 'which-shoji-entrance', rooms: ['room', 'which-shoji'],
      anchor: { x: -5.45, z: -2.4 }, reach: 1.3, teleport: true,
      destination: () => ({ x: -80.72, z: -6.93 }), facing: () => Math.PI,
      prepare: passage.leave(() => facade, { x: -5.15, z: -2.4 }, { x: -5.52, z: -2.4 }),
      finish: passage.arrive(() => inside, { x: -80.72, z: -8.3 })
    }]
  });
  assert.equal(portals.canUse('which-shoji-entrance'), false, 'too far to use the portal directly');

  const events = [];
  const approach = createDoorApproach({ walkTo, position: () => player.position });
  approach.start({
    target: { x: -5.15, z: -2.4 },
    arrive: timedOut => {
      events.push(['arrive', timedOut, player.position.x, player.position.z]);
      assert.equal(portals.use('which-shoji-entrance'), true, 'portal starts on arrival');
    }
  });

  let teleportedAt = null, leafAtTeleport = null, arrivedAt = null;
  for (let i = 0; i < 60 * 20; i++) {
    const beforeX = player.position.x;
    if (approach.active()) approach.update(1 / 60);
    else if (portals.current()) portals.controller.update(1 / 60);
    else break;
    facade.update(1 / 60);
    inside.update(1 / 60);
    if (arrivedAt === null && events.length) arrivedAt = i / 60;
    if (teleportedAt === null && Math.abs(player.position.x - beforeX) > 1) {
      teleportedAt = i / 60;
      leafAtTeleport = facade.leaf.position.x;
    }
    if (arrivedAt === null) {
      assert.equal(portals.current(), null, 'no transition while still walking to the door');
      assert.ok(Math.abs(facade.leaf.position.x - 0.72) < 0.05, 'door stays shut while walking');
    }
  }
  assert.ok(arrivedAt > 2, `walked to the door first (${arrivedAt}s)`);
  assert.equal(events[0][1], false, 'arrived by walking, not by timeout');
  assert.ok(Math.hypot(events[0][2] + 5.15, events[0][3] + 2.4) < 0.1, 'arrived at the standing point');
  assert.ok(teleportedAt > arrivedAt + 1, 'teleport only after arrival and the slide');
  assert.ok(leafAtTeleport < -0.6, `leaf fully open before teleport (x=${leafAtTeleport})`);
  assert.equal(portals.room(), 'which-shoji');
});

// A blocked walk must not hang forever: the cap expires and the caller
// proceeds with the transition anyway.
test('door approach gives up after the cap when it cannot arrive', () => {
  const player = { x: 0, z: 0 };
  const approach = createDoorApproach({
    walkTo: () => false, // stuck against furniture, never arrives
    position: () => player
  });
  let arrived = null;
  approach.start({ target: { x: -5.15, z: -2.4 }, arrive: timedOut => { arrived = timedOut; } });
  const cap = approachCap(Math.hypot(5.15, 2.4));
  let elapsed = 0;
  while (approach.active() && elapsed < 30) {
    approach.update(1 / 60);
    elapsed += 1 / 60;
  }
  assert.equal(arrived, true, 'proceeds by timeout instead of waiting forever');
  assert.ok(elapsed >= cap && elapsed < cap + 0.1, `gave up at the cap (${elapsed}s vs ${cap}s)`);
  assert.ok(cap <= 7, 'cap stays within a few seconds');
});

test('door approach can be cancelled and arrives immediately when already there', () => {
  const player = { x: 0, z: 0 };
  const approach = createDoorApproach({
    walkTo: (target, dt) => {
      const d = Math.hypot(target.x - player.x, target.z - player.z);
      if (d < 0.015) return true;
      const step = Math.min(d, dt * 2.15);
      player.x += (target.x - player.x) * step / d;
      player.z += (target.z - player.z) * step / d;
      return d - step < 0.015;
    },
    position: () => player
  });
  let arrivals = 0;
  approach.start({ target: { x: -5, z: 0 }, arrive: () => { arrivals++; } });
  approach.update(1 / 60);
  approach.cancel();
  assert.equal(approach.active(), false);
  for (let i = 0; i < 600; i++) approach.update(1 / 60);
  assert.equal(arrivals, 0, 'cancelled walk never triggers the transition');

  player.x = -5.15; player.z = -2.4;
  approach.start({ target: { x: -5.15, z: -2.4 }, arrive: timedOut => { arrivals++; assert.equal(timedOut, false); } });
  assert.equal(arrivals, 1, 'already at the door: no walk needed');
  assert.equal(approach.active(), false);
});
