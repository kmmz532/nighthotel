import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { GRAND_LOBBY_LAYOUT as L } from '../src/rooms/grand-lobby/layout.js';
import {
  ENTRANCE_BEAM_BOTTOM_Y, ENTRANCE_HEIGHT, ENTRANCE_LEAF_CENTER_Y,
  ENTRANCE_LEAF_HEIGHT, ENTRANCE_LEAF_WIDTH, ENTRANCE_OPENING_X,
  ENTRANCE_POST_OUTER_X, ENTRANCE_THRESHOLD_BOTTOM_Y, ENTRANCE_WIDTH
} from '../extrapack/src/rooms/which-shoji/entrance.js';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) < 0.005, `${label}: ${actual} != ${expected}`);

// 障子入口: 建具と開口の隙間（上 10 cm・両脇 1.5 cm・敷居下 17 cm・
// 扉中央 8 cm・扉上 3 cm）を枠まわりと建具寸法で塞いだこと。
test('shoji entrance fits its opening without gaps', async () => {
  const opening = L.shojiEntry;
  const surround = L.shojiSurround;
  // 建具の幅は開口幅と一致し、柱の外側と開口端の 1.5 cm は縦枠が覆う。
  near(ENTRANCE_WIDTH, opening.width, 'entrance width');
  const sideGap = opening.width / 2 - ENTRANCE_POST_OUTER_X;
  assert.ok(sideGap > 0 && sideGap < 0.02, `side gap ${sideGap}`);
  assert.ok(surround.jambCenterOffset - surround.jambWidth / 2 < ENTRANCE_POST_OUTER_X,
    'jamb must overlap the post outer edge');
  assert.ok(surround.jambCenterOffset + surround.jambWidth / 2 > opening.width / 2,
    'jamb must overlap the wall beside the opening');
  // 鴨居の上（建具高 2.52 から開口高 2.62）は詰め木が塞ぐ。
  near(ENTRANCE_HEIGHT, 2.52, 'entrance height');
  assert.ok(surround.headerBottomY < ENTRANCE_HEIGHT, 'header filler overlaps the beam');
  assert.ok(surround.headerTopY > opening.height, 'header filler reaches past the opening top');
  // 敷居の下（0.17）は台が床まで塞ぎ、柱の外側まで幅がある。
  near(surround.sillTopY, ENTRANCE_THRESHOLD_BOTTOM_Y, 'sill meets the threshold');
  assert.ok(surround.sillWidth / 2 >= ENTRANCE_POST_OUTER_X, 'sill reaches under the posts');
  // 扉同士は中央で合わさり、上端は鴨居下端まで 1 cm 以内。
  near(ENTRANCE_LEAF_WIDTH, ENTRANCE_OPENING_X * 2, 'leaves meet at the centre');
  const leafTop = ENTRANCE_LEAF_CENTER_Y + ENTRANCE_LEAF_HEIGHT / 2;
  assert.ok(ENTRANCE_BEAM_BOTTOM_Y - leafTop <= 0.0101,
    `leaf top gap ${ENTRANCE_BEAM_BOTTOM_Y - leafTop}`);
  const leafBottom = ENTRANCE_LEAF_CENTER_Y - ENTRANCE_LEAF_HEIGHT / 2;
  assert.ok(leafBottom < ENTRANCE_THRESHOLD_BOTTOM_Y + 0.06, 'leaf bottom meets the threshold');

  const lobby = await read('../src/rooms/grand-lobby/index.js');
  assert.match(lobby, /const surround = L\.shojiSurround;/);
  assert.doesNotMatch(lobby, /entrance\.root\.scale/);
});

// 窓: 北壁に実開口を開け、夜空・屋根並み2層・ガラスを奥行き方向に分けたこと。
test('north windows have real depth instead of a pasted picture', async () => {
  const win = L.windows;
  // ガラスは壁面より奥、桟の前面はガラスより手前。
  assert.ok(win.glassZ > win.wallFaceZ, 'glass is recessed behind the wall face');
  assert.ok(win.muntinFrontZ < win.glassZ, 'muntins stand in front of the glass');
  // 層の前後順序と間隔（視差が出るだけ離れている）。
  assert.ok(win.nearRoofZ > win.glassZ + 0.08, 'near rooftops behind the glass');
  assert.ok(win.farRoofZ > win.nearRoofZ + 0.05, 'far rooftops behind the near ones');
  assert.ok(win.skyZ > win.farRoofZ + 0.05, 'sky behind the far rooftops');
  assert.ok(win.skyZ - win.glassZ >= 0.25, 'total window depth');

  const lobby = await read('../src/rooms/grand-lobby/index.js');
  // 北壁は窓開口を避けて組み立てている（全面一枚の壁に戻っていない）。
  assert.match(lobby, /const solidStrips = /);
  assert.doesNotMatch(lobby, /box\(0, ceiling \/ 2, side \* \(half \+ 0\.04\), half \* 2, ceiling/);
  // 層はすべて northWall（切り抜きグループ）に入っている。
  const windowSection = lobby.slice(
    lobby.indexOf('const windowUnit'), lobby.indexOf('for (const x of [-2.2, 2.2]) windowUnit(x, 1.65);'));
  for (const layer of ['win.skyZ', 'win.farRoofZ', 'win.nearRoofZ', 'win.glassZ'])
    assert.match(windowSection, new RegExp(layer.replace('.', '\\.')), layer);
  for (const line of windowSection.split('\n')) {
    if (/^\s+(const \w+ = )?(box|rod|add|frame)\(/.test(line))
      assert.match(line, /northWall/, `cutaway parent missing: ${line.trim()}`);
  }
  // ガラスの映り込みと屋根並みシルエット層がある。
  assert.match(lobby, /const glassSheen = /);
  assert.match(lobby, /const farRoofs = roofLayer\(/);
  assert.match(lobby, /const nearRoofs = roofLayer\(/);
});
