// Runs one PHP script in a fresh interpreter instance.
// The PHP build expects a page around it; an empty stand-in is enough inside a worker.
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, querySelector: () => null };
globalThis.window ??= globalThis;

export async function runPhp(createPhp, module, code, print) {
  const out = [];
  const decoder = new TextDecoder();
  const flush = () => { if (out.length) print(decoder.decode(new Uint8Array(out.splice(0)), { stream: true })); };
  const write = (byte) => { out.push(byte & 255); if (byte === 10 || out.length > 4096) flush(); };
  const php = await createPhp({
    stdin: () => null,
    stdout: write,
    stderr: () => {}, // log copies of messages PHP already prints
    ENV: {},
    locateFile: (path) => (path === 'libxml2.so' ? 'data:,' : undefined),
    instantiateWasm(imports, done) {
      WebAssembly.instantiate(module, imports).then((instance) => done(instance, module));
      return {};
    },
  });
  const call = (name, ...args) => php.ccall(name, 'number', args.map(() => 'string'), args, { async: true });
  await call('pib_storage_init');
  php.FS.writeFile('/php.ini', 'display_errors=1\nhtml_errors=0\nlog_errors=0\nerror_reporting=-1\n');
  await call('pib_init', 'embed');
  try { php.FS.mkdir('/work'); php.FS.chdir('/work'); } catch { /* optional */ }
  const source = /^<\?php(?=\s|$)/.test(code) ? '     ' + code.slice(5) : '?>' + code;
  const status = await call('pib_run', source);
  flush();
  return status === 0;
}
