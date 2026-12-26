import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { GRAND_LOBBY_LAYOUT as L, grandLobbySurfaceAt } from '../rooms/grand-lobby/layout.js';
import { STAIR } from '../rooms/grand-lobby/second-floor.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const rect = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

// 1階の家具コライダー（layout から再構成）。動線と接近点の検証に使う。
function groundColliders() {
  const rects = [
    rect(L.reception.x, L.reception.z, 1.65, 0.78),
    rect(L.bench.x, L.bench.z, 1.0, 2.65),
    rect(L.bench.tableX, L.bench.tableZ, 0.68, 0.68),
    // 階段レーン（南端 z=-3.36 から北へ）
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
      rect(gx - sign * L.lounge.plantOffsetX, L.lounge.plantZ, 0.52, 0.52)
    );
  }
  return rects;
}

test('lounge islands flank the carpet without blocking its axis', () => {
  // 対の組が絨毯（x=±1.225）の両脇にあり、ラグも絨毯にかからない。
  assert.deepEqual([...L.lounge.groups], [-2.55, 2.55]);
  for (const gx of L.lounge.groups) {
    assert.ok(Math.abs(gx) - L.lounge.rugWidth / 2 > 1.225, 'rug clears the carpet');
    assert.ok(Math.abs(gx) + L.lounge.rugWidth / 2 < 3.77, 'rug clears the stair lane and bench table');
  }
  // 中央絨毯の軸上に家具コライダーが一つも入らない。
  const carpet = { minX: -1.225, maxX: 1.225, minZ: -3.4, maxZ: 3.4 };
  for (const r of groundColliders()) {
    assert.ok(
      r.maxX <= carpet.minX || r.minX >= carpet.maxX ||
      r.maxZ <= carpet.minZ || r.minZ >= carpet.maxZ,
      `collider ${JSON.stringify(r)} must not block the carpet axis`);
  }
  // ラウンジ席は向かい合い、座面高さはクッション天端（0.41+0.07）と一致する。
  const loungeSeats = L.seats.slice(6);
  assert.equal(loungeSeats.length, 4);
  for (const seat of loungeSeats) assert.equal(seat.seatY, L.lounge.seatY);
  assert.equal(L.lounge.seatY, 0.41 + 0.07);
  // ラグの上は絨毯の足音、組の外は木。
  for (const gx of L.lounge.groups) assert.equal(grandLobbySurfaceAt(gx, L.lounge.centerZ, 0), 'carpet');
  assert.equal(grandLobbySurfaceAt(0, -4.5, 0), 'wood');
});

test('ground routes stay walkable around the lounge islands', () => {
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
  assert.ok(reachable(entrance, [0, 3.0]), 'entrance along the carpet to the north end');
  assert.ok(reachable([0, 2], entrance), 'spawn to entrance');
  // ラウンジ席の接近点のすぐそばまで歩いて行ける（接近点自体は椅子に
  // 密着するので、半径ぶん膨らませた格子では到達判定を近傍で見る）。
  for (const seat of L.seats.slice(6)) {
    const yaw = seat.approachYaw ?? seat.faceYaw;
    const front = [seat.x + Math.sin(yaw) * 0.42, seat.wz + Math.cos(yaw) * 0.42];
    const near = [[0.75, 0], [-0.75, 0]]
      .some(([dx, dz]) => reachable([0, 0], [front[0] + dx, front[1] + dz]));
    assert.ok(near, `carpet to lounge seat approach ${front}`);
  }
});

test('wall decor hangs on its wall inside the matching cutaway group', async () => {
  const { keyBoard, clock, directory, paintingEast, paintingSide } = L.wallDecor;
  // 鍵掛けは受付の背後の南壁で、絵画・入口と重ならない。
  assert.equal(keyBoard.x, L.reception.x);
  assert.ok(keyBoard.z - 0.03 >= L.minZ && keyBoard.z <= L.minZ + 0.1);
  assert.ok(keyBoard.x + keyBoard.width / 2 < L.painting.x - L.painting.width / 2);
  // 時計・案内板・側面絵画は東壁際、南壁東側の絵画は入口の東。
  for (const item of [clock, directory, paintingSide])
    assert.ok(item.x >= L.maxX - 0.1 && item.x <= L.maxX);
  assert.ok(paintingEast.z <= L.minZ + 0.1);
  assert.ok(paintingEast.x - paintingEast.width / 2 >
    L.hotelEntry.x + L.hotelEntry.width / 2, 'painting clears the entrance opening');
  // 案内板は階段レーンの南端より南（入口側）にある。
  assert.ok(directory.z < STAIR.southEdge);

  const lobby = await read('../rooms/grand-lobby/index.js');
  // 壁掛け物はその壁の切り抜きグループに入れる（壁だけ消えて浮かない）。
  assert.match(lobby, /keyBoardMat, false, false, southWallWest\)/);
  assert.match(lobby, /eastWall\.add\(clockHolder\)/);
  assert.match(lobby, /eastWall\.add\(directoryHolder\)/);
  assert.match(lobby, /southWallWest\);/);
  assert.match(lobby, /southWallEast\);/);
  // 東壁の絵は掛け軸風で、ホルダーを東壁グループに入れる。
  assert.match(lobby, /holder\.rotation\.y = -Math\.PI \/ 2;\s+eastWall\.add\(holder\);/);
});

test('night sky windows, sconce light and underside tone are shared', async () => {
  const lobby = await read('../rooms/grand-lobby/index.js');
  // 夜景テクスチャは一度だけ作って上下階の windowUnit で共有する。
  assert.equal(lobby.match(/const nightGlass =/g).length, 1);
  assert.match(lobby, /const glass = nightGlass;/);
  assert.doesNotMatch(lobby, /0x1e3945/);
  // 燭台の実光と、真っ黒でないメザニン下面。
  assert.match(lobby, /new THREE\.PointLight\(0xffc98a/);
  assert.match(lobby, /box\(cx, FY - 0\.22, cz, w, 0\.08, d, beamWood\);/);
  // 木色の階層: 床は腰板より明るい。
  const tone = (name) => parseInt(lobby.match(new RegExp(`const ${name} = woodSurface\\(0x([0-9a-f]+)`))[1], 16);
  assert.ok(tone('floorWood') > tone('walnut'), 'floor is lighter than wainscot wood');
  assert.ok(tone('beamWood') > tone('walnut'), 'underside is lighter than the beams');
});
