import { MEZZANINE, LANDING, STAIR, LOBBY_FLOOR_Y } from './second-floor.js';

const rect = (id, minX, maxX, minZ, maxZ) =>
  Object.freeze({ id, minX, maxX, minZ, maxZ });

export const GRAND_LOBBY_LAYOUT = Object.freeze({
  minX: -6,
  maxX: 6,
  minZ: -6,
  maxZ: 6,
  ceiling: 5.6,
  upperY: LOBBY_FLOOR_Y,
  upperBottom: LOBBY_FLOOR_Y - 0.18,
  // メザニン下面の梁底。ceilingAt はスラブ底ではなくこちらに合わせる。
  beamBottomY: LOBBY_FLOOR_Y - 0.36,
  hotelEntry: Object.freeze({ x: 2.9, z: -5.99, width: 1.48, height: 2.42 }),
  reception: Object.freeze({ x: -2.2, z: -2.5, bellX: -1.73, bellZ: -2.52, seatZ: -1.72 }),
  shojiEntry: Object.freeze({ x: -5.985, z: -2.4, width: 3.2, height: 2.62 }),
  // 障子建具（幅 3.2・高さ 2.52・柱外側 ±1.585・敷居下端 0.17）と西壁の
  // 開口（幅 3.2・高さ 2.62）の隙間を塞ぐ枠まわり。上は鴨居の上へ詰め木、
  // 両脇は柱と壁の継ぎ目を覆う縦枠、下は敷居の台で床まで塞ぐ。
  shojiSurround: Object.freeze({
    headerBottomY: 2.5, headerTopY: 2.64,
    jambCenterOffset: 1.6, jambWidth: 0.16,
    sillTopY: 0.17, sillWidth: 3.17
  }),
  // 北壁の窓。壁に実開口を開け、ガラスは壁面（z=6）より奥へ下げ、
  // 夜空・遠い屋根並み・近い屋根並みを奥行き方向に分けて視差を出す。
  windows: Object.freeze({
    xs: Object.freeze([-2.2, 2.2]), width: 1.46, height: 1.25,
    lowerY: 1.65, upperOffsetY: 1.55,
    wallFaceZ: 6, muntinFrontZ: 5.99, glassZ: 6.04,
    nearRoofZ: 6.17, farRoofZ: 6.26, skyZ: 6.36
  }),
  // 12 m 空間に合わせた壁際のしつらえ（8 m 時代の座標を残さない）。
  painting: Object.freeze({ x: 0, y: 1.82, z: -5.92, width: 1.98, height: 1.17 }),
  columns: Object.freeze({
    xs: Object.freeze([-3.65, -1.25, 1.25, 3.65]),
    z: 5.85, width: 0.12, depth: 0.18, capitalTopY: 2.41
  }),
  bench: Object.freeze({
    x: -5.48, z: 0.8, seatX: -5.39,
    seatZs: Object.freeze([0.18, 1.36]),
    tableX: -4.35, tableZ: 0.77
  }),
  // 2階は西端の読書コーナー、中央北壁の展示台、東端の席で両端まで使う。
  // 本棚は北壁際（背後に通れない）、東端の席は踊り場入口の動線より北に置く。
  upper: Object.freeze({
    bookshelf: Object.freeze({ x: -4.82, z: 5.78, width: 2.2, depth: 0.3, height: 1.9 }),
    reading: Object.freeze({
      rugX: -4.82, rugZ: 4.62, rugWidth: 2.3, rugDepth: 1.55,
      tableX: -4.82, tableZ: 4.62, lampX: -3.38, lampZ: 5.52
    }),
    console: Object.freeze({ x: 0, z: 5.68, width: 1.8, depth: 0.5, height: 0.9 }),
    eastNook: Object.freeze({
      rugX: 3.0, rugZ: 4.95, rugWidth: 1.5, rugDepth: 1.5,
      tableX: 3.08, tableZ: 5.58, tableWidth: 0.62, tableDepth: 0.5
    })
  }),
  // 12 m 空間に合わせた大きさと高さ。リング径 1.87 m、最下部（吊り飾り）
  // y=2.80 m で1階の頭上にもメザニン南縁（z=2.4）にもかからない。
  // 光源は床から 2.77 m。
  chandelier: Object.freeze({
    x: 0, y: 3.2, z: 0, scale: 1.8,
    ringDiameter: 1.872, lowestY: 2.795, lightY: 2.768, lightIntensity: 20
  }),
  // 1階中央の滞留空間。中央絨毯（x=-1.225..1.225）の動線は塞がず、
  // その両脇、シャンデリア（原点）の左右に対のラウンジ席を置く。
  // 中央に詰め込まないよう、椅子の間隔を広げ、行灯は空きスペースへ移し、
  // 盆栽だけ外側北隅に残す（絨毯側は空けて抜けを作る）。
  lounge: Object.freeze({
    groups: Object.freeze([-2.55, 2.55]),
    // 受付席の接近点（z=-1.3）と重ならないよう中心を少し北へ寄せる。
    centerZ: 0.35,
    rugWidth: 1.9, rugDepth: 3.3,
    chairZ: 1.12, chairWidth: 0.78, chairDepth: 0.82, seatY: 0.48,
    tableWidth: 0.95, tableDepth: 0.6, tableTopY: 0.46,
    bonsaiOffsetX: 0.72, bonsaiZ: 1.95
  }),
  // 空きスペースへの分散配置。中央に集まっていた要素を移し、空いていた
  // メザニン下の北帯・入口まわり・階段脇・2階の隙間に用途を与える。
  spread: Object.freeze({
    // メザニン下の北帯（z=2.4..6）は家具が何もなかった。西寄りに
    // グランドピアノ、東寄りに書き物机を置き、北壁の窓と燭台を活かす。
    piano: Object.freeze({ x: -2.1, z: 4.5, width: 1.5, depth: 1.7, benchZ: 3.28 }),
    writingDesk: Object.freeze({ x: 2.35, z: 5.5, width: 1.3, depth: 0.55, chairZ: 4.82 }),
    // 中央から移した行灯フロアランプ。書き物机の脇とベンチ北端（西壁際）。
    lamps: Object.freeze([
      Object.freeze({ x: 3.35, z: 5.45 }),
      Object.freeze({ x: -5.45, z: 2.75 })
    ]),
    // 前に作った植木（放射状の葉の観葉植物）も捨てずに空きへ分散する。
    // 南西隅、入口の西脇、メザニン下の東端。盆栽（和）と植木（洋）で
    // 緑の種類が分かれるのは和洋折衷として自然。
    ueki: Object.freeze([
      Object.freeze({ x: -5.35, z: -5.35 }),
      Object.freeze({ x: 1.5, z: -5.45 }),
      Object.freeze({ x: 3.3, z: 3.05 })
    ]),
    // 入口まわり: 東壁際に荷物カート、入口の東脇に傘立て。
    luggageCart: Object.freeze({ x: 5.3, z: -4.75, width: 0.62, depth: 1.05 }),
    umbrellaStand: Object.freeze({ x: 4.15, z: -5.55 }),
    // 階段脇の東側通路（x=4.73..6）の東壁際に酒棚。
    wineShelf: Object.freeze({ x: 5.72, z: 0.35, width: 0.45, depth: 1.6, height: 1.6 }),
    // 2階の隙間: 本棚と展示台の間の北壁際に植木、手すり寄りの
    // 中央東に地球儀。
    upperUeki: Object.freeze({ x: -2.3, z: 5.5 }),
    globe: Object.freeze({ x: 1.75, z: 3.15 })
  }),
  // 壁面のホテルの手がかり。鍵掛けは受付（x=-2.2）の背後の南壁、
  // 時計と案内板は東壁、追加の絵画は南壁東側と東壁南側に掛ける。
  wallDecor: Object.freeze({
    keyBoard: Object.freeze({ x: -2.2, y: 2.0, z: -5.93, width: 1.7, height: 1.15 }),
    clock: Object.freeze({ x: 5.93, y: 3.62, z: -0.4, radius: 0.42 }),
    directory: Object.freeze({ x: 5.93, y: 1.85, z: -4.55, width: 1.05, height: 1.35 }),
    paintingEast: Object.freeze({ x: 4.85, y: 1.95, z: -5.92, width: 1.45, height: 0.95 }),
    // 東壁の絵は掛け軸風の縦長にする（長押から掛ける）。
    paintingSide: Object.freeze({ x: 5.9, y: 2.55, z: 1.55, width: 0.85, height: 1.7 })
  }),
  // 和洋折衷の肌理。骨格（吹き抜け・メザニン・シャンデリア・肘掛け椅子）は
  // 洋のまま、格子・行灯・和柄・長押で和を通す。
  wa: Object.freeze({
    // 長押風の水平ラインの高さ。腰板（上端 0.97）と回り縁の間を区切る。
    nageshiY: 3.05,
    // ラウンジ席の外側を仕切る木格子スクリーン。絨毯の動線と座席の
    // 接近点（x=±2.55）にはかからず、両端は回り込める。
    // 中央の圧迫感を減らすため短く低くした（長さ 2.5→1.7、高さ 2.1→1.8）。
    screens: Object.freeze([
      Object.freeze({ x: -3.62, z: 0.35, length: 1.7, height: 1.8 }),
      Object.freeze({ x: 3.62, z: 0.35, length: 1.7, height: 1.8 })
    ])
  }),
  // 接近方向は席ごとに宣言する。受付席は北側、読書席は南側の通路から入る
  // （向きのまま接近するとカウンター／読書テーブルの中に入ってしまう）。
  seats: Object.freeze([
    { x: -2.2, wz: -1.72, seatY: 0.48, faceYaw: Math.PI, approachYaw: 0 },
    { x: -5.39, wz: 0.18, seatY: 0.655, faceYaw: Math.PI / 2, frontEdgeDistance: 0.41 },
    { x: -5.39, wz: 1.36, seatY: 0.655, faceYaw: Math.PI / 2, frontEdgeDistance: 0.41 },
    { x: -5.6, wz: 4.62, seatY: LOBBY_FLOOR_Y + 0.485, faceYaw: Math.PI / 2, approachYaw: Math.PI, approachDistance: 0.55 },
    { x: -4.04, wz: 4.62, seatY: LOBBY_FLOOR_Y + 0.485, faceYaw: -Math.PI / 2, approachYaw: Math.PI, approachDistance: 0.55 },
    // 東端の席は西（部屋側）を向き、正面から接近する。
    { x: 3.08, wz: 4.92, seatY: LOBBY_FLOOR_Y + 0.485, faceYaw: -Math.PI / 2, approachYaw: -Math.PI / 2 },
    // ラウンジ席4脚。向かい合って正面から接近し、接近点はテーブルに届かない。
    { x: -2.55, wz: 1.47, seatY: 0.48, faceYaw: Math.PI },
    { x: -2.55, wz: -0.77, seatY: 0.48, faceYaw: 0 },
    { x: 2.55, wz: 1.47, seatY: 0.48, faceYaw: Math.PI },
    { x: 2.55, wz: -0.77, seatY: 0.48, faceYaw: 0 },
    // メザニン下のピアノ椅子（北を向き、南から接近）と書き物机の椅子。
    { x: -2.1, wz: 3.28, seatY: 0.48, faceYaw: 0, approachYaw: Math.PI },
    { x: 2.35, wz: 4.82, seatY: 0.48, faceYaw: 0, approachYaw: Math.PI }
  ].map((seat) => Object.freeze(seat))),
  upperFloors: Object.freeze([
    rect('mezzanine', MEZZANINE.minX, MEZZANINE.maxX, MEZZANINE.minZ, MEZZANINE.maxZ),
    rect('landing', LANDING.minX, LANDING.maxX, LANDING.minZ, LANDING.maxZ)
  ]),
  staircase: Object.freeze({
    position: Object.freeze([STAIR.centerX, 0, STAIR.southEdge]),
    yaw: Math.PI,
    width: STAIR.width,
    height: LOBBY_FLOOR_Y,
    tread: STAIR.tread,
    steps: STAIR.steps,
    run: STAIR.steps * STAIR.tread
  })
});

