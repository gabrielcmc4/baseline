// The watch's side of the Baseline marks format (see js/marks.js in the site). A session is { id, marks: [[epochMs, kind]] } with
// kind h (highlight), a (point won), b (point lost), s (start), e (end). encode() gives the compact code the site reads: B1.z.<t0>.<kind><tenths since previous, base 36>...
export function encode(session) { const ms = session.marks.slice().sort((x, y) => x[0] - y[0]); if (!ms.length) return ''; const t0 = Math.floor(ms[0][0] / 1000); let prev = t0 * 1000; const out = ['B1', 'z', t0.toString(36)];
  for (const [t, k] of ms) { const d = Math.max(0, Math.round((t - prev) / 100)); prev += d * 100; out.push(k + d.toString(36)); } return out.join('.'); }
export const points = session => session.marks.filter(m => m[1] === 'a' || m[1] === 'b').map(m => m[1] === 'a' ? 'me' : 'opp');
export const highlights = session => session.marks.filter(m => m[1] === 'h').length;
