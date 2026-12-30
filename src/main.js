// Night Hotel と Which Shoji の入口。metaroom.min.js が公開する Metaroom の上に、部屋とプラグインを組み立てる
import '../extrapack/src/plugins/night-hotel/style.css';
import '../extrapack/src/plugins/night-hotel/fonts.css';
import '../extrapack/src/plugins/which-shoji/style.css';
import { aiCompanion, EXTRAPACK, extrapackLang, nightHotel, surprised, whichShoji } from '../extrapack/src/index.js';
import { enterArrival } from './arrival.js';
import lobby, { lang as lobbyLang } from './plugins/nighthotel-lobby/index.js';
import { HOTEL_ENTRANCE, SHOJI_ENTRANCE } from './rooms/grand-lobby/doorway.js';

const { Metaroom, MetaroomDefaultAvatars } = globalThis;
const { default: avatarCustomize, lang: avatarCustomizeLang } = Metaroom.modules['metaroom/plugins/avatar-customize'];
const { default: emoteCustomize, lang: emoteCustomizeLang } = Metaroom.modules['metaroom/plugins/emote-customize'];
const { default: expressionCustomize, lang: expressionCustomizeLang } = Metaroom.modules['metaroom/plugins/expression-customize'];
// 固定している版の一覧は表示名が古いため、ここで置き換える
const AVATAR_NAMES = { pixel: 'ピクセル', voxel: 'ボクセル' };
const avatars = MetaroomDefaultAvatars.DEFAULT_AVATAR_MODELS.map((model) => ({ ...model, name: AVATAR_NAMES[model.id] ?? model.name }));
const params = new URLSearchParams(location.search);

const app = Metaroom.createMetaroom({
  title: 'Night Hotel',
  lighting: false, // 明るさは各部屋の照明が決める
  background: 0x171b24,
  lang: [lobbyLang, ...extrapackLang, avatarCustomizeLang, emoteCustomizeLang, expressionCustomizeLang],
  plugins: {
    options: {
      audio: { volumeKey: 'nighthotel:volume' },
      multiplayer: {
        idPrefix: 'nighthotel-',
        nameStorageKey: 'nighthotel:player-name',
        sharePreferenceKey: 'nighthotel:avatar-sharing:v1'
      }
    }
  }
});
const player = Metaroom.createPlayer(app, {
  spawn: [0, 0, 2],
  avatar: {
    // 動作確認用に、URL に ?noavatar を付けると読み込まない
    defaultModels: params.has('noavatar') ? [] : avatars.filter(({ id }) => id === 'voxel' || id === 'pixel'),
    choiceKey: 'nighthotel:default-avatar'
  }
});

// プレイヤーを必要とするプラグイン。外見は、AIの仲間が使うため先に登録する
const { host } = app;
host.use(avatarCustomize({ player, storageKey: 'nighthotel:avatar-custom' }));
host.use(emoteCustomize({ player }));
host.use(expressionCustomize({ player }));
host.use(lobby());
host.use(Metaroom.portalPlugin({ room: 'room' }));

Metaroom.createPluginGroupManager(host).install(EXTRAPACK, [
  aiCompanion({
    avatars, prefPrefix: 'nighthotel:ai-companion:',
    session: { dbName: 'nighthotel-ai-companion', cookieName: 'nighthotel_ai_companion' }
  }),
  surprised({ player }),
  nightHotel({
    roomGroup: host.plugins.get('nighthotel-lobby').roomGroup,
    entrance: HOTEL_ENTRANCE,
    returnPosition: { x: HOTEL_ENTRANCE.x, z: HOTEL_ENTRANCE.z + 1.2 }
  }),
  whichShoji({ entrance: { ...SHOJI_ENTRANCE, name: app.t('lobby.name') } })
]).then(() => {
  enterArrival(host);
  app.start();
  // 自動確認用。URL に ?debug を付けたときだけ、ページから触れるようにする
  if (params.has('debug')) globalThis.nightHotel = { app, player };
  window.dispatchEvent(new Event('nighthotel:ready'));
});
