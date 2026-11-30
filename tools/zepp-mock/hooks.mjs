// Node module hooks: '@zos/...' and '@zeppos/zml/...' resolve to the stand-ins in this folder, so the watch code runs in tests.
const here = new URL('./', import.meta.url);
export async function resolve(spec, ctx, next) {
  if (spec.startsWith('@zos/')) return { url: new URL('zos.mjs?m=' + spec.slice(5), here).href, shortCircuit: true };
  if (spec.startsWith('@zeppos/zml/')) return { url: new URL('zml.mjs', here).href, shortCircuit: true };
  if ((spec.startsWith('./') || spec.startsWith('../')) && !/\.m?js$/.test(spec) && ctx.parentURL && ctx.parentURL.includes('/watch/')) return next(spec + '.js', ctx);
  return next(spec, ctx); }
