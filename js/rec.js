// Baseline recorder (rec.html): records a tennis session on any phone browser, with the settings that matter
// for the analysis (lens, resolution, frame rate, bitrate, raw sound), a big highlight button, optional point
// buttons, and a time file ("<video>.baseline.json", format baseline-rec v1) so marks from a watch line up with
// the video later. Video goes to this site's private storage piece by piece (rec-worker.js), or straight into a
// folder the user picks where the browser allows it (Chrome/Edge on a computer).
import { finalize } from './fmp4.js';
import { createLive } from './rec-live.js';
const D = {
  startTitle: ['Gravar para o Baseline', 'Record for Baseline'],
  startSub: ['Escolha lente, resolução e quadros por segundo, marque os melhores momentos com um toque e leve o vídeo direto para a análise. O vídeo fica no seu aparelho.', 'Pick the lens, resolution and frame rate, mark the best moments with one tap and take the video straight to the analysis. The video stays on your device.'],
  startBtn: ['Abrir a câmera', 'Open the camera'], toApp: ['Voltar para a análise', 'Back to the analysis'],
  camFail: ['Não consegui abrir a câmera: {e}. Confira a permissão de câmera e microfone para este site.', 'Could not open the camera: {e}. Check the camera and microphone permission for this site.'],
  noRec: ['Este navegador não grava vídeo (MediaRecorder). Use Safari no iPhone ou Chrome no Android.', 'This browser cannot record video (MediaRecorder). Use Safari on iPhone or Chrome on Android.'],
  library: ['Gravações', 'Recordings'], settings: ['Ajustes', 'Settings'], close: ['Fechar', 'Close'],
  highlight: ['Destaque', 'Highlight'], dim: ['Escurecer', 'Dim'], dimBack: ['Toque duas vezes fora do botão para voltar', 'Double-tap outside the button to come back'],
  ptMe: ['Meu ponto', 'My point'], ptOpp: ['Ponto dele', 'Their point'], undo: ['Desfazer', 'Undo'],
  rotate: ['Gire o celular na horizontal: a quadra inteira cabe melhor.', 'Turn the phone sideways: the whole court fits better.'],
  guideNear: ['sua linha de fundo', 'your baseline'], guideFar: ['linha de fundo do outro lado', 'far baseline'],
  lens: ['Lente', 'Lens'], res: ['Resolução', 'Resolution'], fps: ['Quadros por segundo', 'Frames per second'], quality: ['Qualidade (taxa de bits)', 'Quality (bitrate)'],
  qNormal: ['Normal', 'Normal'], qHigh: ['Alta (recomendada)', 'High (recommended)'], qMax: ['Máxima', 'Maximum'],
  dest: ['Onde salvar', 'Where to save'], destLocal: ['No aparelho', 'On this device'],
  destLocalD: ['Grava no armazenamento do navegador. No fim, "Salvar em Arquivos" leva para o celular, o iCloud ou um SSD ligado ao celular.', 'Records into the browser storage. At the end, "Save to Files" takes it to the phone, iCloud or an SSD plugged into the phone.'],
  destExt: ['Direto numa pasta (SSD, pendrive)', 'Straight into a folder (SSD, USB drive)'],
  destExtOk: ['Escolha a pasta uma vez; o vídeo e o arquivo de tempo vão para lá.', 'Pick the folder once; the video and the time file go there.'],
  destExtNo: ['Este navegador não deixa um site gravar numa pasta (iPhone e Android não deixam). Grave no aparelho e use "Salvar em Arquivos" no fim, escolhendo o SSD. Para gravar direto no SSD no iPhone, use o app Baseline para iOS.', 'This browser does not let a site write into a folder (iPhone and Android do not). Record on the device and use "Save to Files" at the end, choosing the SSD. To record straight onto the SSD on iPhone, use the Baseline iOS app.'],
  pickFolder: ['Escolher pasta', 'Pick folder'], folderIs: ['Pasta: {n}', 'Folder: {n}'],
  optGuide: ['Guia da quadra', 'Court guide'], optGuideD: ['Contorno para enquadrar a quadra inteira, de trás da linha de fundo.', 'Outline to frame the whole court from behind the baseline.'],
  optLevel: ['Nível', 'Level'], optLevelD: ['Linha que fica verde quando o celular está reto.', 'A line that turns green when the phone is level.'],
  optPts: ['Botões de ponto', 'Point buttons'], optPtsD: ['Marque quem ganhou cada ponto. Ajuda a separar os pontos na análise.', 'Mark who won each point. Helps split the points in the analysis.'],
  optLock: ['Travar foco, exposição e cor', 'Lock focus, exposure and colour'], optLockD: ['Evita que a câmera mude o brilho e a cor no meio do jogo (a cor da bola fica constante).', 'Stops the camera changing brightness and colour mid-match (the ball keeps one colour).'],
  capsLine: ['Esta câmera: até {w}×{h}, até {f} quadros/s.', 'This camera: up to {w}×{h}, up to {f} frames/s.'],
  tipsTitle: ['Como gravar para ter um bom resultado', 'How to record for a good result'],
  tips: ['Celular fixo (tripé ou preso na grade), atrás da linha de fundo e o mais alto possível: 3 m ou mais.|Na horizontal, com as duas linhas de fundo no quadro (use o guia).|60 quadros por segundo. 30 serve, mas o efeito fica impreciso.|Lente normal (1×) ou grande-angular (0,5×) se a quadra não couber; evite zoom digital.|Não bloqueie a tela nem troque de app durante a gravação: o navegador para a câmera. Use "Escurecer" para poupar bateria.|Plugue o celular num carregador ou power bank em jogos longos.', 'Phone fixed (tripod or clipped to the fence), behind the baseline and as high as you can: 3 m or more.|Landscape, with both baselines in frame (use the guide).|60 frames per second. 30 works, but spin is imprecise.|Normal lens (1×), or ultra wide (0.5×) if the court does not fit; avoid digital zoom.|Do not lock the screen or switch apps while recording: the browser stops the camera. Use "Dim" to save battery.|Plug the phone into a charger or power bank for long matches.'],
  libHint: ['Os vídeos ficam guardados neste navegador até você apagar. Salve no Arquivos (ou no SSD) e apague daqui para liberar espaço.', 'Videos stay in this browser until you delete them. Save them to Files (or the SSD) and delete them here to free space.'],
  libEmpty: ['Nenhuma gravação ainda.', 'No recordings yet.'],
  save: ['Salvar em Arquivos / SSD', 'Save to Files / SSD'], download: ['Baixar vídeo', 'Download video'], dlTime: ['Baixar arquivo de tempo', 'Download time file'],
  analyze: ['Analisar no Baseline', 'Analyze in Baseline'], del: ['Apagar', 'Delete'], delSure: ['Apagar mesmo?', 'Really delete?'],
  recLine: ['{d} · {dur} · {mb} · {n} destaques', '{d} · {dur} · {mb} · {n} highlights'], watchN: [' · {n} do relógio', ' · {n} from the watch'],
  broken: ['Interrompida (aba fechada ou travou). O vídeo vai até onde foi gravado.', 'Interrupted (tab closed or crashed). The video runs up to where it was recorded.'],
  spaceLine: ['Espaço livre para este site: {gb} GB, cerca de {min} de vídeo nesta configuração.', 'Free space for this site: {gb} GB, about {min} of video at these settings.'],
  savedLocal: ['Gravação salva. Abra "Gravações" para salvar no Arquivos ou analisar.', 'Recording saved. Open "Recordings" to save it to Files or analyze it.'],
  savedFolder: ['Gravação salva na pasta {n}.', 'Recording saved in folder {n}.'],
  memWarn: ['Este navegador não tem armazenamento para gravações longas: o vídeo fica na memória. Grave no máximo uns 10 minutos.', 'This browser has no storage for long recordings: the video is kept in memory. Record about 10 minutes at most.'],
  noWake: ['Atenção: não consegui manter a tela acesa. Se a tela apagar, o iPhone para a câmera. Desligue o Modo Pouca Energia ou ponha Bloqueio Automático em Nunca.', 'Warning: could not keep the screen on. If the screen locks, the phone stops the camera. Turn off Low Power Mode or set Auto-Lock to Never.'],
  flip: ['Virar', 'Flip'], camFront: ['Câmera frontal', 'Front camera'], camBack: ['Câmera traseira', 'Back camera'],
  hidden: ['A tela foi bloqueada ou você saiu do app: a câmera pode ter parado nesse trecho.', 'The screen was locked or you left the app: the camera may have stopped for that part.'],
  ended: ['A câmera parou (outro app usou a câmera?). A gravação foi salva até aqui.', 'The camera stopped (another app took it?). The recording was saved up to here.'],
  full: ['Espaço acabando: a gravação foi encerrada e salva.', 'Running out of space: the recording was stopped and saved.'],
  hlToast: ['Destaque {n} marcado', 'Highlight {n} marked'], undone: ['Última marca desfeita', 'Last mark undone'],
  writeErr: ['Erro ao gravar no armazenamento: {e}. A gravação foi encerrada.', 'Error writing to storage: {e}. The recording was stopped.'],
  shareNo: ['Este navegador não compartilha arquivos. Use "Baixar vídeo".', 'This browser cannot share files. Use "Download video".'],
  levelPerm: ['Permita o acesso ao movimento para ver o nível.', 'Allow motion access to see the level.'],
  free: ['livres', 'free'], battery: ['bateria', 'battery'],
  optLive: ['Ao vivo (experimental)', 'Live (experimental)'], optLiveD: ['Analisa enquanto grava: a cada rali mostra quantas bolas, se foi winner, velocidade e efeito da última bola, e manda para o relógio. Gasta mais bateria e esquenta o celular.', 'Analyses while recording: after each rally shows how many balls, whether it was a winner, speed and spin of the last ball, and sends it to the watch. Uses more battery and warms the phone.'],
  liveMode: ['O que vai gravar', 'What you are recording'], modeMatch: ['Jogo', 'Match'], modeCoach: ['Aula ou bate-bola', 'Lesson or rally practice'], liveFind: ['Procurar a quadra de novo', 'Look for the court again'],
  liveLooking: ['Procurando a quadra na imagem…', 'Looking for the court in the picture…'], liveFound: ['Quadra encontrada ({n} linhas, em verde). Pode gravar.', 'Court found ({n} lines, in green). You can record.'],
  liveNone: ['Não achei a quadra. Enquadre as duas linhas de fundo, com o celular firme, e procure de novo.', 'Could not find the court. Frame both baselines, with the phone steady, and look again.'],
  liveOff: ['Ao vivo desligado: a quadra não foi encontrada.', 'Live is off: the court was not found.'],
  rallyH: ['Rali de {n} bolas', 'Rally of {n} balls'], serveH: ['Saque', 'Serve'], winMe: ['winner seu', 'your winner'], winOpp: ['winner dele', 'their winner'], errMe: ['erro seu', 'your error'], errOpp: ['erro dele', 'their error'],
  lastBall: ['última: {v} km/h', 'last: {v} km/h'], spin_top: ['topspin', 'topspin'], spin_slice: ['slice', 'slice'], spin_flat: ['chapada', 'flat'],
  res_in: ['dentro', 'in'], res_net: ['na rede', 'in the net'], res_long: ['longa', 'long'], res_wide: ['fora na lateral', 'wide'], res_out: ['fora', 'out'],
  liveStat: ['ao vivo {f} q/s', 'live {f} fps'], liveSignIn: ['Entrar com Google (para mandar ao relógio)', 'Sign in with Google (to send to the watch)'],
};
let lang; try { lang = localStorage.getItem('baseline-lang'); } catch (e) {}
if (lang !== 'pt' && lang !== 'en') lang = (navigator.language || 'pt').toLowerCase().startsWith('pt') ? 'pt' : 'en';
const t = (k, v) => { const e = D[k]; let s = e ? e[lang === 'pt' ? 0 : 1] : k; if (v) for (const q in v) s = s.split('{' + q + '}').join(v[q]); return s; };
function apply() { document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en'; document.title = lang === 'pt' ? 'Baseline — gravador' : 'Baseline — recorder';
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  document.querySelectorAll('[data-i18n-list]').forEach(el => { el.innerHTML = ''; t(el.dataset.i18nList).split('|').forEach(s => { const li = document.createElement('li'); li.textContent = s; el.appendChild(li); }); });
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang))); destText(); info(); }
document.querySelectorAll('[data-lang]').forEach(b => { b.onclick = () => { lang = b.dataset.lang; try { localStorage.setItem('baseline-lang', lang); } catch (e) {} apply(); if (!$('lib').hidden) renderLib(); }; });

