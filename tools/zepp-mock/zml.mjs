// BasePage / BaseApp / BaseSideService stand-ins: request() goes to globalThis.__zos.side (a test-provided handler).
export const BasePage = o => ({ ...o, request(data) { const Z = globalThis.__zos; return new Promise((res, rej) => { if (!Z.side) return rej(new Error('no phone')); Z.side(data, (err, r) => err ? rej(err) : res(r)); }); } });
export const BaseApp = o => o, BaseSideService = o => o;
