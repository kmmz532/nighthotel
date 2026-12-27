import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  clockAngles, createGlobeSpin, GLOBE_HAND_SECONDS, globeHandSweep
} from '../src/rooms/grand-lobby/props-motion.js';
import {
  createGlobeSpinUrl, GLOBE_SOUND_SAMPLE_RATE, GLOBE_SOUND_SECONDS
} from '../src/plugins/nighthotel-lobby/globe-sound.js';
import {
  BELL_DURATION_SECONDS, BELL_FUNDAMENTAL_HZ, BELL_PARTIALS, BELL_SAMPLE_RATE,
  createReceptionBellUrl
} from '../src/plugins/nighthotel-lobby/bell-sound.js';
import { createEntrance } from '../extrapack/src/rooms/which-shoji/entrance.js';
import { createPassage } from '../extrapack/src/plugins/which-shoji/passage.js';

const decodeWav = (url) => {
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  const samples = new Float32Array((bytes.length - 44) / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = bytes.readInt16LE(44 + i * 2) / 32768;
  return { samples, rate: bytes.readUInt32LE(24) };
};
const rms = (samples, from, to) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += samples[i] ** 2;
  return Math.sqrt(sum / (to - from));
};
// Goertzel: 指定周波数の成分の大きさ。
const component = (samples, rate, hz, seconds = 0.4) => {
  const n = Math.min(samples.length, Math.round(rate * seconds));
  const omega = 2 * Math.PI * hz / rate;
  let re = 0, im = 0;
  for (let i = 0; i < n; i++) {
    re += samples[i] * Math.cos(omega * i);
    im -= samples[i] * Math.sin(omega * i);
  }
  return Math.hypot(re, im) / n * 2;
};

test('clock hands point at the real time', () => {
  const midnight = clockAngles(new Date(2026, 11, 26, 0, 0, 0, 0));
  assert.deepEqual(midnight, { hour: 0, minute: 0, second: 0 });
  const halfPastSix = clockAngles(new Date(2026, 11, 26, 18, 30, 30, 0));
  assert.ok(Math.abs(halfPastSix.hour - (6.5083 / 12) * Math.PI * 2) < 0.001);
  assert.ok(Math.abs(halfPastSix.minute - Math.PI * 1.0167) < 0.001);
  assert.ok(Math.abs(halfPastSix.second - Math.PI) < 1e-9);
  const beforeNoon = clockAngles(new Date(2026, 11, 26, 11, 59, 59, 500));
  assert.ok(beforeNoon.hour < Math.PI * 2 && beforeNoon.hour > Math.PI * 1.99);
});

test('globe spins with inertia and settles', () => {
  const spin = createGlobeSpin();
  assert.equal(spin.spinning(), false);
  spin.spin(2.6);
  assert.equal(spin.spinning(), true);
  const start = spin.angle();
  let previousVelocity = spin.velocity();
  for (let i = 0; i < 600; i++) {
    spin.update(1 / 60);
    assert.ok(Math.abs(spin.velocity()) <= Math.abs(previousVelocity) + 1e-9);
    previousVelocity = spin.velocity();
  }
  assert.ok(spin.angle() > start + 2, 'globe turns well past a quarter turn');
  assert.equal(spin.spinning(), false);
  assert.equal(spin.velocity(), 0);
});

test('globe hand touches the ball mid-sweep and follows the spin direction', () => {
  const center = { x: 1.75, y: 3.82, z: 3.15 };
  const from = { x: 0.9, z: 3.15 }; // 西側に立っている
  const at = (time, direction = 1) => globeHandSweep({ center, from, direction, time });
  const distance = (sweep) => Math.hypot(
    sweep.target.x - center.x, sweep.target.z - center.z);
  // 両端では球から離れ、中盤で表面（半径0.3）に触れる
  assert.ok(distance(at(0)) > 0.42);
  assert.ok(Math.abs(distance(at(GLOBE_HAND_SECONDS / 2)) - 0.32) < 0.01);
  assert.ok(distance(at(GLOBE_HAND_SECONDS)) > 0.42);
  // 西側に立って+方向へ回すと、球面は南側（+z）へ動くので手もそちらへなぞる
  assert.ok(at(GLOBE_HAND_SECONDS * 0.75, 1).target.z > center.z + 0.15);
  assert.ok(at(GLOBE_HAND_SECONDS * 0.75, -1).target.z < center.z - 0.15);
  // 手のひらは球の中心を向く
  const mid = at(GLOBE_HAND_SECONDS / 2);
  assert.ok(mid.palm[0] > 0.9);
  assert.ok(mid.weight > 0.9);
});

test('globe spin sound is friction noise that decays with the spin', () => {
  const { samples, rate } = decodeWav(createGlobeSpinUrl());
  assert.equal(rate, GLOBE_SOUND_SAMPLE_RATE);
  assert.ok(Math.abs(samples.length / rate - GLOBE_SOUND_SECONDS) < 0.01);
  const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  assert.ok(peak <= 0.2 && peak > 0.08, `peak ${peak} is quiet but present`);
  // なぞる間が一番大きく、回転が落ち着くにつれて弱まる
  const swipe = rms(samples, Math.round(rate * 0.15), Math.round(rate * 0.5));
  const late = rms(samples, Math.round(rate * 1.2), Math.round(rate * 1.6));
  assert.ok(swipe > late * 3, `swipe ${swipe} should dominate late friction ${late}`);
  // 実物の地球儀に音程のある共鳴はない。旧版の木の共鳴（172Hz/263Hz）が
  // 残っていないことを確かめる。
  assert.ok(component(samples, rate, 172) < swipe * 0.35, 'no 172Hz wooden resonance');
  assert.ok(component(samples, rate, 263) < swipe * 0.35, 'no 263Hz wooden resonance');
});

