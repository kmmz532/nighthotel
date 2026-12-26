// 素材を読み込む場所。index.html を直接開いた場合（file://）は、ブラウザーが手元のファイルの読み込みを
// 拒否するため、公開先の素材を使用する。
const PUBLISHED = 'https://kmmz.jp/nighthotel/';
const base = location.protocol === 'file:' ? PUBLISHED : new URL('../', document.currentScript.src).href;

// scripts/build.mjs が、ソースの import.meta.url をこの呼び出しに置き換える
export const sourceUrl = (file) => base + file;
