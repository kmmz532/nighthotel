import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { GRAND_LOBBY_LAYOUT as L } from '../src/rooms/grand-lobby/layout.js';
import { STAIR, MEZZANINE, LANDING } from '../src/rooms/grand-lobby/second-floor.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const rect = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

// 1階の家具コライダー（分散配置込み）を layout から再構成する。
function groundColliders() {
  const sp = L.spread;
  const rects = [
    rect(L.reception.x, L.reception.z, 1.65, 0.78),
    rect(L.bench.x, L.bench.z, 1.0, 2.65),
    rect(L.bench.tableX, L.bench.tableZ, 0.68, 0.68),
    {
      minX: STAIR.centerX - STAIR.width / 2, maxX: STAIR.centerX + STAIR.width / 2,
      minZ: STAIR.southEdge, maxZ: STAIR.southEdge + STAIR.steps * STAIR.tread
    },
    rect(sp.piano.x, sp.piano.z - 0.1, sp.piano.width, sp.piano.depth + 0.2),
    rect(sp.piano.x, sp.piano.benchZ, 0.92, 0.34),
    rect(sp.writingDesk.x, sp.writingDesk.z, sp.writingDesk.width, sp.writingDesk.depth),
    rect(sp.writingDesk.x, sp.writingDesk.chairZ, 0.46, 0.45),
    ...sp.lamps.map((lamp) => rect(lamp.x, lamp.z, 0.32, 0.32)),
    ...sp.ueki.map((spot) => rect(spot.x, spot.z, 0.52, 0.52)),
    rect(sp.luggageCart.x, sp.luggageCart.z, sp.luggageCart.width, sp.luggageCart.depth),
    rect(sp.umbrellaStand.x, sp.umbrellaStand.z, 0.36, 0.36),
    rect(sp.wineShelf.x, sp.wineShelf.z, sp.wineShelf.width, sp.wineShelf.depth)
  ];
  for (const gx of L.lounge.groups) {
    const sign = Math.sign(gx);
    rects.push(
      rect(gx, L.lounge.centerZ, L.lounge.tableWidth, L.lounge.tableDepth),
      rect(gx, L.lounge.centerZ + L.lounge.chairZ, L.lounge.chairWidth, L.lounge.chairDepth),
      rect(gx, L.lounge.centerZ - L.lounge.chairZ, L.lounge.chairWidth, L.lounge.chairDepth),
      rect(gx + sign * L.lounge.bonsaiOffsetX, L.lounge.bonsaiZ, 0.56, 0.48)
    );
  }
  for (const screen of L.wa.screens) rects.push(rect(screen.x, screen.z, 0.09, screen.length));
  return rects;
}

function reachableFactory(colliders, bounds) {
  const blocked = colliders.map((r) => ({
    minX: r.minX - 0.25, maxX: r.maxX + 0.25, minZ: r.minZ - 0.25, maxZ: r.maxZ + 0.25
  }));
  const step = 0.1;
  const key = (ix, iz) => `${ix},${iz}`;
  const walkable = (x, z) =>
    x > bounds.minX + 0.25 && x < bounds.maxX - 0.25 &&
    z > bounds.minZ + 0.25 && z < bounds.maxZ - 0.25 &&
    !blocked.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
  return (from, to) => {
    const start = [Math.round(from[0] / step), Math.round(from[1] / step)];
    const goal = key(Math.round(to[0] / step), Math.round(to[1] / step));
    const seen = new Set([key(...start)]);
    const queue = [start];
    while (queue.length) {
      const [ix, iz] = queue.shift();
      if (key(ix, iz) === goal) return true;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const next = [ix + dx, iz + dz];
        if (seen.has(key(...next))) continue;
        if (!walkable(next[0] * step, next[1] * step)) continue;
        seen.add(key(...next));
        queue.push(next);
      }
    }
    return false;
  };
}

