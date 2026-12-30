// ほかのワールドのポータルから来た人を、行き先のゲームへ案内する。
// 行き先は、metaroom の world-link プラグインが URL の metaroom-spawn に付ける（hotel か shoji）。
const GAMES = { hotel: 'night-hotel', shoji: 'which-shoji' };
const PARAMS = ['metaroom-spawn', 'metaroom-from'];

// 行き先のゲームのプラグインの id と、値を外した URL。値がなければ null
export function readArrival(href) {
  const url = new URL(href);
  if (!PARAMS.some((key) => url.searchParams.has(key))) return null;
  const spawn = url.searchParams.get(PARAMS[0]);
  for (const key of PARAMS) url.searchParams.delete(key);
  return { game: Object.hasOwn(GAMES, spawn ?? '') ? GAMES[spawn] : null, href: url.href };
}

// 最初の更新の前に、ゲームへ入れる。再読み込みではロビーから始まるよう、URL の値を外す
export function enterArrival(host) {
  const arrival = readArrival(location.href);
  if (!arrival) return;
  host.hooks.on('player:before-update', () => {
    history.replaceState(history.state, '', arrival.href);
    if (arrival.game) host.plugins.get(arrival.game).visitFirstRoom();
  }, { once: true });
}
