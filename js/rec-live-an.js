// Live mode, worker 2: finds the court in one picture, then every second fits the shots in the last few seconds of
// ball positions (the same analyze() as the full analysis, on a sliding window: doc 11 found the same shots this way)
// and hands back the shots whose flight has ended, once each.
import { analyze, Camera, autoCourt } from './engine.js';
let cam = null, frames = [], mode = 'match', done = [];
const WIN = 9, SETTLE = 0.8; // seconds of ball positions looked at; time a flight must be over before its shot is reported
const pick = q => { const p = Array.isArray(q.path) ? q.path : [], step = Math.max(1, Math.ceil(p.length / 12)), path = [];
  for (let i = 0; i < p.length; i += step) path.push([Math.round(p[i][0] * 100) / 100, Math.round(p[i][1] * 100) / 100]); if (p.length && (p.length - 1) % step) { const l = p[p.length - 1]; path.push([Math.round(l[0] * 100) / 100, Math.round(l[1] * 100) / 100]); }
  return { t: q.t, far: !!q.far, serve: !!q.serve, speed: q.speed, rpm: q.rpm, cl: q.cl, clSd: q.clSd, result: q.result, tLand: q.tLand, land: q.land, path, full: p.length ? p.map(x => [x[0], x[1], x[2]]) : null, returned: q.returned, volley: !!q.volley, tHit: q.tHit }; };
self.onmessage = e => { const m = e.data;
  try {
    if (m.court) { const r = autoCourt(m.court); self.postMessage({ court: r ? { camP: Array.from(r.cal.cam.p), lines: r.lines, rms: r.cal.rms, n: r.n } : null }); return; }
    if (m.init) { cam = new Camera(m.camP, m.W, m.H); mode = m.mode || 'match'; frames = []; done = []; return; }
    if (m.frames) { for (const f of m.frames) frames.push(f); const tNow = m.tNow, t0 = tNow - WIN; while (frames.length && frames[0].t < t0) frames.shift();
      if (frames.length < 30 || !cam) { self.postMessage({ shots: [], ms: 0 }); return; }
      const a = performance.now(); const shots = analyze(frames, cam, { mode }); const out = [];
      for (const q of shots) { if (q.t < t0 + 1) continue; /* may have started before the window */ const end = q.t + (q.tLand || 1.2); if (end > tNow - SETTLE) continue;
        if (done.some(d => Math.abs(d.t - q.t) < 0.3 && d.far === !!q.far)) continue; done.push({ t: q.t, far: !!q.far }); out.push(pick(q)); }
      done = done.filter(d => d.t > tNow - 60); self.postMessage({ shots: out, ms: performance.now() - a }); return; }
  } catch (err) { self.postMessage({ error: String((err && err.message) || err) }); } };