test('center is loosened and empty spaces gained uses without blocking routes', () => {
  // 中央の緩和: 格子は短く低く、椅子間隔は広がり、行灯は中央にない。
  for (const screen of L.wa.screens) {
    assert.ok(screen.length <= 1.7 && screen.height <= 1.8, 'screens are shorter and lower');
  }
  assert.ok(L.lounge.chairZ >= 1.12, 'lounge chairs are spread apart');
  assert.equal(L.lounge.lampOffsetX, undefined, 'lamps moved out of the lounge islands');
  for (const lamp of L.spread.lamps) {
    assert.ok(Math.abs(lamp.z - L.lounge.centerZ) > 2 || Math.abs(lamp.x) > 4,
      'moved lamps sit in formerly empty space');
  }
  // 中央絨毯の軸上にコライダーが入らない。
  const carpet = { minX: -1.225, maxX: 1.225, minZ: -3.4, maxZ: 3.4 };
  for (const r of groundColliders()) {
    assert.ok(
      r.maxX <= carpet.minX || r.minX >= carpet.maxX ||
      r.maxZ <= carpet.minZ || r.minZ >= carpet.maxZ,
      `collider ${JSON.stringify(r)} must not block the carpet axis`);
  }
  // 分散先は空きだった場所: 北帯（z>2.4）、入口まわり（z<-4）、階段脇（x>4.73）。
  assert.ok(L.spread.piano.z > MEZZANINE.minZ && L.spread.writingDesk.z > MEZZANINE.minZ);
  assert.ok(L.spread.luggageCart.z < -4 && L.spread.umbrellaStand.z < -5);
  assert.ok(L.spread.wineShelf.x - L.spread.wineShelf.width / 2 > STAIR.centerX + STAIR.width / 2);
  // 植木は空きへ3か所、盆栽はラウンジに残る。
  assert.equal(L.spread.ueki.length, 3);

  const reachable = reachableFactory(groundColliders(), L);
  const entrance = [L.hotelEntry.x, -5.3];
  assert.ok(reachable(entrance, [STAIR.centerX, STAIR.southEdge - 0.6]), 'entrance to stair base');
  assert.ok(reachable(entrance, [L.reception.x, L.reception.z - 0.95]), 'entrance to reception');
  assert.ok(reachable(entrance, [-5.3, L.shojiEntry.z]), 'entrance to shoji');
  assert.ok(reachable(entrance, [0, 3.0]), 'entrance along the carpet');
  // メザニン下の北帯へ入り、ピアノ椅子と書き物机の接近点そばまで行ける。
  const pianoSeat = L.seats[10];
  const deskSeat = L.seats[11];
  assert.ok(reachable(entrance, [pianoSeat.x, pianoSeat.wz - 0.9]), 'entrance to piano bench');
  assert.ok(reachable(entrance, [deskSeat.x, deskSeat.wz - 0.9]), 'entrance to writing desk');
  assert.ok(reachable(entrance, [-5.0, 4.6]), 'entrance to north-west under-mezzanine');
  assert.ok(reachable(entrance, [5.35, 0.35 - 1.6]), 'entrance to wine shelf corridor');
  // 新規席の接近点が家具コライダー内に入らない。
  for (const seat of [pianoSeat, deskSeat]) {
    const yaw = seat.approachYaw ?? seat.faceYaw;
    const ax = seat.x + Math.sin(yaw) * 0.42;
    const az = seat.wz + Math.cos(yaw) * 0.42;
    for (const r of groundColliders()) {
      assert.ok(ax < r.minX || ax > r.maxX || az < r.minZ || az > r.maxZ,
        `approach (${ax}, ${az}) must stay outside ${JSON.stringify(r)}`);
    }
    assert.equal(seat.seatY, 0.48, 'seat height matches cushion top');
  }
});

test('upper gaps hold the globe and ueki without blocking the mezzanine', async () => {
  const sp = L.spread;
  // 地球儀と植木はメザニンの床の上で、手すり南縁と読書・東端の家具を避ける。
  for (const spot of [sp.globe, sp.upperUeki]) {
    assert.ok(spot.x > MEZZANINE.minX + 0.3 && spot.x < MEZZANINE.maxX - 0.3);
    assert.ok(spot.z > MEZZANINE.minZ + 0.55 && spot.z < MEZZANINE.maxZ - 0.3);
  }
  assert.ok(sp.globe.x + 0.3 < L.upper.eastNook.rugX - L.upper.eastNook.rugWidth / 2);
  assert.ok(sp.upperUeki.x - 0.26 > L.upper.bookshelf.x + L.upper.bookshelf.width / 2);
  assert.ok(sp.upperUeki.x + 0.26 < L.upper.console.x - L.upper.console.width / 2);

  const upperColliders = [
    rect(L.upper.bookshelf.x, L.upper.bookshelf.z, L.upper.bookshelf.width, L.upper.bookshelf.depth + 0.06),
    rect(L.upper.reading.tableX, L.upper.reading.tableZ, 0.9, 0.7),
    rect(L.upper.reading.lampX, L.upper.reading.lampZ, 0.3, 0.3),
    rect(L.upper.console.x, L.upper.console.z, L.upper.console.width, L.upper.console.depth),
    rect(L.upper.eastNook.tableX, L.upper.eastNook.tableZ,
      L.upper.eastNook.tableWidth, L.upper.eastNook.tableDepth),
    rect(sp.globe.x, sp.globe.z, 0.6, 0.6),
    rect(sp.upperUeki.x, sp.upperUeki.z, 0.52, 0.52)
  ];
  const reachable = reachableFactory(upperColliders, MEZZANINE);
  const entry = [MEZZANINE.maxX - 0.4, (LANDING.minZ + LANDING.maxZ) / 2];
  assert.ok(reachable(entry, [-4.82, 3.6]), 'landing entry to reading corner');
  assert.ok(reachable(entry, [3.08, 4.4]), 'landing entry to east nook');
  assert.ok(reachable(entry, [sp.globe.x - 0.9, sp.globe.z]), 'landing entry to globe');
  assert.ok(reachable(entry, [sp.upperUeki.x, sp.upperUeki.z - 0.85]), 'landing entry to upper ueki');

  const lobby = await read('../src/rooms/grand-lobby/index.js');
  // 旧植木の実装（放射状の葉16枚）が復活し、盆栽と併用されている。
  assert.match(lobby, /const ueki = \(x, z, seed, baseY = 0\)/);
  assert.match(lobby, /for \(let i = 0; i < 16; i\+\+\)/);
  assert.match(lobby, /const bonsai = \(x, z, seed\)/);
  assert.match(lobby, /ueki\(spread\.upperUeki\.x, spread\.upperUeki\.z, 401, FY\)/);
  // 分散配置の一点物が実装されている。
  assert.match(lobby, /グランドピアノ（メザニン下の北帯/);
  assert.match(lobby, /書き物机（メザニン下の北帯/);
  assert.match(lobby, /荷物カート（入口まわり/);
  assert.match(lobby, /酒棚（階段脇/);
  assert.match(lobby, /地球儀/);
});