const $ = id => document.getElementById(id);
const pv = $('pv');
const RES = { 480: [854, 480], 720: [1280, 720], 1080: [1920, 1080], 1440: [2560, 1440], 2160: [3840, 2160] };
const S = { stream: null, track: null, caps: null, rec: null, cur: null, sink: null, opfs: null, dirHandle: null, wake: null, timer: null, lastHidden: 0, chain: Promise.resolve() };
const cfg = Object.assign({ res: '1080', fps: '60', q: '0.14', dest: 'local', guide: true, level: false, pts: false, lock: false, lens: '', facing: 'environment', live: false, liveMode: 'match' }, (() => { try { return JSON.parse(localStorage.getItem('baseline.rec') || '{}'); } catch (e) { return {}; } })());
const saveCfg = () => { try { localStorage.setItem('baseline.rec', JSON.stringify(cfg)); } catch (e) {} };
window.__rec = S; // for tests
Object.defineProperty(S, 'live', { get: () => live });

function toast(s, ms = 2600) { const el = $('toast'); el.textContent = s; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), ms); }
const fmtDur = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const fmtMin = min => min >= 90 ? (lang === 'pt' ? (Math.round(min / 6) / 10).toLocaleString('pt-BR') + ' h' : (Math.round(min / 6) / 10) + ' h') : Math.max(0, Math.round(min)) + ' min';
const two = n => String(n).padStart(2, '0');
const stamp = d => d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '-' + two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds());
const devName = () => { const u = navigator.userAgent; const m = u.match(/\(([^)]+)\)/); return /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? ((m && m[1].split(';').map(s => s.trim()).find(s => /Build|^[A-Z0-9-]{4,}$|SM-|Pixel/.test(s))) || 'Android') : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'browser'; };

