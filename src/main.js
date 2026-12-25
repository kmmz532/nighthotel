import nightHotel, { lang as hotelLang } from '../plugins/night-hotel/index.js';
import whichShoji from '../plugins/which-shoji/index.js';
import nightHotelLobby from '../plugins/nighthotel-lobby/index.js';
import { HOTEL_ENTRANCE } from '../rooms/lobby/doorway.js';
import { portalPlugin as portal } from './metaroom-global.js';

const Metaroom = globalThis.Metaroom;
if (!Metaroom) throw new Error('Metaroom の読み込みに失敗しました。');

const app = Metaroom.createMetaroom({
  title: 'Night Hotel',
  lang: [hotelLang],
  background: 0x171b24,
  plugins: {
    options: {
      multiplayer: {
        idPrefix: 'nighthotel-',
        nameStorageKey: 'nighthotel:player-name',
        sharePreferenceKey: 'nighthotel:avatar-sharing:v1'
      }
    }
  }
});

// Hotel と Which Shoji をつなぐ、独立した屋内ロビーを登録する。
app.host.use(nightHotelLobby());
const { roomGroup } = app.host.plugins.get('nighthotel-lobby');

Metaroom.createPlayer(app, {
  spawn: [0, 0, 1.8],
  touchControls: true,
  avatar: {
    defaultModels: ['voxel', 'pixel'].map((id) =>
      globalThis.MetaroomDefaultAvatars.DEFAULT_AVATAR_MODELS.find((model) => model.id === id)
    ).filter(Boolean)
  }
});

app.host.use(portal({ room: 'room' }));

app.host.use(nightHotel({
  roomGroup,
  entrance: HOTEL_ENTRANCE
}));
app.host.use(whichShoji());

app.start();
