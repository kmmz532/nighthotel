import nightHotel, { lang as hotelLang } from '../plugins/night-hotel/index.js?v=grand-lobby-2';
import whichShoji from '../plugins/which-shoji/index.js';
import nightHotelLobby from '../plugins/nighthotel-lobby/index.js?v=grand-lobby-2';
import stairs from 'metaroom/plugins/stairs';
import aiCompanion, { lang as aiCompanionLang } from '../plugins/ai-companion/index.js';
import { HOTEL_ENTRANCE } from '../rooms/grand-lobby/doorway.js';
import { portalPlugin as portal } from './metaroom-global.js';

const Metaroom = globalThis.Metaroom;
if (!Metaroom) throw new Error('Metaroom の読み込みに失敗しました。');

const app = Metaroom.createMetaroom({
  title: 'Night Hotel',
  lang: [hotelLang, aiCompanionLang],
  background: 0x171b24,
  plugins: {
    options: {
        audio: {
          volumeKey: 'nighthotel:volume',
          footsteps: {
            default: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@a9e5a7053475ddae4dec628c59cc6fe04f7ce6e6/src/plugins/audio/assets/footstep-${n}.mp3`),
            carpet: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@a9e5a7053475ddae4dec628c59cc6fe04f7ce6e6/src/plugins/audio/assets/footstep-carpet-${n}.mp3`),
            grass: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@a9e5a7053475ddae4dec628c59cc6fe04f7ce6e6/src/plugins/audio/assets/footstep-grass-${n}.mp3`),
            sand: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@a9e5a7053475ddae4dec628c59cc6fe04f7ce6e6/src/plugins/audio/assets/footstep-sand-${n}.mp3`),
            wood: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@a9e5a7053475ddae4dec628c59cc6fe04f7ce6e6/src/plugins/audio/assets/footstep-wood-${n}.mp3`)
          }
        },
      multiplayer: {
        idPrefix: 'nighthotel-',
        nameStorageKey: 'nighthotel:player-name',
        sharePreferenceKey: 'nighthotel:avatar-sharing:v1'
      }
    }
  }
});

const { host } = app;
// 旧script版バンドルでは既定登録されないため明示登録。新script版では既定分の二重登録ガードが無視する。
host.use(stairs());
const nightHotelAvatars = ['voxel', 'pixel'].map((id) =>
  globalThis.MetaroomDefaultAvatars.DEFAULT_AVATAR_MODELS.find((model) => model.id === id)
).filter(Boolean);

//階段と音声はMetaroom script版の既定プラグインを使う。設定はcreateMetaroomのplugins.optionsで渡す。
host.use(nightHotelLobby());

// Script版の既定プラグインに含まれるChat・MultiplayerをAI本体が利用する。
const { roomGroup } = host.plugins.get('nighthotel-lobby');

Metaroom.createPlayer(app, {
  spawn: [0, 0, -10.7],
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

host.use(nightHotel({
  roomGroup,
  entrance: HOTEL_ENTRANCE
}));
host.use(whichShoji());

app.start();
window.dispatchEvent(new Event('nighthotel:ready'));
