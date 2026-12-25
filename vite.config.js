import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const metaroomSource = resolve(root, 'node_modules/metaroom/src');
const avatarSource = resolve(root, 'node_modules/@metaroom/avatar/src');

// Metaroom の script 版が持つ Three.js と、ゲーム側の Three.js を同じ実体にする。
// addons の実装も含め、'three' の import は実行時の Metaroom.THREE に束縛する。
function useMetaroomThree() {
  return {
    name: 'use-metaroom-runtime-three',
    enforce: 'pre',
    transform(code, id) {
      if (!/\.[cm]?[jt]sx?$/.test(id)) return null;
      let output = code.replace(
        /\bimport\s+\*\s+as\s+([\w$]+)\s+from\s*(['"])three\2\s*;?/g,
        'const $1 = globalThis.Metaroom.THREE;'
      );
      output = output.replace(
        /\bimport\s+\{([\s\S]*?)\}\s+from\s*(['"])three\2\s*;?/g,
        (_, names) => {
          const bindings = names.replace(/\s+as\s+/g, ': ');
          return `const { ${bindings} } = globalThis.Metaroom.THREE;`;
        }
      );
      output = output.replace(
        /\bimport\s+([\w$]+)\s+from\s*(['"])three\2\s*;?/g,
        'const $1 = globalThis.Metaroom.THREE;'
      );
      return output === code ? null : { code: output, map: null };
    }
  };
}

export default defineConfig({
  root,
  base: './',
  resolve: {
    dedupe: ['three'],
    alias: [
      { find: /^metaroom$/, replacement: resolve(root, 'src/metaroom-global.js') },
      { find: /^metaroom\/(.*)$/, replacement: `${metaroomSource}/$1` },
      { find: /^@metaroom\/avatar\/(.*)$/, replacement: `${avatarSource}/$1` }
    ]
  },
  optimizeDeps: { exclude: ['three'] },
  plugins: [useMetaroomThree()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true
  }
});
