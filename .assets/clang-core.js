export const CLANG_FLAGS = ['-std=c++20', '-O0', '-Wall', '-fno-exceptions', '-fno-color-diagnostics'];

// Returns { module } on success; compiler messages go to print.
export async function compileCpp(clang, code, print) {
  const decoder = new TextDecoder();
  const messages = [];
  try {
    const out = await clang(['clang++', 'main.cpp', ...CLANG_FLAGS, '-o', 'main.wasm'], { 'main.cpp': code }, {
      stdout: () => {},
      stderr: (b) => { if (b) messages.push(decoder.decode(b, { stream: true })); },
      fetchProgress: () => {},
    });
    const text = messages.join('');
    if (text.trim()) print(text);
    return { module: await WebAssembly.compile(out['main.wasm']) };
  } catch (e) {
    print(messages.join('') || `${e}\n`);
    return { module: null };
  }
}
