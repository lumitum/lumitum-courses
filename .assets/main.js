import { highlight } from './highlight.js';
import { run } from './runner.js';
import { CHECK, CHECKOUT, PRICE, open } from './license.js';

const { root, course, episode } = document.body.dataset;
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(`lumitum:${key}`)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`lumitum:${key}`, JSON.stringify(value)); } catch { /* private mode: keep going */ } },
};
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const NAMES = { cpp: 'C++', php: 'PHP', javascript: 'JavaScript', html: 'HTML page', sql: 'SQL' };
const TITLES = { ...NAMES, html: 'HTML', blade: 'Blade', bash: 'Terminal', json: 'JSON', text: 'Text', nginx: 'nginx', apache: 'Apache', ini: 'Configuration', yaml: 'YAML', twig: 'Twig', css: 'CSS' };
const tidy = (s) => s.replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).join('\n').trim();

/* ---------- from page HTML to widgets ---------- */
// Pages contain plain HTML: <pre data-lang="php">, <pre class="run">, <section class="quiz"> and so on.
// prepare() reads the parts of each widget into `info`, removes them and leaves the finished layout.
const info = new WeakMap();
const data = (widget) => info.get(widget);
const widget = (node, values) => { node.classList.add('widget'); info.set(node, values); return node; };
const text = (node) => node?.textContent ?? '';

function figure(lang, codeHtml, label, output) {
  const code = el('code');
  code.innerHTML = codeHtml;
  const node = el('figure', { className: 'code' }, el('figcaption', { textContent: label || TITLES[lang] || lang }), el('pre', { tabIndex: 0 }, code));
  if (output !== undefined) node.append(el('div', { className: 'out' }, el('span', { textContent: 'Output' }), el('pre', { tabIndex: 0, textContent: output })));
  return node;
}

function prepare(container) {
  const take = (from, selector) => { const node = from.querySelector(`:scope > ${selector}`); node?.remove(); return node; };
  const takeAll = (from, selector) => [...from.querySelectorAll(`:scope > ${selector}`)].map((node) => { node.remove(); return node; });

  container.querySelectorAll('section.exercise').forEach((w) => widget(w, {
    lang: w.dataset.lang, fails: 'fails' in w.dataset,
    code: text(take(w, '.starter')), stdin: text(take(w, '.stdin')), expect: text(take(w, '.expect')), solution: text(take(w, '.solution')),
    hint: take(w, '.hint')?.innerHTML ?? '', require: takeAll(w, '.require').map((p) => ({ re: p.dataset.pattern, message: p.textContent })),
  }));

  container.querySelectorAll('section.command').forEach((w) => widget(w, {
    model: text(take(w, '.answer')), patterns: takeAll(w, '.pattern').map(text), output: text(take(w, '.result')), hint: take(w, '.hint')?.innerHTML ?? '',
  }));

  container.querySelectorAll('section.quiz').forEach((w) => {
    w.querySelectorAll(':scope > ul > li').forEach((li) => {
      const why = take(li, 'small');
      const button = el('button', { type: 'button', innerHTML: li.innerHTML.trim() });
      button.dataset.right = 'right' in li.dataset ? '1' : '0';
      delete li.dataset.right;
      li.replaceChildren(button, el('p', { className: 'why', hidden: true, innerHTML: why.innerHTML }));
    });
    widget(w, {});
  });

  container.querySelectorAll('section.fill').forEach((w) => {
    const pre = w.querySelector('.gaps');
    const { lang, file, part } = pre.dataset;
    const answers = [];
    pre.querySelectorAll('mark').forEach((m) => m.replaceWith(`BLANK${answers.push([m.textContent, ...(m.dataset.also?.split('¦') ?? [])]) - 1}BLANK`));
    const html = highlight(pre.textContent, lang).replace(/(?:<span class="h-\w">)?BLANK(\d+)BLANK(?:<\/span>)?/g, (_, n) =>
      `<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Blank ${+n + 1}" data-n="${n}" style="width:${Math.max(4, ...answers[n].map((a) => a.length)) + 2}ch">`);
    const shown = figure(lang, html, file || part);
    shown.querySelector('pre').removeAttribute('tabindex');
    pre.replaceWith(shown);
    widget(w, { answers });
  });

  container.querySelectorAll('pre[data-lang]').forEach((pre) => {
    const { lang, file, part, insert, stdin = '' } = pre.dataset;
    const code = pre.textContent;
    const after = pre.nextElementSibling;
    const output = after?.matches('pre.output') ? after.textContent : undefined;
    if (output !== undefined) after.remove();
    if (pre.className === 'run') pre.replaceWith(widget(el('section', { className: 'runner' }), { lang, code, output, stdin }));
    else if (pre.className === 'predict') {
      pre.replaceWith(widget(el('section', { className: 'predict' }, el('h3', { textContent: 'Predict the output' }),
        el('p', { textContent: 'Read the code and write what you think it prints. Then check.' }), figure(lang, highlight(code, lang))), { lang, code, output }));
    } else pre.replaceWith(figure(lang, highlight(code, lang), file || part || insert, output));
  });
}

