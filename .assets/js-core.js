import { inspect } from './inspect.js';

// Runs learner code in strict mode and resolves once timers and promises settle.
export async function runJs(code, print, scope = globalThis) {
  const timers = new Map();
  let wake = () => {};
  let failed = false;
  const line = (...args) => print(args.map((a) => inspect(a)).join(' ') + '\n');
  const fail = (error) => {
    failed = true;
    print(`Uncaught ${error instanceof Error ? `${error.name}: ${error.message}` : inspect(error, true)}\n`);
    for (const id of timers.keys()) { scope.clearTimeout(id); scope.clearInterval(id); }
    timers.clear();
    wake();
  };
  const guard = (fn, args) => {
    try { const r = fn(...args); if (r?.catch) r.catch(fail); } catch (e) { fail(e); }
  };
  const env = {
    console: { log: line, info: line, debug: line, warn: line, error: line },
    setTimeout(fn, ms = 0, ...args) {
      const id = scope.setTimeout(() => { guard(fn, args); timers.delete(id); wake(); }, ms);
      timers.set(id, true);
      return id;
    },
    setInterval(fn, ms = 0, ...args) {
      const id = scope.setInterval(() => guard(fn, args), ms);
      timers.set(id, true);
      return id;
    },
    clearTimeout(id) { scope.clearTimeout(id); timers.delete(id); wake(); },
    clearInterval(id) { scope.clearInterval(id); timers.delete(id); wake(); },
  };
  const AsyncFunction = (async () => {}).constructor;
  try {
    await new AsyncFunction(...Object.keys(env), `"use strict";\n${code}\n`)(...Object.values(env));
  } catch (e) { fail(e); }
  const tick = () => new Promise((r) => scope.setTimeout(r, 0));
  await tick();
  while (timers.size) { await new Promise((r) => { wake = r; }); await tick(); }
  return !failed;
}
