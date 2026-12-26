import nightHotel, { lang as hotelLang } from '../plugins/night-hotel/index.js';
import whichShoji, { lang as whichShojiLang } from '../plugins/which-shoji/index.js';
import nightHotelLobby from '../plugins/nighthotel-lobby/index.js';
import stairs from 'metaroom/plugins/stairs';
import avatarCustomize, { lang as avatarCustomizeLang } from 'metaroom/plugins/avatar-customize/index.js';
import emotes, { lang as emoteLang } from 'metaroom/plugins/emotes';
import emoteCustomize, { lang as emoteCustomizeLang } from 'metaroom/plugins/emote-customize';
import expressionCustomize, { lang as expressionCustomizeLang } from 'metaroom/plugins/expression-customize';
import surprised from '../plugins/surprised/index.js';
import aiCompanion, { lang as aiCompanionLang } from '../plugins/ai-companion/index.js';
import { HOTEL_ENTRANCE } from '../rooms/grand-lobby/doorway.js';
import { portalPlugin as portal } from './metaroom-global.js';

const Metaroom = globalThis.Metaroom;
if (!Metaroom) throw new Error('Metaroom の読み込みに失敗しました。');

const app = Metaroom.createMetaroom({
  title: 'Night Hotel',
  lang: [hotelLang, aiCompanionLang, whichShojiLang, avatarCustomizeLang, emoteLang, emoteCustomizeLang, expressionCustomizeLang],
  background: 0x171b24,
  plugins: {
    options: {
      audio: {
        volumeKey: 'nighthotel:volume',
        footsteps: {
          default: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@0aadd288ea5729f8cc8ee1caaa4e4b570ae13e6d/src/plugins/audio/assets/footstep-${n}.mp3`),
          carpet: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@0aadd288ea5729f8cc8ee1caaa4e4b570ae13e6d/src/plugins/audio/assets/footstep-carpet-${n}.mp3`),
          grass: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@0aadd288ea5729f8cc8ee1caaa4e4b570ae13e6d/src/plugins/audio/assets/footstep-grass-${n}.mp3`),
          sand: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@0aadd288ea5729f8cc8ee1caaa4e4b570ae13e6d/src/plugins/audio/assets/footstep-sand-${n}.mp3`),
          wood: ['1', '2', '3'].map((n) => `https://cdn.jsdelivr.net/gh/kmmz532/metaroom@0aadd288ea5729f8cc8ee1caaa4e4b570ae13e6d/src/plugins/audio/assets/footstep-wood-${n}.mp3`)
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
// 旧script版では既定登録されない構成もあるため明示登録。既定登録済みなら二重登録ガードが処理する。
host.use(stairs());
const nightHotelAvatars = ['voxel', 'pixel'].map((id) =>
  globalThis.MetaroomDefaultAvatars.DEFAULT_AVATAR_MODELS.find((model) => model.id === id)
).filter(Boolean);

Metaroom.createPlayer(app, {
  spawn: [0, 0, 2],
  touchControls: true,
  avatar: {
    defaultModels: nightHotelAvatars
  }
});

// 標準アバターの初期衣装・着せ替えを有効にする。AI仲間も同じ外見プロバイダーを使う。
const player = host.plugins.get('player-control');
host.use(avatarCustomize({ player, storageKey: 'nighthotel:avatar-custom' }));
// ホテル内で使う表情・エモートと、そのカスタマイズ機能。
host.use(emotes());
host.use(emoteCustomize({ player }));
host.use(expressionCustomize({ player }));
host.use(surprised({ player }));

// ロビーは context.player を使うため、プレイヤー生成後に登録する。
host.use(nightHotelLobby());
const { roomGroup } = host.plugins.get('nighthotel-lobby');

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
