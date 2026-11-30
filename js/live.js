// Live results for the watch: while recording, the recorder publishes the last rally it saw to live/{key}, a document anyone holding the
// key can read but only its owner can write. The Zepp app (side service) reads it after a highlight and shows the rally on the watch.
// The key is made once per browser and pasted into the Zepp app's Baseline settings; "new key" cuts off any device that had the old one.
import { currentUser, setLive } from './cloud.js'; import { getLang } from './i18n.js';
const KEY = 'baseline.liveKey';
const fresh = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export function liveKey(renew) { let k = null; try { k = localStorage.getItem(KEY); } catch (e) {} if (renew || !k || !/^[A-Za-z0-9_-]{16,64}$/.test(k)) { k = fresh(); try { localStorage.setItem(KEY, k); } catch (e) {} } return k; }
const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null;
// only these fields, in these ranges, are published
export function cleanRally(r) { if (!r || typeof r.endMs !== 'number') return null; const L = r.last || {};
  return { endMs: Math.round(r.endMs), startMs: typeof r.startMs === 'number' ? Math.round(r.startMs) : null, shots: Math.round(num(r.shots, 0, 999) || 0), serve: r.serve === true, winner: r.winner === true ? true : r.winner === false ? false : null,
    last: { speedKmh: num(L.speedKmh, 0, 300), rpm: num(L.rpm, -6000, 6000), spin: ['top', 'slice', 'flat'].includes(L.spin) ? L.spin : null, result: ['in', 'net', 'long', 'wide'].includes(L.result) ? L.result : null,
      path: Array.isArray(L.path) ? L.path.slice(0, 12).filter(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])).map(p => [+(+p[0]).toFixed(2), +(+p[1]).toFixed(2)]) : [] } }; }
let last = 0;
// rally: { endMs, startMs, shots, serve, winner, last: { speedKmh, rpm, spin, result, path: [[x, y] metres, top view, up to 12] } }; recStartMs optional.
// Resolves false (and does nothing) when not signed in or when the account backend is not there.
export async function publishLive(rally, recStartMs) { const r = cleanRally(rally); if (!r || !currentUser()) return false; const now = Date.now(); if (now - last < 1500) return false; last = now; // at most one write every 1.5 s
  try { return await setLive(liveKey(), { v: 1, updatedMs: now, recStartMs: typeof recStartMs === 'number' ? Math.round(recStartMs) : null, rally: r }); } catch (e) { console.warn('live', e); return false; } }
const TX = { pt: { title: 'Ao vivo para o relógio', help: 'Para ver no relógio o rali que o Baseline acabou de achar: no app Zepp, abra Baseline > Configurações e cole esta chave em "Chave ao vivo". Só funciona com a conta conectada.', copy: 'Copiar chave', copied: 'Copiada', renew: 'Nova chave', signin: 'Entre com sua conta para usar.' },
  en: { title: 'Live to the watch', help: 'To see on the watch the rally Baseline just found: in the Zepp app, open Baseline > Settings and paste this key into "Live key". Works only when signed in.', copy: 'Copy key', copied: 'Copied', renew: 'New key', signin: 'Sign in to use it.' } };
export function liveKeyUI(host) { const T = TX[getLang() === 'pt' ? 'pt' : 'en'], E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  host.innerHTML = ''; host.appendChild(E('h3', null, T.title)); host.appendChild(E('p', 'help', T.help)); const row = E('div', 'row'), code = E('code', 'livekey', liveKey()), cp = E('button', 'btn', T.copy), nw = E('button', 'btn link', T.renew);
  cp.type = nw.type = 'button'; cp.onclick = async () => { try { await navigator.clipboard.writeText(liveKey()); cp.textContent = T.copied; setTimeout(() => { cp.textContent = T.copy; }, 2000); } catch (e) {} }; nw.onclick = () => { code.textContent = liveKey(true); };
  row.append(code, cp, nw); host.appendChild(row); if (!currentUser()) host.appendChild(E('p', 'help', T.signin)); }
