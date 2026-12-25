import nightHotel, { lang as hotelLang } from '../plugins/night-hotel/index.js';
import whichShoji from '../plugins/which-shoji/index.js';
import nightHotelLobby from '../plugins/nighthotel-lobby/index.js';
import portal from 'metaroom/plugins/portal';
import audio from 'metaroom/plugins/audio';
import multiplayer from 'metaroom/plugins/multiplayer';

const Metaroom = globalThis.Metaroom;
if (!Metaroom) throw new Error('Metaroom の読み込みに失敗しました。');

const THREE = Metaroom.THREE;
const app = Metaroom.createMetaroom({
  title: 'Night Hotel',
  lang: [hotelLang],
  background: 0x171b24
});

// Hotel と Which Shoji をつなぐ、独立した屋内ロビーを登録する。
app.host.use(nightHotelLobby());
const { roomGroup } = app.host.plugins.get('nighthotel-lobby');

Metaroom.createPlayer(app, {
  spawn: [0, 0, 1.8],
  touchControls: true
});

app.host.use(audio());
app.host.use(multiplayer({
  idPrefix: 'nighthotel-',
  nameStorageKey: 'nighthotel:player-name',
  sharePreferenceKey: 'nighthotel:avatar-sharing:v1'
}));
app.host.use(portal({ room: 'room' }));

app.host.use(nightHotel({
  roomGroup: hub,
  entrance: { x: 2.9, z: -3.99 },
  returnPosition: { x: 2.9, z: -2.5 }
}));
app.host.use(whichShoji());

app.start();
