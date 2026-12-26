import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAND_LOBBY_LAYOUT as L, isUnderGrandMezzanine } from '../src/rooms/grand-lobby/layout.js';
import { HOTEL_ENTRANCE } from '../src/rooms/grand-lobby/doorway.js';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Night Hotel keeps the 12 m lobby footprint and registers its own room interactions', async () => {
  const [main, plugin, lobby, shoji] = await Promise.all([
    read('../src/main.js'),
    read('../src/plugins/nighthotel-lobby/index.js'),
    read('../src/rooms/grand-lobby/index.js'),
    read('../src/plugins/which-shoji/index.js')
  ]);
  assert.deepEqual([L.minX, L.maxX, L.minZ, L.maxZ, L.ceiling], [-6, 6, -6, 6, 5.6]);
  assert.deepEqual(HOTEL_ENTRANCE, { x: 2.9, z: -5.99 });
  assert.deepEqual(L.reception, { x: -2.2, z: -2.5, bellX: -1.73, bellZ: -2.52, seatZ: -1.72 });
  assert.match(main, /spawn: \[0, 0, 2\]/);
  assert.match(plugin, /createGrandLobby\(roomGroup\)/);
  assert.match(plugin, /cameraCutaway,/);
  assert.match(plugin, /margin: 6/);
  assert.match(lobby, /cameraCutaways\.push\(\{ object, lower, bounds \}\)/);
  assert.match(lobby, /roof: \{ object: roofRoot, cameraHeight: 2\.7 \}/);
  assert.match(lobby, /createHotelChandelier/);
  assert.match(lobby, /createStairs\(/);
  assert.match(lobby, /freezeStatic\(\[group\]\)/);
  assert.match(lobby, /mergeStaticMeshes\(\[group\]/);
  assert.match(lobby, /const cameraCutawayRefs = new Set\(/);
  assert.match(lobby, /cameraCutaways\.flatMap\(\(\{ object, lower \}\)/);
  assert.match(lobby, /mergeStaticMeshes\(\[group\], cameraCutawayRefs\)/);
  assert.match(lobby, /createEntrance\(group/);
  assert.match(lobby, /which-shoji-lobby-entrance/);
  assert.match(shoji, /const LOBBY_DOOR = \{ x: -5\.985, z: -2\.4 \}/);
  assert.match(plugin, /context\.register\('seat'/);
  assert.match(plugin, /context\.register\('interactable', 'grand-lobby-reception-bell'/);
});

test('grand lobby furnishings sit against the 12 m walls and every seat approach is clear', async () => {
  const plugin = await read('../src/plugins/nighthotel-lobby/index.js');
  assert.match(plugin, /approachDistance: seat\.approachDistance \?\? 0\.42/);

  // 接近点（metaroom seatFront と同じ式）が同じ階の家具コライダー内に入らない。
  const groundFurniture = [
    // 受付カウンター
    { minX: L.reception.x - 0.825, maxX: L.reception.x + 0.825, minZ: L.reception.z - 0.39, maxZ: L.reception.z + 0.39 },
    // ベンチ本体
    { minX: L.bench.x - 0.5, maxX: L.bench.x + 0.5, minZ: L.bench.z - 1.325, maxZ: L.bench.z + 1.325 },
    // ローテーブル
    { minX: L.bench.tableX - 0.34, maxX: L.bench.tableX + 0.34, minZ: L.bench.tableZ - 0.34, maxZ: L.bench.tableZ + 0.34 },
    // ラウンジ席のテーブル・盆栽・椅子本体と、分散配置の家具
    ...L.lounge.groups.flatMap((gx) => {
      const sign = Math.sign(gx);
      const rect = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
      return [
        rect(gx, L.lounge.centerZ, L.lounge.tableWidth, L.lounge.tableDepth),
        rect(gx + sign * L.lounge.bonsaiOffsetX, L.lounge.bonsaiZ, 0.56, 0.48),
        rect(gx, L.lounge.centerZ + L.lounge.chairZ, L.lounge.chairWidth, L.lounge.chairDepth),
        rect(gx, L.lounge.centerZ - L.lounge.chairZ, L.lounge.chairWidth, L.lounge.chairDepth)
      ];
    }),
    ...(() => {
      const rect = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
      const sp = L.spread;
      return [
        rect(sp.piano.x, sp.piano.z - 0.1, sp.piano.width, sp.piano.depth + 0.2),
        rect(sp.writingDesk.x, sp.writingDesk.z, sp.writingDesk.width, sp.writingDesk.depth),
        ...sp.lamps.map((lamp) => rect(lamp.x, lamp.z, 0.32, 0.32)),
        ...sp.ueki.map((spot) => rect(spot.x, spot.z, 0.52, 0.52)),
        rect(sp.luggageCart.x, sp.luggageCart.z, sp.luggageCart.width, sp.luggageCart.depth),
        rect(sp.umbrellaStand.x, sp.umbrellaStand.z, 0.36, 0.36),
        rect(sp.wineShelf.x, sp.wineShelf.z, sp.wineShelf.width, sp.wineShelf.depth)
      ];
    })()
  ];
  const upperFurniture = [
    // 読書テーブル・本棚・ランプ・展示台・東端サイドテーブル
    {
      minX: L.upper.reading.tableX - 0.45, maxX: L.upper.reading.tableX + 0.45,
      minZ: L.upper.reading.tableZ - 0.35, maxZ: L.upper.reading.tableZ + 0.35
    },
    {
      minX: L.upper.bookshelf.x - L.upper.bookshelf.width / 2,
      maxX: L.upper.bookshelf.x + L.upper.bookshelf.width / 2,
      minZ: L.upper.bookshelf.z - L.upper.bookshelf.depth / 2 - 0.03,
      maxZ: L.upper.bookshelf.z + L.upper.bookshelf.depth / 2 + 0.03
    },
    {
      minX: L.upper.reading.lampX - 0.15, maxX: L.upper.reading.lampX + 0.15,
      minZ: L.upper.reading.lampZ - 0.15, maxZ: L.upper.reading.lampZ + 0.15
    },
    {
      minX: L.upper.console.x - L.upper.console.width / 2,
      maxX: L.upper.console.x + L.upper.console.width / 2,
      minZ: L.upper.console.z - L.upper.console.depth / 2,
      maxZ: L.upper.console.z + L.upper.console.depth / 2
    },
    {
      minX: L.upper.eastNook.tableX - L.upper.eastNook.tableWidth / 2,
      maxX: L.upper.eastNook.tableX + L.upper.eastNook.tableWidth / 2,
      minZ: L.upper.eastNook.tableZ - L.upper.eastNook.tableDepth / 2,
      maxZ: L.upper.eastNook.tableZ + L.upper.eastNook.tableDepth / 2
    }
  ];
  assert.equal(L.seats.length, 12);
  for (const seat of L.seats) {
    const yaw = seat.approachYaw ?? seat.faceYaw;
    const distance = seat.approachDistance ?? 0.42;
    const front = { x: seat.x + Math.sin(yaw) * distance, z: seat.wz + Math.cos(yaw) * distance };
    const furniture = seat.seatY > L.upperY ? upperFurniture : groundFurniture;
    for (const rect of furniture) {
      assert.ok(
        front.x < rect.minX || front.x > rect.maxX || front.z < rect.minZ || front.z > rect.maxZ,
        `approach (${front.x}, ${front.z}) must stay outside ${JSON.stringify(rect)}`
      );
    }
    assert.ok(front.x > L.minX && front.x < L.maxX && front.z > L.minZ && front.z < L.maxZ);
  }

  // 絵画は南壁際で、入口の開口と重ならない。
  assert.ok(L.painting.z - 0.035 >= L.minZ && L.painting.z <= L.minZ + 0.1);
  assert.ok(L.painting.x + L.painting.width / 2 < L.hotelEntry.x - L.hotelEntry.width / 2);

  // 柱は北壁際で、本棚・窓と重ならず、柱頭はメザニン梁（底 2.44）の下に収まる。
  assert.ok(L.columns.z + L.columns.depth / 2 <= L.maxZ && L.columns.z >= L.maxZ - 0.2);
  assert.ok(L.columns.capitalTopY < L.upperY - 0.36);
  for (const x of L.columns.xs) {
    const span = [x - L.columns.width / 2, x + L.columns.width / 2];
    for (const windowX of [-2.2, 2.2]) {
      assert.ok(span[1] < windowX - 0.73 || span[0] > windowX + 0.73, `column ${x} must clear the window`);
    }
    // 本棚は北壁際へ移ったので、柱とは x 方向で重ならないこと。
    assert.ok(
      span[1] < L.upper.bookshelf.x - L.upper.bookshelf.width / 2 ||
      span[0] > L.upper.bookshelf.x + L.upper.bookshelf.width / 2,
      `column ${x} must clear the bookshelf`);
  }

  // ベンチは西壁際、テーブルは2席の中央。
  assert.ok(L.bench.x - 0.5 >= L.minX && L.bench.x - 0.5 <= L.minX + 0.1);
  assert.equal(L.bench.tableZ, (L.bench.seatZs[0] + L.bench.seatZs[1]) / 2);
  assert.ok(L.bench.tableX - 0.4 > L.bench.x + 0.5, 'low table must clear the bench front');
});

test('the relocated north mezzanine and stair supports fit inside the 12 m lobby', async () => {
  const secondFloorText = await read('../src/rooms/grand-lobby/second-floor.js');
  assert.equal(L.upperY, 2.8);
  assert.equal(L.staircase.steps, 24);
  assert.equal(L.staircase.position[0], 4.25);
  assert.deepEqual(L.upperFloors.map(({ minX, maxX }) => [minX, maxX]), [[-6, 3.77], [3.77, 4.73]]);
  assert.ok(L.staircase.height / L.staircase.steps <= 0.12);
  for (const area of L.upperFloors) {
    assert.ok(area.minX >= L.minX && area.maxX <= L.maxX);
    assert.ok(area.minZ >= L.minZ && area.maxZ <= L.maxZ);
  }
  assert.match(secondFloorText, /STAIR =/);
  assert.equal(isUnderGrandMezzanine({ x: 0, z: 3 }), true);
  assert.equal(isUnderGrandMezzanine({ x: 0, z: 0 }), false);
  assert.equal(isUnderGrandMezzanine({ x: 3.5, z: 3.5 }), true);
});

test('mezzanine furnishings use both ends and the chandelier fits the 12 m room', () => {
  const { bookshelf, reading, console: display, eastNook } = L.upper;
  const overlaps = (a, b) =>
    a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
  const rect = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

  // 本棚は北壁際で、背後の隙間は通れない幅しかない。西壁にも寄っている。
  assert.ok(bookshelf.z + bookshelf.depth / 2 >= L.maxZ - 0.1);
  assert.ok(L.maxZ - (bookshelf.z + bookshelf.depth / 2 + 0.03) < 0.1, 'no passage behind the bookshelf');
  assert.ok(bookshelf.x - bookshelf.width / 2 <= L.minX + 0.1, 'bookshelf fills the west end');

  // 読書コーナーは本棚の前（南）にまとまり、南側通路（手すり z=2.4）を塞がない。
  assert.equal(reading.tableX, bookshelf.x);
  assert.ok(reading.rugZ - reading.rugDepth / 2 > 3.4, 'south walkway stays open');
  for (const seat of L.seats.slice(3, 5)) {
    assert.ok(Math.abs(seat.wz - reading.tableZ) < 0.01);
    assert.ok(seat.wz - seat.approachDistance > 3.4, 'reading approach stays in the walkway');
  }

  // 家具は柱・窓・手すり縁と重ならない。
  const furniture = [
    rect(bookshelf.x, bookshelf.z, bookshelf.width, bookshelf.depth),
    rect(reading.tableX, reading.tableZ, 0.9, 0.7),
    rect(reading.lampX, reading.lampZ, 0.3, 0.3),
    rect(display.x, display.z, display.width, display.depth),
    rect(eastNook.tableX, eastNook.tableZ, eastNook.tableWidth, eastNook.tableDepth),
    rect(L.seats[5].x, L.seats[5].wz, 0.46, 0.46)
  ];
  for (const x of L.columns.xs) {
    const column = rect(x, L.columns.z, L.columns.width, L.columns.depth);
    for (const item of furniture)
      assert.ok(!overlaps(item, column), `furniture must clear column ${x}`);
  }
  for (const windowX of [-2.2, 2.2]) {
    const windowRect = rect(windowX, 5.95, 1.46, 0.1);
    // 展示台と東端テーブルは窓の下（天板が窓下端より低い）にあるものだけ許す。
    for (const item of [furniture[0], furniture[2]])
      assert.ok(!overlaps(item, windowRect), 'tall furniture must clear the windows');
  }
  for (const item of furniture) {
    assert.ok(item.minX >= L.minX && item.maxX <= 3.77, 'furniture stays west of the east rail');
    assert.ok(item.minZ >= 2.4 && item.maxZ <= L.maxZ, 'furniture stays on the mezzanine');
  }

  // 東端の席は踊り場入口の動線（z=3.36..4.0、x=3.77 から西へ）より北にある。
  assert.ok(L.seats[5].wz - 0.23 > 4.0, 'east seat clears the landing entry route');
  assert.ok(eastNook.rugZ - eastNook.rugDepth / 2 > 4.0, 'east rug clears the entry route');

  // シャンデリアは絨毯中心の軸上で、1階の頭上とメザニン南縁を避ける。
  const chandelier = L.chandelier;
  assert.deepEqual([chandelier.x, chandelier.z], [0, 0]);
  assert.ok(chandelier.scale >= 1.6 && chandelier.scale <= 2);
  assert.ok(Math.abs(chandelier.ringDiameter - 1.04 * chandelier.scale) < 1e-9);
  assert.ok(chandelier.y >= 3.0 && chandelier.y <= 3.4);
  assert.ok(chandelier.lowestY > 2.6, 'clear of heads and camera on the ground floor');
  assert.ok(chandelier.z + chandelier.ringDiameter / 2 < 2.4,
    'ring stays south of the mezzanine edge');
  assert.ok(chandelier.lightY > chandelier.lowestY - 0.4 && chandelier.lightY < chandelier.y);
  // 明るさは旧配置（強さ13・高さ2.18）と大きく変わらない。
  const before = 13 / 2.18 ** 2;
  const after = chandelier.lightIntensity / chandelier.lightY ** 2;
  assert.ok(Math.abs(after / before - 1) < 0.15, 'light level stays close to before');
});


test('reception bell plays a spatial shared chime without shaking the bell model', async () => {
  const [plugin, lobby, sound] = await Promise.all([
    read('../src/plugins/nighthotel-lobby/index.js'),
    read('../src/rooms/grand-lobby/index.js'),
    read('../src/plugins/nighthotel-lobby/bell-sound.js')
  ]);
  assert.match(plugin, /requires: \['stairs', 'audio'\]/);
  assert.match(plugin, /context\.plugin\('audio'\)/);
  assert.match(plugin, /audio\.playSfx\(RECEPTION_BELL_URL/);
  assert.match(plugin, /shared: true/);
  assert.match(plugin, /at: \{ x: L\.reception\.bellX, y: 0\.91, z: L\.reception\.bellZ \}/);
  assert.doesNotMatch(plugin, /bellPulse|bell\.rotation/);
  // render:rate は地球儀・ピアノの動き用で、ベル自体は揺らさない。
  assert.match(plugin, /props\.isAnimating\(\) \? Math\.max\(rate, 60\)/);
  assert.doesNotMatch(lobby, /bell\.userData\.moving/);
  assert.match(sound, /data:audio\/wav;base64/);
  assert.match(sound, /BELL_PARTIALS/);
  assert.match(sound, /非整数倍の部分音/);
});
