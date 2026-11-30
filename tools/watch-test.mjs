// Runs the Zepp OS watch code (watch/zepp) against stand-ins for the watch and phone APIs. Run: node --import ./tools/zepp-mock/register.mjs tools/watch-test.mjs
import assert from 'node:assert/strict';
const Z = globalThis.__zos = { widgets: [], store: new Map(), vibrations: 0, lang: {} };
let page = null, side = null, settingsPage = null; globalThis.DataWidget = o => { page = o; }; globalThis.AppSideService = o => { side = o; }; globalThis.AppSettingsPage = o => { settingsPage = o; }; globalThis.App = () => {};
const sstore = new Map(); globalThis.settings = { settingsStorage: { getItem: k => sstore.has(k) ? sstore.get(k) : null, setItem: (k, v) => sstore.set(k, String(v)) } };
let liveDoc = null, fetches = 0; globalThis.fetch = async ({ url }) => { fetches++; assert.match(url, /^https:\/\/firestore\.googleapis\.com\/v1\/projects\/baseline-tennis-3fd5c\/databases\/\(default\)\/documents\/live\/[A-Za-z0-9_-]+$/); return { status: liveDoc ? 200 : 404, body: liveDoc ? JSON.stringify(liveDoc) : '{}' }; };
const realTimeout = globalThis.setTimeout; let clock = 1764470000000; const realNow = Date.now; Date.now = () => clock;
globalThis.setTimeout = (f, ms) => { if (ms > 2000) return 0; clock += ms; return realTimeout(f, 5); }; // the side service waits 2 s between looks: not in a test (the 9 s card timer never fires)
const M = await import('../js/marks.js'); await import('../watch/zepp/app-side/index.js'); await import('../watch/zepp/data-widget/index.js'); await import('../watch/zepp/setting/index.js');
Z.side = (data, cb) => side.onRequest(data, (err, r) => cb(err, r)); let n = 0; const ok = async (name, f) => { await f(); n++; console.log('ok', name); };
const P = { ...page, state: { s: null, w: {}, fbTimer: null, dots: [] } }; for (const k in page) if (typeof page[k] === 'function') P[k] = page[k].bind(P);
const byText = s => Z.widgets.find(w => typeof w.text === 'string' && w.text.includes(s)), flush = () => new Promise(r => realTimeout(r, 30));

await ok('page builds, session starts', async () => { P.build(); const hl = byText('HIGHLIGHT'); assert.ok(hl && hl.type === 'BUTTON'); assert.ok(byText('+ ME') && byText('+ OPP')); const s = JSON.parse(Z.store.get('bl.sessions')); assert.equal(s.length, 1); assert.equal(s[0].marks[0][1], 's'); });
await ok('taps make marks, score follows, sync reaches the phone', async () => { const click = s => byText(s).click_func();
  clock += 30000; click('HIGHLIGHT'); clock += 5000; click('+ ME'); clock += 40000; click('+ ME'); clock += 30000; click('+ OPP'); await flush();
  const score = Z.widgets.find(w => w.text === '0-0  30-15'); assert.ok(score, 'score text ' + Z.widgets.filter(w => w.type === 'TEXT').map(w => w.text)); assert.equal(Z.vibrations, 4);
  const list = JSON.parse(sstore.get('sessions')); assert.equal(list.length, 1); const set = M.parseMarks(list[0].code); assert.equal(set.source, 'zepp'); assert.deepEqual(set.marks.map(m => m.k + (m.w || '')), ['s', 'hl', 'ptme', 'ptme', 'ptopp']);
  assert.equal(set.marks[1].t, 1764470030000); assert.ok(Z.widgets.find(w => w.text === '✓')); });
