// src/ を、<script> で読み込める dist/nighthotel.js と dist/nighthotel.css にまとめる。
//   npm run build            1回だけまとめる
//   npm run dev              src/ を変えるたびにまとめ直す
// three・metaroom・@metaroom/avatar は取り込まず、metaroom.min.js が持つ実体（Metaroom.modules）を参照する。
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, context } from 'esbuild';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

const metaroomScript = {
  name: 'metaroom-script',
  setup({ onResolve, onLoad }) {
    onResolve({ filter: /^(three$|metaroom$|metaroom\/|@metaroom\/)/ }, ({ path }) => ({ path, namespace: 'metaroom-script' }));
    onLoad({ filter: /./, namespace: 'metaroom-script' }, ({ path }) => ({
      contents: `const id = ${JSON.stringify(path)};
const module_ = globalThis.Metaroom?.modules?.[id];
if (!module_) throw new Error('metaroom.min.js に ' + id + ' がありません');
module.exports = module_;`
    }));
  }
};

// 素材の new URL('./x.png', import.meta.url) を、公開先での場所に直す（src/asset-base.js）
const assetUrls = {
  name: 'asset-urls',
  setup({ onLoad }) {
    onLoad({ filter: /[\\/]src[\\/].*\.js$/ }, async ({ path }) => {
      if (path.includes('node_modules')) return null;
      const source = await readFile(path, 'utf8');
      const file = relative(root, path).replaceAll('\\', '/');
      return { contents: source.replaceAll('\r\n', '\n').replaceAll('import.meta.url', `sourceUrl(${JSON.stringify(file)})`) };
    });
  }
};

// 配信ファイルは最大4時間キャッシュされるため、index.html のURLに内容から求めた番号を付ける
const cacheVersion = {
  name: 'cache-version',
  setup({ onEnd }) {
    onEnd(async ({ errors }) => {
      if (errors.length) return;
      const hash = createHash('sha256');
      for (const file of ['dist/nighthotel.js', 'dist/nighthotel.css']) hash.update(await readFile(resolve(root, file)));
      const html = await readFile(resolve(root, 'index.html'), 'utf8');
      const next = html.replace(/\?v=\w*/g, `?v=${hash.digest('hex').slice(0, 12)}`);
      if (next !== html) await writeFile(resolve(root, 'index.html'), next);
    });
  }
};

const options = {
  absWorkingDir: root,
  entryPoints: { nighthotel: 'src/main.js' },
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: 'es2022',
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  inject: ['src/asset-base.js'],
  loader: { '.svg': 'dataurl', '.woff2': 'dataurl' },
  plugins: [metaroomScript, assetUrls, cacheVersion],
  logLevel: 'info'
};

if (process.argv.includes('--watch')) await (await context(options)).watch();
else await build(options);
