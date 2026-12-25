import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import stairsPlugin, { createStairs, planStairs } from 'metaroom/plugins/stairs';

test('Metaroom automatically divides a staircase into climbable risers', () => {
  const plan = planStairs({ height: 2.92, tread: 0.216 });
  assert.equal(plan.steps, 25);
  assert.ok(plan.stepHeight <= 0.12);
  assert.equal(plan.run, 5.4);
  assert.throws(() => planStairs({ height: 2.8, steps: 10 }), /24以上/);
  assert.throws(() => planStairs({ height: 0 }), /height/);
  assert.throws(() => planStairs({ height: 1, tread: 0.1 }), /tread/);
});

test('Metaroom creates matching visible steps and world-space walkable colliders', () => {
  const stair = createStairs({
    height: 2.92,
    width: 1.75,
    tread: 0.216,
    position: [5.15, 0, -5.35],
    yaw: Math.PI,
    railing: 'both'
  });
  assert.equal(stair.steps.length, 25);
  assert.ok(Math.abs(stair.topY - 2.92) < 1e-9);
  const stepColliders = stair.colliders.filter((c) => c.id.startsWith('stairs-step-'));
  assert.equal(stepColliders.length, 25);
  assert.ok(Math.abs(stepColliders.at(-1).topY - 2.92) < 1e-9);
  assert.ok(stepColliders.every((c) => Array.isArray(c.polygon) && c.polygon.length === 4));
  assert.ok(stepColliders[0].minZ >= -5.36);
  assert.ok(stepColliders.at(-1).maxZ <= 0.06);
  assert.ok(stair.colliders.some((c) => c.id.startsWith('stairs-rail-left')));
  assert.ok(stair.colliders.some((c) => c.id.startsWith('stairs-rail-right')));
  assert.ok(stair.group.getObjectByName('stairs-body') instanceof THREE.Mesh);
  assert.ok(stair.group.getObjectByName('stairs-nosing') instanceof THREE.Mesh);
  assert.ok(stair.group.getObjectByName('stairs-rails') instanceof THREE.Mesh);
  assert.ok(stair.group.children.length < stair.steps.length);
});

test('Metaroom stairs plugin exposes its reusable API and attaches generated stairs', () => {
  const api = stairsPlugin().setup({});
  const parent = new THREE.Group();
  const stair = api.addStairs(parent, { height: 1.2, railing: false });
  assert.equal(parent.children[0], stair.group);
  assert.equal(stair.plan.steps, 10);
  assert.equal(api.createStairs({ height: 1 }).steps.length, 9);
});
