import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { GRAND_LOBBY_LAYOUT as L } from '../rooms/grand-lobby/layout.js';
import { STAIR } from '../rooms/grand-lobby/second-floor.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const rect = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

// 1階のコライダー（格子スクリーン込み）を layout から再構成する。
function groundColliders() {
  const rects = [
    rect(L.reception.x, L.reception.z, 1.65, 0.78),
    rect(L.bench.x, L.bench.z, 1.0, 2.65),
    rect(L.bench.tableX, L.bench.tableZ, 0.68, 0.68),
    {
      minX: STAIR.centerX - STAIR.width / 2, maxX: STAIR.centerX + STAIR.width / 2,
      minZ: STAIR.southEdge, maxZ: STAIR.southEdge + STAIR.steps * STAIR.tread
    }
  ];
  for (const gx of L.lounge.groups) {
    const sign = Math.sign(gx);
    rects.push(
      rect(gx, L.lounge.centerZ, L.lounge.tableWidth, L.lounge.tableDepth),
      rect(gx, L.lounge.centerZ + L.lounge.chairZ, L.lounge.chairWidth, L.lounge.chairDepth),
      rect(gx, L.lounge.centerZ - L.lounge.chairZ, L.lounge.chairWidth, L.lounge.chairDepth),
      rect(gx + sign * L.lounge.lampOffsetX, L.lounge.lampZ, 0.32, 0.32),
      rect(gx - sign * L.lounge.plantOffsetX, L.lounge.plantZ, 0.56, 0.48)
    );
  }
  for (const screen of L.wa.screens) {
    rects.push(rect(screen.x, screen.z, 0.09, screen.length));
  }
  return rects;
}

test('lattice screens flank the lounge without blocking routes or seat approaches', () => {
  assert.equal(L.wa.screens.length, 2);
  for (const screen of L.wa.screens) {
    // 絨毯の軸（x=±1.225）と階段レーン（x>=3.77）にかからない。
    assert.ok(Math.abs(screen.x) - 0.045 > 1.225, 'screen clears the carpet axis');
    assert.ok(Math.abs(screen.x) + 0.045 < STAIR.centerX - STAIR.width / 2, 'screen clears the stair lane');
    // ラウンジ席の接近点（正面 0.42 m）が格子の中に入らない。
    for (const seat of L.seats.slice(6)) {
      const yaw = seat.approachYaw ?? seat.faceYaw;
      const ax = seat.x + Math.sin(yaw) * 0.42;
      const az = seat.wz + Math.cos(yaw) * 0.42;
      assert.ok(
        ax < screen.x - 0.045 || ax > screen.x + 0.045 ||
        az < screen.z - screen.length / 2 || az > screen.z + screen.length / 2,
        `approach (${ax}, ${az}) must not be inside a screen`);
    }
  }
  // 0.1 m 格子で経路探索する。コライダーはプレイヤー半径ぶん膨らませる。
  const blocked = groundColliders().map((r) => ({
    minX: r.minX - 0.25, maxX: r.maxX + 0.25, minZ: r.minZ - 0.25, maxZ: r.maxZ + 0.25
  }));
  const step = 0.1;
  const key = (ix, iz) => `${ix},${iz}`;
  const walkable = (x, z) =>
    x > L.minX + 0.25 && x < L.maxX - 0.25 && z > L.minZ + 0.25 && z < L.maxZ - 0.25 &&
    !blocked.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
  const reachable = (from, to) => {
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
  const entrance = [L.hotelEntry.x, -5.3];
  assert.ok(reachable(entrance, [STAIR.centerX, STAIR.southEdge - 0.6]), 'entrance to stair base');
  assert.ok(reachable(entrance, [L.reception.x, L.reception.z - 0.95]), 'entrance to reception front');
  assert.ok(reachable(entrance, [-5.3, L.shojiEntry.z]), 'entrance to shoji');
  assert.ok(reachable(entrance, [0, 3.0]), 'entrance along the carpet');
  // 格子の外側（壁側）へも両端から回り込める。
  assert.ok(reachable(entrance, [-4.4, -0.7]), 'around the west screen to the bench table side');
  assert.ok(reachable(entrance, [4.4, -4.2]), 'around the east screen toward the stair');
  for (const seat of L.seats.slice(6)) {
    const yaw = seat.approachYaw ?? seat.faceYaw;
    const front = [seat.x + Math.sin(yaw) * 0.42, seat.wz + Math.cos(yaw) * 0.42];
    const near = [[0.75, 0], [-0.75, 0]]
      .some(([dx, dz]) => reachable([0, 0], [front[0] + dx, front[1] + dz]));
    assert.ok(near, `carpet to lounge seat approach ${front}`);
  }
});

test('wa details are built, shared and hung in cutaway groups', async () => {
  const lobby = await read('../rooms/grand-lobby/index.js');
  // 格子はテクスチャではなく実物の桟で組み、コライダーを持つ。
  assert.match(lobby, /const latticeScreen =/);
  assert.match(lobby, /id: 'grand-lobby-lattice-screen'/);
  assert.match(lobby, /for \(const screen of L\.wa\.screens\) latticeScreen\(screen\);/);
  // 行灯は燭台（北壁グループ）・フロアランプ・読書ランプで共通。
  assert.match(lobby, /const andon =/);
  assert.match(lobby, /andon\(x, 1\.86, 5\.66, 0\.2, 0\.34, northWall\)/);
  assert.equal(lobby.match(/andon\(/g).length >= 3, true);
  // 青海波は絨毯・ランナー・シャンデリアの帯で共通の描き方を使う。
  assert.match(lobby, /const seigaiha =/);
  assert.ok(lobby.match(/seigaiha\(ctx/g).length >= 5);
  // シャンデリアは洋のまま（行灯化しない）、帯だけ和柄。
  assert.match(lobby, /shadeMaterial: chandelierShade/);
  assert.match(lobby, /createHotelChandelier\(group/);
  // 長押は各壁の切り抜きグループに入る。
  assert.ok(lobby.match(/nageshi\(/g).length >= 5);
  assert.match(lobby, /nageshi\(0, side \* \(half - 0\.035\), half \* 2, true, northWall\)/);
  // 木札・縦書き・盆栽。
  assert.match(lobby, /部屋番号プレートは木札/);
  assert.match(lobby, /'館内案内'/);
  assert.match(lobby, /盆栽。低い台の上に浅い鉢/);
  // 真鍮は燻し気味（従来 0xc6a36a より暗い）。
  const bronze = parseInt(lobby.match(/const bronze = material\(0x([0-9a-f]+)/)[1], 16);
  assert.ok(bronze < 0xc6a36a, 'brass is aged darker than before');
  // 長押の高さは腰板の上端より上で、時計の下端より下。
  assert.ok(L.wa.nageshiY > 0.97);
  assert.ok(L.wa.nageshiY + 0.05 < L.wallDecor.clock.y - L.wallDecor.clock.radius);
  // 掛け軸は縦長で東壁際。
  const scroll = L.wallDecor.paintingSide;
  assert.ok(scroll.height > scroll.width * 1.8);
  assert.ok(scroll.x >= L.maxX - 0.12);
});
