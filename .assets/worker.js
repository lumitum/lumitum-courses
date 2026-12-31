// Every run happens in a worker, so an endless loop can never freeze the page.
const VENDOR = new URL('./runtimes/', import.meta.url);

// Serve the big runtime files from their gzip copies, reporting progress.
const realFetch = self.fetch.bind(self);
const PACKED = { 'llvm.core.wasm': 'clang/', 'llvm-resources.tar': 'clang/', 'php.wasm': 'php/', 'pglite.wasm': 'pglite/', 'initdb.wasm': 'pglite/', 'pglite.data': 'pglite/' };
let report = () => {};
async function unpack(name) {
  const response = await realFetch(new URL(`${PACKED[name]}${name}.gzbin`, VENDOR));
  if (!response.ok) throw new Error(`Could not download ${name} (${response.status})`);
  const counter = new TransformStream({ transform(chunk, c) { report(chunk.length); c.enqueue(chunk); } });
  const body = response.body.pipeThrough(counter).pipeThrough(new DecompressionStream('gzip'));
  return new Response(body, { headers: { 'content-type': name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
}
self.fetch = (url, options) => {
  const name = String(url).split('/').pop();
  return PACKED[name] ? unpack(name) : realFetch(url, options);
};

let clang, database;
const send = (type, data) => self.postMessage({ type, data });
const print = (text) => send('output', text);

const jobs = {
  async 'cpp-compile'({ code }) {
    if (!clang) {
      let got = 0;
      report = (n) => { got += n; send('download', got); };
      clang = (await import('./runtimes/clang/bundle.js')).runClang;
    }
    send('status', 'compiling');
    const { compileCpp } = await import('./clang-core.js');
    return (await compileCpp(clang, code, print)).module;
  },
  async 'cpp-run'({ module, stdin }) {
    const { runWasi } = await import('./wasi.js');
    send('status', 'running');
    return runWasi(module, stdin, print);
  },
  async 'php-load'() {
    let got = 0;
    report = (n) => { got += n; send('download', got); };
    return WebAssembly.compileStreaming(unpack('php.wasm'));
  },
  async 'php-run'({ module, code }) {
    const [{ default: createPhp }, { runPhp }] = await Promise.all([import('./runtimes/php/php.js'), import('./php-core.js')]);
    send('status', 'running');
    return runPhp(createPhp, module, code, print);
  },
  async 'sql-load'() {
    let got = 0;
    report = (n) => { got += n; send('download', got); };
    const [pgliteWasmModule, initdbWasmModule, fsBundle, seed] = await Promise.all([
      WebAssembly.compileStreaming(unpack('pglite.wasm')), WebAssembly.compileStreaming(unpack('initdb.wasm')),
      unpack('pglite.data').then((r) => r.blob()), realFetch(new URL('./sql-seed.sql', import.meta.url)).then((r) => r.text()),
    ]);
    return { files: { pgliteWasmModule, initdbWasmModule, fsBundle }, seed };
  },
  async 'sql-open'({ files, seed }) {
    const [pglite, { openDatabase }] = await Promise.all([import('./runtimes/pglite/index.js'), import('./sql-core.js')]);
    database = await openDatabase(pglite, files, seed);
  },
  async 'sql-run'({ code }) {
    const [pglite, { runSql }] = await Promise.all([import('./runtimes/pglite/index.js'), import('./sql-core.js')]);
    send('status', 'running');
    return runSql(pglite, database, code, print);
  },
  async 'js-run'({ code }) {
    const { runJs } = await import('./js-core.js');
    send('status', 'running');
    return runJs(code, print);
  },
};

self.onmessage = async ({ data: { job, ...args } }) => {
  try { send('done', await jobs[job](args)); } catch (e) { send('error', e.message || String(e)); }
};
