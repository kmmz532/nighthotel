import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import stairsPlugin, { createStaircase } from '../plugins/stairs/index.js';

function buildOptions(parent, extra = {}) {
  return {
    parent,
    origin: { x: 3, y: 0.4, z: -2 },
    width: 1.8,
    height: 1.2,
    run: 4,
    steps: 10,
    topLanding: { width: 2.4, depth: 1.1 },
    ...extra
  };
}

test('stair builder creates a real support and collision box for every tread', () => {
  const parent = new THREE.Group();
  const stair = createStaircase(buildOptions(parent));
  assert.equal(stair.group.parent, parent);
  assert.equal(stair.supports.length, 11);
  assert.equal(stair.colliders.filter(box => box.stairStep).length, 10);
  for (let index = 0; index < 10; index++) {
    const support = stair.supports[index];
    assert.equal(support.stairStep, index + 1);
    assert.ok(Math.abs(support.topY - (0.4 + (index + 1) * 0.12)) < 1e-9);
    assert.ok(Math.abs(support.minY - (0.4 + index * 0.12)) < 1e-9);
    assert.ok(support.maxX - support.minX >= 1.79);
    assert.ok(support.maxZ - support.minZ >= 0.39);
  }
  assert.equal(stair.supports.at(-1).stairLanding, true);
  assert.equal(stair.supports.at(-1).topY, 1.6);
  stair.dispose();
  assert.equal(parent.children.includes(stair.group), false);
});

test('direction rotates the entire flight and its world-space support rectangles', () => {
  const parent = new THREE.Group();
  const stair = createStaircase(buildOptions(parent, {
    origin: { x: 10, y: 0, z: 20 },
    direction: 'x+',
    handrails: false,
    topLanding: null
  }));
  const first = stair.supports[0];
  const last = stair.supports.at(-1);
  assert.ok(first.maxX > first.minX);
  assert.ok(first.maxZ - first.minZ > 1.79);
  assert.ok(last.minX > first.minX);
  assert.ok(Math.abs(last.maxX - (10 + 4)) < 1e-6);
  assert.equal(stair.colliders.length, 10);
  stair.dispose();
});

test('stair reveal animation changes visible steps and their walkable supports together', () => {
  const parent = new THREE.Group();
  const stair = createStaircase(buildOptions(parent, { initialProgress: 0 }));
  assert.equal(stair.progress, 0);
  assert.equal(stair.supports.length, 0);
  stair.animateTo(1, { duration: 1 });
  assert.equal(stair.update(0.5), true);
  assert.ok(Math.abs(stair.progress - 0.5) < 1e-9);
  assert.equal(stair.supports.length, 5);
  assert.equal(stair.update(0.5), false);
  assert.equal(stair.progress, 1);
  assert.equal(stair.supports.length, 11);
  stair.dispose();
});

test('plugin owns animation ticking and releases the render lease after completion', () => {
  const scene = new THREE.Group();
  let frame;
  let onDispose;
  let leases = 0;
  let releases = 0;
  const context = {
    render: { scene },
    hooks: { on(name, callback) { assert.equal(name, 'frame'); frame = callback; } },
    keepRendering() { leases++; return () => { releases++; }; },
    invalidate() {},
    onDispose(callback) { onDispose = callback; }
  };
  const api = stairsPlugin().setup(context);
  const stair = api.create(buildOptions(scene, {
    animateOnCreate: true,
    animation: { duration: 1 }
  }));
  assert.equal(stair.progress, 0);
  assert.equal(leases, 1);
  assert.equal(api.list().length, 1);
  frame(0.5);
  assert.ok(stair.progress > 0 && stair.progress < 1);
  frame(0.5);
  assert.equal(stair.progress, 1);
  assert.equal(releases, 1);
  stair.dispose();
  assert.equal(api.list().length, 0);
  onDispose();
  assert.equal(scene.children.length, 0);
});

test('stair configuration rejects invalid dimensions and step counts', () => {
  const parent = new THREE.Group();
  assert.throws(() => createStaircase(buildOptions(parent, { steps: 0 })), /steps/);
  assert.throws(() => createStaircase(buildOptions(parent, { width: 0 })), /width/);
  assert.throws(() => createStaircase(buildOptions(parent, { direction: 'diagonal' })), /direction/);
});