export const isUnderGrandMezzanine = (position) =>
  GRAND_LOBBY_LAYOUT.upperFloors.some((area) =>
    position.x >= area.minX && position.x <= area.maxX &&
    position.z >= area.minZ && position.z <= area.maxZ
  );

// 支持面は歩行面だけ（階段の段・踊り場・メザニン）。家具の天端
// （本棚・ランプ・テーブル等）に乗れないよう、id で明示的に絞る。
export const isWalkableSupport = (collider) =>
  collider.topY !== undefined &&
  (collider.id === 'lobby-mezzanine' || collider.id === 'lobby-landing' ||
    collider.id === 'stairs-landing' ||
    /^stairs-(?:[a-z]+-)?step-\d+$/.test(collider.id ?? ''));

// 足音の床材。床は木目で、中央絨毯・階段ランナー・2階ラグの上は絨毯。
export function grandLobbySurfaceAt(x, z, y = 0) {
  const L = GRAND_LOBBY_LAYOUT;
  if (y < 0.3 && Math.abs(x) < 1.225 && Math.abs(z) < 3.4) return 'carpet';
  if (y < 0.3) {
    for (const gx of L.lounge.groups) {
      if (Math.abs(x - gx) <= L.lounge.rugWidth / 2 &&
          Math.abs(z - L.lounge.centerZ) <= L.lounge.rugDepth / 2) return 'carpet';
    }
  }
  const runnerHalf = Math.min(STAIR.width * 0.58, STAIR.width - 0.24) / 2;
  if (Math.abs(x - STAIR.centerX) <= runnerHalf &&
      z >= STAIR.southEdge && z <= STAIR.southEdge + STAIR.steps * STAIR.tread)
    return 'carpet';
  if (y > LOBBY_FLOOR_Y - 0.3) {
    for (const rug of [L.upper.reading, L.upper.eastNook]) {
      if (Math.abs(x - rug.rugX) <= rug.rugWidth / 2 &&
          Math.abs(z - rug.rugZ) <= rug.rugDepth / 2) return 'carpet';
    }
  }
  return 'wood';
}
