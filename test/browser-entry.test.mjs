import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(resolve(root, 'index.html'), 'utf8');
const packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));

test('ブラウザー用 Import Map が必要な依存関係を解決する', () => {
  const match = html.match(/<script type="importmap">\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(match, 'Import Map が必要');
  const importMap = JSON.parse(match[1]);
  const imports = importMap.imports;
  for (const name of [
    'three', 'three/addons/', 'metaroom', 'metaroom/', '@metaroom/avatar/',
    'idb', 'qrcode-generator', 'peerjs', 'fflate', '@pixiv/three-vrm', 'metaroom/ui/side-dialog.js',
    'metaroom/plugins/player-control', 'metaroom/plugins/stairs', 'metaroom/plugins/avatar-customize/', 'metaroom/static-batch.js'
  ]) assert.ok(imports[name], 'Import Map に ' + name + ' が必要');
  const expressionState = '@metaroom/avatar/avatar-expression-state.js';
  const bridge = './vendor/metaroom/avatar-expression-api.js?v=2a0652bc7440f8a6e01ac505c6e556ff957a90af';
  const avatarSource = 'https://cdn.jsdelivr.net/gh/kmmz532/metaroom-avatar@ab3717d8c89991b0869fe49c5dfc3b4e83bc10f0/src/avatar-expression-state.js';
  assert.equal(imports[expressionState], bridge, '外部プラグインはScript版Coreの共有表情APIを使う');
  assert.equal(importMap.scopes['https://cdn.jsdelivr.net/gh/kmmz532/metaroom@59e6d33923d6eaab9d40dbd8a5cac05f8b3a9588/src/'][expressionState], avatarSource,
    'Metaroom Core内部は完全なAvatarパッケージの表情実装を使う');
  assert.equal(importMap.scopes['https://cdn.jsdelivr.net/gh/kmmz532/metaroom@59e6d33923d6eaab9d40dbd8a5cac05f8b3a9588/src/plugins/expression-customize/'][expressionState], bridge,
    '標準の表情カスタマイズも共有表情APIを使う');
});

test('Metaroom Scriptを先に読み込み、Service Workerの準備後にES Modulesを起動する', async () => {
  assert.match(html, /navigator\.serviceWorker\.register\('\.\/sw\.js\?v=[a-f0-9]{40}'/);
  assert.match(html, /await navigator\.serviceWorker\.ready/);
  assert.match(html, /await import\('\.\/src\/main\.js\?v=[a-f0-9]{40}'\)/);
  assert.doesNotMatch(html, /startup-status|startup-error|NightHotelDiagnostics/);
  assert.ok(html.indexOf('metaroom.min.js') < html.indexOf('metaroom-default-avatars.min.js'));
  assert.ok(html.indexOf('metaroom-default-avatars.min.js') < html.indexOf('<script type="module" data-entry='));
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  assert.match(main, /\['voxel', 'pixel'\]\.map/);
  assert.match(main, /MetaroomDefaultAvatars\.DEFAULT_AVATAR_MODELS\.find/);
  assert.match(main, /avatars: globalThis\.MetaroomDefaultAvatars\.DEFAULT_AVATAR_MODELS/);
  assert.match(main, /defaultModels: nightHotelAvatars/);
  assert.match(main, /choiceKey: 'nighthotel:default-avatar'/, 'Night Hotel のアバター選択は他ワールドと分離する');
  assert.match(main, /import avatarCustomize, \{ lang as avatarCustomizeLang \} from 'metaroom\/plugins\/avatar-customize\/index\.js'/);
  assert.match(main, /avatarCustomizeLang/);
  assert.match(main, /import emoteCustomize, \{ lang as emoteCustomizeLang \} from 'metaroom\/plugins\/emote-customize\/index\.js'/);
  assert.match(main, /import expressionCustomize, \{ lang as expressionCustomizeLang \} from 'metaroom\/plugins\/expression-customize\/index\.js'/);
  assert.match(main, /import surprised, \{ lang as surprisedLang \} from '\.\.\/plugins\/surprised\/index\.js'/);
  assert.match(main, /surprisedLang/);
  assert.doesNotMatch(main, /import\s+menuPlugin|host\.use\(menuPlugin/,
    'script版の標準メニューを独自メニューで置き換えない');
  assert.match(main, /host\.use\(emoteCustomize\(\{ player \}\)\)/);
  assert.match(main, /host\.use\(expressionCustomize\(\{ player \}\)\)/);
  assert.match(main, /host\.use\(surprised\(\{ player \}\)\)/);
  assert.ok(main.indexOf('host.use(expressionCustomize(') < main.indexOf('host.use(aiCompanion('));
  assert.match(main, /host\.use\(avatarCustomize\(\{ player, storageKey: 'nighthotel:avatar-custom' \}\)\)/);
  assert.ok(main.indexOf('host.use(avatarCustomize(') < main.indexOf('host.use(aiCompanion('), 'AI仲間のモデル生成より前に外見プロバイダーを登録する');
  assert.match(main, /lighting:\s*false/, '共通の全体照明を切り、部屋ごとの照明を使う');
  assert.match(main, /const player = Metaroom\.createPlayer\(app,/);
  assert.doesNotMatch(main, /host\.plugins\.get\('player-control'\)/, 'カスタマイズには createPlayer の戻り値を渡す');
  assert.ok(main.indexOf('Metaroom.createPlayer(app') < main.indexOf('host.use(nightHotelLobby())'), 'context.player を使うロビーは createPlayer の後に登録する');
  assert.match(html, /metaroom\.min\.js\?v=[a-f0-9]{40}/, '共有表情APIを含むScript版Coreをキャッシュ更新付きで読む');
  assert.doesNotMatch(main, /host\.use\((?:stairs|emotes)\(/, 'script版の既定プラグインを二重登録しない');
  assert.ok(main.indexOf('host.use(nightHotelLobby())') < main.indexOf('host.use(aiCompanion('));
  assert.ok(main.indexOf('host.use(nightHotelLobby())') < main.indexOf('host.use(portal('));
  assert.ok(packageJson.devDependencies.metaroom.endsWith('#59e6d33923d6eaab9d40dbd8a5cac05f8b3a9588'));
  assert.match(main, /host\.use\(aiCompanion\(/);
  const surprise = await readFile(resolve(root, 'plugins/surprised/index.js'), 'utf8');
  assert.match(surprise, /export default function surprised/);
  assert.match(surprise, /surpriseWeights/);
  assert.match(surprise, /nighthotel\.expression\.surprised/);
  assert.match(surprise, /ja_jp:\s*\{\s*'nighthotel\.expression\.surprised': '驚き'/);
  assert.match(surprise, /en_us:\s*\{\s*'nighthotel\.expression\.surprised': 'Surprised'/);
  assert.doesNotMatch(surprise, /sample\.expression\.surprised/);
  const aiPlugin = await readFile(resolve(root, 'plugins/ai-companion/index.js'), 'utf8');
  const aiBody = await readFile(resolve(root, 'plugins/ai-companion/body.js'), 'utf8');
  assert.match(aiBody, /createAppearanceProvider\(\(\) => \{\}\)/);
  assert.match(aiBody, /appearance: \(\) => appearance\?\.\(\) \?\? fallbackAppearance/);
  assert.match(aiPlugin, /dbName: 'nighthotel-ai-companion'/);
  assert.match(aiPlugin, /cookieName: 'nighthotel_ai_companion'/);
  assert.doesNotMatch(aiPlugin, /metaroom-sample-ai-companion|metaroom_sample_ai_companion/);
  assert.match(main, /prefPrefix: 'nighthotel:ai-companion:'/);
  assert.ok(main.indexOf('Metaroom.createPlayer(app') < main.indexOf('host.use(aiCompanion('));
  assert.equal(main.match(/host\.use\(aiCompanion\(/g)?.length, 1);
  assert.ok(main.indexOf('host.use(aiCompanion(') < main.indexOf('host.use(nightHotel('));
  assert.doesNotMatch(main, /host\.use\(chat\(/);
  assert.match(main, /audio:\s*\{[\s\S]*?volumeKey: 'nighthotel:volume'/);
  assert.match(main, /footstep-carpet-\$\{n\}\.mp3/);
  assert.doesNotMatch(main, /host\.use\(chat\(/);
  const hotelSound = await readFile(resolve(root, 'plugins/night-hotel/api/sound.js'), 'utf8');
  assert.doesNotMatch(hotelSound, /import\.meta\.glob/);
  assert.match(hotelSound, /new URL\('\.\.\/assets\/loop-reception-groove\.mp3', import\.meta\.url\)/);
  const items = await readFile(resolve(root, 'rooms/night-hotel/items.js'), 'utf8');
  assert.match(items, /fallbackItemThumbnail/);
  const worker = await readFile(resolve(root, 'plugins/ai-companion/brain-worker.js'), 'utf8');
  assert.match(worker, /https:\/\/esm\.sh\/@huggingface\/transformers@4\.3\.2/);
  assert.equal(packageJson.devDependencies?.vite, undefined);
  assert.ok(Object.values(packageJson.scripts ?? {}).every((script) => !/\bvite\b|publish:pages/i.test(script)));
  await assert.rejects(access(resolve(root, 'vite.config.js')));
  await assert.rejects(access(resolve(root, 'scripts/publish-pages.sh')));
});

test('起動エントリーから辿れる相対ES Modulesがすべて存在する', async () => {
  const visited = new Set();
  const pending = [
    resolve(root, 'src/main.js'),
    resolve(root, 'vendor/metaroom/avatar-customize/index.js'),
    resolve(root, 'vendor/metaroom/side-dialog.js'),
    resolve(root, 'vendor/metaroom/avatar-expression-api.js')
  ];
  const pattern = /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"]([^'"]+)['"]/g;
  while (pending.length) {
    const file = pending.pop();
    if (visited.has(file)) continue;
    visited.add(file);
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(pattern)) {
      const specifier = match[1];
      if (!specifier.startsWith('.')) continue;
      const target = resolve(dirname(file), specifier.split(/[?#]/, 1)[0]);
      try { await access(target); } catch (error) {
        throw new Error(`${file} imports missing ${specifier} (${target})`, { cause: error });
      }
      if (/\.(?:js|mjs)$/.test(target)) pending.push(target);
    }
  }
  assert.ok(visited.size > 1, 'エントリーからモジュールを辿れること');
});
