// Settings page in the Zepp app (phone): each session from the watch with a link that opens it in Baseline, and the key for live results.
const DEFAULT_BASE = 'https://gabrielcmc4.github.io/baseline/';
const PT = { title: 'Baseline: marcas do relógio', none: 'Nenhuma sessão ainda. Abra a página Baseline no treino do relógio e toque em Destaque.', open: 'Abrir no Baseline', copy: 'Código (copie e cole no Baseline se o link não abrir)', hl: 'destaques', pts: 'pontos', live: 'Chave ao vivo (do gravador do Baseline, para ver o rali no relógio)', base: 'Endereço do Baseline', going: 'em andamento' };
const EN = { title: 'Baseline: watch marks', none: 'No sessions yet. Open the Baseline page in your watch workout and tap Highlight.', open: 'Open in Baseline', copy: 'Code (copy into Baseline if the link does not open)', hl: 'highlights', pts: 'points', live: 'Live key (from the Baseline recorder, to see the rally on the watch)', base: 'Baseline address', going: 'in progress' };
const L = s => { if (s.getItem('lang') === 'pt') return PT; if (s.getItem('lang') === 'en') return EN; try { const l = (typeof navigator !== 'undefined' && navigator.language) || ''; return /^pt/i.test(l) ? PT : EN; } catch (e) { return EN; } };
const two = n => (n < 10 ? '0' : '') + n;
const when = ms => { const d = new Date(ms); return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`; };
AppSettingsPage({
  build(props) { const s = props.settingsStorage, T = L(s); let list = []; try { list = JSON.parse(s.getItem('sessions') || '[]'); } catch (e) { list = []; }
    const base = (s.getItem('base') || DEFAULT_BASE).trim(), kids = [Text({ bold: true, paragraph: true, style: { fontSize: '18px', marginBottom: '10px' } }, T.title)];
    if (!list.length) kids.push(Text({ paragraph: true }, T.none));
    for (const it of list.slice().reverse()) { const url = base + '#marks=' + it.code;
      const row = [Text({ bold: true, paragraph: true }, `${when(it.id)} · ${it.hl} ${T.hl} · ${it.pts} ${T.pts}${it.closed ? '' : ' · ' + T.going}`)];
      if (typeof Link === 'function') row.push(Link({ source: url }, [Text({ style: { color: '#6b8e00' } }, T.open)]));
      row.push(TextInput({ label: T.copy, value: url, onChange: () => {} }));
      kids.push(View({ style: { borderBottom: '1px solid #ddd', padding: '8px 0' } }, row)); }
    kids.push(View({ style: { marginTop: '16px' } }, [TextInput({ label: T.live, value: s.getItem('liveKey') || '', onChange: v => s.setItem('liveKey', String(v || '').trim()) })]));
    kids.push(TextInput({ label: T.base, value: base, onChange: v => { v = String(v || '').trim(); if (/^https:\/\/[^\s]+\/$/.test(v)) s.setItem('base', v); } }));
    return View({ style: { padding: '12px' } }, kids); },
});
