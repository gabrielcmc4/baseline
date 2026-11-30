// Live mode, worker 1: looks for the ball in each camera picture as it comes (the same Detector the analysis uses).
// The page hands over one picture at a time (ImageBitmap) and waits for the "ack" before the next, so a slow phone skips
// pictures instead of piling them up. Found frames are collected and handed back on request, once a second.
import { Detector, Camera, initFast } from './engine.js';
let det = null, W = 0, H = 0, cx = null, frames = [], n = 0, busy = 0;
self.onmessage = async e => { const m = e.data;
  try {
    if (m.init) { W = m.W; H = m.H; try { await initFast(new URL('../wasm/fast.wasm', import.meta.url)); } catch (err) {} det = new Detector(W, H, new Camera(m.camP, W, H), m.refPts); det.oneStep = !!m.oneStep;
      cx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }); frames = []; n = 0; busy = 0; self.postMessage({ ready: true }); return; }
    if (m.bmp) { const t0 = performance.now(); cx.drawImage(m.bmp, 0, 0, W, H); m.bmp.close(); const f = det && det.push(cx.getImageData(0, 0, W, H).data, m.t); if (f) frames.push(f); n++; busy += performance.now() - t0; self.postMessage({ ack: 1 }); return; }
    if (m.take) { const out = frames; frames = []; self.postMessage({ frames: out, n, ms: n ? busy / n : 0, valid: det ? det.valid : false }); n = 0; busy = 0; return; }
  } catch (err) { self.postMessage({ error: String((err && err.message) || err) }); } };