test('reception bell is an inharmonic metallic strike with a long tail', () => {
  // 部分音は基音の非整数倍が中心で、高音ほど速く減衰する。
  assert.ok(BELL_PARTIALS.length >= 6);
  const inharmonic = BELL_PARTIALS.filter((p) => Math.abs(p.ratio - Math.round(p.ratio)) > 0.08);
  assert.ok(inharmonic.length >= 5, 'most partials are inharmonic');
  for (let i = 1; i < BELL_PARTIALS.length; i++)
    assert.ok(BELL_PARTIALS[i].decay < BELL_PARTIALS[i - 1].decay, 'higher partials decay faster');
  assert.ok(BELL_DURATION_SECONDS >= 2, 'tail is longer than the old 0.82s chime');

  const { samples, rate } = decodeWav(createReceptionBellUrl());
  assert.equal(rate, BELL_SAMPLE_RATE);
  assert.ok(Math.abs(samples.length / rate - BELL_DURATION_SECONDS) < 0.01);
  const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  assert.ok(peak <= 0.75 && peak > 0.5, `peak ${peak} is present but not clipping`);
  // 立ち上がりは鋭く（最初の10msで十分な音量）、余韻は1秒後も残る。
  assert.ok(rms(samples, 0, rate * 0.01) > 0.08, 'sharp attack');
  const early = rms(samples, 0, rate * 0.2);
  const late = rms(samples, rate * 1.2, rate * 1.5);
  assert.ok(late > early * 0.04 && late < early * 0.5, `tail decays but lingers (${early} -> ${late})`);
  // 基音と非整数倍の部分音が実際に鳴っていて、整数倍の倍音列ではない。
  const fundamental = component(samples, rate, BELL_FUNDAMENTAL_HZ);
  const inharmonicPeak = component(samples, rate, BELL_FUNDAMENTAL_HZ * 2.74);
  const harmonicOnly = component(samples, rate, BELL_FUNDAMENTAL_HZ * 3);
  assert.ok(fundamental > 0.15, `fundamental ${fundamental}`);
  assert.ok(inharmonicPeak > harmonicOnly * 1.5,
    `inharmonic partial ${inharmonicPeak} dominates plain harmonic ${harmonicOnly}`);
});

test('shoji passage slides the door open and closed on both sides', () => {
  const parent = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  const box = (p, m, x, y, z, w, h, d) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    p.add(mesh);
    return mesh;
  };
  const mesh = (p, g, m, x, y, z) => {
    const created = new THREE.Mesh(g, m);
    created.position.set(x, y, z);
    p.add(created);
    return created;
  };
  const door = createEntrance(parent, { box, mesh, wood: mat, paper: mat, pale: mat, cloth: mat, beyond: mat });
  const closedX = door.leaf.position.x;
  let pos = { x: -4.6, z: -2.4 };
  const walkTo = (target, dt) => {
    const d = Math.hypot(target.x - pos.x, target.z - pos.z);
    const step = Math.min(d, 1.6 * dt);
    if (d > 0) {
      pos.x += (target.x - pos.x) * step / d;
      pos.z += (target.z - pos.z) * step / d;
    }
    return d < 0.02;
  };
  const passage = createPassage({ walkTo, reach: () => {}, sound: () => {} });
  // 入る側: 扉が時間をかけて滑り、開き切ってから通り抜ける。
  const leave = passage.leave(() => door, { x: -5.15, z: -2.4 }, { x: -5.52, z: -2.4 });
  const leafTrail = [];
  let done = false;
  for (let i = 0; i < 300 && !done; i++) {
    door.update(1 / 60);
    done = leave(1 / 60);
    leafTrail.push(door.leaf.position.x);
  }
  assert.ok(done, 'passage completes');
  assert.ok(Math.min(...leafTrail) < closedX - 1.3, 'door slides fully open');
  const midway = leafTrail.filter((x) => x < closedX - 0.2 && x > closedX - 1.2);
  assert.ok(midway.length >= 10, 'door passes through intermediate positions (animated, not snapped)');
  // 通り抜けた後は滑って閉まる。
  for (let i = 0; i < 120; i++) door.update(1 / 60);
  assert.ok(Math.abs(door.leaf.position.x - closedX) < 0.01, 'door closes behind the visitor');
  // 出てくる側: 帰着でも扉が滑って開いてから歩き出す。
  pos = { x: -5.52, z: -2.4 };
  const arrive = passage.arrive(() => door, { x: -4.45, z: -2.4 });
  const arriveTrail = [];
  done = false;
  for (let i = 0; i < 300 && !done; i++) {
    door.update(1 / 60);
    done = arrive(1 / 60);
    arriveTrail.push(door.leaf.position.x);
  }
  assert.ok(done, 'arrival completes');
  assert.ok(Math.min(...arriveTrail) < closedX - 0.9, 'door opens on arrival too');
  assert.ok(arriveTrail.filter((x) => x < closedX - 0.2 && x > closedX - 1.2).length >= 8,
    'arrival opening is animated');
});
