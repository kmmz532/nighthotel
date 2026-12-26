import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { ambientSoundName, loopLevels, threatWarningSound, warningCueUrl } from '../src/plugins/night-hotel/api/sound.js';

test('both games reserve warning sounds exclusively for real threat cues', () => {
  const warnings = new Set(['rush', 'echo', 'hush', 'procession', 'listener', 'chase'].map(threatWarningSound));
  assert.equal(warnings.size, 3);
  assert.equal(threatWarningSound('hush'), threatWarningSound('listener'));
  for (let i = 0; i <= 100; i++) {
    const ambient = ambientSoundName(() => i / 100);
    assert.ok(!warnings.has(ambient));
    assert.ok(!['distant-knock', 'distant-moan'].includes(ambient));
  }
});

test('the new listener and returning threat cues are distinct playable WAV files', () => {
  const listener = warningCueUrl('listener'), echo = warningCueUrl('echo');
  assert.notEqual(listener, echo);
  for (const url of [listener, echo]) {
    assert.ok(url.startsWith('data:audio/wav;base64,'));
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
    assert.equal(bytes.readUInt32LE(40), bytes.length - 44);
    assert.ok(bytes.subarray(44).some(n => n !== 0));
  }
});

test('hotel loops follow the threat and fall silent at the end of a run', () => {
  assert.ok(loopLevels({ phase: 'safe', room: 1 })['reception-groove']);
  assert.equal(loopLevels({ phase: 'safe', room: 2, swell: true })['reception-groove'], undefined);
  assert.deepEqual(loopLevels({ phase: 'safe', room: 5 }), {});
  assert.ok(loopLevels({ phase: 'safe', room: 5, swell: true }).ambient);
  const threat = { kind: 'echo', gain: 0.4, pan: -0.5 };
  const passing = loopLevels({ phase: 'passing', room: 5, threat });
  assert.equal(passing.ambient, undefined);
  assert.deepEqual(passing.echo, { gain: 0.4, pan: -0.5 });
  const chase = loopLevels({ phase: 'chase', room: 31 });
  assert.deepEqual(chase, { 'narrow-passage': { gain: 0.48 }, 'heart-fast': { gain: 0.35 } });
  for (const room of [30, 31, 32, 33, 34]) assert.deepEqual(loopLevels({ phase: 'chase', room }), chase);
  for (const room of [35, 49]) assert.ok(loopLevels({ phase: 'safe', room, swell: true })['still-corridor']);
  assert.ok(loopLevels({ phase: 'safe', room: 50, swell: true })['last-circuit']);
  for (const phase of ['failed', 'complete']) assert.deepEqual(loopLevels({ phase, room: 5 }), {});
});

test('every hotel sound that is played has a recording', () => {
  const root = new URL('../src/plugins/night-hotel/', import.meta.url);
  const files = new Set(readdirSync(new URL('assets/', root)).map((name) => name.replace(/\.mp3$/, '')));
  const source = readFileSync(new URL('index.js', root), 'utf8');
  const played = [...source.matchAll(/(?:playAt|sound\.play)\(([^;]*?)[,)]/g)].flatMap((m) => [...m[1].matchAll(/'([a-z][a-z-]+)'/g)].map((n) => n[1]));
  assert.ok(played.length > 15);
  for (const name of [...played, 'lighter', 'unlock', 'drawer-close', 'shelf-rattle',
    ...['reception-groove', 'ambient', 'deep', 'narrow-passage', 'heart-slow', 'heart-fast', 'rush', 'echo', 'hush'].map((n) => `loop-${n}`),
    ...['creak-1', 'creak-2', 'door', 'knock', 'moan'].map((n) => `distant-${n}`)]) {
    if (/^(desk|[A-Z])$/.test(name)) continue;
    assert.ok(files.has(name), name);
  }
});

test('the ryokan plays its own reception music in room 001 only', () => {
  const own = (room) => loopLevels({ phase: 'safe', room, reception: 'ryokan-reception' });
  assert.deepEqual(Object.keys(own(1)), ['ryokan-reception']);
  assert.deepEqual(own(2), {});
  const assets = new URL('../src/plugins/which-shoji/assets/', import.meta.url);
  assert.ok(readdirSync(assets).includes('loop-ryokan-reception.mp3'));
});
