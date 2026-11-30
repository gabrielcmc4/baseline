// Marks: moments the player tagged while playing (a highlight, a point won or lost), from a watch, the phone recorder or anything else
// that can tell the time. A mark carries only the wall-clock time it was made (Unix epoch milliseconds, UTC), so any device can make one
// and Baseline lines it up with a video by the time the video started.
//
// Formats (all read by parseMarks):
//  - JSON { format: 'baseline-marks', v: 1, source, device?, marks: [{ t, k: 'hl' | 'pt' | 's' | 'e', w?: 'me' | 'opp' }] }
//  - the recorder's sidecar { format: 'baseline-rec', v: 1, file, startMs, durationMs, ..., marks: [...] }
//  - a compact code for links and QR codes: B1.<source letter>.<first time, seconds, base 36>.<mark>.<mark>... where each mark is a kind
//    letter (h highlight, a point won, b point lost, s start, e end) and the time since the previous mark in tenths of a second, base 36.
//    Example: B1.z.t5xk3c.s0.h3c.a1k
//  - a link holding the code after #marks=
export const FORMAT = 'baseline-marks', REC = 'baseline-rec';
const SRC = { z: 'zepp', p: 'phone', g: 'garmin', w: 'wearos', a: 'apple', m: 'manual', x: 'other' }, SRC_L = Object.fromEntries(Object.entries(SRC).map(([k, v]) => [v, k]));
const MAX = 5000, T_MIN = 1.4e12, T_MAX = 4.1e12; // 2014 … 2099: anything else is not a real wall-clock time
const okT = t => typeof t === 'number' && isFinite(t) && t > T_MIN && t < T_MAX;
function cleanMark(m) { if (!m || !okT(+m.t)) return null; const k = ['hl', 'pt', 's', 'e'].includes(m.k) ? m.k : null; if (!k) return null; const o = { t: Math.round(+m.t), k }; if (k === 'pt') { if (m.w !== 'me' && m.w !== 'opp') return null; o.w = m.w; } return o; }
const cleanList = a => (Array.isArray(a) ? a : []).slice(0, MAX).map(cleanMark).filter(Boolean).sort((x, y) => x.t - y.t);
const str = (v, n = 80) => typeof v === 'string' ? v.slice(0, n) : undefined;

export function encodeMarks(set) { const ms = cleanList(set.marks); if (!ms.length) return ''; const t0 = Math.floor(ms[0].t / 1000); let prev = t0 * 1000; const out = ['B1', SRC_L[set.source] || 'x', t0.toString(36)];
  for (const m of ms) { const d = Math.max(0, Math.round((m.t - prev) / 100)); prev += d * 100; out.push((m.k === 'hl' ? 'h' : m.k === 'pt' ? (m.w === 'me' ? 'a' : 'b') : m.k) + d.toString(36)); } return out.join('.'); }
function decodeCode(code) { const p = code.trim().split('.'); if (p[0] !== 'B1' || p.length < 3) return null; const t0 = parseInt(p[2], 36); if (!isFinite(t0)) return null; let t = t0 * 1000; const marks = [];
  for (const it of p.slice(3, 3 + MAX)) { const c = it[0], d = parseInt(it.slice(1), 36); if (!isFinite(d) || d < 0) return null; t += d * 100; const k = c === 'h' ? 'hl' : c === 'a' || c === 'b' ? 'pt' : c === 's' || c === 'e' ? c : null; if (!k) return null; marks.push(k === 'pt' ? { t, k, w: c === 'a' ? 'me' : 'opp' } : { t, k }); }
  return { format: FORMAT, v: 1, source: SRC[p[1]] || 'other', marks: cleanList(marks) }; }

