// Stand-ins for the Zepp OS modules the watch code uses. Widgets are plain objects recorded in globalThis.__zos.
const Z = globalThis.__zos || (globalThis.__zos = { widgets: [], store: new Map(), vibrations: 0, lang: {} });
export const widget = new Proxy({}, { get: (_, k) => String(k) });
export const align = { CENTER_H: 1, CENTER_V: 2 }, text_style = { WRAP: 1, NONE: 0 }, prop = { MORE: 'more', VISIBLE: 'visible' };
export function createWidget(type, o) { const w = { type, ...o, visible: true, setProperty(p, v) { if (p === 'more') Object.assign(this, v); else if (p === 'visible') this.visible = !!v; } }; Z.widgets.push(w); return w; }
export const px = v => v;
export class LocalStorage { getItem(k) { return Z.store.has(k) ? Z.store.get(k) : undefined; } setItem(k, v) { Z.store.set(k, v); } removeItem(k) { Z.store.delete(k); } clear() { Z.store.clear(); } }
export class Vibrator { start() { Z.vibrations++; } stop() {} setMode() {} }
export const getText = k => Z.lang[k] || k;
export const getLanguage = () => (globalThis.__zos.langCode ?? 2);
