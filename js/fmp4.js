// Turns a fragmented MP4 (what browsers' MediaRecorder writes: a header without sample tables, then one
// "moof + mdat" pair per second) into an ordinary MP4 without copying the video: the sample tables are
// rebuilt from the fragments and written as a new header at the end of the file, and the old header and
// fragment headers are renamed "free" in place (a few bytes each). Baseline's readers, players and editors
// then see a normal file. Also used to repair a recording cut short by a crash: an incomplete last fragment
// is left out. Works on any reader `read(offset, length) -> Uint8Array` (sync or async).
// Returns null when the file is not fragmented, else { patches: [{ at, bytes }], append: Uint8Array, at, duration }:
// write the patches, cut the file to `at` and write `append` there.
const fourcc = (u, o) => String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]);
function boxes(u, a, b) { const dv = new DataView(u.buffer, u.byteOffset, u.byteLength), out = []; while (a + 8 <= b) { let size = dv.getUint32(a), hdr = 8; const type = fourcc(u, a + 4); if (size === 1) { size = dv.getUint32(a + 8) * 4294967296 + dv.getUint32(a + 12); hdr = 16; } else if (size === 0) size = b - a; if (size < hdr || a + size > b) break; out.push({ type, start: a, a: a + hdr, b: a + size }); a += size; } return out; }
const find = (l, t) => l.find(x => x.type === t);

