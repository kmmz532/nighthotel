// Night Hotel と Which Shoji の入口。metaroom.min.js が公開する Metaroom の上に、部屋とプラグインを組み立てる
import './plugins/night-hotel/style.css';
import './plugins/night-hotel/fonts.css';
import './plugins/which-shoji/style.css';
import aiCompanion, { lang as aiCompanionLang } from './plugins/ai-companion/index.js';
import nightHotel, { lang as hotelLang } from './plugins/night-hotel/index.js';
import lobby, { lang as lobbyLang } from './plugins/nighthotel-lobby/index.js';
import surprised, { lang as surprisedLang } from './plugins/surprised/index.js';
import whichShoji, { lang as shojiLang } from './plugins/which-shoji/index.js';

const { Metaroom, MetaroomDefaultAvatars } = globalThis;
const { default: avatarCustomize, lang: avatarCustomizeLang } = Metaroom.modules['metaroom/plugins/avatar-customize'];
const { default: emoteCustomize, lang: emoteCustomizeLang } = Metaroom.modules['metaroom/plugins/emote-customize'];
const { default: expressionCustomize, lang: expressionCustomizeLang } = Metaroom.modules['metaroom/plugins/expression-customize'];
const avatars = MetaroomDefaultAvatars.DEFAULT_AVATAR_MODELS;
const params = new URLSearchParams(location.search);

const app = Metaroom.createMetaroom({
  title: 'Night Hotel',
  lighting: false, // 明るさは各部屋の照明が決める
  background: 0x171b24,
  lang: [lobbyLang, hotelLang, shojiLang, aiCompanionLang, surprisedLang, avatarCustomizeLang, emoteCustomizeLang, expressionCustomizeLang],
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
host.use(surprised({ player }));
host.use(lobby());
host.use(aiCompanion({ avatars, prefPrefix: 'nighthotel:ai-companion:' }));
host.use(Metaroom.portalPlugin({ room: 'room' }));
host.use(nightHotel({ roomGroup: host.plugins.get('nighthotel-lobby').roomGroup }));
host.use(whichShoji());

app.start();
// 自動確認用。URL に ?debug を付けたときだけ、ページから触れるようにする
if (params.has('debug')) globalThis.nightHotel = { app, player };
window.dispatchEvent(new Event('nighthotel:ready'));
