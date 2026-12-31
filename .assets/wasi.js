// A tiny WASI host: enough for a C++ program that uses standard input and output.
class Exit extends Error { constructor(code) { super(`exit ${code}`); this.code = code; } }

export function runWasi(module, stdin, print) {
  const input = new TextEncoder().encode(stdin);
  const decoder = new TextDecoder();
  let offset = 0, instance;
  const view = () => new DataView(instance.exports.memory.buffer);
  const bytes = (p, n) => new Uint8Array(instance.exports.memory.buffer, p, n);
  const iovecs = (ptr, count) => Array.from({ length: count }, (_, i) => {
    const v = view();
    return bytes(v.getUint32(ptr + i * 8, true), v.getUint32(ptr + i * 8 + 4, true));
  });
  const EBADF = 8;
  const api = {
    fd_write(fd, ptr, count, out) {
      let n = 0;
      for (const chunk of iovecs(ptr, count)) { print(decoder.decode(chunk.slice(), { stream: true })); n += chunk.length; }
      view().setUint32(out, n, true);
      return 0;
    },
    fd_read(fd, ptr, count, out) {
      let n = 0;
      for (const chunk of iovecs(ptr, count)) {
        const part = input.subarray(offset, offset + chunk.length);
        chunk.set(part); offset += part.length; n += part.length;
      }
      view().setUint32(out, n, true);
      return 0;
    },
    fd_fdstat_get(fd, ptr) {
      if (fd > 2) return EBADF;
      bytes(ptr, 24).fill(0);
      view().setUint8(ptr, 2);
      view().setBigUint64(ptr + 8, ~0n & 0xffffffffffffffffn, true);
      return 0;
    },
    environ_sizes_get(a, b) { view().setUint32(a, 0, true); view().setUint32(b, 0, true); return 0; },
    args_sizes_get(a, b) { view().setUint32(a, 0, true); view().setUint32(b, 0, true); return 0; },
    clock_time_get(id, precision, ptr) {
      const ms = id === 0 ? Date.now() : performance.now();
      view().setBigUint64(ptr, BigInt(Math.floor(ms * 1e6)), true);
      return 0;
    },
    random_get(ptr, len) { crypto.getRandomValues(bytes(ptr, len)); return 0; },
    fd_seek: () => 70, // not seekable
    fd_prestat_get: () => EBADF,
    fd_prestat_dir_name: () => EBADF,
    proc_exit(code) { throw new Exit(code); },
  };
  const wasi = new Proxy(api, { get: (t, k) => t[k] ?? (() => 0) });
  const imports = {};
  for (const { module: m, name } of WebAssembly.Module.imports(module)) (imports[m] ??= {})[name] = wasi[name];
  instance = new WebAssembly.Instance(module, imports);
  try {
    instance.exports._start();
    return true;
  } catch (e) {
    if (e instanceof Exit) {
      if (e.code) print(`\n[program ended with exit code ${e.code}]\n`);
      return e.code === 0;
    }
    print(`\n[the program crashed: ${e.message}]\n`);
    return false;
  }
}
