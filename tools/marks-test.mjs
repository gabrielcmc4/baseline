// Checks js/marks.js (and that the watch app's copy of the tennis score agrees). Run: node tools/marks-test.mjs
import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const M = await import('../js/marks.js'); let n = 0; const ok = async (name, f) => { await f(); n++; console.log('ok', name); };
const T0 = 1764470000000;

await ok('code round trip', () => { const set = { format: 'baseline-marks', v: 1, source: 'zepp', marks: [{ t: T0, k: 's' }, { t: T0 + 61234, k: 'hl' }, { t: T0 + 70000, k: 'pt', w: 'me' }, { t: T0 + 95050, k: 'pt', w: 'opp' }, { t: T0 + 3600000, k: 'e' }] };
  const code = M.encodeMarks(set); assert.match(code, /^B1\.z\.[0-9a-z]+(\.[habse][0-9a-z]+)+$/); const back = M.parseMarks(code); assert.equal(back.source, 'zepp'); assert.equal(back.marks.length, 5);
  back.marks.forEach((m, i) => { assert.equal(m.k, set.marks[i].k); assert.equal(m.w, set.marks[i].w); assert.ok(Math.abs(m.t - set.marks[i].t) <= 100, 'tenth of a second'); });
  assert.deepEqual(M.parseMarks('https://x.io/baseline/#marks=' + code).marks, back.marks); });
await ok('json and sidecar', () => { const j = { format: 'baseline-marks', v: 1, source: 'garmin', device: 'fenix', marks: [{ t: T0 + 5, k: 'hl' }, { t: 'x', k: 'hl' }, { t: T0, k: 'pt', w: 'nobody' }, { t: T0 + 1, k: 'evil' }] };
  const p = M.parseMarks(JSON.stringify(j)); assert.equal(p.marks.length, 1); assert.equal(p.device, 'fenix');
  const rec = M.recFromSidecar({ format: 'baseline-rec', v: 1, file: 'a.mov', startMs: T0, durationMs: 60000, fps: 60, marks: [{ t: T0 + 30000, k: 'hl' }] }); assert.equal(rec.startMs, T0); assert.equal(rec.marks.source, 'phone');
  assert.equal(M.markToVideoSec({ t: T0 + 30000 }, rec), 30); assert.equal(M.markToVideoSec({ t: T0 + 30000 }, { ...rec, offsetSec: -1.5 }), 28.5);
  assert.equal(M.parseMarks('garbage'), null); assert.equal(M.parseMarks({ format: 'other', marks: [] }), null); assert.equal(M.parseMarks('B1.z.zz.q1'), null); });
await ok('start time in the file name', () => { assert.equal(M.startFromName('match_bl1764471234567.mov'), 1764471234567); assert.equal(M.startFromName('IMG_1234.MOV'), null); assert.equal(M.startFromName('x_bl17644712345678.mov'), null); });
await ok('sidecar beats the file name', async () => { const f = new Blob([new Uint8Array(16)]); f.name = 'a_bl1764470000000.mov'; const r = await M.videoStart(f, M.recFromSidecar({ format: 'baseline-rec', v: 1, startMs: 1764470000210 })); assert.equal(r.startMs, 1764470000210); assert.equal((await M.videoStart(f)).startMs, 1764470000000); });
await ok('iso dates', () => { assert.equal(M.parseIsoDate('2026-11-27T18:03:12-0300').t, Date.UTC(2026, 10, 27, 21, 3, 12)); assert.equal(M.parseIsoDate('2026-11-27T21:03:12Z').t, Date.UTC(2026, 10, 27, 21, 3, 12)); assert.equal(M.parseIsoDate('2026-11-27T21:03:12').local, true); });

// a small moov: mvhd (version 0) + QuickTime meta with com.apple.quicktime.creationdate
const be32 = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255], s4 = s => [...s].map(c => c.charCodeAt(0)), box = (t, ...p) => { const b = p.flat(); return [...be32(8 + b.length), ...s4(t), ...b]; };
function moov(createdUtcS, durS, apple, extraUdta) { const mvhd = box('mvhd', [0, 0, 0, 0], be32(createdUtcS + 2082844800), be32(createdUtcS + 2082844800), be32(600), be32(durS * 600), new Array(80).fill(0));
  const key = 'com.apple.quicktime.creationdate', keys = box('keys', [0, 0, 0, 0], be32(1), be32(8 + key.length), s4('mdta'), s4(key)), ilst = apple ? box('ilst', box('\0\0\0\x01', box('data', be32(1), be32(0), s4(apple)))) : [];
  const meta = box('meta', box('hdlr', [0, 0, 0, 0], new Array(20).fill(0)), keys, ilst); const parts = apple ? [mvhd, meta] : [mvhd]; if (extraUdta) parts.push(box('udta', box('FIRM', s4('HD11.01'))));
  return new DataView(new Uint8Array(box('moov', ...parts)).buffer); }
