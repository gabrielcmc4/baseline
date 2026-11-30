// Baseline marks: a page inside the watch's own workout (tennis or any other sport), so it runs while the workout records heart rate.
// One big button tags a highlight; two smaller ones count points (with the tennis score); after a highlight, if the phone recorder
// is publishing live results, the rally Baseline saw is shown for a few seconds.
// Workout pages only take taps (no physical keys, no swipes, no scrolling), so everything is on one screen.
import { createWidget, widget, align, prop, text_style } from '@zos/ui';
import { px } from '@zos/utils';
import { BasePage } from '@zeppos/zml/base-page';
import { tennisScore } from '../common/score';
import { encode, points, highlights } from '../common/marks';
import * as store from '../common/store';
import { t } from '../common/i18n';
import { Vibrator } from '@zos/sensor';
import { getLanguage } from '@zos/settings';
const PT = (() => { try { const l = getLanguage(); return l === 15 || l === 20; } catch (e) { return false; } })(); // pt-PT, pt-BR: the Zepp phone app's settings page follows the watch's language

const C = { bg: 0x1a110c, ball: 0xcbe33a, ballDown: 0x9fb52a, espresso: 0x2b1d15, white: 0xffffff, sand: 0xbfae9e, card: 0x3a2a20, cardDown: 0x56402f, bad: 0xe0806a };
const buzz = () => { try { if (Vibrator) { const v = new Vibrator(); v.start(); } } catch (e) {} };
const fmt = s => { const sc = tennisScore(points(s)); const sets = sc.sets.map(g => g[0] + '-' + g[1]).join(' '); return (sets ? sets + '  ' : '') + sc.games[0] + '-' + sc.games[1] + '  ' + (sc.label === 'deuce' ? t('deuce') : sc.label === 'ad-in' ? t('adIn') : sc.label === 'ad-out' ? t('adOut') : sc.label); };