// ---------- storage: private site storage via the worker, a picked folder, or memory as a last resort
function workerSink() { const w = new Worker(new URL('./rec-worker.js', import.meta.url), { type: 'module' }); let id = 0; const wait = new Map();
  w.onmessage = e => { const p = wait.get(e.data.id); if (!p) return; wait.delete(e.data.id); e.data.ok ? p.res(e.data) : p.rej(new Error(e.data.err)); };
  w.onerror = e => { for (const p of wait.values()) p.rej(new Error(e.message || 'worker error')); wait.clear(); };
  const call = (m, tr) => new Promise((res, rej) => { m.id = ++id; wait.set(m.id, { res, rej }); w.postMessage(m, tr || []); });
  return { kind: 'opfs', open: name => call({ op: 'open', name }), append: (buf, flush) => call({ op: 'append', buf, flush }, [buf]), close: () => call({ op: 'close' }), json: (name, text) => call({ op: 'json', name, text }), finalize: (startMs, name) => call({ op: 'finalize', startMs, name }).then(r => r.dur), undo: name => call({ op: 'undo', name }).then(r => r.undone) }; }
function dirSink(dh) { let wr = null, cur = null;
  return { kind: 'dir', name: dh.name, open: async name => { cur = name; wr = await (await dh.getFileHandle(name, { create: true })).createWritable(); },
    finalize: async startMs => { if (wr) { await wr.close(); wr = null; } const fh = await dh.getFileHandle(cur), f = await fh.getFile(); const r = await finalize(async (o, n) => new Uint8Array(await f.slice(o, o + n).arrayBuffer()), f.size, { startMs }); if (!r) return null;
      const w = await fh.createWritable({ keepExistingData: true }); for (const p of r.patches) await w.write({ type: 'write', position: p.at, data: p.bytes }); await w.truncate(r.at); await w.write({ type: 'write', position: r.at, data: r.append }); await w.close(); return r.duration; }, append: buf => wr.write(buf), close: async () => { if (wr) { await wr.close(); wr = null; } },
    json: async (name, text) => { const w = await (await dh.getFileHandle(name, { create: true })).createWritable(); await w.write(text); await w.close(); } }; }
const MEM = new Map();
function memSink() { let parts = null, nm = null; return { kind: 'mem', open: name => { parts = []; nm = name; }, append: buf => { parts.push(buf); },
    finalize: async startMs => { const all = new Uint8Array(await new Blob(parts).arrayBuffer()); const r = await finalize((o, n) => all.subarray(o, o + n), all.length, { startMs }); if (!r) return null; for (const p of r.patches) all.set(p.bytes, p.at); parts = [all.subarray(0, r.at), r.append]; return r.duration; }, close: () => { if (parts) MEM.set(nm, new File(parts, nm, { type: S.cur ? S.cur.mime.split(';')[0] : 'video/mp4' })); parts = null; }, json: (name, text) => { MEM.set(name, new File([text], name, { type: 'application/json' })); } }; }
async function opfsDir() { return (await navigator.storage.getDirectory()).getDirectoryHandle('rec', { create: true }); }
async function probeOpfs() { try { if (!navigator.storage || !navigator.storage.getDirectory || !window.Worker) return null; const s = workerSink(); await s.open('.probe'); await s.append(new Uint8Array([1, 2, 3]).buffer, true); await s.close(); try { await (await opfsDir()).removeEntry('.probe'); } catch (e) {} return s; } catch (e) { console.warn('OPFS not usable', e); return null; } }
// the picked folder is remembered (IndexedDB keeps the handle), so the SSD is chosen once
function idb(op, val) { return new Promise(res => { try { const r = indexedDB.open('baseline-rec', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { const tx = r.result.transaction('kv', op ? 'readwrite' : 'readonly'), st = tx.objectStore('kv'); const q = op ? st.put(val, 'dir') : st.get('dir'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }; r.onerror = () => res(null); } catch (e) { res(null); } }); }
const canPick = () => typeof window.showDirectoryPicker === 'function';

// ---------- camera
function pickMime() { const forced = new URLSearchParams(location.search).get('mime'); /* tests */ if (forced) return forced; const c = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1.4d0033,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of c) try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} return ''; }
async function openCam() { if (S.stream) S.stream.getTracks().forEach(k => k.stop()); const [w, h] = RES[cfg.res] || RES[1080];
  const v = { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: +cfg.fps } }; if (cfg.lens) v.deviceId = { exact: cfg.lens }; else v.facingMode = { ideal: cfg.facing === 'user' ? 'user' : 'environment' };
  const a = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }; // the racket's crack is read from the sound track: no voice processing
  let st; try { st = await navigator.mediaDevices.getUserMedia({ video: v, audio: a }); } catch (e) { if (cfg.lens && /Overconstrained|NotFound/.test(e.name)) { cfg.lens = ''; return openCam(); } try { st = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }); } catch (e2) { throw e; } }
  S.stream = st; S.track = st.getVideoTracks()[0]; S.caps = S.track.getCapabilities ? S.track.getCapabilities() : null; pv.srcObject = st; try { await pv.play(); } catch (e) {}
  S.track.addEventListener('ended', () => { if (S.rec && S.rec.state !== 'inactive') { toast(t('ended'), 6000); stopRec(); } });
  if (cfg.lock) lock(true); await fillLenses(); fillModes(); info(); if (live) { live.dispose(); live = null; drawCourt(null); } if (cfg.live) setTimeout(liveCourt, 1500); }
