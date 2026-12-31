import { inspect } from './inspect.js';

const LIMIT_MS = 10_000;
const MAX_OUTPUT = 60_000;
const SIZE = { cpp: 26_747_119, php: 4_059_305, sql: 5_399_931 }
const TOOL = { cpp: 'the C++ compiler', php: 'PHP', sql: 'PostgreSQL' };

let compiler = null; // kept alive between runs: loading it is the slow part
let phpModule = null;
let sqlFiles = null;
let spareDatabase = null; // the next run gets a fresh database that is already open

function job(worker, message, { onOutput, onStatus, lang, limited }) {
  return new Promise((resolve, reject) => {
    let timer, printed = 0;
    const finish = (fn, value) => { clearTimeout(timer); fn(value); };
    worker.onerror = (e) => finish(reject, new Error(e.message || 'The runner could not start.'));
    worker.onmessage = ({ data: { type, data } }) => {
      if (type === 'output') {
        printed += data.length;
        if (printed > MAX_OUTPUT) finish(reject, new Error('Stopped: the program printed too much. Is a loop missing its exit?'));
        else onOutput(data);
      } else if (type === 'download') onStatus(`Downloading ${TOOL[lang]}, first time only: ${Math.min(100, Math.round((data / SIZE[lang]) * 100))}%`);
      else if (type === 'status') {
        onStatus(data === 'compiling' ? 'Compiling…' : 'Running…');
        if (limited && data === 'running') timer = setTimeout(() => finish(reject, new Error('Stopped after 10 seconds. Is a loop missing its exit?')), LIMIT_MS);
      } else if (type === 'done') finish(resolve, data);
      else if (type === 'error') finish(reject, new Error(data));
    };
    worker.postMessage(message);
  });
}
const spawn = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

async function once(message, options) {
  const worker = spawn();
  try { return await job(worker, message, { ...options, limited: true }); } finally { worker.terminate(); }
}

function runPage(code, { onOutput, onStatus, preview }) {
  // Opaque-origin iframe: page code cannot reach this site or its storage.
  return new Promise((resolve) => {
    preview.replaceChildren();
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-forms');
    frame.title = 'Page preview';
    const bridge = `<script>(()=>{const inspect=${inspect.toString()};
const send=(t)=>parent.postMessage({lumitum:'page',text:t+'\\n'},'*');
for(const k of ['log','info','debug','warn','error'])console[k]=(...a)=>send(a.map(x=>inspect(x)).join(' '));
addEventListener('error',e=>send('Uncaught '+(e.error?e.error.name+': '+e.error.message:e.message)));
addEventListener('unhandledrejection',e=>send('Uncaught '+inspect(e.reason)));
addEventListener('load',()=>setTimeout(()=>parent.postMessage({lumitum:'done'},'*'),50));})();<\/script>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:1rem;color:#111;background:#fff}</style>`;
    const listen = (event) => {
      if (event.source !== frame.contentWindow) return;
      if (event.data?.lumitum === 'page') onOutput(event.data.text);
      if (event.data?.lumitum === 'done') resolve(true);
    };
    window.addEventListener('message', listen);
    frame.srcdoc = /<!doctype[^>]*>/i.test(code) ? code.replace(/<!doctype[^>]*>/i, (m) => m + bridge) : `<!doctype html>${bridge}${code}`;
    onStatus('Running…');
    preview.append(frame);
  });
}

export async function run(lang, code, stdin, options) {
  const full = { ...options, lang };
  if (lang === 'html') return runPage(code, full);
  if (lang === 'javascript') return once({ job: 'js-run', code }, full);
  if (lang === 'php') {
    full.onStatus('Starting PHP…');
    phpModule ??= once({ job: 'php-load' }, full).catch((e) => { phpModule = null; throw e; });
    return once({ job: 'php-run', module: await phpModule, code }, full);
  }
  if (lang === 'sql') {
    full.onStatus('Starting PostgreSQL…');
    sqlFiles ??= once({ job: 'sql-load' }, full).catch((e) => { sqlFiles = null; throw e; });
    const loaded = await sqlFiles;
    const prepare = () => { const worker = spawn(); const ready = job(worker, { job: 'sql-open', ...loaded }, full); ready.catch(() => {}); return { worker, ready }; };
    const { worker, ready } = spareDatabase ?? prepare();
    spareDatabase = null;
    try {
      await ready;
      return await job(worker, { job: 'sql-run', code }, { ...full, limited: true });
    } finally { worker.terminate(); spareDatabase ??= prepare(); }
  }
  if (lang === 'cpp') {
    full.onStatus('Starting the compiler…');
    compiler ??= spawn();
    let module;
    try { module = await job(compiler, { job: 'cpp-compile', code }, full); } catch (e) { compiler.terminate(); compiler = null; throw e; }
    return module ? once({ job: 'cpp-run', module, stdin }, full) : false;
  }
  throw new Error(`No runner for ${lang}`);
}
