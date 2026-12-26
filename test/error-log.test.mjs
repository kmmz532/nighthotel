import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('Night Hotel displays and copies startup, runtime, resource and promise errors', async () => {
  const source = await readFile(resolve(root, 'error-log.js'), 'utf8');
  const html = await readFile(resolve(root, 'index.html'), 'utf8');
  assert.ok(html.indexOf('error-log.js') < html.indexOf('metaroom.min.js'));
  assert.ok(html.indexOf('error-log.js') < html.indexOf('<script type="module"'));
  assert.match(html, /type="module" data-entry="\.\/src\/main\.js"/);
  assert.match(source, /dataset\.entry \?\? 'unknown module entry'/);

  const events = new Map(), nodes = new Map(), logged = [], copied = [];
  const make = () => ({
    hidden: false, value: '', textContent: '', events: new Map(),
    setAttribute() {}, addEventListener(name, callback) { this.events.set(name, callback); },
    focus() {}, select() {}, stopPropagation() {}
  });
  for (const key of ['#toggle', 'section', 'textarea', 'p', '#close', '#clear', '#copy']) nodes.set(key, make());
  const rootNode = make();
  rootNode.attachShadow = () => ({ querySelector: (key) => nodes.get(key) });
  const sandbox = {
    console: { error(...args) { logged.push(args); } },
    window: { addEventListener(name, callback) { events.set(name, callback); } },
    document: {
      body: { append() {} },
      createElement: () => rootNode,
      querySelector: () => null,
      addEventListener() {}
    },
    location: { origin: 'https://kmmz.jp', pathname: '/nighthotel/' },
    navigator: { userAgent: 'test browser', clipboard: { async writeText(value) { copied.push(value); } } },
    setTimeout(callback, delay) { assert.equal(delay, 30000); sandbox.timeout = callback; }
  };
  runInNewContext(source, sandbox);
  assert.equal(rootNode.hidden, true);

  sandbox.console.error('startup failed');
  events.get('error')({ message: 'module failed', filename: 'main.js', lineno: 8, colno: 4 });
  events.get('error')({ target: { tagName: 'SCRIPT', src: 'https://cdn.example/missing.js' } });
  events.get('unhandledrejection')({ reason: 'dynamic import rejected' });
  assert.equal(logged.length, 1);
  assert.equal(rootNode.hidden, false);

  nodes.get('#toggle').events.get('click')();
  await nodes.get('#copy').events.get('click')();
  assert.match(copied[0], /Night Hotel error log/);
  assert.match(copied[0], /URL: https:\/\/kmmz.jp\/nighthotel\//);
  assert.match(copied[0], /console.error/);
  assert.match(copied[0], /module failed/);
  assert.match(copied[0], /missing\.js/);
  assert.match(copied[0], /dynamic import rejected/);

  nodes.get('#clear').events.get('click')();
  assert.equal(rootNode.hidden, true);
  sandbox.timeout();
  assert.equal(rootNode.hidden, false, '無言の起動停止もタイムアウトとして表示する');
});
