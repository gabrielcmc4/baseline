// Highlights and points marked during play (watch, recorder, anything that writes the marks format, see marks.js), shown with the
// analysed video: each highlight replays the rally it closed; the shots in those rallies can be filtered and exported like any others.
import * as M from './marks.js'; import { getLang } from './i18n.js'; import { currentUser, saveMarks, listMarks } from './cloud.js';
const TX = {
  pt: { title: 'Destaques do relógio', intro: 'Momentos que você marcou durante o jogo. Cada destaque mostra o ponto que acabou logo antes do toque.', none: 'Nenhuma marca do relógio para este vídeo.', paste: 'Cole aqui o link ou o código do relógio', add: 'Adicionar',
    bad: 'Não reconheci esse código.', added: '{n} marcas guardadas neste navegador.', got: 'Marcas do relógio recebidas: {h} destaques e {p} pontos. Abra o vídeo dessa sessão no Baseline para ver os destaques.', ok: 'Ok',
    rally: 'rali de {n} golpes', noRally: 'sem golpes medidos antes do toque', play: 'Ver', stop: 'Fechar', score: 'Placar marcado no relógio: {s}', earlier: '−1 s', later: '+1 s', auto: 'Ajuste automático',
    how: { sidecar: 'hora de início gravada pelo gravador do Baseline', name: 'hora de início no nome do arquivo', apple: 'hora de criação do vídeo (Apple)', mvhd: 'hora de criação do vídeo', gopro: 'hora da GoPro (fuso deduzido)', modified: 'hora em que o arquivo foi salvo' },
    align: 'Alinhado pela {how}', shift: ', mais {s} s achados pelos golpes ({m} de {n} marcas batem)', manual: ', ajuste manual {s} s', filt: 'Destaques do relógio', watch: 'Relógio' },
  en: { title: 'Watch highlights', intro: 'Moments you marked while playing. Each highlight shows the point that ended just before the tap.', none: 'No watch marks for this video.', paste: 'Paste the link or code from the watch here', add: 'Add',
    bad: 'That code was not recognised.', added: '{n} marks kept in this browser.', got: 'Watch marks received: {h} highlights and {p} points. Open that session\'s video in Baseline to see the highlights.', ok: 'Ok',
    rally: 'rally of {n} shots', noRally: 'no measured shots before the tap', play: 'Watch', stop: 'Close', score: 'Score marked on the watch: {s}', earlier: '−1 s', later: '+1 s', auto: 'Automatic',
    how: { sidecar: 'start time saved by the Baseline recorder', name: 'start time in the file name', apple: "video's creation time (Apple)", mvhd: "video's creation time", gopro: 'GoPro time (time zone guessed)', modified: 'time the file was saved' },
    align: 'Lined up by the {how}', shift: ', plus {s} s found from the shots ({m} of {n} marks fit)', manual: ', moved by hand {s} s', filt: 'Watch highlights', watch: 'Watch' } };
