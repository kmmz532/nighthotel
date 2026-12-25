import nightHotel, { lang as hotelLang } from '../plugins/night-hotel/index.js';
import whichShoji from '../plugins/which-shoji/index.js';

const Metaroom = globalThis.Metaroom;
if (!Metaroom) throw new Error('Metaroom の読み込みに失敗しました。');

const THREE = Metaroom.THREE;
const app = Metaroom.createMetaroom({
  title: 'Night Hotel',
  lang: [hotelLang],
  background: 0x171b24
});

// Hotel と Shoji の入口を置く、小さな共通ロビー。
// ゲーム本体・素材・共通処理はこのリポジトリ内に独立している。
const hub = new THREE.Group();
hub.name = 'nighthotel-hub';

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(64, 110),
  new THREE.MeshStandardMaterial({ color: 0x343b46, roughness: 1 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, -0.04, -40);
hub.add(floor);
app.scene.add(hub);

Metaroom.createPlayer(app, {
  spawn: [0, 0, -62],
  touchControls: true
});

app.host.use(nightHotel({
  roomGroup: hub,
  entrance: { x: -8, z: -68.65 },
  returnPosition: { x: -8, z: -66.5 }
}));
app.host.use(whichShoji());

app.start();
