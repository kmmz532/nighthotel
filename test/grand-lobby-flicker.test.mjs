import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { GRAND_LOBBY_LAYOUT as L } from '../src/rooms/grand-lobby/layout.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

// 点滅（zファイティング）: 同一平面に重なった面の組を数値で洗い出し、
// 見える箇所は面同士に間隔を確保した。ここでは主要な組の間隔を検証する。
test('coplanar faces that flickered are separated', async () => {
  const lobby = await read('../src/rooms/grand-lobby/index.js');

  // ホテル入口ドア上: 回廊側壁の前面が南壁前面（z=-6）と同一平面で、
  // ドア脇の縦帯（x=2.06..2.16 / 3.64..3.74、全高）が点滅していた。
  // 側壁は壁の裏（z=-6.08）より奥から始める。
  assert.match(lobby, /corridorZ - 0\.045, 0\.10, ceiling, corridorDepth - 0\.09, beamWood/);
  const corridorFrontZ = (-6 - 0.9 - 0.045) + (1.8 - 0.09) / 2;
  assert.ok(corridorFrontZ < -6.08, `corridor side wall front ${corridorFrontZ} must stay behind the wall`);
  // 回廊の奥壁の側面も側壁外側と同一平面にしない。
  assert.match(lobby, /width \+ 0\.28, ceiling, 0\.10/);

  // メザニン／踊り場スラブ: 床板側面がスラブ側面と同一平面だった。
  assert.match(lobby, /box\(cx, FY - 0\.005, cz, w - 0\.024, 0\.03, d - 0\.024, floorWood\)/);

  // 酒棚: 天板天端が側板・背板天端と同一平面だった。
  assert.match(lobby, /shelfWine\.height - 0\.02/);
  assert.match(lobby, /shelfWine\.width - 0\.015, 0\.05, shelfWine\.depth - 0\.015/);

  // 窓: 桟の背面（z=6.04）がガラスの映り込み面と同一平面だった。
  // 桟は前面5.99・背面6.03、ガラスは6.04で1cm離す。
  assert.match(lobby, /box\(x, centerY, 6\.01, 0\.04, win\.height, 0\.04, walnut/);
  assert.ok(6.01 + 0.02 < L.windows.glassZ, 'muntin back must clear the glass sheen plane');
  assert.ok(L.windows.muntinFrontZ < L.windows.glassZ);
  // ジャンブ側面も壁の開口端面と同一平面にしない。
  assert.match(lobby, /win\.width \/ 2 \+ 0\.021/);
  assert.match(lobby, /win\.height \/ 2 \+ 0\.021/);

  // 2階手すりの笠木天端は床・階段鼻先と同一平面にしない。
  assert.match(lobby, /secondFloorRail\.group\.position\.y = 0\.004/);
});

// ピアノ: seatedOk が無いと座位中は操作候補から外れて座って弾けない。
test('piano can be played while seated on the bench', async () => {
  const plugin = await read('../src/plugins/nighthotel-lobby/index.js');
  const pianoAction = plugin.slice(plugin.indexOf("register('interactable', 'grand-lobby-piano'"));
  assert.match(pianoAction, /seatedOk: true/);
  // 演奏中は両手が鍵盤へ向く avatar-action も登録される。
  assert.match(plugin, /register\('avatar-action', 'grand-lobby-piano-hands'/);
  assert.match(plugin, /leftTarget/);
  assert.match(plugin, /rightTarget/);

  // 座席は鍵盤の正面で、座ったまま操作対象に届く距離にある。
  const piano = L.spread.piano;
  const bench = L.seats.find((seat) => seat.x === piano.x && seat.wz < piano.z);
  assert.equal(bench.x, piano.x);
  assert.ok(bench.wz < piano.z - 0.85, 'bench sits in front of the keyboard');
  const target = { x: piano.x, z: piano.z - 0.9 };
  const distance = Math.hypot(bench.x - target.x, bench.wz - target.z);
  assert.ok(distance <= 0.9, `seated reach ${distance} must be within the seated reach`);
  assert.equal(bench.seatY, 0.48);
});

// 宿帳端末: 部屋の灯りが面とほぼ平行で当たらず真っ暗だったので発光させる。
test('ledger terminal sign is emissive enough to read', async () => {
  const [materials, room] = await Promise.all([
    read('../extrapack/src/rooms/which-shoji/materials.js'),
    read('../extrapack/src/rooms/which-shoji/index.js')
  ]);
  assert.match(materials, /emissiveMap: map, emissiveIntensity: emissive/);
  assert.match(room, /makeSign\('宿帳', \{ emissive: \.55 \}\)/);
});
