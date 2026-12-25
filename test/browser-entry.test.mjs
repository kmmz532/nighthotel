import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

test('ブラウザー起動用の Import Map が必要な依存関係を解決する', () => {
  const match = html.match(/<script type="importmap">\\s*([\\s\\S]*?)\\s*<\\/script>/);
  assert.ok(match, 'Import Map が必要');
  const imports = JSON.parse(match[1]);

  for (const name of [
    'three',
    'three/addons/',
    'metaroom/',
    '@metaroom/avatar/',
    'idb',
    'qrcode-generator',
    'peerjs',
    'fflate',
    '@pixiv/three-vrm'
  ]) {
    assert.ok(imports.imports[name], `Import Map に ${name} が必要`);
  }
});

test('本番起動は静的な ES Modules で、Night Hotel に Vite を要求しない', async () => {
  assert.match(html, /<script type="module" src="\\.\\/src\\/main\\.js"><\\/script>/);
  assert.ok(html.indexOf('metaroom.min.js') < html.indexOf('./src/main.js'));
  assert.equal(packageJson.devDependencies?.vite, undefined);
  await assert.rejects(readFile(new URL('../vite.config.js', root)));
});