export async function finalize(read, fileSize, opts = {}) {
  // ---- top level
  const top = []; let off = 0;
  while (off + 8 <= fileSize) { const h = await read(off, Math.min(16, fileSize - off)), dv = new DataView(h.buffer, h.byteOffset, h.byteLength); let size = dv.getUint32(0), hdr = 8; const type = fourcc(h, 4);
    let zero = false; if (size === 1) { if (h.byteLength < 16) break; size = dv.getUint32(8) * 4294967296 + dv.getUint32(12); hdr = 16; } else if (size === 0) { size = fileSize - off; zero = true; }
    if (size < hdr || !/^[\x20-\x7e]{4}$/.test(type)) break; top.push({ type, start: off, size, hdr, zero, cut: off + size > fileSize }); if (off + size > fileSize) break; off += size; }
  const moovB = top.find(b => b.type === 'moov' && !b.cut); if (!moovB || !top.some(b => b.type === 'moof')) return null;
  const mv = await read(moovB.start, moovB.size); const mk = boxes(mv, moovB.hdr, moovB.size); const mdv = new DataView(mv.buffer, mv.byteOffset, mv.byteLength);
  const mvex = find(mk, 'mvex'); const trex = new Map(); if (mvex) for (const x of boxes(mv, mvex.a, mvex.b)) if (x.type === 'trex') trex.set(mdv.getUint32(x.a + 4), { sdi: mdv.getUint32(x.a + 8), dur: mdv.getUint32(x.a + 12), size: mdv.getUint32(x.a + 16), flags: mdv.getUint32(x.a + 20) });
  const mvhd = find(mk, 'mvhd'), mvTs = mdv.getUint32(mvhd.a + (mv[mvhd.a] === 1 ? 20 : 12));
  const tracks = new Map();
  // Samples are kept as runs (count, value) and chunks, not one entry per sample: raw sound can have hundreds of millions of tiny samples (an hour of 48 kHz stereo PCM is ~170 M).
  const rle = (r, v) => { const k = r.v.length - 1; if (k >= 0 && r.v[k] === v) r.c[k]++; else { r.v.push(v); r.c.push(1); } };
  const add = (T, s, o, d, c, sync) => { T.n++; rle(T.size, s); rle(T.dur, d); rle(T.cto, c); rle(T.sync, sync); const ch = T.chunks; if (ch.length && o === T.end) ch[ch.length - 1][1]++; else ch.push([o, 1]); T.end = o + s; T.total += d; };
  for (const tr of mk.filter(x => x.type === 'trak')) { const tk = boxes(mv, tr.a, tr.b), tkhd = find(tk, 'tkhd'), mdia = find(tk, 'mdia'); if (!tkhd || !mdia) continue; const id = mdv.getUint32(tkhd.a + (mv[tkhd.a] === 1 ? 20 : 12)); const mdk = boxes(mv, mdia.a, mdia.b), mdhd = find(mdk, 'mdhd');
    const T = { id, trak: tr, ts: mdv.getUint32(mdhd.a + (mv[mdhd.a] === 1 ? 20 : 12)), def: trex.get(id) || { sdi: 1, dur: 0, size: 0, flags: 0 }, n: 0, size: { c: [], v: [] }, dur: { c: [], v: [] }, cto: { c: [], v: [] }, sync: { c: [], v: [] }, chunks: [], end: -1, total: 0, t0: null, t: null, lead: 0, mstart: null };
    tracks.set(id, T);
    // the edit list the recorder wrote: a leading pause (sound and picture may start apart) and where the media starts
    const ed = find(tk, 'edts'), el = ed && find(boxes(mv, ed.a, ed.b), 'elst'); if (el) { const ver = mv[el.a], n = mdv.getUint32(el.a + 4); let q = el.a + 8; for (let e = 0; e < n && q + (ver ? 20 : 12) <= el.b; e++) { const du = ver ? mdv.getUint32(q) * 4294967296 + mdv.getUint32(q + 4) : mdv.getUint32(q), mt = ver ? mdv.getInt32(q + 8) * 4294967296 + mdv.getUint32(q + 12) : mdv.getInt32(q + 4); q += ver ? 20 : 12; if (mt < 0) { if (T.mstart == null) T.lead += du; } else { if (T.mstart == null) T.mstart = mt; } } }
    // samples already listed in the header (some cameras, e.g. Apple's, put the first seconds there and the rest in fragments)
    const minf = find(mdk, 'minf'), stbl = minf && find(boxes(mv, minf.a, minf.b), 'stbl'); if (!stbl) continue; const sk = boxes(mv, stbl.a, stbl.b), stsz = find(sk, 'stsz'), stts = find(sk, 'stts'), stsc = find(sk, 'stsc'), co = find(sk, 'stco') || find(sk, 'co64'), ctts = find(sk, 'ctts'), stss = find(sk, 'stss');
    if (!stsz || !stts || !stsc || !co) continue; const n = mdv.getUint32(stsz.a + 8), uni = mdv.getUint32(stsz.a + 4); if (!n) continue;
    const big = co.type === 'co64', nc = mdv.getUint32(co.a + 4), ne = mdv.getUint32(stsc.a + 4), nt = mdv.getUint32(stts.a + 4), keys = stss ? new Set(Array.from({ length: mdv.getUint32(stss.a + 4) }, (_, i) => mdv.getUint32(stss.a + 8 + 4 * i))) : null;
    let si = 0, ti = 0, tLeft = nt ? mdv.getUint32(stts.a + 8) : 0, cti = 0, cLeft = ctts ? mdv.getUint32(ctts.a + 12 - 4) : 0; const cv1 = ctts && mv[ctts.a] === 1;
    for (let e = 0; e < ne && si < n; e++) { const f1 = mdv.getUint32(stsc.a + 8 + 12 * e), per = mdv.getUint32(stsc.a + 12 + 12 * e), next = e + 1 < ne ? mdv.getUint32(stsc.a + 8 + 12 * (e + 1)) : nc + 1; if (!per || f1 < 1) break;
      for (let c = f1; c < next && c <= nc && si < n; c++) { let o = big ? mdv.getUint32(co.a + 8 + 8 * (c - 1)) * 4294967296 + mdv.getUint32(co.a + 12 + 8 * (c - 1)) : mdv.getUint32(co.a + 8 + 4 * (c - 1));
        for (let k = 0; k < per && si < n; k++) { const s = uni || mdv.getUint32(stsz.a + 12 + 4 * si); while (tLeft === 0 && ti + 1 < nt) { ti++; tLeft = mdv.getUint32(stts.a + 8 + 8 * ti); } const d = nt ? mdv.getUint32(stts.a + 12 + 8 * ti) : 0; tLeft--;
          let cto = 0; if (ctts) { const ncts = mdv.getUint32(ctts.a + 4); while (cLeft === 0 && cti + 1 < ncts) { cti++; cLeft = mdv.getUint32(ctts.a + 8 + 8 * cti); } cto = cv1 ? mdv.getInt32(ctts.a + 12 + 8 * cti) : mdv.getUint32(ctts.a + 12 + 8 * cti); cLeft--; }
          si++; add(T, s, o, d, cto, keys ? (keys.has(si) ? 1 : 0) : 1); o += s; } } }
    T.t0 = 0; T.t = T.total; }
  // ---- fragments
  for (const b of top) { if (b.type !== 'moof' || b.cut) continue; const u = await read(b.start, b.size), dv = new DataView(u.buffer, u.byteOffset, u.byteLength); let prevEnd = null;
    for (const tf of boxes(u, b.hdr, b.size)) { if (tf.type !== 'traf') continue; const tk = boxes(u, tf.a, tf.b), tfhd = find(tk, 'tfhd'); if (!tfhd) continue; const fl = dv.getUint32(tfhd.a) & 0xffffff, T = tracks.get(dv.getUint32(tfhd.a + 4)); if (!T) continue; let q = tfhd.a + 8, base;
      if (fl & 1) { base = dv.getUint32(q) * 4294967296 + dv.getUint32(q + 4); q += 8; } else base = (fl & 0x20000) || prevEnd == null ? b.start : prevEnd; if (fl & 2) q += 4; const dDur = fl & 8 ? dv.getUint32(q) : T.def.dur; if (fl & 8) q += 4; const dSize = fl & 0x10 ? dv.getUint32(q) : T.def.size; if (fl & 0x10) q += 4; const dFlags = fl & 0x20 ? dv.getUint32(q) : T.def.flags;
      const tfdt = find(tk, 'tfdt'); if (tfdt) { const t = u[tfdt.a] === 1 ? dv.getUint32(tfdt.a + 4) * 4294967296 + dv.getUint32(tfdt.a + 8) : dv.getUint32(tfdt.a + 4); if (T.t0 == null) T.t0 = t; T.t = t; } if (T.t0 == null) { T.t0 = 0; T.t = 0; }
      let pos = base;
      for (const tr of tk) { if (tr.type !== 'trun') continue; const ver = u[tr.a], f = dv.getUint32(tr.a) & 0xffffff, n = dv.getUint32(tr.a + 4); let p = tr.a + 8; if (f & 1) { pos = base + dv.getInt32(p); p += 4; } let first = null; if (f & 4) { first = dv.getUint32(p); p += 4; }
        if (!(f & 0xf00) && first == null) { // every sample alike (raw sound): one step for the whole run
          if (pos + n * dSize > fileSize) { pos = Infinity; break; } if (n) { T.n += n - 1; add(T, dSize, pos, dDur, 0, (dFlags >> 16) & 1 ? 0 : 1); const k = T.size.c.length - 1; T.size.c[k] += n - 1; T.dur.c[T.dur.c.length - 1] += n - 1; T.cto.c[T.cto.c.length - 1] += n - 1; T.sync.c[T.sync.c.length - 1] += n - 1; T.chunks[T.chunks.length - 1][1] += n - 1; T.end = pos + n * dSize; T.total += (n - 1) * dDur; T.t += n * dDur; pos += n * dSize; } prevEnd = pos; continue; }
        for (let i = 0; i < n; i++) { const d = f & 0x100 ? dv.getUint32(p) : dDur; if (f & 0x100) p += 4; const s = f & 0x200 ? dv.getUint32(p) : dSize; if (f & 0x200) p += 4; let sf = f & 0x400 ? dv.getUint32(p) : (i === 0 && first != null ? first : dFlags); if (f & 0x400) p += 4; const c = f & 0x800 ? (ver ? dv.getInt32(p) : dv.getUint32(p)) : 0; if (f & 0x800) p += 4;
          if (pos + s > fileSize) { pos = Infinity; break; } // the last fragment of a recording cut short
          add(T, s, pos, d, c, (sf >> 16) & 1 ? 0 : 1); pos += s; T.t += d; }
        prevEnd = pos; } } }
  // ---- new header
  const W = []; const u8 = (n) => W.push(n & 255), u16 = n => { u8(n >> 8); u8(n); }, u32 = n => { u8(n >>> 24); u8(n >>> 16); u8(n >>> 8); u8(n); }, u64 = n => { u32(Math.floor(n / 4294967296)); u32(n % 4294967296); };
  const box = (type, body) => { const n = 8 + body.length, o = new Uint8Array(n), dv = new DataView(o.buffer); dv.setUint32(0, n); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i); o.set(body, 8); return o; };
  const cat = parts => { let n = 0; for (const p of parts) n += p.length; const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; };
  const bytes = fn => { W.length = 0; fn(); return Uint8Array.from(W); };
  const MAC = 2082844800; const ct0 = mv[mvhd.a] === 1 ? mdv.getUint32(mvhd.a + 4) * 4294967296 + mdv.getUint32(mvhd.a + 8) : mdv.getUint32(mvhd.a + 4); const ct = opts.startMs ? Math.floor(opts.startMs / 1000) + MAC : ct0 > MAC ? ct0 : Math.floor(Date.now() / 1000) + MAC; // creation time in the header: seconds since 1904, from the recording's start (else the one the camera wrote)
  const full = (ver, flags) => { u8(ver); u8(flags >> 16); u8(flags >> 8); u8(flags); };
  const copy = x => mv.subarray(x.start, x.b);
  let movieDur = 0; const trakOut = [];
  for (const T of tracks.values()) { const n = T.n; if (!n) continue; const total = T.total, durMv = Math.round(total * mvTs / T.ts); movieDur = Math.max(movieDur, durMv);
    const tk = boxes(mv, T.trak.a, T.trak.b), tkhd = find(tk, 'tkhd'), mdia = find(tk, 'mdia'), mdk = boxes(mv, mdia.a, mdia.b), mdhd = find(mdk, 'mdhd'), minf = find(mdk, 'minf'), mik = boxes(mv, minf.a, minf.b), stbl = find(mik, 'stbl'), stsd = find(boxes(mv, stbl.a, stbl.b), 'stsd');
    const stts = bytes(() => { full(0, 0); u32(T.dur.c.length); T.dur.c.forEach((c, k) => { u32(c); u32(T.dur.v[k]); }); });
    const anyCto = T.cto.v.some(c => c !== 0), neg = T.cto.v.some(c => c < 0);
    const ctts = anyCto ? bytes(() => { full(neg ? 1 : 0, 0); u32(T.cto.c.length); T.cto.c.forEach((c, k) => { u32(c); u32(T.cto.v[k] >>> 0); }); }) : null;
    const stss = T.sync.v.every(s => s) ? null : bytes(() => { const k = []; let i = 1; T.sync.c.forEach((c, r) => { if (T.sync.v[r]) for (let x = 0; x < c; x++) k.push(i + x); i += c; }); full(0, 0); u32(k.length); for (const x of k) u32(x); });
    const stsz = bytes(() => { full(0, 0); if (T.size.v.length === 1) { u32(T.size.v[0]); u32(n); } else { u32(0); u32(n); T.size.c.forEach((c, k) => { for (let x = 0; x < c; x++) u32(T.size.v[k]); }); } });
    const chunks = T.chunks;
    const big = chunks.some(c => c[0] > 4294967295); const stco = bytes(() => { full(0, 0); u32(chunks.length); for (const [o] of chunks) big ? u64(o) : u32(o); });
    const stsc = bytes(() => { const runs = []; chunks.forEach(([, k], i) => { const r = runs[runs.length - 1]; if (!r || r[1] !== k) runs.push([i + 1, k]); }); full(0, 0); u32(runs.length); for (const [f, k] of runs) { u32(f); u32(k); u32(1); } });
    const stblN = box('stbl', cat([copy(stsd), box('stts', stts), ...(ctts ? [box('ctts', ctts)] : []), ...(stss ? [box('stss', stss)] : []), box('stsc', stsc), box('stsz', stsz), box(big ? 'co64' : 'stco', stco)]));
    const minfN = box('minf', cat(mik.map(x => x.type === 'stbl' ? stblN : copy(x))));
    const v1 = (b, idOrTs, rest0) => { const ver = mv[b.a], flags = mdv.getUint32(b.a) & 0xffffff, restAt = b.a + (ver === 1 ? rest0[1] : rest0[0]); return { flags, rest: mv.subarray(restAt, b.b) }; };
    const mh = v1(mdhd, 0, [20, 32]); const mdhdN = box('mdhd', cat([bytes(() => { full(1, mh.flags); u64(ct); u64(ct); u32(T.ts); u64(total); }), mh.rest]));
    const mdiaN = box('mdia', cat(mdk.map(x => x.type === 'mdhd' ? mdhdN : x.type === 'minf' ? minfN : copy(x))));
    const th = v1(tkhd, 0, [24, 36]); const tkhdN = box('tkhd', cat([bytes(() => { full(1, th.flags); u64(ct); u64(ct); u32(T.id); u32(0); u64(durMv); }), th.rest]));
    // where the track starts: the first fragment's decode time (sound and picture may start apart) and the first picture's composition offset
    const lead = Math.round((T.t0 || 0) * mvTs / T.ts) + T.lead, cmin = T.mstart != null ? T.mstart : anyCto ? Math.min(...T.cto.v.slice(0, 16)) : 0; let edts = null;
    if (lead > 0 || cmin > 0) edts = box('edts', box('elst', bytes(() => { const e = []; if (lead > 0) e.push([lead, -1]); e.push([Math.round((total - cmin) * mvTs / T.ts), cmin]); full(1, 0); u32(e.length); for (const [d, m] of e) { u64(d); if (m < 0) { u32(0xffffffff); u32(0xffffffff); } else u64(m); u16(1); u16(0); } })));
    trakOut.push(box('trak', cat([tkhdN, ...(edts ? [edts] : []), ...tk.filter(x => x.type !== 'tkhd' && x.type !== 'edts' && x.type !== 'mdia').map(copy), mdiaN]))); }
  if (!trakOut.length) return null;
  const mh = { flags: mdv.getUint32(mvhd.a) & 0xffffff, rest: mv.subarray(mvhd.a + (mv[mvhd.a] === 1 ? 32 : 20), mvhd.b) };
  const mvhdN = box('mvhd', cat([bytes(() => { full(1, mh.flags); u64(ct); u64(ct); u32(mvTs); u64(movieDur); }), mh.rest]));
  const moovN = box('moov', cat([mvhdN, ...trakOut, ...mk.filter(x => !['mvhd', 'trak', 'mvex'].includes(x.type)).map(copy)]));
  // rename the old header, the fragment headers and any fragment index to "free"; a cut-short last box is closed off as "free" up to the end of the file
  const FREE = Uint8Array.from([102, 114, 101, 101]); const patches = [];
  for (const b of top) { if (b.type === 'moov' || b.type === 'moof' || b.type === 'mfra' || b.type === 'sidx') patches.push({ at: b.start + 4, bytes: FREE });
    // a last box that says "to the end of the file" (an unfinished recording) gets its real size, or it would swallow the new header
    if (b.zero && !b.cut) { if (b.size > 4294967295) return null; patches.push({ at: b.start, bytes: bytes(() => u32(b.size)) }); }
    if (b.cut) { if (b.hdr === 16) patches.push({ at: b.start, bytes: Uint8Array.from([0, 0, 0, 1, 102, 114, 101, 101, ...bytes(() => u64(fileSize - b.start))]) }); else patches.push({ at: b.start, bytes: cat([bytes(() => u32(fileSize - b.start)), FREE]) }); } }
  const last = top[top.length - 1], endTop = last ? last.start + (last.cut ? fileSize - last.start : last.size) : fileSize;
  // stray bytes after the last whole box (a cut inside a box header) are dropped: the new header goes at endTop and the file is cut there
  return { patches, append: moovN, at: endTop, duration: movieDur / mvTs };
}
