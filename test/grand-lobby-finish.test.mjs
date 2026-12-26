import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  GRAND_LOBBY_LAYOUT as L, grandLobbySurfaceAt, isWalkableSupport
} from '../src/rooms/grand-lobby/layout.js';
import { LOBBY_FLOOR_Y as FY, STAIR } from '../src/rooms/grand-lobby/second-floor.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

// 監査問題8〜10: 窓・燭台の切り抜き所属と意匠統一、テクスチャ尺度、
// 座席高さ・支持面・天井・足音・建具の小物。
test('north wall windows and sconces belong to the cutaway and share one design', async () => {
  const lobby = await read('../src/rooms/grand-lobby/index.js');
  // 上下階とも同じ windowUnit で、北壁コメントが実態と合っている。
  assert.match(lobby, /const windowUnit = \(x, centerY\) => \{/);
  assert.match(lobby, /windowUnit\(x, 1\.65\)/);
  assert.match(lobby, /windowUnit\(x, FY \+ 1\.55\)/);
  assert.doesNotMatch(lobby, /上階の窓（南壁）/);
  // 窓・燭台の部品はすべて northWall（切り抜きグループ）へ入れる。
  const sconceAndWindow = lobby.slice(
    lobby.indexOf('燭台と窓は北壁'), lobby.indexOf('// ---- 2階'));
  for (const line of sconceAndWindow.split('\n')) {
    if (/^\s+(box|rod|add|frame)\(/.test(line))
      assert.match(line, /northWall/, `cutaway parent missing: ${line.trim()}`);
  }
  // カーテンロッド上端は梁底（2.44）より下で、梁と干渉しない。
  const rodTop = 1.65 + 0.66 + 0.014;
  assert.ok(rodTop < L.beamBottomY, `curtain rod ${rodTop} must clear beams ${L.beamBottomY}`);
});

test('grand lobby textures use the shared real-scale surfaces and a wood floor', async () => {
  const [lobby, readme] = await Promise.all([
    read('../src/rooms/grand-lobby/index.js'),
    read('../src/rooms/grand-lobby/README.md')
  ]);
  assert.match(lobby, /import \{ surface, surfaceUV \} from '\.\.\/\.\.\/\.\.\/extrapack\/src\/rooms\/shared\/surfaces\.js';/);
  assert.match(lobby, /if \(mat\.userData\?\.surface\) surfaceUV\(geometry, mat\);/);
  // 階段・手すりのメートルUVにはタイル寸法の逆数を repeat に入れる。
  assert.match(lobby, /clone\.repeat\.set\(1 \/ tile\[0\], 1 \/ tile\[1\]\);/);
  // 伸びる一枚絵（寄木・石タイル・内製木目）は残っていない。
  assert.doesNotMatch(lobby, /parquetTexture|woodTexture|const stone/);
  // 床は1階も2階も同じ木目で、README の「木目の床」と一致する。
  assert.match(lobby, /box\(0, -0\.035, 0, half \* 2, 0\.07, half \* 2, floorWood\);/);
  assert.match(lobby, /box\(cx, FY - 0\.005, cz, w - 0\.024, 0\.03, d - 0\.024, floorWood\);/);
  assert.match(readme, /木目の床/);
});

test('seat heights match cushion tops and only walkable surfaces support', async () => {
  // 座面天端: 受付クッション 0.44+0.04、ベンチ 0.59+0.065、上階椅子 FY+0.45+0.035、
  // ラウンジ肘掛け椅子 0.41+0.07。
  assert.deepEqual(L.seats.map((seat) => seat.seatY),
    [0.48, 0.655, 0.655, FY + 0.485, FY + 0.485, FY + 0.485, 0.48, 0.48, 0.48, 0.48, 0.48, 0.48]);

  // 支持面は階段の段・踊り場・メザニンだけ。家具天端は支持面にしない。
  for (const id of ['lobby-mezzanine', 'lobby-landing', 'stairs-landing',
    'stairs-step-0', 'stairs-step-23'])
    assert.equal(isWalkableSupport({ id, topY: FY }), true, id);
  for (const collider of [
    { topY: FY + 1.9 },               // 本棚天端
    { topY: FY + 1.7 },               // ランプ
    { topY: 0.48 },                   // ローテーブル
    { topY: FY + 0.46 },              // 読書・東端テーブル
    { topY: FY + 0.9 },               // 展示台
    { id: 'grand-lobby-rail-east-0-0', topY: FY + 0.95 },
    { id: 'stairs-rail-left', topY: FY + 0.95 },
    { id: 'lobby-mezzanine' }         // topY なし
  ]) assert.equal(isWalkableSupport(collider), false, JSON.stringify(collider));

  const plugin = await read('../src/plugins/nighthotel-lobby/index.js');
  assert.match(plugin, /supports: \(\) => colliders\.filter\(isWalkableSupport\)/);
  // ceilingAt はスラブ底 2.62 ではなく梁底 2.44 に合わせる。
  assert.equal(L.beamBottomY, FY - 0.36);
  assert.ok(L.beamBottomY < L.upperBottom);
  assert.ok(L.columns.capitalTopY < L.beamBottomY);
  assert.match(plugin, /\? L\.beamBottomY/);
});

test('footstep surface covers the runner and upper rugs, wood elsewhere', () => {
  assert.equal(grandLobbySurfaceAt(0, 0, 0), 'carpet');            // 中央絨毯
  assert.equal(grandLobbySurfaceAt(STAIR.centerX, 0, 1.4), 'carpet'); // 階段ランナー
  assert.equal(grandLobbySurfaceAt(STAIR.centerX - 0.4, 0, 1.4), 'wood'); // 踏み面の端
  assert.equal(grandLobbySurfaceAt(L.upper.reading.rugX, L.upper.reading.rugZ, FY), 'carpet');
  assert.equal(grandLobbySurfaceAt(L.upper.eastNook.rugX, L.upper.eastNook.rugZ, FY), 'carpet');
  assert.equal(grandLobbySurfaceAt(0, 4, FY), 'wood');             // メザニン床
  assert.equal(grandLobbySurfaceAt(-4, -4, 0), 'wood');            // 1階床
  // 2階ラグの真下（1階）で絨毯音にならない。
  assert.equal(grandLobbySurfaceAt(L.upper.reading.rugX, L.upper.reading.rugZ, 0), 'wood');
});

test('which shoji entrance is not scaled down', async () => {
  const lobby = await read('../src/rooms/grand-lobby/index.js');
  assert.doesNotMatch(lobby, /entrance\.root\.scale\.y/);
  // 建具高 2.52 は開口高 2.62 に収まり、入口はメザニンの下ではない。
  assert.ok(2.52 < L.shojiEntry.height);
  assert.ok(L.shojiEntry.z < 2.4);
});
