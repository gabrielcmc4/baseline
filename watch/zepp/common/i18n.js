// Text in the watch's language (Portuguese or English .po files next to each page); {name} placeholders filled from vars.
import { getText } from '@zos/i18n';
const EN = { highlight: 'HIGHLIGHT', undo: 'UNDO', me: 'ME', opp: 'OPP', deuce: 'deuce', adIn: 'AD-IN', adOut: 'AD-OUT', serve: 'Serve', rally: 'Rally: {n} balls', winner: 'Winner!', res_in: 'In', res_net: 'Net', res_long: 'Long', res_wide: 'Wide' };
export function t(k, vars) { let s; try { s = getText(k); } catch (e) { s = null; } if (!s || s === k) s = EN[k] || k; if (vars) for (const v in vars) s = s.replace('{' + v + '}', String(vars[v])); return s; }
