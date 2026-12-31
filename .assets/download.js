// Builds a ZIP of all courses in the browser of a licence holder. The pages in it are plain HTML
// that opens from disk: no scripts, with answers and solutions behind fold-outs.
import { open } from './license.js';

const FILES = ['main.css', 'sql-seed.sql', 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'IBMPlexSans-Regular.ttf', 'SpaceGrotesk-Regular.ttf', 'SpaceGrotesk-Bold.ttf'];
const SITE = 'https://www.lumitum.com/lumitum-courses/';

/* ---------- ZIP ---------- */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = (bytes) => { let c = ~0; for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
const deflate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
const record = (...fields) => { // [size, value] pairs, little endian
  const view = new DataView(new ArrayBuffer(fields.reduce((n, [size]) => n + size, 0)));
  let at = 0;
  for (const [size, value] of fields) { if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += size; }
  return new Uint8Array(view.buffer);
};
async function zip(files) {
  const now = new Date(), parts = [], directory = [];
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  for (const [path, bytes] of files) {
    const name = new TextEncoder().encode(path), packed = await deflate(bytes);
    const common = [[2, 20], [2, 0x800], [2, 8], [2, time], [2, date], [4, crc32(bytes)], [4, packed.length], [4, bytes.length], [2, name.length], [2, 0]];
    const head = record([4, 0x04034b50], ...common);
    parts.push(head, name, packed);
    directory.push(record([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), name);
    offset += head.length + name.length + packed.length;
  }
  const size = directory.reduce((n, d) => n + d.length, 0);
  return new Blob([...parts, ...directory, record([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0])], { type: 'application/zip' });
}

/* ---------- pages ---------- */
export async function downloadCourses({ root, licence, prepare, data, figure, highlight, el, onProgress }) {
  const base = new URL(root, document.baseURI);
  const get = async (path) => { const r = await fetch(new URL(path, base)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; };
  const page = async (path) => new DOMParser().parseFromString(await (await get(path)).text(), 'text/html');
  const fold = (title, ...content) => el('details', {}, el('summary', { textContent: title }), ...content);
  const pre = (textContent) => el('pre', { textContent });
  const html = (innerHTML) => el('p', { innerHTML });

  // The interactive parts without a script.
  function flatten(container) {
    prepare(container);
    container.querySelectorAll('.widget').forEach((w) => {
      const d = data(w);
      const code = (text, label) => figure(d.lang, highlight(text, d.lang), label);
      if (w.matches('.runner')) w.replaceWith(figure(d.lang, highlight(d.code, d.lang), '', d.output));
      else if (w.matches('.predict')) { w.querySelector('p').textContent = 'Read the code and write down what you think it prints. Then check.'; w.append(fold('Output', pre(d.output))); }
      else if (w.matches('.quiz')) {
        const answers = el('ul');
        w.querySelectorAll('button').forEach((b) => {
          answers.append(el('li', { innerHTML: `<strong>${b.dataset.right === '1' ? 'Right' : 'Wrong'}: ${b.innerHTML}</strong><br>${b.nextElementSibling.innerHTML}` }));
          b.parentNode.replaceChildren(html(b.innerHTML));
        });
        w.append(fold('Answer', answers));
      } else if (w.matches('.fill')) w.append(fold('Answers', el('ol', {}, ...d.answers.map((a) => el('li', {}, el('code', { textContent: a[0] }))))));
      else if (w.matches('.command')) {
        if (d.hint) w.append(fold('Hint', html(d.hint)));
        w.append(fold('Answer', pre(d.model + (d.output ? `\n${d.output}` : ''))));
      } else if (w.matches('.exercise')) {
        w.append(code(d.code, 'Code to start with'));
        if (d.stdin) w.append(el('p', { textContent: 'Input typed by the user:' }), pre(d.stdin));
        w.append(el('p', { textContent: 'Output to produce:' }), pre(d.expect));
        if (d.hint) w.append(fold('Hint', html(d.hint)));
        w.append(fold('Solution', code(d.solution)));
      }
    });
  }

  function finish(doc) {
    doc.querySelectorAll('script, noscript, [data-buy], .bar, .state, link[rel=canonical], meta[property]').forEach((n) => n.remove());
    doc.querySelectorAll('[data-unlock]').forEach((n) => n.replaceWith(el('a', { href: SITE, textContent: 'Open the website' })));
    doc.querySelectorAll('.toc details').forEach((n) => { n.open = true; });
    doc.querySelectorAll('[data-finish]').forEach((n) => { n.hidden = false; });
    doc.querySelectorAll('[href*=".assets/"]').forEach((n) => n.setAttribute('href', n.getAttribute('href').replace('.assets/', 'assets/').replace(/\?.*$/, '')));
    doc.querySelector('#page-footer p').textContent = 'Offline copy for the licence holder’s personal use.';
    return new TextEncoder().encode(`<!DOCTYPE html>\n${doc.documentElement.outerHTML}\n`);
  }

  const files = [], jobs = [];
  const home = await page('index.html');
  const courses = [...home.querySelectorAll('.course')].map((a) => a.dataset.tone);
  home.querySelector('.facts').remove();
  home.querySelectorAll('.course small').forEach((n) => { n.textContent = n.textContent.split(',')[0]; });
  home.querySelector('.hero').replaceChildren(el('div', {}, el('h1', { textContent: 'Lumitum Courses' }),
    el('p', { className: 'lead', innerHTML: `Your offline copy. Everything can be read without a connection. To run code and have exercises checked, use <a href="${SITE}">the website</a> with your licence key.` })));
  files.push(['index.html', finish(home)]);

  for (const id of courses) {
    const index = await page(`${id}/index.html`);
    index.querySelector('[data-continue]').textContent = 'Start episode 1';
    for (const li of index.querySelectorAll('.episodes li')) jobs.push(`${id}/${li.dataset.slug}.html`);
    files.push([`${id}/index.html`, finish(index)]);
  }
  for (const f of FILES) files.push([`assets/${f}`, new Uint8Array(await (await get(`.assets/${f}`)).arrayBuffer())]);

  const total = jobs.length;
  let done = 0;
  const work = async () => {
    while (jobs.length) {
      const path = jobs.shift(), doc = await page(path), episode = doc.getElementById('episode'), sealed = doc.getElementById('sealed');
      if (sealed) episode.innerHTML = await open(licence, sealed.textContent);
      flatten(episode);
      files.push([path, finish(doc)]);
      onProgress(++done, total);
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));

  files.sort(([a], [b]) => (a < b ? -1 : 1));
  const link = el('a', { href: URL.createObjectURL(await zip(files.map(([path, bytes]) => [`lumitum-courses/${path}`, bytes]))), download: 'lumitum-courses.zip' });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