DataWidget(BasePage({
  state: { s: null, w: {}, fbTimer: null, dots: [] },
  build() { const W = this.state.w;
    createWidget(widget.FILL_RECT, { x: 0, y: 0, w: px(480), h: px(480), color: C.bg });
    W.head = createWidget(widget.TEXT, { x: px(90), y: px(40), w: px(300), h: px(40), color: C.sand, text_size: px(26), align_h: align.CENTER_H, align_v: align.CENTER_V, text: 'BASELINE' });
    W.hl = createWidget(widget.BUTTON, { x: px(78), y: px(84), w: px(324), h: px(196), radius: px(98), normal_color: C.ball, press_color: C.ballDown, color: C.espresso, text_size: px(38), text: '★ ' + t('highlight'), click_func: () => this.mark('h') });
    W.undo = createWidget(widget.BUTTON, { x: px(24), y: px(296), w: px(80), h: px(60), radius: px(30), normal_color: C.card, press_color: C.cardDown, color: C.sand, text_size: px(20), text: t('undo'), click_func: () => this.undo() });
    W.score = createWidget(widget.TEXT, { x: px(110), y: px(296), w: px(260), h: px(60), color: C.white, text_size: px(34), align_h: align.CENTER_H, align_v: align.CENTER_V, text: '' });
    W.sync = createWidget(widget.TEXT, { x: px(376), y: px(296), w: px(80), h: px(60), color: C.sand, text_size: px(22), align_h: align.CENTER_H, align_v: align.CENTER_V, text: '' });
    W.me = createWidget(widget.BUTTON, { x: px(92), y: px(364), w: px(144), h: px(76), radius: px(38), normal_color: C.card, press_color: C.cardDown, color: C.white, text_size: px(30), text: '+ ' + t('me'), click_func: () => this.mark('a') });
    W.opp = createWidget(widget.BUTTON, { x: px(244), y: px(364), w: px(144), h: px(76), radius: px(38), normal_color: C.card, press_color: C.cardDown, color: C.white, text_size: px(30), text: '+ ' + t('opp'), click_func: () => this.mark('b') });
    // the live result card, over the buttons; a tap closes it
    W.fb = createWidget(widget.BUTTON, { x: px(20), y: px(20), w: px(440), h: px(440), radius: px(220), normal_color: C.espresso, press_color: C.espresso, color: C.white, text_size: px(30), text: '', click_func: () => this.hideFeedback() });
    W.fbText = createWidget(widget.TEXT, { x: px(70), y: px(80), w: px(340), h: px(180), color: C.white, text_size: px(30), align_h: align.CENTER_H, align_v: align.CENTER_V, text_style: text_style.WRAP, text: '' });
    // a small court seen from above for the last shot's path (the player's end at the bottom)
    W.court = createWidget(widget.STROKE_RECT, { x: px(156), y: px(279), w: px(168), h: px(111), line_width: 2, color: C.sand }); W.net = createWidget(widget.FILL_RECT, { x: px(150), y: px(334), w: px(180), h: px(2), color: C.white });
    for (let i = 0; i < 12; i++) this.state.dots.push(createWidget(widget.CIRCLE, { center_x: px(240), center_y: px(330), radius: px(6), color: C.ball }));
    this.hideFeedback(); this.state.s = store.current(); this.refresh(); this.send(); },
  onResume() { this.state.s = store.current(); this.refresh(); this.send(); },
  onDestroy() { const s = store.close(); if (s) this.send(s); if (this.state.fbTimer) clearTimeout(this.state.fbTimer); },
  mark(kind) { buzz(); const s = this.state.s = store.add(kind); this.refresh(); this.send(); if (kind === 'h') this.askLive(s.marks[s.marks.length - 1][0]); },
  undo() { this.state.s = store.undoPoint(); this.refresh(); this.send(); },
  refresh() { const s = this.state.s, W = this.state.w; if (!s) return; const n = highlights(s);
    W.head.setProperty(prop.MORE, { text: n ? '★ ' + n : 'BASELINE' }); W.score.setProperty(prop.MORE, { text: fmt(s) }); W.sync.setProperty(prop.MORE, { text: s.sent >= s.marks.length ? '✓' : '…' }); },
  // the whole session goes to the phone each time (it is small); the Zepp app keeps it for the "Open in Baseline" link
  send(s0) { const s = s0 || this.state.s; if (!s) return; const n = s.marks.length;
    try { this.request({ method: 'marks', params: { id: s.id, code: encode(s), hl: highlights(s), pts: points(s).length, closed: !!s.closed, pt: PT } }, { timeout: 8000 })
      .then(r => { if (r && r.ok) { store.markSent(s.id, n); if (this.state.s && this.state.s.id === s.id) { this.state.s.sent = n; this.refresh(); } } }).catch(() => {}); } catch (e) {} },
  askLive(tMs) { try { this.request({ method: 'live', params: { t: tMs } }, { timeout: 30000 }).then(r => { if (r && r.rally) this.showFeedback(r.rally); }).catch(() => {}); } catch (e) {} },
  showFeedback(r) { const W = this.state.w, lines = [];
    lines.push(r.serve ? t('serve') : t('rally', { n: r.shots })); if (r.winner === true) lines.push(t('winner'));
    const L = r.last || {}; if (L.speedKmh) lines.push(Math.round(L.speedKmh) + ' km/h' + (L.rpm ? ' · ' + Math.round(L.rpm / 50) * 50 + ' rpm' : ''));
    if (L.result) lines.push(t('res_' + L.result));
    W.fb.setProperty(prop.VISIBLE, true); W.fbText.setProperty(prop.VISIBLE, true); const drawn = Array.isArray(L.path) && L.path.length > 0; W.court.setProperty(prop.VISIBLE, drawn); W.net.setProperty(prop.VISIBLE, drawn); W.fbText.setProperty(prop.MORE, { text: lines.join('\n') });
    // the last shot seen from above, in a 200 × 110 box: x across the court (−6 … 6 m), y along it (−12 … 12 m)
    const path = Array.isArray(L.path) ? L.path.slice(0, 12) : [];
    this.state.dots.forEach((d, i) => { const p = path[i]; if (!p) { d.setProperty(prop.VISIBLE, false); return; } d.setProperty(prop.VISIBLE, true);
      d.setProperty(prop.MORE, { center_x: px(240 + Math.max(-6, Math.min(6, p[0])) * 14), center_y: px(390 - (Math.max(-12, Math.min(12, p[1])) + 12) * 4.6), radius: px(i === path.length - 1 ? 9 : 5), color: i === path.length - 1 ? (L.result === 'in' ? C.ball : C.bad) : C.sand }); });
    buzz(); if (this.state.fbTimer) clearTimeout(this.state.fbTimer); this.state.fbTimer = setTimeout(() => this.hideFeedback(), 9000); },
  hideFeedback() { const W = this.state.w; for (const w of [W.fb, W.fbText, W.court, W.net]) w.setProperty(prop.VISIBLE, false); for (const d of this.state.dots) d.setProperty(prop.VISIBLE, false); }
}));
