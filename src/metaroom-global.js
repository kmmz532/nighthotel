// script 版 Metaroom が公開する API を、ES Modules のプラグインから利用する。
const api = globalThis.Metaroom;
if (!api) throw new Error('metaroom.min.js を先に読み込んでください。');

export const EntityObject = api.EntityObject;
export const portalPlugin = api.portalPlugin;
