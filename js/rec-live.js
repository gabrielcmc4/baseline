// Live mode for the recorder: while the video is being recorded, the camera pictures also go through Baseline's own
// ball search and shot fitting (two workers), and each finished rally is summed up (shots, serve, winner, speed and
// spin of the last ball, its path seen from above) for the screen and for the watch.
// Experimental: how fast a phone can do this has not been measured yet (doc 11 measured ~15 ms per picture on a PC).
import { Camera, MODEL_LINES } from './engine.js';
import { findRallies } from './rally.js';

const LONG = 1280; // analysis size: the detector was tuned on pictures about this wide
const spinOf = q => { if (q.cl == null) return null; return Math.abs(q.cl) < Math.max(q.clSd || 0, 0.02) ? 'flat' : q.cl > 0 ? 'top' : 'slice'; };

export function createLive(video, { onStatus = () => {}, onRally = () => {} } = {}) {
  let det = null, an = null, W = 0, H = 0, cam = null, running = false, epoch0 = 0, inflight = 0, skipped = 0, got = 0, shots = [], done = new Set(), tickT = null, mode = 'match', clock = null, lastT = 0, mt0 = null, wt0 = 0, lastPF = null;
  const stats = { fps: 0, ms: 0, anMs: 0, shots: 0, rallies: 0, skipped: 0, court: false, valid: true };
  // the fit can take longer than a second on a slow phone: frames wait here and go over together when the fitting worker is free, so it never falls behind
  let pend = [], anBusy = false; const feed = () => { if (anBusy || !pend.length) return; anBusy = true; const fr = pend; pend = []; an.postMessage({ frames: fr, tNow: fr[fr.length - 1].t }); };
  const workers = () => { if (!an) an = new Worker(new URL('./rec-live-an.js', import.meta.url), { type: 'module' }); if (!det) det = new Worker(new URL('./rec-live-det.js', import.meta.url), { type: 'module' }); };
  const once = (w, key) => new Promise((res, rej) => { const h = e => { if (key in e.data || e.data.error) { w.removeEventListener('message', h); e.data.error ? rej(new Error(e.data.error)) : res(e.data); } }; w.addEventListener('message', h); });
  function size() { const vw = video.videoWidth || 1920, vh = video.videoHeight || 1080, k = LONG / Math.max(vw, vh); W = Math.round(vw * k / 2) * 2; H = Math.round(vh * k / 2) * 2; }
  function grab() { const c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(video, 0, 0, W, H); return x.getImageData(0, 0, W, H); }

  // the court, found by itself in the current picture (the same search as the analysis page); lines in 0-100 units of the picture, for drawing
  async function findCourt() { workers(); size(); const p = once(an, 'court'); an.postMessage({ court: grab() }); const r = (await p).court; if (!r) { cam = null; stats.court = false; return null; }
    cam = { camP: r.camP, refPts: Object.values(r.lines).flat(), n: r.n, rms: r.rms }; stats.court = true; const C = new Camera(r.camP, W, H);
    const lines = Object.entries(MODEL_LINES).map(([k, [a, b]]) => { const A = C.project(a), B = C.project(b); return { k, x1: 100 * A[0] / W, y1: 100 * A[1] / H, x2: 100 * B[0] / W, y2: 100 * B[1] / H }; });
    return { n: r.n, rms: r.rms, lines }; }

  function frameLoop() { if (!running) return; const cb = (now, meta) => { if (!running) return;
      // the picture's own time stamp (frame spacing exact, not when the page got round to it): capture time where the browser gives it, else the media time tied once to the clock
      let t; if (clock === 'capture' && meta && meta.captureTime) t = (performance.timeOrigin + meta.captureTime - epoch0) / 1000; else if (meta && meta.mediaTime != null) { if (mt0 == null) { mt0 = meta.mediaTime; wt0 = (performance.timeOrigin + now - epoch0) / 1000; } t = wt0 + meta.mediaTime - mt0; } else t = (performance.timeOrigin + now - epoch0) / 1000;
      if (meta && meta.presentedFrames != null) { if (lastPF != null && meta.presentedFrames > lastPF + 1) skipped += meta.presentedFrames - lastPF - 1; lastPF = meta.presentedFrames; }
      if (t > lastT && inflight < 2) { try { const c = frameLoop.c || (frameLoop.c = new OffscreenCanvas(W, H)); const x = frameLoop.x || (frameLoop.x = c.getContext('2d')); x.drawImage(video, 0, 0, W, H); const bmp = c.transferToImageBitmap(); inflight++; got++; lastT = t; det.postMessage({ bmp, t }, [bmp]); } catch (e) { skipped++; } }
      else skipped++;
      video.requestVideoFrameCallback(cb); };
    video.requestVideoFrameCallback(cb); }

  function summary(r) { const idx = r.idx || [], last = idx.length ? shots[idx[idx.length - 1]] : null, ended = r.endedBy;
    return { startMs: Math.round(epoch0 + r.start * 1000), endMs: Math.round(epoch0 + r.end * 1000), shots: r.shots, serve: !!r.serve,
      winner: ended === 'in' ? true : ['net', 'long', 'wide', 'out'].includes(ended) ? false : null, by: r.lastBy === 'near' ? 'me' : 'opp', fastest: Math.round(r.fastest || 0),
      last: last ? { speedKmh: Math.round(last.speed || 0), rpm: last.rpm != null ? Math.round(last.rpm) : null, spin: spinOf(last), result: last.result, path: last.path, serve: !!last.serve, far: last.far } : null }; }

  function onShots(list, tNow) { for (const q of list) shots.push(q); shots.sort((a, b) => a.t - b.t); while (shots.length && shots[0].t < tNow - 300) shots.shift(); stats.shots += list.length;
    const rs = findRallies(shots.map(q => ({ ...q, path: q.full || q.path.map(p => [p[0], p[1], 0]) })), mode);
    for (const r of rs) { const key = Math.round(r.start * 10); if (done.has(key) || tNow - r.end < 3) continue; done.add(key); stats.rallies++; onRally(summary(r)); } }

  async function start(opts = {}) { if (running) return; mode = opts.mode || 'match'; if (!cam) { const c = await findCourt(); if (!c) throw new Error('court'); }
    workers(); det.onmessage = e => { const d = e.data; if (d.ack) inflight--; else if (d.frames) { stats.fps = d.n; stats.ms = Math.round(d.ms); stats.valid = d.valid; for (const f of d.frames) pend.push(f); feed(); } else if (d.error) onStatus({ ...stats, error: d.error }); };
    an.onmessage = e => { const d = e.data; if (d.shots) { anBusy = false; stats.anMs = Math.round(d.ms); feed(); if (d.shots.length) onShots(d.shots, lastT); } else if (d.error) onStatus({ ...stats, error: d.error }); };
    const p = once(det, 'ready'); det.postMessage({ init: 1, camP: cam.camP, refPts: cam.refPts, W, H }); await p; an.postMessage({ init: 1, camP: cam.camP, W, H, mode });
    epoch0 = opts.epoch0 || Date.now(); pend = []; anBusy = false; shots = []; done = new Set(); inflight = 0; skipped = 0; got = 0; lastT = 0; mt0 = null; lastPF = null; Object.assign(stats, { shots: 0, rallies: 0 });
    clock = null; video.requestVideoFrameCallback((n, m) => { clock = m && m.captureTime ? 'capture' : 'now'; }); running = true; frameLoop();
    tickT = setInterval(() => { det.postMessage({ take: 1 }); stats.skipped = skipped; skipped = 0; onStatus({ ...stats }); }, 1000); }
  function stop() { running = false; clearInterval(tickT); tickT = null; }
  function dispose() { stop(); if (det) det.terminate(); if (an) an.terminate(); det = an = null; cam = null; }
  return { findCourt, start, stop, dispose, get running() { return running; }, get court() { return cam; }, get shots() { return shots; }, stats };
}