const tt = (k, v) => { const L = TX[getLang() === 'pt' ? 'pt' : 'en']; let s = k.includes('.') ? k.split('.').reduce((o, p) => o && o[p], L) : L[k]; s = s || k; if (v) for (const q in v) s = s.replace('{' + q + '}', v[q]); return s; };
const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clock = s => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = Math.floor(s % 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const H = { rec: null, side: null, marks: [], hand: 0, auto: null, clips: [], key: '' };
export const hlState = () => H; // for tests

// ---- a link from the watch (#marks=...) opened this page: keep the marks, say so, and take the code out of the address
export function hlFromLink() { const set = M.parseMarks(location.hash); if (!set) return null; M.addToPool(set); try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  syncUp(set); const bar = E('div', 'hlgot'), p = E('span', null, tt('got', { h: set.marks.filter(m => m.k === 'hl').length, p: set.marks.filter(m => m.k === 'pt').length })), b = E('button', 'btn', tt('ok')); b.type = 'button'; b.onclick = () => bar.remove(); bar.append(p, b); document.body.prepend(bar); return set; }
// marks are also kept in the account, so a link opened on the phone shows up on the computer
let pendingUp = [];
async function syncUp(set) { if (!currentUser()) { pendingUp.push(set); return; } try { await saveMarks(M.setId(set), set); } catch (e) { console.warn('marks not saved to the account', e); } }
export async function hlSignedIn() { const todo = pendingUp; pendingUp = []; for (const s of todo) await syncUp(s); try { for (const d of await listMarks()) { const s = M.parseMarks(d); if (s) M.addToPool(s); } } catch (e) { console.warn('marks not read from the account', e); } }

// ---- when a video is opened: when did it start? (the recorder's sidecar may come with it)
export async function hlPrepare(file, sidecarText) { H.rec = null; H.side = null; H.marks = []; H.hand = 0; H.auto = null; H.clips = []; H.key = '';
  if (sidecarText) H.side = M.recFromSidecar(sidecarText); try { H.rec = await M.videoStart(file, H.side); } catch (e) { H.rec = null; } return H.rec; }

// ---- after the analysis: the marks made during this video, lined up with its shots
export function hlCompute(shots, duration) { const rec = H.rec; H.clips = []; if (!rec) return H; const shotT = shots.filter(q => !q.netPlay).map(q => q.t);
  const tzHours = rec.tzUnsure ? Array.from({ length: 29 }, (_, i) => (i - 14) * 3600).filter(x => x) : [];
  const wide = { startMs: rec.startMs - (rec.tzUnsure ? 14 * 3600e3 : 0), durationMs: duration * 1000 + (rec.tzUnsure ? 28 * 3600e3 : 0) };
  let marks = M.marksForVideo(wide); if (H.side && H.side.marks) marks = marks.concat(H.side.marks.marks.map(m => ({ ...m, source: 'phone' })));
  { const seen = new Set(); marks = marks.filter(m => { const k = m.t + m.k + (m.w || ''); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.t - b.t); }
  const sec = m => (m.t - rec.startMs) / 1000; const use = marks.filter(m => m.k === 'hl' || m.k === 'pt');
  H.auto = rec.sure && rec.how !== 'apple' ? null : M.autoOffset(use.map(sec), shotT, { extra: (rec.alt || []).map(a => (rec.startMs - a) / 1000).concat(tzHours) });
  if (H.auto && !M.offsetTrusted(H.auto)) H.auto = null;
  const off = (H.auto ? H.auto.offset : 0) + H.hand; H.marks = use.map(m => ({ ...m, s: sec(m) + off })).filter(m => m.s >= -5 && m.s <= duration + 5);
  const hl = H.marks.filter(m => m.k === 'hl'); H.clips = M.highlightClips(hl.map(m => m.s), shotT, { duration });
  for (const q of shots) q.hl = H.clips.some(c => q.t >= c.a && q.t <= c.b) || undefined; return H; }
export const hlAny = () => H.clips.length > 0;

// ---- the panel in the report
export function hlRender(panel, { shots, duration, url, onChange }) { const box = panel.querySelector('#hl') || panel; hlCompute(shots, duration); box.innerHTML = '';
  panel.querySelector('#hlTitle') && (panel.querySelector('#hlTitle').textContent = tt('title')); const intro = panel.querySelector('#hlIntro'); if (intro) intro.textContent = tt('intro');
  if (!H.rec) { panel.hidden = true; return; } panel.hidden = false;
  if (!H.marks.length) { const d = E('details', 'hlpaste'), s = E('summary', null, tt('none')), row = E('div', 'row'), i = E('input'), b = E('button', 'btn', tt('add')), msg = E('span', 'msg'); i.type = 'text'; i.placeholder = tt('paste'); i.setAttribute('aria-label', tt('paste')); b.type = 'button';
    b.onclick = () => { const set = M.parseMarks(i.value); if (!set) { msg.textContent = tt('bad'); msg.className = 'msg bad'; return; } M.addToPool(set); syncUp(set); msg.textContent = tt('added', { n: set.marks.length }); msg.className = 'msg good'; onChange && onChange(); };
    row.append(i, b, msg); d.append(s, row); box.appendChild(d); if (intro) intro.hidden = true; return; }
  if (intro) intro.hidden = false;
  const pts = H.marks.filter(m => m.k === 'pt').map(m => m.w); if (pts.length) { const sc = M.tennisScore(pts), lab = sc.label === 'deuce' ? (getLang() === 'pt' ? 'iguais' : 'deuce') : sc.label;
    box.appendChild(E('p', null, tt('score', { s: sc.sets.map(g => g.join('-')).concat([sc.games.join('-'), lab]).join(' · ') }))); }
  const how = tt('how.' + H.rec.how), al = E('p', 'help', tt('align', { how }) + (H.auto && Math.abs(H.auto.offset) >= 0.05 ? tt('shift', { s: (H.auto.offset > 0 ? '+' : '') + H.auto.offset.toFixed(1), m: H.auto.matched, n: H.auto.of }) : '') + (H.hand ? tt('manual', { s: (H.hand > 0 ? '+' : '') + H.hand }) : '') + '.');
  const nud = E('span', 'nudge'); for (const [lab, d] of [[tt('earlier'), -1], [tt('later'), 1]]) { const b = E('button', 'btn link', lab); b.type = 'button'; b.onclick = () => { H.hand += d; onChange && onChange(); }; nud.appendChild(b); } if (H.hand) { const b = E('button', 'btn link', tt('auto')); b.type = 'button'; b.onclick = () => { H.hand = 0; onChange && onChange(); }; nud.appendChild(b); }
  al.appendChild(nud); box.appendChild(al);
  const list = E('ol', 'hllist'), player = E('div', 'rclip'); H.clips.forEach((c, i) => { const li = E('li'), b = E('button', 'btn', '▶ ' + tt('play')); b.type = 'button';
    li.append(E('strong', null, '★ ' + clock(c.mark)), document.createTextNode(' · ' + (c.shots ? tt('rally', { n: c.shots }) : tt('noRally')) + ' '), b); b.onclick = () => play(player, url(), c); list.appendChild(li); });
  box.append(list, player); }
function play(host, src, c) { host.innerHTML = ''; if (!src) return; const v = document.createElement('video'); v.src = src; v.controls = true; v.muted = true; v.playsInline = true; let loop = true, own = false; const jump = () => { own = true; v.currentTime = c.a; };
  v.addEventListener('loadedmetadata', () => { jump(); v.play().catch(() => {}); }); v.addEventListener('seeking', () => { if (own) own = false; else loop = false; }); v.addEventListener('timeupdate', () => { if (loop && !v.seeking && v.currentTime >= c.b) jump(); }); // stops looping once the viewer scrubs
  host.appendChild(v); host.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
export const hlFiltLabel = () => tt('filt'), hlRowLabel = () => tt('watch');