async function fillLenses() { const sel = $('lens'); sel.innerHTML = ''; let cams = []; try { cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch (e) {}
  const curId = S.track && S.track.getSettings().deviceId; for (const d of cams) { const o = document.createElement('option'); o.value = d.deviceId; o.textContent = d.label || ('Camera ' + (sel.length + 1)); if (d.deviceId === curId) o.selected = true; sel.appendChild(o); } sel.disabled = cams.length < 2; }
function fillModes() { const c = S.caps || {}, wmax = c.width && c.width.max, hmax = c.height && c.height.max, fmax = c.frameRate && c.frameRate.max; const long = Math.max(wmax || 0, hmax || 0), short = Math.min(wmax || 0, hmax || 0);
  const rs = $('res'); rs.innerHTML = ''; for (const k of Object.keys(RES)) { const [w, h] = RES[k]; if (long && (w > long || h > short)) continue; const o = document.createElement('option'); o.value = k; o.textContent = (k === '2160' ? '4K' : k + 'p') + ' (' + w + '×' + h + ')'; rs.appendChild(o); }
  if (![...rs.options].some(o => o.value === cfg.res)) cfg.res = rs.options.length ? rs.options[rs.options.length - 1].value : '1080'; rs.value = cfg.res;
  const fs = $('fps'); fs.innerHTML = ''; const fl = [24, 25, 30, 50, 60, 120, 240].filter(f => fmax ? f <= fmax + 0.5 : f <= 60); if (!fl.length) fl.push(Math.round(fmax || 30)); for (const f of fl) { const o = document.createElement('option'); o.value = String(f); o.textContent = f + (f === 60 ? (lang === 'pt' ? ' (recomendado)' : ' (recommended)') : ''); fs.appendChild(o); }
  if (![...fs.options].some(o => o.value === cfg.fps)) cfg.fps = fs.options.length ? fs.options[fs.options.length - 1].value : '30'; fs.value = cfg.fps; $('q').value = cfg.q;
  $('caps').textContent = wmax ? t('capsLine', { w: long, h: short, f: Math.round(fmax || 0) }) : '';
  const lk = c.whiteBalanceMode || c.exposureMode || c.focusMode; $('optLockL').hidden = !lk; }
async function lock(on) { if (!S.track || !S.caps) return; const c = S.caps, s = S.track.getSettings(), adv = {};
  const has = (k, m) => Array.isArray(c[k]) && c[k].includes(m);
  if (on) { if (has('focusMode', 'manual') && s.focusDistance != null) Object.assign(adv, { focusMode: 'manual', focusDistance: s.focusDistance }); if (has('exposureMode', 'manual') && s.exposureTime != null) Object.assign(adv, { exposureMode: 'manual', exposureTime: s.exposureTime }); if (has('whiteBalanceMode', 'manual')) Object.assign(adv, { whiteBalanceMode: 'manual' }); }
  else for (const k of ['focusMode', 'exposureMode', 'whiteBalanceMode']) if (has(k, 'continuous')) adv[k] = 'continuous';
  try { await S.track.applyConstraints({ advanced: [adv] }); } catch (e) { console.warn('lock', e); } }

let spaceInfo = null, batt = null;
async function refreshSpace() { try { const e = await navigator.storage.estimate(); spaceInfo = Math.max(0, e.quota - e.usage); } catch (e) { spaceInfo = null; } info(); return spaceInfo; }
function bps() { const s = S.track ? S.track.getSettings() : {}; const [w, h] = RES[cfg.res] || RES[1080]; const px = (s.width || w) * (s.height || h) * (s.frameRate || +cfg.fps); return Math.round(Math.min(80e6, Math.max(2e6, px * +cfg.q))); }
function fitGuide() { const g = $('guide'), vw = pv.videoWidth, vh = pv.videoHeight; if (!vw || !vh) return; const W = innerWidth, H = innerHeight, k = Math.min(W / vw, H / vh), w = vw * k, h = vh * k;
  const st = { left: (W - w) / 2 + 'px', top: (H - h) / 2 + 'px', width: w + 'px', height: h + 'px' }; Object.assign(g.style, st); Object.assign($('found').style, st); }
pv.addEventListener('loadedmetadata', fitGuide); pv.addEventListener('resize', fitGuide); addEventListener('resize', fitGuide);
function info() { const el = $('info'); if (!el) return; const s = S.track ? S.track.getSettings() : null; if (!s) { el.textContent = ''; return; } const parts = [s.width + '×' + s.height, Math.round(s.frameRate || 0) + ' fps', Math.round(bps() / 1e6) + ' Mb/s'];
  if (spaceInfo != null && S.sink && S.sink.kind === 'opfs') parts.push('~' + fmtMin(spaceInfo * 8 / bps() / 60) + ' ' + t('free')); if (batt) parts.push(t('battery') + ' ' + Math.round(batt.level * 100) + '%' + (batt.charging ? ' ⚡' : ''));
  if (liveStat && live && live.running) parts.push(t('liveStat', { f: liveStat.fps }) + (liveStat.ms ? ' · ' + liveStat.ms + ' ms' : '') + (liveStat.error ? ' · ' + liveStat.error : '')); el.textContent = parts.join(' · '); $('rotate').hidden = !(innerHeight > innerWidth && !(S.rec && S.rec.state === 'recording')); }

// ---------- recording
function sidecar(c) { return { format: 'baseline-rec', v: 1, file: c.name, startMs: c.startMs, durationMs: c.durationMs == null ? null : c.durationMs, fps: c.fps, width: c.w, height: c.h, tzOffsetMin: -new Date(c.startMs).getTimezoneOffset(), device: devName(), app: 'web', mime: c.mime, bitrate: c.bps, lens: c.lens, gaps: c.gaps, source: 'phone', marks: c.marks, ...(c.live ? { live: c.live } : {}) }; }
const jsonName = n => n.replace(/\.[^.]+$/, '') + '.baseline.json';
function writeSide(c) { if (!c || !c.sink || !c.opened) return Promise.resolve(); return c.sink.json(jsonName(c.name), JSON.stringify(sidecar(c), null, 1)).catch(e => console.warn('sidecar', e)); }
let sideT = 0; const writeSideSoon = () => { clearTimeout(sideT); sideT = setTimeout(() => writeSide(S.cur), 800); };

async function startRec() { if (!window.MediaRecorder) { toast(t('noRec'), 6000); return; } if (!S.stream) return;
  let sink = S.opfs || memSink(); if (cfg.dest === 'pick' && canPick()) { const dh = await folderHandle(true); if (dh) sink = dirSink(dh); }
  if (sink.kind === 'mem') toast(t('memWarn'), 6000);
  const mime = pickMime(), s = S.track.getSettings(), b = bps(); const opts = { videoBitsPerSecond: b, audioBitsPerSecond: 128000, videoKeyFrameIntervalDuration: 1000 }; /* a key picture every second: a crash loses at most about a second, and the analysis can jump anywhere */ if (mime) opts.mimeType = mime;
  let rec; try { rec = new MediaRecorder(S.stream, opts); } catch (e) { console.warn('recorder options refused', opts, e); rec = new MediaRecorder(S.stream); }
  const c = S.cur = { sink, rec, mime: rec.mimeType || mime || 'video/mp4', bps: b, fps: Math.round((s.frameRate || +cfg.fps) * 100) / 100, w: s.width, h: s.height, lens: (S.track.label || '').slice(0, 60), marks: [], gaps: [], startMs: null, bytes: 0, opened: false, failed: false, name: null };
  rec.onstart = ev => { const now = Date.now(), ts = performance.timeOrigin + ev.timeStamp; c.startMs = Math.round(Math.abs(ts - now) < 5000 ? ts : now); if (cfg.live && live && live.court) live.start({ mode: cfg.liveMode, epoch0: c.startMs }).catch(e => { console.warn('live', e); toast(t('liveOff'), 5000); }); };
  rec.ondataavailable = e => { if (!e.data || !e.data.size) return; const blob = e.data; S.chain = S.chain.then(async () => { if (c.failed) return; const buf = await blob.arrayBuffer(); if (!c.opened) { if (!c.startMs) c.startMs = Date.now(); const u = new Uint8Array(buf, 0, Math.min(4, buf.byteLength)); const webm = u[0] === 0x1a && u[1] === 0x45 && u[2] === 0xdf && u[3] === 0xa3; /* the container actually written (a browser may fall back from the one asked for) */ c.mime = rec.mimeType || c.mime; if (webm && !/webm/.test(c.mime)) c.mime = 'video/webm'; c.name = 'baseline-' + stamp(new Date(c.startMs)) + '_bl' + c.startMs + '.' + (webm ? 'webm' : 'mp4'); await sink.open(c.name); c.opened = true; await writeSide(c); }
      c.bytes += buf.byteLength; await sink.append(buf, true); }).catch(err => { if (c.failed) return; c.failed = true; console.error(err); toast(t('writeErr', { e: err.message }), 8000); try { rec.stop(); } catch (e) {} }); };
  c.n = 0; c.done = new Promise(res => { rec.onstop = ev => { c.stopMs = Date.now(); res(); }; });
  rec.start(1000); setUI(true); wakeOn(); S.timer = setInterval(tick, 500); tick();
  S.spaceT = setInterval(async () => { if (sink.kind !== 'opfs') return; const f = await refreshSpace(); if (f != null && f < 400e6) { toast(t('full'), 8000); stopRec(); } }, 20000); refreshSpace(); }
async function stopRec() { const c = S.cur; if (!c || c.stopping) return; c.stopping = true; if (live) live.stop(); clearInterval(S.timer); clearInterval(S.spaceT); try { if (c.rec.state !== 'inactive') c.rec.stop(); } catch (e) {} await c.done; await S.chain;
  c.durationMs = c.startMs ? c.stopMs - c.startMs : null; if (c.opened) { const wall = c.durationMs; let fin = false; try { const d = await c.sink.finalize(c.startMs); if (d) { c.durationMs = Math.round(d * 1000); fin = true; } } catch (e) { console.warn('finalize', e); } mergeWatch(c); await writeSide(c); await c.sink.close().catch(e => console.warn(e));
    // safety net: the finished file must open and seek in this browser's own player; if it does not, the recording goes back exactly as the camera wrote it
    if (fin && c.sink.undo && !(await playable(c.name, wall))) { console.warn('finalized file did not play: undoing'); try { await c.sink.undo(c.name); c.durationMs = wall; c.finalizeUndone = true; await writeSide(c); } catch (e) { console.warn('undo', e); } } }
  setUI(false); wakeOff(); S.cur = null; S.last = c; toast(c.sink.kind === 'dir' ? t('savedFolder', { n: c.sink.name }) : t('savedLocal'), 5000); refreshSpace(); }
async function playable(name, wallMs) { let url = null; const v = document.createElement('video'); v.muted = true; v.preload = 'metadata'; v.playsInline = true;
  const ev = (type, ms) => new Promise(res => { const tm = setTimeout(() => res('timeout'), ms); const f = e => { clearTimeout(tm); v.removeEventListener(type, f); v.removeEventListener('error', f); res(e.type); }; v.addEventListener(type, f); v.addEventListener('error', f); });
  try { const f = await (await (await opfsDir()).getFileHandle(name)).getFile(); url = URL.createObjectURL(f); let p = ev('loadedmetadata', 15000); v.src = url; const r1 = await p; if (r1 === 'timeout') return true; /* no answer is not proof of damage */ if (r1 !== 'loadedmetadata') return false;
    const d = v.duration; if (!isFinite(d) || d <= 0) return false; if (wallMs && Math.abs(d * 1000 - wallMs) > Math.max(5000, wallMs * 0.15)) return false;
    p = ev('seeked', 15000); v.currentTime = d * 0.9; const r2 = await p; return r2 !== 'error'; } catch (e) { console.warn('check', e); return true; } finally { v.removeAttribute('src'); try { v.load(); } catch (e) {} if (url) URL.revokeObjectURL(url); } }
function tick() { const c = S.cur; const ms = c && c.startMs ? Date.now() - c.startMs : 0; $('clock').textContent = fmtDur(ms); $('dclock').textContent = fmtDur(ms); }
function setUI(on) { $('go').classList.toggle('on', on); $('go').setAttribute('aria-label', on ? 'Stop' : 'Rec'); $('recdot').hidden = !on; $('hl').hidden = !on; $('dim').hidden = !on; $('pts').hidden = !(on && cfg.pts); $('setBtn').hidden = on; $('libBtn').hidden = on; $('flip').hidden = on;
  $('hlN').textContent = '0'; $('ptMeN').textContent = '0'; $('ptOppN').textContent = '0'; if (!on) { $('dimmer').hidden = true; $('clock').textContent = '0:00'; } info(); }
$('go').onclick = async () => { const b = $('go'); b.disabled = true; try { if (S.cur) await stopRec(); else await startRec(); } finally { b.disabled = false; } };

// ---------- marks (same shape as the watch: { t: epoch ms, k: 'hl' | 'pt', w?: 'me' | 'opp' })
function mark(k, w) { const c = S.cur; if (!c) return; const m = { t: Date.now(), k }; if (w) m.w = w; c.marks.push(m); writeSideSoon(); try { navigator.vibrate && navigator.vibrate(40); } catch (e) {}
  const f = $('flash'); f.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on')));
  const n = c.marks.filter(q => q.k === 'hl').length; $('hlN').textContent = n; $('ptMeN').textContent = c.marks.filter(q => q.k === 'pt' && q.w === 'me').length; $('ptOppN').textContent = c.marks.filter(q => q.k === 'pt' && q.w === 'opp').length; if (k === 'hl') toast(t('hlToast', { n }), 1200); }
$('hl').onclick = () => mark('hl'); $('hl2').onclick = e => { e.stopPropagation(); mark('hl'); };
$('ptMe').onclick = () => mark('pt', 'me'); $('ptOpp').onclick = () => mark('pt', 'opp');
$('undo').onclick = () => { const c = S.cur; if (!c || !c.marks.length) return; c.marks.pop(); writeSideSoon(); $('hlN').textContent = c.marks.filter(q => q.k === 'hl').length; $('ptMeN').textContent = c.marks.filter(q => q.k === 'pt' && q.w === 'me').length; $('ptOppN').textContent = c.marks.filter(q => q.k === 'pt' && q.w === 'opp').length; toast(t('undone'), 1200); };
// a Bluetooth camera remote or a keyboard: Enter / space / H mark a highlight
addEventListener('keydown', e => { if (!S.cur || e.repeat) return; if (e.key === 'Enter' || e.key === ' ' || e.key === 'h' || e.key === 'H' || e.key === 'AudioVolumeUp') { e.preventDefault(); mark('hl'); } });
// marks that came from the watch (kept by the main app in localStorage 'baseline.marks') are copied into the time file when they fall inside the recording
function watchPool() { try { const a = JSON.parse(localStorage.getItem('baseline.marks') || '[]'); const sets = Array.isArray(a) ? a : [a]; const out = []; for (const s of sets) { const ms = s && Array.isArray(s.marks) ? s.marks : []; for (const m of ms) if (m && typeof m.t === 'number' && (m.k === 'hl' || m.k === 'pt')) out.push({ t: m.t, k: m.k, ...(m.w === 'me' || m.w === 'opp' ? { w: m.w } : {}), src: String((s && s.source) || 'watch').slice(0, 20) }); } return out; } catch (e) { return []; } }
function mergeWatch(c) { if (!c.startMs || !c.durationMs) return 0; const pool = watchPool(); let n = 0; const have = new Set(c.marks.map(m => m.k + Math.round(m.t / 300))); for (const m of pool) { if (m.t < c.startMs - 2000 || m.t > c.startMs + c.durationMs + 2000) continue; const key = m.k + Math.round(m.t / 300); if (have.has(key)) continue; have.add(key); c.marks.push(m); n++; } c.marks.sort((a, b) => a.t - b.t); return n; }

// ---------- dim screen, wake lock, interruptions
$('dim').onclick = () => { $('dimmer').hidden = false; };
{ let last = 0; $('dimmer').addEventListener('click', e => { if (e.target.closest('#hl2')) return; const n = Date.now(); if (n - last < 450) $('dimmer').hidden = true; last = n; }); }
// the screen must not lock while recording (iPhone stops the camera when it does): keep the lock, take it again if the system drops it, and say so when it cannot be had
async function wakeOn() { let ok = false; try { if (navigator.wakeLock) { S.wake = await navigator.wakeLock.request('screen'); ok = true; S.wake.addEventListener('release', () => { if (S.cur && !document.hidden) setTimeout(wakeOn, 300); }); } } catch (e) { console.warn('wake lock', e); }
  if (!ok && S.cur && !S.wakeWarned) { S.wakeWarned = true; toast(t('noWake'), 12000); } }
function wakeOff() { try { S.wake && S.wake.release(); } catch (e) {} S.wake = null; }
document.addEventListener('visibilitychange', () => { const c = S.cur; if (!c) return; if (document.hidden) S.lastHidden = Date.now(); else { if (S.lastHidden) { c.gaps.push([S.lastHidden, Date.now()]); writeSideSoon(); toast(t('hidden'), 6000); } S.lastHidden = 0; wakeOn(); } });
addEventListener('beforeunload', e => { if (S.cur) { e.preventDefault(); e.returnValue = ''; } });

// ---------- level (gravity from the motion sensor, turned to the screen's orientation)
let levelOn = false;
function onMotion(e) { const g = e.accelerationIncludingGravity; if (!g || g.x == null) return; const a = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180; const x = g.x * Math.cos(a) + g.y * Math.sin(a), y = -g.x * Math.sin(a) + g.y * Math.cos(a);
  if (Math.abs(y) < 1e-3) return; const deg = Math.atan(x / y) * 180 / Math.PI; const el = $('level'); $('levelBar').style.transform = 'rotate(' + (-deg).toFixed(1) + 'deg)'; el.classList.toggle('ok', Math.abs(deg) < 1); $('levelTxt').textContent = (Math.abs(deg) < 0.5 ? '0' : deg.toFixed(1)) + '°'; }
async function setLevel(on) { if (on && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') { try { if (await DeviceMotionEvent.requestPermission() !== 'granted') { toast(t('levelPerm')); on = false; } } catch (e) { toast(t('levelPerm')); on = false; } }
  levelOn = on; $('level').hidden = !on; removeEventListener('devicemotion', onMotion); if (on) addEventListener('devicemotion', onMotion); return on; }

// ---------- live mode
let live = null, liveStat = null;
function drawCourt(c) { const g = $('found'); g.innerHTML = ''; $('guide').style.display = !cfg.guide || c ? 'none' : ''; /* the real court replaces the outline */ if (!c) return; for (const l of c.lines) { const e = document.createElementNS('http://www.w3.org/2000/svg', 'line'); for (const k of ['x1', 'y1', 'x2', 'y2']) e.setAttribute(k, l[k].toFixed(2)); g.appendChild(e); } }
async function liveCourt() { if (!live) live = createLive(pv, { onStatus: st => { liveStat = st; info(); }, onRally }); $('liveMsg').textContent = t('liveLooking'); $('liveFind').disabled = true;
  try { const c = await live.findCourt(); drawCourt(c); $('liveMsg').textContent = c ? t('liveFound', { n: c.n }) : t('liveNone'); return !!c; } catch (e) { console.warn(e); $('liveMsg').textContent = t('liveNone'); return false; } finally { $('liveFind').disabled = false; } }
function pathSvg(r) { const g = $('rallyPath'), D = 5.485, L = 23.77; g.innerHTML = `<rect class="c" x="${-D}" y="0" width="${2 * D}" height="${L}"/><line class="n" x1="${-D - .5}" y1="${L / 2}" x2="${D + .5}" y2="${L / 2}"/>`;
  const p = r.last && r.last.path; if (!p || p.length < 2) return; const y = v => L - v; const pl = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); pl.setAttribute('class', 'p'); pl.setAttribute('points', p.map(q => q[0].toFixed(2) + ',' + y(q[1]).toFixed(2)).join(' ')); g.appendChild(pl);
  const e = p[p.length - 1], c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('class', 'l'); c.setAttribute('cx', e[0].toFixed(2)); c.setAttribute('cy', y(e[1]).toFixed(2)); c.setAttribute('r', '.6'); g.appendChild(c); }
let rallyT = 0;
function onRally(r) { const c = S.cur; if (c) { (c.live || (c.live = [])).push(r); writeSideSoon(); }
  const parts = []; if (r.winner === true) parts.push(t(r.by === 'me' ? 'winMe' : 'winOpp')); else if (r.winner === false) parts.push(t(r.by === 'me' ? 'errMe' : 'errOpp'));
  if (r.last) { let s = t('lastBall', { v: r.last.speedKmh }); if (r.last.spin) s += ' ' + t('spin_' + r.last.spin); if (r.last.rpm) s += ' ' + Math.abs(r.last.rpm) + ' rpm'; if (r.last.result) s += ', ' + t('res_' + r.last.result); parts.push(s); }
  $('rallyH').textContent = (r.serve && r.shots <= 1 ? t('serveH') : t('rallyH', { n: r.shots })); $('rallyL').textContent = parts.join(' · '); pathSvg(r); $('rally').hidden = false; clearTimeout(rallyT); rallyT = setTimeout(() => { $('rally').hidden = true; }, 9000);
  import('./live.js').then(m => m && typeof m.publishLive === 'function' && m.publishLive(r, c ? c.startMs : null)).catch(() => {}); /* to the watch, when the watch link is set up (live.js) */ }

// ---------- settings sheet
function destText() { const ok = canPick(); $('destExtD').textContent = ok ? t('destExtOk') : t('destExtNo'); $('destPickL').classList.toggle('off', !ok); $('destPickL').querySelector('input').disabled = !ok; const f = $('destFolder'); f.textContent = ''; if (ok && S.dirHandle) f.textContent = t('folderIs', { n: S.dirHandle.name }); }
async function folderHandle(ask) { let dh = S.dirHandle || await idb(false); if (dh && dh.queryPermission) { let p = await dh.queryPermission({ mode: 'readwrite' }); if (p !== 'granted' && ask) try { p = await dh.requestPermission({ mode: 'readwrite' }); } catch (e) {} if (p !== 'granted') dh = ask ? null : dh; }
  if (!dh && ask) { try { dh = await window.showDirectoryPicker({ id: 'baseline-rec', mode: 'readwrite', startIn: 'videos' }); await idb(true, dh); } catch (e) { return null; } } S.dirHandle = dh || null; destText(); return dh; }
$('setBtn').onclick = () => { $('set').hidden = false; destText(); if (cfg.live) watchLink(); };
$('setClose').onclick = () => { $('set').hidden = true; };
$('set').addEventListener('click', e => { if (e.target === $('set')) $('set').hidden = true; });
const reopen = async () => { saveCfg(); try { await openCam(); } catch (e) { toast(t('camFail', { e: e.message }), 6000); } };
$('lens').onchange = e => { cfg.lens = e.target.value; reopen(); };
// front / back in one tap (the front camera makes it easy to check the framing from the court)
$('flip').onclick = async () => { const s = S.track ? S.track.getSettings() : {}; const now = s.facingMode || cfg.facing || 'environment'; cfg.facing = now === 'user' ? 'environment' : 'user'; cfg.lens = ''; saveCfg(); const b = $('flip'); b.disabled = true; try { await reopen(); } finally { b.disabled = false; } toast(t(cfg.facing === 'user' ? 'camFront' : 'camBack'), 1500); };
$('res').onchange = e => { cfg.res = e.target.value; reopen(); };
$('fps').onchange = e => { cfg.fps = e.target.value; reopen(); };
$('q').onchange = e => { cfg.q = e.target.value; saveCfg(); info(); };
document.querySelectorAll('input[name=dest]').forEach(r => { r.checked = r.value === cfg.dest; r.onchange = async () => { cfg.dest = r.value; saveCfg(); if (r.value === 'pick') { const dh = await folderHandle(true); if (!dh) { cfg.dest = 'local'; document.querySelector('input[name=dest][value=local]').checked = true; saveCfg(); } } }; });
$('optGuide').checked = cfg.guide; $('guide').style.display = cfg.guide ? '' : 'none'; $('optGuide').onchange = e => { cfg.guide = e.target.checked; $('guide').style.display = cfg.guide && !$('found').children.length ? '' : 'none'; saveCfg(); };
$('optLevel').checked = cfg.level; $('optLevel').onchange = async e => { cfg.level = await setLevel(e.target.checked); e.target.checked = cfg.level; saveCfg(); };
$('optPts').checked = cfg.pts; $('optPts').onchange = e => { cfg.pts = e.target.checked; saveCfg(); $('pts').hidden = !(S.cur && cfg.pts); };
$('optLive').checked = cfg.live; $('liveBox').hidden = !cfg.live; $('liveMode').value = cfg.liveMode;
$('optLive').onchange = async e => { cfg.live = e.target.checked; $('liveBox').hidden = !cfg.live; saveCfg(); if (cfg.live) watchLink(); if (cfg.live && S.stream) await liveCourt(); if (!cfg.live) drawCourt(null); };
$('liveMode').onchange = e => { cfg.liveMode = e.target.value; saveCfg(); };
$('liveFind').onclick = () => liveCourt();
// the watch link: a key to paste into the Zepp app, and the Google sign-in the results are published under (live.js, cloud.js)
let cloudOn = false; async function watchLink() { const host = $('liveKey'); try { const L = await import('./live.js'), C = await import('./cloud.js'); const draw = () => { L.liveKeyUI(host); $('liveSignIn').hidden = !!C.currentUser() || !C.cloudConfigured(); };
    if (!cloudOn && C.cloudConfigured()) { cloudOn = true; $('liveSignIn').onclick = () => C.signIn().catch(e => toast(e.message, 5000)); await C.initCloud(draw); } draw(); } catch (e) { console.warn('watch link', e); } }
$('optLock').checked = cfg.lock; $('optLock').onchange = e => { cfg.lock = e.target.checked; saveCfg(); lock(cfg.lock); };

// ---------- recordings kept in this browser
async function listRecs() { const out = []; if (S.opfs) { try { const d = await opfsDir(); const files = new Map(); for await (const [n, h] of d.entries()) if (h.kind === 'file' && n[0] !== '.') files.set(n, h);
      for (const [n, h] of files) { if (/\.baseline\.json$/.test(n)) continue; const f = await h.getFile(); let side = null; const jh = files.get(jsonName(n)); if (jh) try { side = JSON.parse(await (await jh.getFile()).text()); } catch (e) {} out.push({ name: n, file: f, side, jh, where: 'opfs' }); } } catch (e) { console.warn(e); } }
  for (const [n, f] of MEM) if (!/\.baseline\.json$/.test(n)) { let side = null; const j = MEM.get(jsonName(n)); if (j) try { side = JSON.parse(await j.text()); } catch (e) {} out.push({ name: n, file: f, side, where: 'mem' }); }
  return out.sort((a, b) => ((b.side && b.side.startMs) || b.file.lastModified) - ((a.side && a.side.startMs) || a.file.lastModified)); }
async function sideFile(r) { const text = JSON.stringify(r.side, null, 1); return new File([text], jsonName(r.name), { type: 'application/json' }); }
function dl(file, name) { const u = URL.createObjectURL(file); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
async function renderLib() { const ul = $('recs'); ul.innerHTML = ''; const recs = await listRecs();
  if (!recs.length) { const li = document.createElement('li'); li.textContent = t('libEmpty'); ul.appendChild(li); }
  for (const r of recs) { const s = r.side; if (s && s.durationMs) { const c = { ...s, name: s.file, w: s.width, h: s.height, bps: s.bitrate, marks: s.marks || [] }; const before = c.marks.length; if (mergeWatch(c) && r.where === 'opfs') { s.marks = c.marks; await S.opfs.json(jsonName(r.name), JSON.stringify(s, null, 1)); } else if (c.marks.length !== before) s.marks = c.marks; }
    const li = document.createElement('li'); const h = document.createElement('h3'); h.textContent = r.name; li.appendChild(h);
    const p = document.createElement('p'); const when = new Date((s && s.startMs) || r.file.lastModified); const hl = s ? (s.marks || []).filter(m => m.k === 'hl').length : 0, wn = s ? (s.marks || []).filter(m => m.src).length : 0;
    p.textContent = t('recLine', { d: when.toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-US', { dateStyle: 'short', timeStyle: 'short' }), dur: s && s.durationMs ? fmtDur(s.durationMs) : '?', mb: (r.file.size / 1e9 >= 1 ? (r.file.size / 1e9).toFixed(1) + ' GB' : Math.round(r.file.size / 1e6) + ' MB'), n: hl }) + (wn ? t('watchN', { n: wn }) : ''); li.appendChild(p);
    if (s && !s.durationMs && !(S.cur && S.cur.name === r.name) && r.where === 'opfs' && !s.recovered) { try { const d = await S.opfs.finalize(s.startMs, r.name); s.recovered = true; if (d) s.durationMs = Math.round(d * 1000); await S.opfs.json(jsonName(r.name), JSON.stringify(s, null, 1)); r.file = await (await (await opfsDir()).getFileHandle(r.name)).getFile(); } catch (e) { console.warn('repair', e); } }
    if (s && (s.recovered || !s.durationMs) && !(S.cur && S.cur.name === r.name)) { const w = document.createElement('p'); w.className = 'warn'; w.textContent = t('broken'); li.appendChild(w); }
    const row = document.createElement('div'); row.className = 'row'; const btn = (k, fn, cls) => { const b = document.createElement('button'); b.className = 'btn' + (cls ? ' ' + cls : ''); b.textContent = t(k); b.onclick = fn; row.appendChild(b); return b; };
    btn('save', async () => { const files = [r.file]; if (s) files.push(await sideFile(r)); try { if (navigator.canShare && navigator.canShare({ files })) await navigator.share({ files }); else toast(t('shareNo'), 5000); } catch (e) { if (e.name !== 'AbortError') toast(e.message, 5000); } }, 'primary');
    btn('download', () => dl(r.file, r.name)); if (s) btn('dlTime', async () => dl(await sideFile(r), jsonName(r.name)));
    if (r.where === 'opfs') btn('analyze', () => { location.href = './?rec=' + encodeURIComponent(r.name); });
    const del = btn('del', async () => { if (!del.dataset.sure) { del.dataset.sure = '1'; del.textContent = t('delSure'); setTimeout(() => { delete del.dataset.sure; del.textContent = t('del'); }, 4000); return; }
      if (r.where === 'mem') { MEM.delete(r.name); MEM.delete(jsonName(r.name)); } else { const d = await opfsDir(); await d.removeEntry(r.name).catch(() => {}); await d.removeEntry(jsonName(r.name)).catch(() => {}); } renderLib(); refreshSpace(); });
    li.appendChild(row); ul.appendChild(li); }
  const f = await refreshSpace(); $('space').textContent = f != null && S.opfs ? t('spaceLine', { gb: (f / 1e9).toFixed(1), min: fmtMin(f * 8 / bps() / 60) }) : ''; }
$('libBtn').onclick = () => { $('lib').hidden = false; renderLib(); };
$('libClose').onclick = () => { $('lib').hidden = true; };
$('lib').addEventListener('click', e => { if (e.target === $('lib')) $('lib').hidden = true; });

// ---------- start
addEventListener('resize', info); if (screen.orientation) screen.orientation.addEventListener('change', info);
$('startBtn').onclick = async () => { $('startErr').hidden = true; if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('startErr').textContent = t('camFail', { e: 'getUserMedia' }); $('startErr').hidden = false; return; }
  if (cfg.level) cfg.level = await setLevel(true); $('optLevel').checked = cfg.level;
  try { await openCam(); } catch (e) { $('startErr').textContent = t('camFail', { e: e.message || e.name }); $('startErr').hidden = false; return; }
  $('start').hidden = true; if (!window.MediaRecorder) toast(t('noRec'), 8000); };
(async () => { apply(); S.opfs = await probeOpfs(); S.sink = S.opfs; try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {} try { if (navigator.getBattery) { batt = await navigator.getBattery(); batt.onlevelchange = batt.onchargingchange = info; } } catch (e) {}
  if (canPick()) S.dirHandle = await idb(false); destText(); refreshSpace(); if (/[?&]auto\b/.test(location.search)) $('startBtn').click(); })();