// Anything that may hold marks → { format, v, source, device?, marks } or null. Input from links, files and devices is untrusted: only numbers and known words are kept.
export function parseMarks(input) { try {
  if (typeof input === 'string') { const s = input.trim(); const h = s.match(/[#&?]marks=([A-Za-z0-9.]+)/); if (h) return decodeCode(h[1]); if (/^B1\./.test(s)) return decodeCode(s); return parseMarks(JSON.parse(s)); }
  if (!input || typeof input !== 'object') return null;
  if (input.format !== FORMAT && input.format !== REC) return null; const marks = cleanList(input.marks); if (!marks.length) return null;
  const o = { format: FORMAT, v: 1, source: Object.values(SRC).includes(input.source) ? input.source : input.format === REC ? 'phone' : 'other', marks }; const dev = str(input.device); if (dev) o.device = dev; return o;
} catch (e) { return null; } }

// The recording's own record (from the recorder's sidecar) → { startMs, durationMs, fps, file, how: 'sidecar' } or null
export function recFromSidecar(input) { try { const j = typeof input === 'string' ? JSON.parse(input) : input; if (!j || j.format !== REC || !okT(+j.startMs)) return null;
  const r = { startMs: +j.startMs, durationMs: +j.durationMs > 0 ? +j.durationMs : null, fps: +j.fps > 0 ? +j.fps : null, file: str(j.file, 200) || '', tzOffsetMin: isFinite(+j.tzOffsetMin) ? +j.tzOffsetMin : null, how: 'sidecar', sure: true }; const m = parseMarks(j); if (m) r.marks = m; return r; } catch (e) { return null; } }
// "…_bl1764471234567.mov": the recorder writes the start time into the file name, which survives copies that lose the sidecar
export function startFromName(name) { const m = String(name || '').match(/(?:^|[^0-9])bl(1[4-9]\d{11})(?![0-9])/); return m && okT(+m[1]) ? +m[1] : null; }

export const markToVideoSec = (m, rec) => (m.t - rec.startMs) / 1000 + (rec.offsetSec || 0);

// ---- the start time written in the video file itself
// QuickTime keeps creation times in seconds since 1904. Apple devices also write 'com.apple.quicktime.creationdate' with the time zone.
// GoPro writes its local time in the field meant for UTC, so its time is read back in the browser's time zone and marked as unsure.
const EPOCH_1904 = 2082844800;
const tag = (v, o) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
function boxes(v, a, b) { const out = []; while (a + 8 <= b) { let size = v.getUint32(a), h = 8; if (size === 1) { if (a + 16 > b) break; size = v.getUint32(a + 8) * 2 ** 32 + v.getUint32(a + 12); h = 16; } else if (size === 0) size = b - a; if (size < h || a + size > b) break; out.push({ type: tag(v, a + 4), a: a + h, b: a + size }); a += size; } return out; }
async function readAt(file, a, n) { return new DataView(await file.slice(a, a + n).arrayBuffer()); }
async function findMoov(file) { let a = 0; const end = file.size; for (let k = 0; k < 10000 && a + 8 <= end; k++) { const h = await readAt(file, a, 16); let size = h.getUint32(0), hl = 8; const type = tag(h, 4); if (size === 1) { size = h.getUint32(8) * 2 ** 32 + h.getUint32(12); hl = 16; } else if (size === 0) size = end - a; if (size < hl) return null;
    if (type === 'moov') { if (size > 64e6) return null; return new DataView(await file.slice(a, a + size).arrayBuffer()); } a += size; } return null; }
export function parseIsoDate(s) { const m = String(s).trim().match(/^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d):(\d\d)(\.\d+)?(Z|[+-]\d\d:?\d\d)?$/); if (!m) return null; const ms = m[7] ? Math.round(+m[7] * 1000) : 0;
  let t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], ms); if (m[8] && m[8] !== 'Z') { const z = m[8].replace(':', ''), off = (z[0] === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(3, 5)); t -= off * 60000; } else if (!m[8]) return { t, local: true }; return { t, local: false }; }
