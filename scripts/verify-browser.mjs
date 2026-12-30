// index.html を直接開き（file://）、起動してロビー・Night Hotel・Which Shojiを描画でき、エラーが出ないことをChromeで確認する。
//   npm run verify [-- --metaroom=<metaroomのビルド先>] [-- --shots=<画像の保存先>]
// 公開前の素材を確認するため、公開先のURLへの要求には手元のファイルを返す。--metaroom を付けると、metaroomも手元のビルドを使う。
// 環境変数 CHROME でChromeの場所を、CHROME_FLAGS で追加の引数を指定できる。
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const metaroom = option('metaroom');
const shots = option('shots');
const TIMEOUT = 90000;
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };
const served = [['https://kmmz.jp/nighthotel/', root], ...(metaroom ? [['https://kmmz.jp/metaroom/', resolve(metaroom)]] : [])];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const profile = await mkdtemp(join(tmpdir(), 'nighthotel-'));
const browser = spawn(process.env.CHROME ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome'), [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=960,540',
  '--no-first-run', '--mute-audio', ...(process.env.CHROME_FLAGS?.split(/\s+/).filter(Boolean) ?? []), 'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });
const closed = new Promise((done) => browser.once('exit', done));
let socket;
try {
  const endpoint = await new Promise((done, fail) => {
    let text = '';
    browser.once('error', fail);
    browser.once('exit', () => fail(new Error(`Chromeが終了しました\n${text}`)));
    browser.stderr.on('data', (chunk) => {
      const found = /DevTools listening on (ws:\S+)/.exec(text += chunk);
      if (found) done(found[1]);
    });
  });
  const targets = await (await fetch(`http://${new URL(endpoint).host}/json`)).json();
  socket = new WebSocket(targets.find(({ type }) => type === 'page').webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });

  const calls = new Map();
  const errors = [];
  const urls = new Map();
  let requests = 0;
  let id = 0;
  const send = (method, params = {}) => new Promise((done, fail) => {
    calls.set(++id, ({ result, error }) => (error ? fail(new Error(error.message)) : done(result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  async function respond({ requestId, request }) {
    const [base, folder] = served.find(([url]) => request.url.startsWith(url));
    // 版番号のフォルダーは、手元のビルドにはない
    const path = decodeURIComponent(new URL(request.url).pathname).slice(new URL(base).pathname.length).replace(/^\d+\.\d+\.\d+\//, '');
    const body = await readFile(join(folder, path)).catch(() => null);
    // 手元のビルドにないアバターは、公開先から取得する
    if (!body && base.endsWith('/metaroom/')) return send('Fetch.continueRequest', { requestId });
    return send('Fetch.fulfillRequest', {
      requestId, responseCode: body ? 200 : 404, body: body?.toString('base64') ?? '',
      responseHeaders: [{ name: 'content-type', value: TYPES[extname(path)] ?? 'application/octet-stream' }, { name: 'access-control-allow-origin', value: '*' }]
    });
  }
  socket.onmessage = ({ data }) => {
    const { id: reply, method, params, ...rest } = JSON.parse(data);
    if (method === 'Fetch.requestPaused') respond(params).catch((error) => { if (!/InterceptionId/.test(error.message)) errors.push(error.message); }); // ページを移ると、返す前の要求は消える
    if (method === 'Network.requestWillBeSent' && !/^(data|blob):/.test(params.request.url)) requests++;
    if (method === 'Network.responseReceived' && params.response.status >= 400) errors.push(`${params.response.status} ${params.response.url}`);
    if (method === 'Network.requestWillBeSent') urls.set(params.requestId, params.request.url);
    if (method === 'Network.loadingFailed' && !params.canceled) errors.push(`${params.errorText} ${urls.get(params.requestId)}`);
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(params.type))
      errors.push(params.args.map((arg) => arg.description ?? arg.value).join(' '));
    calls.get(reply)?.(rest);
    calls.delete(reply);
  };
  const evaluate = async (fn, ...args) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const check = () => { if (errors.length) throw new Error(`ページのエラー\n${[...new Set(errors)].join('\n')}`); };
  const until = async (label, fn, ...args) => {
    for (const end = Date.now() + TIMEOUT; Date.now() < end; await wait(100)) {
      check();
      if (await evaluate(fn, ...args)) return;
    }
    throw new Error(`${label} を待つ間に時間切れになりました`);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Fetch.enable', { patterns: served.map(([url]) => ({ urlPattern: `${url}*` })) });
  if (shots) await mkdir(shots, { recursive: true });
  await send('Page.navigate', { url: `${pathToFileURL(join(root, 'index.html'))}?debug${shots ? '' : '&noavatar'}` });
  await until('起動', () => Boolean(globalThis.nightHotel) && !globalThis.nightHotel.app.isPreparing());
  console.log(`起動 ${Math.round(await evaluate(() => performance.now()))} ms、通信 ${requests}件`);

  for (const room of ['room', 'night-hotel', 'which-shoji']) {
    await evaluate((name) => {
      const { app } = globalThis.nightHotel;
      if (name === 'room') return;
      for (const other of ['night-hotel', 'which-shoji']) app.host.plugins.get(other).leave();
      if (!app.host.plugins.get(name).visitFirstRoom()) throw new Error(`${name} へ移動できません`);
    }, room);
    await until(`${room} の描画`, (name) => {
      const { app, player } = globalThis.nightHotel;
      app.invalidate?.();
      if (player.rooms.currentId() !== name || app.isPreparing()) return false;
      return Object.entries(app.performance.data().places).some(([id, place]) => id.startsWith(name) && place.frames >= 3 && place.calls?.max > 0);
    }, room);
    await wait(shots ? 3000 : 500);
    check();
    const { calls: drawCalls } = await evaluate((name) => Object.entries(globalThis.nightHotel.app.performance.data().places).find(([id]) => id.startsWith(name))[1], room);
    // active を宣言しない毎フレームの処理は、静止中も描画を止めなくする
    const undeclared = await evaluate(() => globalThis.nightHotel.app.rendering.activeHookDetails.filter(({ legacy }) => legacy).map(({ owner, name }) => `${owner}:${name}`));
    if (undeclared.length) throw new Error(`${room} に active のない毎フレームの処理があります: ${undeclared.join(', ')}`);
    console.log(`${room} 描画回数 最大${drawCalls.max}`);
    if (shots) {
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
      await writeFile(join(shots, `${room}.jpg`), Buffer.from(data, 'base64'));
    }
  }
  // ほかのワールドのポータルから来た人は、行き先のゲームに着く
  for (const [spawn, room] of [['hotel', 'night-hotel'], ['shoji', 'which-shoji']]) {
    await send('Page.navigate', { url: `${pathToFileURL(join(root, 'index.html'))}?debug&noavatar&metaroom-spawn=${spawn}` });
    await until(`${room} への到着`, (name) => {
      globalThis.nightHotel?.app.invalidate?.();
      return globalThis.nightHotel?.player.rooms.currentId() === name && !location.search.includes('metaroom-');
    }, room);
    console.log(`${spawn} から ${room} に着きました`);
  }
  console.log('すべての場所を表示できました');
} finally {
  socket?.close();
  if (browser.exitCode === null) { browser.kill(); await closed; }
  await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch((error) => console.warn(error.message));
}
