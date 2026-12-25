import nightHotel, { lang as hotelLang } from '../plugins/night-hotel/index.js';
import whichShoji from '../plugins/which-shoji/index.js';
import nightHotelLobby from '../plugins/nighthotel-lobby/index.js';
import aiCompanion, { lang as aiCompanionLang } from '../plugins/ai-companion/index.js';
import chat, { lang as chatLang } from './metaroom-plugins/chat/index.js';
import chatMarkdown from 'metaroom/plugins/chat-markdown/index.js';
import { HOTEL_ENTRANCE } from '../rooms/lobby/doorway.js';
import { portalPlugin as portal } from './metaroom-global.js';

const Metaroom = globalThis.Metaroom;
if (!Metaroom) throw new Error('Metaroom の読み込みに失敗しました。');

const app = Metaroom.createMetaroom({
  title: 'Night Hotel',
  lang: [hotelLang, chatLang, aiCompanionLang],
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

const { host, t, frame } = app;

// AIプレイヤーが使うチャットUI。通信は既存のMultiplayerプラグインに任せる。
host.use(chatMarkdown());
host.use(chat({ t, toolbar: frame }));

// AI本体をゲームアダプターより先に登録する。Sample専用の設定領域は使わない。
host.use(aiCompanion({
  avatars: globalThis.MetaroomDefaultAvatars.DEFAULT_AVATAR_MODELS,
  prefPrefix: 'nighthotel:ai-companion:'
}));

// Hotel と Which Shoji をつなぐ、独立した屋内ロビーを登録する。
host.use(nightHotelLobby());
const { roomGroup } = host.plugins.get('nighthotel-lobby');

Metaroom.createPlayer(app, {
  spawn: [0, 0, 1.8],
  touchControls: true,
  avatar: {
    defaultModels: ['voxel', 'pixel'].map((id) =>
      globalThis.MetaroomDefaultAvatars.DEFAULT_AVATAR_MODELS.find((model) => model.id === id)
    ).filter(Boolean)
  }
});

host.use(portal({ room: 'room' }));

host.use(nightHotel({
  roomGroup,
  entrance: HOTEL_ENTRANCE
}));
host.use(whichShoji());

app.start();