// the moov box (as a DataView starting at its header) → what it says about when the recording started
export function moovTimes(v) { const top = boxes(v, 8, v.byteLength), out = { mvhd: null, apple: null, gopro: false, durationS: null };
  const mvhd = top.find(x => x.type === 'mvhd'); if (mvhd) { const ver = v.getUint8(mvhd.a); const c = ver === 1 ? v.getUint32(mvhd.a + 4) * 2 ** 32 + v.getUint32(mvhd.a + 8) : v.getUint32(mvhd.a + 4); const ts = v.getUint32(mvhd.a + (ver === 1 ? 20 : 12)), du = ver === 1 ? v.getUint32(mvhd.a + 24) * 2 ** 32 + v.getUint32(mvhd.a + 28) : v.getUint32(mvhd.a + 16);
    if (c > EPOCH_1904) out.mvhd = (c - EPOCH_1904) * 1000; if (ts > 0) out.durationS = du / ts; }
  const meta = top.find(x => x.type === 'meta'); if (meta) { const full = tag(v, meta.a + 4) !== 'hdlr'; const kids = boxes(v, meta.a + (full ? 4 : 0), meta.b), keys = kids.find(x => x.type === 'keys'), ilst = kids.find(x => x.type === 'ilst');
    if (keys && ilst) { const names = []; let p = keys.a + 8; const n = v.getUint32(keys.a + 4); for (let i = 0; i < n && p + 8 <= keys.b; i++) { const sz = v.getUint32(p); if (sz < 8) break; let s = ''; for (let j = p + 8; j < p + sz; j++) s += String.fromCharCode(v.getUint8(j)); names.push(s); p += sz; }
      const want = names.indexOf('com.apple.quicktime.creationdate') + 1; if (want) for (const it of boxes(v, ilst.a, ilst.b)) { if (v.getUint32(it.a - 4) !== want) continue; const d = boxes(v, it.a, it.b).find(x => x.type === 'data'); if (!d) continue; let s = ''; for (let j = d.a + 8; j < d.b; j++) s += String.fromCharCode(v.getUint8(j)); const r = parseIsoDate(s); if (r && !r.local) out.apple = r.t; } } }
  const udta = top.find(x => x.type === 'udta'); if (udta) { const kids = boxes(v, udta.a, udta.b); if (kids.some(x => x.type === 'FIRM' || x.type === 'GPMF')) out.gopro = true; }
  if (!out.gopro) { for (let i = 8; i + 5 < Math.min(v.byteLength, 4e6); i++) if (v.getUint8(i) === 71 && v.getUint8(i + 1) === 111 && v.getUint8(i + 2) === 80 && v.getUint8(i + 3) === 114 && v.getUint8(i + 4) === 111) { out.gopro = true; break; } } // "GoPro" in a handler name
  return out; }
const localAsUtc = ms => { const d = new Date(ms); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()).getTime(); };
// file (and an optional sidecar already parsed) → { startMs, how, sure, alt: [other start times worth trying] }
export async function videoStart(file, sidecar) { if (sidecar && sidecar.startMs) return { ...sidecar, alt: [] }; // the sidecar is the precise one (the iOS app stamps the name a moment before recording starts)
  const fromName = startFromName(file && file.name); if (fromName) return { startMs: fromName, how: 'name', sure: true, alt: [] };
  let mt = null; try { const v = await findMoov(file); if (v) mt = moovTimes(v); } catch (e) { mt = null; }
  const dur = mt && mt.durationS ? mt.durationS * 1000 : 0;
  if (mt && mt.apple) return { startMs: mt.apple, how: 'apple', sure: true, alt: mt.mvhd && Math.abs(mt.mvhd - mt.apple) > 2000 ? [mt.mvhd] : [], durationMs: dur || null };
  if (mt && mt.mvhd) { const s = mt.gopro ? localAsUtc(mt.mvhd) : mt.mvhd; return { startMs: s, how: mt.gopro ? 'gopro' : 'mvhd', sure: false, alt: dur ? [s - dur] : [], tzUnsure: !!mt.gopro, durationMs: dur || null }; } // some cameras stamp the end of the recording, not the start
  if (file && file.lastModified && dur) return { startMs: file.lastModified - dur, how: 'modified', sure: false, alt: [], durationMs: dur }; // the file was last written when the recording stopped
  return null; }

// ---- marks kept in this browser (and, when signed in, in the account): links from the watch land here, a video picks the ones made while it was recording
const KEY = 'baseline.marks';
export function loadPool() { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.map(parseMarks).filter(Boolean) : []; } catch (e) { return []; } }
export const setId = s => (s.source || 'x') + '-' + s.marks[0].t;
export function mergeSets(list) { const by = new Map(); for (const s of list) { if (!s || !s.marks || !s.marks.length) continue; const id = setId(s), o = by.get(id); if (!o) { by.set(id, { ...s, marks: s.marks.slice() }); continue; } const seen = new Set(o.marks.map(m => m.t + m.k + (m.w || ''))); for (const m of s.marks) if (!seen.has(m.t + m.k + (m.w || ''))) o.marks.push(m); o.marks.sort((a, b) => a.t - b.t); }
  return [...by.values()].sort((a, b) => a.marks[0].t - b.marks[0].t); }
export function addToPool(set) { const pool = mergeSets([...loadPool(), set]).slice(-200); try { localStorage.setItem(KEY, JSON.stringify(pool)); } catch (e) {} return pool; }
// the marks made while a video was recording (with a margin, for clocks a little apart and for a start time that is only roughly known)
export function marksForVideo(rec, pool = loadPool(), marginS = 120) { const a = rec.startMs - marginS * 1000, b = rec.startMs + (rec.durationMs || 4 * 3600e3) + marginS * 1000, out = [];
  for (const s of pool) for (const m of s.marks) if (m.t >= a && m.t <= b) out.push({ ...m, source: s.source }); return out.sort((x, y) => x.t - y.t); }