await ok('undo takes back the last point only', async () => { byText('UNDO').click_func(); await flush(); assert.ok(Z.widgets.find(w => w.text === '0-0  30-0')); const set = M.parseMarks(JSON.parse(sstore.get('sessions'))[0].code); assert.equal(set.marks.filter(m => m.k === 'hl').length, 1); assert.equal(set.marks.length, 4); });
await ok('phone out of reach: marks stay on the watch, sent later', async () => { const keep = Z.side; Z.side = null; clock += 10000; byText('HIGHLIGHT').click_func(); await flush(); assert.ok(Z.widgets.find(w => w.text === '…'));
  Z.side = keep; P.onResume(); await flush(); assert.ok(Z.widgets.find(w => w.text === '✓')); assert.equal(M.parseMarks(JSON.parse(sstore.get('sessions'))[0].code).marks.filter(m => m.k === 'hl').length, 2); });
await ok('live rally after a highlight', async () => { sstore.set('liveKey', 'k9Xx_test-key-123456'); const tHl = clock + 20000;
  liveDoc = { name: 'x', fields: { v: { integerValue: '1' }, rally: { mapValue: { fields: { endMs: { integerValue: String(tHl - 3000) }, startMs: { integerValue: String(tHl - 15000) }, shots: { integerValue: '7' }, serve: { booleanValue: false }, winner: { booleanValue: true },
    last: { mapValue: { fields: { speedKmh: { doubleValue: 112.4 }, rpm: { integerValue: '1830' }, spin: { stringValue: 'top' }, result: { stringValue: 'in' }, path: { arrayValue: { values: [[0, -11], [0.5, -5], [1, 0], [1.5, 5], [2, 9]].map(p => ({ arrayValue: { values: p.map(v => ({ doubleValue: v })) } })) } } } } } } } } } };
  clock = tHl; byText('HIGHLIGHT').click_func(); for (let i = 0; i < 20 && !Z.widgets.some(w => /Rally: 7 balls/.test(w.text || '')); i++) await flush();
  const fb = Z.widgets.find(w => /Rally: 7 balls/.test(w.text || '')); assert.ok(fb, 'feedback shown'); assert.ok(fb.visible); assert.match(fb.text, /Winner!/); assert.match(fb.text, /112 km\/h · 1850 rpm/); assert.match(fb.text, /In/);
  const dots = Z.widgets.filter(w => w.type === 'CIRCLE' && w.visible); assert.equal(dots.length, 5); assert.ok(dots[4].center_y < dots[0].center_y, 'ball goes up the screen, away from the player'); });
await ok('an old rally is not shown for a new highlight', async () => { const R = await new Promise(r => side.onRequest({ method: 'live', params: { t: clock + 60000 } }, (e, v) => r(v))); assert.equal(R.rally, null); assert.ok(fetches > 2); });
await ok('bad input from the watch is refused', async () => { const R = await new Promise(r => side.onRequest({ method: 'marks', params: { id: 1, code: '<script>' } }, (e, v) => r(v))); assert.equal(R.ok, false); });
await ok('workout ends: session closed with an end mark', async () => { P.onDestroy(); await flush(); const s = JSON.parse(Z.store.get('bl.sessions')); assert.equal(s[0].closed, 1); assert.equal(s[0].marks[s[0].marks.length - 1][1], 'e'); assert.equal(JSON.parse(sstore.get('sessions'))[0].closed, true); });
await ok('a new workout two hours later starts a new session', async () => { clock += 3 * 3600e3; P.state.s = null; P.onResume(); const s = JSON.parse(Z.store.get('bl.sessions')); assert.equal(s.length, 2); });
await ok('settings page lists sessions with Baseline links', async () => { const calls = []; const mk = n => (props, kids) => { calls.push([n, props, kids]); return { n, props, kids }; }; globalThis.View = mk('View'); globalThis.Text = mk('Text'); globalThis.TextInput = mk('TextInput'); globalThis.Link = mk('Link');
  settingsPage.build({ settingsStorage: settings.settingsStorage }); const links = calls.filter(c => c[0] === 'Link'); assert.ok(links.length >= 1); assert.match(links[0][1].source, /^https:\/\/gabrielcmc4\.github\.io\/baseline\/#marks=B1\.z\./); assert.ok(M.parseMarks(links[0][1].source)); });
Date.now = realNow; console.log(n + ' checks passed');
