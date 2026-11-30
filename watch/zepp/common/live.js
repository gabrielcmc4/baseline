// Shared by the Zepp app side service and the tests: reading the live doc the phone recorder publishes (Firestore REST, public read by key).
export const PROJECT = 'baseline-tennis-3fd5c';
export const liveUrl = key => `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/live/${encodeURIComponent(key)}`;
// Firestore's typed JSON → plain values
export function fromFs(v) { if (!v || typeof v !== 'object') return null; if ('nullValue' in v) return null; if ('booleanValue' in v) return !!v.booleanValue; if ('integerValue' in v) return +v.integerValue; if ('doubleValue' in v) return +v.doubleValue; if ('stringValue' in v) return String(v.stringValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFs); if ('mapValue' in v) { const o = {}, f = v.mapValue.fields || {}; for (const k in f) o[k] = fromFs(f[k]); return o; } return null; }
export const docFields = doc => doc && doc.fields ? fromFs({ mapValue: { fields: doc.fields } }) : null;
// the rally a highlight at tMs asks for: one that ended in the 20 s before it (or just after: the phone may lag), with only safe values kept
export function pickRally(live, tMs) { const r = live && live.rally; if (!r || typeof r.endMs !== 'number' || r.endMs < tMs - 20000 || r.endMs > tMs + 4000) return null; const L = r.last || {}, num = v => typeof v === 'number' && isFinite(v) ? v : null;
  return { shots: Math.max(0, Math.min(999, Math.round(num(r.shots) || 0))), serve: r.serve === true, winner: r.winner === true ? true : r.winner === false ? false : null,
    last: { speedKmh: num(L.speedKmh), rpm: num(L.rpm), spin: ['top', 'slice', 'flat'].includes(L.spin) ? L.spin : null, result: ['in', 'net', 'long', 'wide'].includes(L.result) ? L.result : null,
      path: Array.isArray(L.path) ? L.path.slice(0, 12).filter(p => Array.isArray(p) && p.length >= 2 && isFinite(p[0]) && isFinite(p[1])).map(p => [+(+p[0]).toFixed(2), +(+p[1]).toFixed(2)]) : [] } }; }
