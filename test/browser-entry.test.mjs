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
  const imports = JSON.parse(match[1]).imports;
  for (const name of [
    'three', 'three/addons/', 'metaroom', 'metaroom/', '@metaroom/avatar/',
    'idb', 'qrcode-generator', 'peerjs', 'fflate', '@pixiv/three-vrm', 'metaroom/ui/side-dialog.js',
    'metaroom/plugins/player-control', 'metaroom/static-batch.js'
  ]) assert.ok(imports[name], 'Import Map に ' + name + ' が必要');
});

test('Metaroom Scriptを先に読み込み、Night HotelはVite・gh-pagesを要求しない', async () => {
  assert.match(html, /<script type="module">[\s\S]*?await import\(mainUrl\.href\);[\s\S]*?<\/script>/);
  assert.match(html, /fetch\(url, \{ cache: 'reload' \}\)/);
  assert.match(html, /依存モジュールの取得に失敗しました/);
  assert.match(html, /Content-Type/);
  assert.match(html, /id="startup-error"[^>]*readonly/);
  assert.ok(html.includes('navigator.clipboard.writeText'));
  assert.match(html, /エラー内容をコピー/);
  assert.match(html, /NightHotelDiagnostics/);
  assert.match(html, /unhandledrejection/);
  assert.match(html, /securitypolicyviolation/);
  assert.match(html, /診断ログ/);
  assert.match(html, /limit = 200/);
  assert.match(html, /RESOURCE/);
  assert.match(html, /PROMISE/);
  assert.ok(html.includes('src/ui/side-dialog.css'));
  assert.ok(html.includes('"metaroom/plugins/avatar-customize/"'));
  assert.ok(html.includes('src/plugins/avatar-customize/style.css'));
  const customizeIndex = await readFile(resolve(root, 'vendor/metaroom/avatar-customize/index.js'), 'utf8');
  const customizeDialog = await readFile(resolve(root, 'vendor/metaroom/avatar-customize/dialog.js'), 'utf8');
  assert.doesNotMatch(customizeIndex, /\\.css['"]/);
  assert.ok(customizeIndex.includes("from 'metaroom/prefs.js'"));
  assert.ok(customizeDialog.includes("from 'metaroom/ui/side-dialog.js'"));
  assert.ok(customizeDialog.includes("from './color-wheel.js'"));
  const staticBatch = await readFile(resolve(root, 'vendor/metaroom/static-batch.js'), 'utf8');
  assert.match(staticBatch, /mesh\.material\?\.userData\?\.bakeColor/);
  const sideDialog = await readFile(resolve(root, 'vendor/metaroom/side-dialog.js'), 'utf8');
  assert.doesNotMatch(sideDialog, /\\.css/);
  assert.ok(sideDialog.includes("from 'metaroom/player/view-camera.js'"));
  assert.ok(sideDialog.includes("from 'metaroom/util.js'"));

  assert.ok(html.indexOf('metaroom.min.js') < html.indexOf('metaroom-default-avatars.min.js'));
  assert.ok(html.indexOf('metaroom-default-avatars.min.js') < html.indexOf('await import(mainUrl.href)'));
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  assert.match(main, /\['voxel', 'pixel'\]\.map/);
  assert.match(main, /MetaroomDefaultAvatars\.DEFAULT_AVATAR_MODELS\.find/);
  assert.match(main, /avatars: globalThis\.MetaroomDefaultAvatars\.DEFAULT_AVATAR_MODELS/);
  assert.match(main, /defaultModels: nightHotelAvatars/);
  assert.match(main, /host\.use\(aiCompanion\(/);
  const aiPlugin = await readFile(resolve(root, 'plugins/ai-companion/index.js'), 'utf8');
  assert.match(aiPlugin, /dbName: 'nighthotel-ai-companion'/);
  assert.match(aiPlugin, /cookieName: 'nighthotel_ai_companion'/);
  assert.doesNotMatch(aiPlugin, /metaroom-sample-ai-companion|metaroom_sample_ai_companion/);
  assert.match(main, /prefPrefix: 'nighthotel:ai-companion:'/);
  assert.ok(main.indexOf('Metaroom.createPlayer(app') < main.indexOf('host.use(aiCompanion('));
  assert.equal(main.match(/host\.use\(aiCompanion\(/g)?.length, 1);
  assert.ok(main.indexOf('host.use(aiCompanion(') < main.indexOf('host.use(nightHotel('));
  assert.doesNotMatch(main, /host\.use\(chat\(/);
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
    resolve(root, 'vendor/metaroom/side-dialog.js')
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
      const target = resolve(dirname(file), specifier);
      try { await access(target); } catch (error) {
        throw new Error(`${file} imports missing ${specifier} (${target})`, { cause: error });
      }
      if (/\.(?:js|mjs)$/.test(target)) pending.push(target);
    }
  }
  assert.ok(visited.size > 1, 'エントリーからモジュールを辿れること');
});
