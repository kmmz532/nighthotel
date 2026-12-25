import assert from 'node:assert/strict';
import { access, readdir } from 'node:fs/promises';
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
    else if (/\\.(?:js|mjs)$/.test(entry.name)) found.push(path);
  }
  return found;
}

const files = await sourceFiles(root);
const importPattern = /\\b(?:import\\s+(?:[^'";]*?\\sfrom\\s*)?|export\\s+[^'";]*?\\sfrom\\s*|import\\s*\\(\\s*)['"]([^'"]+)['"]/g;

test('全JavaScriptの相対importが実在し、CSSをJSとしてimportしていない', async () => {
  const failures = [];
  for (const file of files) {
    const source = await (await import('node:fs/promises')).readFile(file, 'utf8');
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1];
      if (specifier.endsWith('.css')) {
        failures.push(`${file}: CSSをJavaScriptからimportしています: ${specifier}`);
        continue;
      }
      if (!specifier.startsWith('.')) continue;
      const target = resolve(dirname(file), specifier);
      try {
        await access(target);
      } catch {
        failures.push(`${file}: 存在しない相対import ${specifier} -> ${target}`);
      }
    }
  }
  assert.deepEqual(failures, [], failures.join('\\n'));
});

test('HTMLから読み込むローカルCSSとモジュール入口が存在する', async () => {
  const html = await (await import('node:fs/promises')).readFile(resolve(root, 'index.html'), 'utf8');
  const links = [...html.matchAll(/<link\\b[^>]*href=["']([^"']+\\.css(?:\\?[^"']*)?)["'][^>]*>/gi)];
  const missing = [];
  for (const [, href] of links) {
    if (/^(?:https?:|data:|#)/i.test(href)) continue;
    const local = new URL(href, 'https://nighthotel.invalid/').pathname.replace(/^\\//, '');
    try {
      await access(resolve(root, local));
    } catch {
      missing.push(href);
    }
  }
  assert.deepEqual(missing, [], '存在しないローカルCSS: ' + missing.join(', '));
  await access(resolve(root, 'src/main.js'));
});
