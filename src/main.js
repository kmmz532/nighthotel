import nightHotel, { lang as hotelLang } from '../plugins/night-hotel/index.js';
import whichShoji from '../plugins/which-shoji/index.js';
import nightHotelLobby from '../plugins/nighthotel-lobby/index.js';
import aiCompanion, { lang as aiCompanionLang } from '../plugins/ai-companion/index.js';
import { HOTEL_ENTRANCE } from '../rooms/lobby/doorway.js';
import { portalPlugin as portal } from './metaroom-global.js';

const Metaroom = globalThis.Metaroom;
if (!Metaroom) throw new Error('Metaroom の読み込みに失敗しました。');

const app = Metaroom.createMetaroom({
  title: 'Night Hotel',
  lang: [hotelLang, aiCompanionLang],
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

const { host } = app;
const nightHotelAvatars = ['voxel', 'pixel'].map((id) =>
  globalThis.MetaroomDefaultAvatars.DEFAULT_AVATAR_MODELS.find((model) => model.id === id)
).filter(Boolean);

// Script版の既定プラグインに含まれるChat・MultiplayerをAI本体が利用する。
// Hotel と Which Shoji をつなぐ、独立した屋内ロビーを登録する。
host.use(nightHotelLobby());
const { roomGroup } = host.plugins.get('nighthotel-lobby');

Metaroom.createPlayer(app, {
  spawn: [0, 0, 1.8],
  touchControls: true,
  avatar: {
    defaultModels: nightHotelAvatars
  }
});

// 既定の chat / multiplayer が揃った後に、プレイヤーへAI仲間を接続する。
host.use(aiCompanion({
  avatars: globalThis.MetaroomDefaultAvatars.DEFAULT_AVATAR_MODELS,
  prefPrefix: 'nighthotel:ai-companion:'
}));

host.use(portal({ room: 'room' }));

// Player生成後に登録する。AI本体はPlayer・Chat・Multiplayerの各APIを利用する。
host.use(aiCompanion({
  avatars: nightHotelAvatars,
  prefPrefix: 'nighthotel:ai-companion:'
}));

host.use(nightHotel({
  roomGroup,
  entrance: HOTEL_ENTRANCE
}));
host.use(whichShoji());

app.start();