/* ---------- editor ---------- */
function editor(lang, code, draftKey) {
  const paint = el('code');
  const under = el('pre', { ariaHidden: 'true' }, paint);
  const area = el('textarea', { spellcheck: false, autocapitalize: 'off', autocomplete: 'off', wrap: 'off' });
  area.setAttribute('aria-label', `${NAMES[lang]} code editor. Press Escape, then Tab, to leave.`);
  const box = el('div', { className: 'editor' }, under, area);
  const refresh = () => {
    paint.innerHTML = highlight(area.value, lang) + '\n';
    area.rows = area.value.split('\n').length;
  };
  const insert = (text) => { area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end'); area.dispatchEvent(new Event('input')); };
  let leaving = false;
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { leaving = true; return; }
    if (e.key === 'Tab' && !leaving && !e.shiftKey) { e.preventDefault(); insert(lang === 'cpp' || lang === 'php' ? '    ' : '  '); }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const line = area.value.slice(0, area.selectionStart).split('\n').pop();
      insert('\n' + line.match(/^\s*/)[0] + (/[{([]\s*$/.test(line) ? (lang === 'cpp' || lang === 'php' ? '    ' : '  ') : ''));
    }
    leaving = false;
  });
  area.addEventListener('input', () => { refresh(); if (draftKey) store.set(draftKey, area.value); });
  area.value = (draftKey && store.get(draftKey)) || code;
  refresh();
  return { box, area, get value() { return area.value; }, set value(v) { area.value = v; area.dispatchEvent(new Event('input')); } };
}

function lab({ lang, code, output, stdin, check, draftKey }) {
  const ed = editor(lang, code, draftKey);
  const runButton = el('button', { type: 'button', className: 'button', textContent: check ? 'Run and check' : 'Run' });
  const reset = el('button', { type: 'button', className: 'link', textContent: 'Reset code' });
  const status = el('span', { className: 'status', role: 'status' });
  const label = el('span', { textContent: output === undefined ? 'Output' : 'Expected output' });
  const result = el('pre', { tabIndex: 0, textContent: output ?? 'Run the code to see its output.' });
  const out = el('div', { className: 'out' }, label, result);
  const preview = el('div', { className: 'preview' });
  const input = stdin ? el('textarea', { value: stdin, rows: stdin.split('\n').length, spellcheck: false }) : null;
  const inputBox = input ? el('label', { className: 'stdin' }, 'Input typed by the user', input) : '';
  const node = el('div', { className: 'lab' }, el('div', { className: 'lab-name', textContent: NAMES[lang] }), ed.box, inputBox,
    el('div', { className: 'tools' }, runButton, reset, status), preview, out);
  async function go() {
    if (runButton.disabled) return;
    runButton.disabled = true;
    label.textContent = 'Your output';
    result.textContent = '';
    out.classList.remove('bad');
    let text = '', ok = false;
    try {
      ok = await run(lang, ed.value, input?.value ?? '', {
        preview,
        onOutput(t) { text += t; result.textContent = text; },
        onStatus(t) { status.textContent = t; },
      });
      if (!text) result.textContent = ok ? '(the program printed nothing)' : '';
      status.textContent = ok ? '' : 'The program did not finish normally.';
    } catch (e) {
      status.textContent = '';
      result.textContent = `${text}${text && !text.endsWith('\n') ? '\n' : ''}${e.message}`;
    }
    out.classList.toggle('bad', !ok);
    runButton.disabled = false;
    check?.(text, ok, ed.value);
  }
  runButton.addEventListener('click', go);
  reset.addEventListener('click', () => { ed.value = code; if (draftKey) store.set(draftKey, null); });
  ed.area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } });
  return node;
}

