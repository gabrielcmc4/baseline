// Runs inside the Zepp app on the phone. Keeps the sessions the watch sends (for the "Open in Baseline" links on the settings page)
// and, after a highlight, looks for the rally the phone recorder saw.
import { BaseSideService } from '@zeppos/zml/base-side';
import { liveUrl, docFields, pickRally } from '../common/live';
const KEEP = 20, st = () => settings.settingsStorage;
const getList = () => { try { const a = JSON.parse(st().getItem('sessions') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function live(tMs) { const key = (st().getItem('liveKey') || '').trim(); if (!/^[A-Za-z0-9_-]{16,64}$/.test(key)) return null; const until = Date.now() + 20000;
  while (Date.now() < until) { try { const r = await fetch({ url: liveUrl(key), method: 'GET' }); const body = typeof r.body === 'string' ? JSON.parse(r.body) : r.body; const got = pickRally(docFields(body), tMs); if (got) return got; } catch (e) {} await wait(2000); }
  return null; }
AppSideService(BaseSideService({
  onInit() {}, onRun() {}, onDestroy() {},
  onRequest(req, res) {
    if (req.method === 'marks') { const p = req.params || {}; if (typeof p.code !== 'string' || !/^B1\.[a-z]\.[0-9a-z.]+$/.test(p.code)) { res(null, { ok: false }); return; }
      const list = getList().filter(s => s.id !== p.id); list.push({ id: p.id, code: p.code, hl: p.hl | 0, pts: p.pts | 0, closed: !!p.closed, at: Date.now() }); st().setItem('sessions', JSON.stringify(list.slice(-KEEP))); st().setItem('lang', p.pt ? 'pt' : 'en'); res(null, { ok: true }); return; }
    if (req.method === 'live') { live(req.params && req.params.t).then(rally => res(null, { rally }), () => res(null, { rally: null })); return; }
    res(null, { ok: false });
  },
}));
