// Copy of tennisScore in js/marks.js (the watch cannot load the site's files). tools/marks-test.mjs checks that both agree.
export function tennisScore(points) { const sets = []; let g = [0, 0], p = [0, 0];
  for (const w of points) { const i = w === 'me' ? 0 : 1, tb = g[0] === 6 && g[1] === 6; p[i]++; const need = tb ? 7 : 4;
    if (p[i] >= need && p[i] - p[1 - i] >= 2) { g[i]++; p = [0, 0]; if ((g[i] >= 6 && g[i] - g[1 - i] >= 2) || g[i] === 7) { sets.push(g); g = [0, 0]; } } }
  const tb = g[0] === 6 && g[1] === 6, N = ['0', '15', '30', '40']; let label;
  if (tb) label = p[0] + '-' + p[1]; else if (p[0] >= 3 && p[1] >= 3) label = p[0] === p[1] ? 'deuce' : p[0] > p[1] ? 'ad-in' : 'ad-out'; else label = N[Math.min(p[0], 3)] + '-' + N[Math.min(p[1], 3)];
  return { sets, games: g, points: p, tiebreak: tb, label }; }
