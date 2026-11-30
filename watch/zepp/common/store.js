// Sessions kept on the watch: the current one plus the last few, so nothing is lost when the phone is out of reach.
import { LocalStorage } from '@zos/storage';
const ls = new LocalStorage(), KEY = 'bl.sessions', KEEP = 12, STALE = 2 * 3600e3, MAX = 3000;
const now = () => Date.now();
export function all() { try { const v = ls.getItem(KEY); const a = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function save(list) { try { ls.setItem(KEY, JSON.stringify(list.slice(-KEEP))); } catch (e) {} }
export function current() { const list = all(), last = list[list.length - 1]; if (last && !last.closed && now() - last.marks[last.marks.length - 1][0] < STALE) return last;
  const s = { id: now(), marks: [[now(), 's']], sent: 0 }; list.push(s); save(list); return s; }
export function add(kind) { const list = all(); let s = list[list.length - 1]; if (!s || s.closed) { current(); return add(kind); } if (s.marks.length < MAX) s.marks.push([now(), kind]); save(list); return s; }
export function undoPoint() { const list = all(), s = list[list.length - 1]; if (!s) return null; for (let i = s.marks.length - 1; i >= 0; i--) if (s.marks[i][1] === 'a' || s.marks[i][1] === 'b') { s.marks.splice(i, 1); break; } save(list); return s; }
export function close() { const list = all(), s = list[list.length - 1]; if (s && !s.closed) { s.marks.push([now(), 'e']); s.closed = 1; save(list); } return s; }
export function markSent(id, n) { const list = all(); for (const s of list) if (s.id === id) s.sent = n; save(list); }
