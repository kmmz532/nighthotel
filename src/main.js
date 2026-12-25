import nightHotel, { lang as hotelLang } from '../plugins/night-hotel/index.js?v=grand-lobby-2';
import whichShoji from '../plugins/which-shoji/index.js';
import nightHotelLobby from '../plugins/nighthotel-lobby/index.js?v=grand-lobby-2';
import stairs from 'metaroom/plugins/stairs';
import audio from 'metaroom/plugins/audio';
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

// 共通の階段ビルダーを登録し、そのAPIでロビーの階段・踊り場・支持面を生成する。
host.use(stairs());
// Sample と同じ共通 Audio プラグインを登録する。ホテル固有音と足音の再生に必要。
host.use(audio({
  volumeKey: 'nighthotel:volume',
  footsteps: {
    default: ['https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-1.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-2.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-3.mp3'],
    carpet: ['https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-carpet-1.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-carpet-2.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-carpet-3.mp3'],
    grass: ['https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-grass-1.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-grass-2.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-grass-3.mp3'],
    sand: ['https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-sand-1.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-sand-2.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-sand-3.mp3'],
    wood: ['https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-wood-1.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-wood-2.mp3', 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom@b1d493241458ce9db53a63e155ee786a1ebb5940/src/plugins/audio/assets/footstep-wood-3.mp3']
  }
}));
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
