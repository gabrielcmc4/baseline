// Writes recordings into this site's private storage (OPFS) as they are recorded, piece by piece,
// so a 2-hour session never has to fit in memory and survives a crash or a closed tab.
// Sync access handles exist only in a worker; messages are handled one after the other.
// At the end the fragmented MP4 is turned into an ordinary one in place (fmp4.js).
import { finalize } from './fmp4.js';
let dir = null, h = null, hName = null, off = 0, q = Promise.resolve(), undo = null;
async function folder() { if (!dir) dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('rec', { create: true }); return dir; }
async function handle(m) {
  if (m.op === 'open') { if (h) { h.flush(); h.close(); } const fh = await (await folder()).getFileHandle(m.name, { create: true }); h = await fh.createSyncAccessHandle(); hName = m.name; h.truncate(0); off = 0; }
  else if (m.op === 'append') { const b = new Uint8Array(m.buf); let w = 0; while (w < b.length) { const n = h.write(b.subarray(w), { at: off + w }); if (!n) throw new Error('write returned 0 (storage full?)'); w += n; } off += b.length; if (m.flush) h.flush(); }
  else if (m.op === 'finalize') { let hd = h, own = false; if (m.name && m.name !== hName) { hd = await (await (await folder()).getFileHandle(m.name)).createSyncAccessHandle(); own = true; }
    try { const size = hd.getSize(); const read = (o, n) => { const b = new Uint8Array(n); const k = hd.read(b, { at: o }); return b.subarray(0, k); }; const r = await finalize(read, size, { startMs: m.startMs });
      if (!r) return { off, dur: null };
      // what is about to be changed is kept, so the page can put the file back exactly as recorded if the result does not play (op 'undo')
      const tail = size - r.at <= 256e6 ? read(r.at, size - r.at) : null; undo = { name: m.name || hName, size, tail: tail && tail.slice(), orig: r.patches.map(p => ({ at: p.at, bytes: read(p.at, p.bytes.length).slice() })) };
      for (const p of r.patches) hd.write(p.bytes, { at: p.at }); hd.truncate(r.at); hd.write(r.append, { at: r.at }); hd.flush(); off = r.at + r.append.length; return { off, dur: r.duration }; } finally { if (own) hd.close(); } }
  else if (m.op === 'undo') { const u = undo; undo = null; if (!u || u.name !== m.name || !u.tail) return { undone: false }; if (h && hName === u.name) { h.flush(); h.close(); h = null; hName = null; }
    const s = await (await (await folder()).getFileHandle(u.name)).createSyncAccessHandle(); try { const at = u.size - u.tail.length; s.truncate(at); s.write(u.tail, { at }); for (const o of u.orig) s.write(o.bytes, { at: o.at }); s.flush(); } finally { s.close(); } return { undone: true }; }
  else if (m.op === 'close') { if (h) { h.flush(); h.close(); h = null; hName = null; } }
  else if (m.op === 'json') { const fh = await (await folder()).getFileHandle(m.name, { create: true }); const s = await fh.createSyncAccessHandle(); const b = new TextEncoder().encode(m.text); s.truncate(0); s.write(b, { at: 0 }); s.flush(); s.close(); }
  return { off };
}
onmessage = e => { const m = e.data; q = q.then(() => handle(m)).then(r => postMessage({ id: m.id, ok: true, ...r }), err => postMessage({ id: m.id, ok: false, err: String((err && err.message) || err) })); };