/* ---------- widgets ---------- */
const doneKey = `done:${course}`;
function markSolved(name) {
  const solved = store.get(`solved:${course}/${episode}`, []);
  if (!solved.includes(name)) store.set(`solved:${course}/${episode}`, [...solved, name]);
}

function hydrate(container) {
  prepare(container);
  container.querySelectorAll('.runner').forEach((w) => w.append(lab(data(w))));

  container.querySelectorAll('.predict').forEach((w) => {
    const { output, code, lang } = data(w);
    const guess = el('textarea', { rows: Math.min(8, output.split('\n').length + 1), spellcheck: false });
    guess.setAttribute('aria-label', 'Your prediction');
    const verdict = el('p', { className: 'verdict', role: 'status' });
    const slot = el('div');
    const button = el('button', { type: 'button', className: 'button', textContent: 'Check prediction' });
    button.addEventListener('click', () => {
      const right = tidy(guess.value) === tidy(output);
      verdict.textContent = right ? 'Exactly right.' : 'Not quite. Compare with the real output below, then run the code and follow it line by line.';
      verdict.className = `verdict ${right ? 'good' : 'try'}`;
      if (!slot.firstChild) slot.append(lab({ lang, code, output, stdin: '' }));
    });
    w.append(guess, el('div', { className: 'tools' }, button), verdict, slot);
  });

  container.querySelectorAll('.quiz').forEach((w) => w.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const right = button.dataset.right === '1';
    button.classList.add(right ? 'good' : 'try');
    button.setAttribute('aria-label', `${button.textContent} (${right ? 'correct' : 'not correct'})`);
    const why = button.nextElementSibling;
    why.hidden = false;
    why.setAttribute('role', 'status');
  }));

  container.querySelectorAll('.fill').forEach((w) => {
    const { answers } = data(w);
    const inputs = [...w.querySelectorAll('input')];
    const verdict = el('p', { className: 'verdict', role: 'status' });
    const check = () => {
      const same = (s) => s.trim().replace(/\s+/g, ' ').replace(/"/g, "'");
      let good = 0;
      for (const i of inputs) {
        const right = answers[i.dataset.n].some((a) => same(a) === same(i.value));
        i.className = right ? 'good' : 'try';
        i.setAttribute('aria-invalid', String(!right));
        good += right;
      }
      verdict.textContent = good === inputs.length ? 'All correct.' : `${good} of ${inputs.length} correct. Try the marked gaps again.`;
      verdict.className = `verdict ${good === inputs.length ? 'good' : 'try'}`;
    };
    const button = el('button', { type: 'button', className: 'button', textContent: 'Check answers' });
    const show = el('button', { type: 'button', className: 'link', textContent: 'Show answers' });
    button.addEventListener('click', check);
    show.addEventListener('click', () => { for (const i of inputs) i.value = answers[i.dataset.n][0]; check(); });
    inputs.forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); }));
    w.append(el('div', { className: 'tools' }, button, show), verdict);
  });

  container.querySelectorAll('.command').forEach((w) => {
    const { model, patterns, output, hint } = data(w);
    const input = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
    input.setAttribute('aria-label', 'Command');
    const screen = el('pre', { tabIndex: 0, hidden: true });
    const verdict = el('p', { className: 'verdict', role: 'status' });
    const same = (s) => s.trim().replace(/\s+/g, ' ').replace(/"/g, "'");
    const check = () => {
      const typed = same(input.value);
      const right = typed === same(model) || patterns.some((re) => new RegExp(`^(?:${re})$`).test(typed));
      verdict.className = `verdict ${right ? 'good' : 'try'}`;
      verdict.textContent = right ? 'That works.' : 'Not yet. Check the command name, the order and the spaces.';
      if (right && output) { screen.hidden = false; screen.textContent = `$ ${input.value.trim()}\n${output}`; }
    };
    const button = el('button', { type: 'button', className: 'button', textContent: 'Check command' });
    const show = el('button', { type: 'button', className: 'link', textContent: 'Show answer' });
    button.addEventListener('click', check);
    show.addEventListener('click', () => { input.value = model; check(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
    w.append(el('div', { className: 'prompt' }, el('span', { textContent: '$', ariaHidden: 'true' }), input), el('div', { className: 'tools' }, button, show), verdict, screen);
    if (hint) { const d = el('details', {}, el('summary', { textContent: 'Hint' })); d.append(el('p', { innerHTML: hint })); w.append(d); }
  });

  container.querySelectorAll('.exercise').forEach((w, n) => {
    const ex = data(w);
    const verdict = el('p', { className: 'verdict', role: 'status' });
    const goal = el('details', { open: true }, el('summary', { textContent: 'Output to produce' }), el('pre', { tabIndex: 0, textContent: ex.expect }));
    const check = (text, ok, code) => {
      const missing = ex.require.find((r) => !new RegExp(r.re, ex.lang === 'sql' ? 'i' : '').test(code));
      const same = tidy(text) === tidy(ex.expect);
      const pass = (ok || ex.fails) && same && !missing;
      verdict.className = `verdict ${pass ? 'good' : 'try'}`;
      verdict.textContent = pass ? 'Solved. Compare your code with the solution if you like.'
        : !ok && !ex.fails ? 'The program did not run to the end. Read the first message in the output: it usually names the line.'
        : same ? missing.message
        : `The output differs: ${firstDifference(tidy(text), tidy(ex.expect))}`;
      if (pass) markSolved(n);
    };
    const parts = [goal, lab({ ...ex, code: ex.code, output: undefined, check, draftKey: `draft:${course}/${episode}/${n}` }), verdict];
    if (ex.hint) { const d = el('details', {}, el('summary', { textContent: 'Hint' })); d.append(el('p', { innerHTML: ex.hint })); parts.push(d); }
    const code = el('code'); code.innerHTML = highlight(ex.solution, ex.lang);
    parts.push(el('details', {}, el('summary', { textContent: 'Solution' }), el('pre', { tabIndex: 0 }, code)));
    w.append(...parts);
    if (store.get(`solved:${course}/${episode}`, []).includes(n)) { verdict.textContent = 'You have solved this one.'; verdict.className = 'verdict good'; }
  });
}
function firstDifference(got, want) {
  const g = got.split('\n'), w = want.split('\n');
  const at = w.findIndex((line, i) => line !== g[i]);
  if (at === -1) return `there is extra output after line ${w.length}.`;
  return `line ${at + 1} should be "${w[at]}"${g[at] === undefined || (at === 0 && !got) ? ' but it is missing.' : ` but is "${g[at]}".`}`;
}

/* ---------- licence ---------- */
async function unlockEpisode(panel) {
  const licence = store.get('licence');
  if (!licence || !panel) return;
  const message = panel.querySelector('[data-lock-message]');
  message.textContent = 'Opening the episode…';
  try {
    const html = await open(licence, document.getElementById('sealed').textContent);
    const holder = document.getElementById('episode');
    holder.innerHTML = html;
    document.querySelector('[data-finish]').hidden = false;
    hydrate(holder);
    showOwned();
  } catch { message.textContent = 'Your saved licence key is no longer valid. Enter the new key or contact us.'; }
}

// Removes the locks and turns the offer into a download when this browser has a licence key.
function showOwned() {
  if (!store.get('licence')) return;
  document.querySelectorAll('.episodes li[data-paid]:not(.done) .state').forEach((state) => { state.textContent = ''; });
  document.querySelectorAll('.top [data-unlock]').forEach((button) => { button.textContent = 'My licence'; });
  const start = document.querySelector('[data-continue]');
  if (start) start.textContent = start.textContent.replace(' free', '');
  const offer = document.querySelector('[data-buy]');
  if (offer && !offer.querySelector('.download')) offer.replaceChildren(el('h2', { textContent: 'Your courses' }), downloadBox());
}

function downloadBox() {
  const button = el('button', { type: 'button', className: 'button', textContent: 'Download all courses' });
  const status = el('p', { className: 'small', role: 'status' });
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Collecting the courses…';
    try {
      const { downloadCourses } = await import('./download.js');
      await downloadCourses({ root, licence: store.get('licence'), prepare, data, figure, highlight, el, onProgress(done, total) { status.textContent = `Episode ${done} of ${total}`; } });
      status.textContent = 'Done. Unpack the ZIP file and open index.html.';
    } catch (e) { status.textContent = e.name === 'OperationError' ? 'Your saved licence key is no longer valid. Enter the new key first.' : 'The download did not succeed. Check your connection and try again.'; }
    button.disabled = false;
  });
  return el('div', { className: 'download' }, el('p', { textContent: 'Save every episode to your computer as a ZIP file and read them without a connection, with all answers and solutions. Running code needs the website.' }), button, status);
}

let dialog;
async function unlockDialog(given) {
  if (!dialog) {
    const input = el('input', { id: 'key', autofocus: true, type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, required: true, placeholder: 'LUMITUM-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX' });
    const status = el('p', { role: 'status' });
    const close = el('button', { type: 'button', className: 'close', textContent: '×', ariaLabel: 'Close' });
    const form = el('form', {}, el('label', { htmlFor: 'key', textContent: 'Licence key' }), input, el('button', { className: 'button', textContent: 'Unlock' }), status);
    const title = el('h2', { id: 'unlock-title' });
    const intro = el('p', { textContent: 'Paste the key you received after your purchase. It opens every course in this browser. Use the same key on your other devices.' });
    const owned = el('div', {}, el('p', { className: 'good', textContent: 'All courses are unlocked in this browser.' }), downloadBox());
    dialog = el('dialog', { id: 'unlock' }, close, title, intro, form, owned);
    dialog.show = (unlocked) => {
      title.textContent = unlocked ? 'Your licence' : 'Enter your licence key';
      intro.hidden = form.hidden = unlocked;
      owned.hidden = !unlocked;
    };
    dialog.setAttribute('aria-labelledby', 'unlock-title');
    const say = (kind, message) => { status.className = kind; status.textContent = message; };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      say('', 'Checking…');
      try { await open(input.value, CHECK); } catch { say('try', 'This key is not valid. Check for missing or wrong characters.'); return; }
      store.set('licence', input.value.trim());
      dialog.show(true);
      showOwned();
      const panel = document.querySelector('[data-locked]');
      if (panel) { await unlockEpisode(panel); dialog.close(); }
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // the area around the dialog
    dialog.addEventListener('close', () => { input.value = ''; say('', ''); });
    dialog.fill = (key) => { input.value = key; form.requestSubmit(); };
    document.body.append(dialog);
  }
  const saved = store.get('licence');
  const valid = Boolean(saved) && await open(saved, CHECK).then(() => true, () => false);
  dialog.show(valid && !given);
  if (!dialog.open) dialog.showModal();
  if (given) dialog.fill(given);
}

/* ---------- page ---------- */
document.getElementById('footer-year').textContent = new Date().getFullYear();
const done = course ? store.get(doneKey, []) : [];
if (course) {
  document.querySelectorAll('.episodes li').forEach((li) => {
    const state = li.querySelector('.state');
    if (done.includes(li.dataset.slug)) { li.classList.add('done'); state.textContent = 'Done'; }
  });
  showOwned();
  const go = document.querySelector('[data-continue]');
  if (go && done.length) {
    const next = [...document.querySelectorAll('.episodes li')].find((li) => !done.includes(li.dataset.slug));
    if (next) { go.href = next.querySelector('a').getAttribute('href'); go.textContent = `Continue: ${next.querySelector('.name').textContent}`; } else go.textContent = 'Course finished. Start again';
  }
  document.querySelector('[data-finish]')?.addEventListener('click', () => { if (!done.includes(episode)) store.set(doneKey, [...done, episode]); });
}
document.querySelectorAll('[data-progress]').forEach((bar) => {
  const n = store.get(`done:${bar.dataset.progress}`, []).length;
  if (n) { bar.hidden = false; bar.firstElementChild.style.width = `${Math.min(100, (n / bar.dataset.total) * 100)}%`; }
});
const toc = document.querySelector('.toc details');
if (toc) { const wide = matchMedia('(min-width: 64rem)'); const sync = () => { toc.open = wide.matches; }; sync(); wide.addEventListener('change', sync); }
hydrate(document);
if (CHECKOUT) document.querySelectorAll('[data-checkout]').forEach((b) => b.replaceWith(el('a', { className: 'button', href: CHECKOUT, textContent: `Buy the licence key${PRICE ? ` · ${PRICE}` : ''}` })));
unlockEpisode(document.querySelector('[data-locked]'));
document.addEventListener('click', (e) => { if (e.target.closest('[data-unlock]')) unlockDialog(); });
// index.html#unlock opens the dialog, index.html#unlock=KEY also enters the key.
const [, link, given] = location.hash.match(/^#(unlock)(?:=(.+))?$/) ?? [];
if (link) { history.replaceState(null, '', location.pathname); unlockDialog(given && decodeURIComponent(given)); }