// ---- fine alignment from the video itself: a mark is made just after a point ends, so it falls a few seconds after a shot and before
// the next one. Of all the offsets tried, the one where that holds for the most marks wins. markS: mark times in video seconds as first
// placed; shotS: times of the shots Baseline found. Returns { offset, matched, of, base } (offset in seconds to add to every mark).
export function autoOffset(markS, shotS, { range = 90, step = 0.2, extra = [] } = {}) { const sh = shotS.slice().sort((a, b) => a - b), n = markS.length; if (n < 3 || sh.length < 4) return null;
  const last = x => { let lo = 0, hi = sh.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (sh[m] <= x) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
  const score = d => { let k = 0; for (const m0 of markS) { const m = m0 + d, i = last(m); if (i < 0) continue; const g = m - sh[i], nx = sh[i + 1]; if (g >= 0.4 && g <= 12 && (nx === undefined || nx - m >= 2.5)) k++; } return k; };
  // the offsets where the most marks fit form a band; its low end puts the quickest mark right after its shot. People press a moment
  // after the point, so the offset taken is 1.5 s above the low end (or the band's top, if narrower).
  const k0 = score(0); let best = 0, runs = [];
  for (const c of [0, ...extra]) { let run = null; for (let i = 0, N = Math.round(2 * range / step); i <= N; i++) { const d = c - range + i * step, k = score(d);
      if (k > best) { best = k; runs = []; run = null; } if (k === best && k > 0) { if (!run) { run = { lo: d, hi: d }; runs.push(run); } else run.hi = d; } else run = null; } }
  if (!runs.length) return { offset: 0, matched: k0, of: n, base: k0 };
  runs.sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo) || Math.abs(a.lo) - Math.abs(b.lo)); const r = runs[0];
  const off = r.lo <= 1e-9 && r.hi >= -1e-9 ? 0 : Math.min(r.lo + 1.5, r.hi); // the first placement already fits as well as anything: keep it
  return { offset: +off.toFixed(2), matched: best, of: n, base: k0, band: [+r.lo.toFixed(2), +r.hi.toFixed(2)] }; }
// trust the found offset only when clearly more marks fit than at the first placement, and most of them fit
export const offsetTrusted = r => !!r && r.matched >= Math.max(3, Math.ceil(0.6 * r.of)) && r.matched >= r.base;

// ---- highlight clips: a highlight mark asks for the point that just ended. The clip starts 2 s before the first shot of that rally
// (shots less than maxGap apart are one rally) and ends 1.5 s after the mark. Without shots nearby: the 15 s before the mark.
export function highlightClips(markS, shotS, { maxGap = 6, before = 2, after = 1.5, look = 15, duration = Infinity } = {}) { const sh = shotS.slice().sort((a, b) => a - b);
  return markS.map(m => { let i = -1; for (let j = 0; j < sh.length && sh[j] <= m; j++) i = j; let a, n = 0;
    if (i >= 0 && m - sh[i] <= look) { let j = i; while (j > 0 && sh[j] - sh[j - 1] <= maxGap) j--; a = sh[j] - before; n = i - j + 1; } else a = m - look;
    return { mark: m, a: Math.max(0, a), b: Math.min(duration, m + after), shots: n }; }); }

// ---- tennis score from the points marked: games to 4 with a lead of 2, sets to 6 with a lead of 2, a tie-break to 7 at 6-6.
// The watch app has a copy of this function (watch/zepp/common/score.js); tools/marks-test.mjs checks that both agree.
export function tennisScore(points) { const sets = []; let g = [0, 0], p = [0, 0];
  for (const w of points) { const i = w === 'me' ? 0 : 1, tb = g[0] === 6 && g[1] === 6; p[i]++; const need = tb ? 7 : 4;
    if (p[i] >= need && p[i] - p[1 - i] >= 2) { g[i]++; p = [0, 0]; if ((g[i] >= 6 && g[i] - g[1 - i] >= 2) || g[i] === 7) { sets.push(g); g = [0, 0]; } } }
  const tb = g[0] === 6 && g[1] === 6, N = ['0', '15', '30', '40']; let label;
  if (tb) label = p[0] + '-' + p[1]; else if (p[0] >= 3 && p[1] >= 3) label = p[0] === p[1] ? 'deuce' : p[0] > p[1] ? 'ad-in' : 'ad-out'; else label = N[Math.min(p[0], 3)] + '-' + N[Math.min(p[1], 3)];
  return { sets, games: g, points: p, tiebreak: tb, label }; }
