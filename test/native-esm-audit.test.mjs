import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function sourceFiles(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) found.push(...await sourceFiles(path));
    else if (/(?:\.js|\.mjs)$/.test(entry.name)) found.push(path);
  }
  return found;
}

const files = await sourceFiles(root);
const importPattern = /\b(?:import\s+(?:[^'";]*?\sfrom\s*)?|export\s+[^'";]*?\sfrom\s*|import\s*\(\s*)['"]([^'"]+)['"]/g;

test('全JavaScriptの相対importが実在し、CSSをJSとしてimportしていない', async () => {
  const failures = [];
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1];
      if (specifier.endsWith('.css')) {
        failures.push(`${file}: CSSをJavaScriptからimportしています: ${specifier}`);
        continue;
      }
      if (!specifier.startsWith('.')) continue;
      const target = resolve(dirname(file), specifier.split(/[?#]/, 1)[0]);
      try {
        await access(target);
      } catch {
        failures.push(`${file}: 存在しない相対import ${specifier} -> ${target}`);
      }
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
});

test('HTMLから読み込むローカルCSSとモジュール入口が存在する', async () => {
  const html = await readFile(resolve(root, 'index.html'), 'utf8');
  const links = [...html.matchAll(/<link\b[^>]*href=["']([^"']+\.css(?:\?[^"']*)?)["'][^>]*>/gi)];
  const missing = [];
  for (const [, href] of links) {
    if (/^(?:https?:|data:|#)/i.test(href)) continue;
    const local = new URL(href, 'https://nighthotel.invalid/').pathname.replace(/^\//, '');
    try {
      await access(resolve(root, local));
    } catch {
      missing.push(href);
    }
  }
  assert.deepEqual(missing, [], '存在しないローカルCSS: ' + missing.join(', '));
  await access(resolve(root, 'src/main.js'));
});


test('src/main.jsの実行時依存グラフがImport Mapで最後まで解決できる', async () => {
  const html = await readFile(resolve(root, 'index.html'), 'utf8');
  const match = html.match(/<script type="importmap">\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(match, 'Import Map が必要');
  const imports = JSON.parse(match[1]).imports;
  const pending = [resolve(root, 'src/main.js')];
  const visited = new Set();
  const failures = [];
  while (pending.length) {
    const file = pending.pop();
    if (visited.has(file)) continue;
    visited.add(file);
    const source = await readFile(file, 'utf8');
    for (const found of source.matchAll(importPattern)) {
      const specifier = found[1];
      if (specifier.startsWith('.')) {
        const target = resolve(dirname(file), specifier.split(/[?#]/, 1)[0]);
        try {
          await access(target);
          if (/\.(?:js|mjs)$/.test(target)) pending.push(target);
        } catch {
          failures.push(file + ': missing ' + specifier);
        }
        continue;
      }
      if (/^(?:https?:|data:|node:|\/)/i.test(specifier)) continue;
      const exact = imports[specifier];
      const prefix = Object.keys(imports)
        .filter((key) => key.endsWith('/') && specifier.startsWith(key))
        .sort((a, b) => b.length - a.length)[0];
      const mapped = exact ?? (prefix ? imports[prefix] + specifier.slice(prefix.length) : null);
      if (!mapped) {
        failures.push(file + ': Import Map に未登録 ' + specifier);
        continue;
      }
      const targetUrl = new URL(mapped, 'https://nighthotel.invalid/');
      if (targetUrl.origin !== 'https://nighthotel.invalid') continue;
      const target = resolve(root, targetUrl.pathname.replace(/^\/+/, ''));
      try {
        await access(target);
        if (/\.(?:js|mjs)$/.test(target)) pending.push(target);
      } catch {
        failures.push(file + ': Import Map のローカル参照が存在しない ' + specifier + ' -> ' + target);
      }
    }
  }
  assert.deepEqual(failures, [], failures.join('\n'));
  assert.ok(visited.size > 20, '依存グラフを十分に辿れていない: ' + visited.size);
});