await ok('moov times (Apple)', () => { const r = M.moovTimes(moov(1764470000, 120, '2026-11-30T00:33:21-0300')); assert.equal(r.mvhd, 1764470000000); assert.equal(r.durationS, 120); assert.equal(r.apple, Date.UTC(2026, 10, 30, 3, 33, 21)); assert.equal(r.gopro, false); });
await ok('moov times (GoPro)', () => { const r = M.moovTimes(moov(1764470000, 60, null, true)); assert.equal(r.gopro, true); assert.equal(r.apple, null); });
await ok('videoStart from a file', async () => { const v = moov(1764470000, 120, '2026-11-30T00:33:21-0300'), ftyp = new Uint8Array(box('ftyp', s4('qt  '), be32(0))), mdat = new Uint8Array(box('mdat', new Array(1000).fill(7)));
  const file = new Blob([ftyp, mdat, new Uint8Array(v.buffer)]); file.name = 'IMG_1.MOV'; const r = await M.videoStart(file); assert.equal(r.how, 'apple'); assert.equal(r.startMs, Date.UTC(2026, 10, 30, 3, 33, 21)); });

await ok('pool and window', () => { mem.clear(); M.addToPool(M.parseMarks({ format: 'baseline-marks', v: 1, source: 'zepp', marks: [{ t: T0, k: 's' }, { t: T0 + 10000, k: 'hl' }] }));
  M.addToPool(M.parseMarks({ format: 'baseline-marks', v: 1, source: 'zepp', marks: [{ t: T0, k: 's' }, { t: T0 + 10000, k: 'hl' }, { t: T0 + 20000, k: 'hl' }] })); // the same session sent again, longer
  const pool = M.loadPool(); assert.equal(pool.length, 1); assert.equal(pool[0].marks.length, 3);
  assert.equal(M.marksForVideo({ startMs: T0 + 5000, durationMs: 10000 }, pool, 0).length, 1); assert.equal(M.marksForVideo({ startMs: T0 + 5000, durationMs: 10000 }, pool, 10).length, 3); });

await ok('auto offset finds a clock 25 s off', () => { // rallies of shots; a mark 2-4 s after each rally's last shot; then every mark shifted by 7.4 s
  const shots = [], marks = []; let t = 20; for (let r = 0; r < 25; r++) { const k = 2 + (r * 7) % 6; for (let i = 0; i < k; i++) { shots.push(t); t += 1.1 + (i % 3) * 0.3; } const end = shots[shots.length - 1]; if (r % 2 === 0) marks.push(end + 2 + (r % 3) * 0.7); t = end + 14 + (r % 4) * 3; }
  const r = M.autoOffset(marks.map(m => m + 25), shots); assert.ok(Math.abs(r.offset + 25) < 0.7, 'offset ' + r.offset); assert.ok(M.offsetTrusted(r)); assert.equal(r.matched, marks.length); assert.equal(M.autoOffset(marks.map(m => m + 0.3), shots).offset, 0, 'a good clock is left alone');
  const r2 = M.autoOffset(marks.map(m => m - 3600 + 2), shots, { extra: [3600] }); assert.ok(Math.abs(r2.offset - 3598) < 0.7, 'hours off: ' + r2.offset);
  const noise = M.autoOffset([100, 300, 500, 700], shots.map(s => s * 0)); assert.ok(!M.offsetTrusted(noise)); });
await ok('watch code is read by the site', async () => { const W2 = await import('../watch/zepp/common/marks.js'); const ses = { marks: [[T0, 's'], [T0 + 12345, 'h'], [T0 + 20000, 'a'], [T0 + 31000, 'b'], [T0 + 99999, 'e']] }; const set = M.parseMarks(W2.encode(ses)); assert.deepEqual(set.marks.map(m => m.k + (m.w || '')), ['s', 'hl', 'ptme', 'ptopp', 'e']); assert.equal(W2.encode(ses), M.encodeMarks({ source: 'zepp', marks: set.marks })); });
await ok('highlight clips', () => { const c = M.highlightClips([30, 100], [10, 12, 14, 21, 22, 25, 27]); assert.deepEqual(c[0], { mark: 30, a: 19, b: 31.5, shots: 4 }); assert.deepEqual(c[1], { mark: 100, a: 85, b: 101.5, shots: 0 }); });

const W = await import('../watch/zepp/common/score.js');
await ok('tennis score, and the watch copy agrees', () => { const P = s => [...s].map(c => c === 'm' ? 'me' : 'opp');
  assert.equal(M.tennisScore(P('mmo')).label, '30-15'); assert.equal(M.tennisScore(P('mmmooo')).label, 'deuce'); assert.equal(M.tennisScore(P('mmmooom')).label, 'ad-in'); assert.deepEqual(M.tennisScore(P('mmmm')).games, [1, 0]);
  const set = P('mmmm'.repeat(5) + 'oooo'.repeat(5)); assert.deepEqual(M.tennisScore(set).games, [5, 5]); const tb = M.tennisScore(P('mmmm'.repeat(5) + 'oooo'.repeat(5) + 'mmmm' + 'oooo')); assert.ok(tb.tiebreak);
  const done = M.tennisScore(P('mmmm'.repeat(5) + 'oooo'.repeat(5) + 'mmmm' + 'oooo' + 'mmmmmmm')); assert.deepEqual(done.sets, [[7, 6]]); assert.deepEqual(done.games, [0, 0]);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 300; k++) { const pts = Array.from({ length: Math.floor(rnd() * 200) }, () => rnd() < 0.5 ? 'me' : 'opp'); assert.deepEqual(W.tennisScore(pts), M.tennisScore(pts)); } });
console.log(n + ' checks passed');
