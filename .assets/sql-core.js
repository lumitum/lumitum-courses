// Runs SQL in a fresh PostgreSQL that already contains the tea shop, and prints results the way psql does.
const NUMERIC = new Set([20, 21, 23, 26, 700, 701, 1700]);

// Splits a script into statements; quotes, comments and $$ bodies may contain semicolons.
export function splitSql(source) {
  const parts = [];
  let start = 0;
  const token = /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:[^']|'')*(?:'|$)|"[^"]*(?:"|$)|(\$\w*\$)[\s\S]*?(?:\1|$)|;/g;
  for (const m of source.matchAll(token)) if (m[0] === ';') { parts.push(source.slice(start, m.index + 1)); start = m.index + 1; }
  parts.push(source.slice(start));
  return parts.map((s) => s.trim()).filter((s) => s.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, '').trim());
}

function table(fields, rows) {
  const cells = rows.map((r) => r.map((v) => (v === null ? 'NULL' : String(v))));
  const widths = fields.map((f, i) => Math.max(f.name.length, ...cells.map((r) => r[i].length)));
  const middle = (s, w) => { const left = Math.floor((w - s.length) / 2); return ' '.repeat(left) + s + ' '.repeat(w - s.length - left); };
  const line = (values) => ` ${values.join(' | ')}`.trimEnd();
  return [
    line(fields.map((f, i) => middle(f.name, widths[i]))),
    widths.map((w) => '-'.repeat(w + 2)).join('+'),
    ...cells.map((r) => line(r.map((v, i) => (NUMERIC.has(fields[i].dataTypeID) ? v.padStart(widths[i]) : v.padEnd(widths[i]))))),
    `(${rows.length} row${rows.length === 1 ? '' : 's'})`,
  ].join('\n');
}

export async function openDatabase({ PGlite }, files, seed) {
  const db = await PGlite.create(files);
  await fill(db, seed);
  return db;
}
const fill = (db, seed) => db.exec(`SET client_min_messages = warning; SET timezone = 'UTC'; ${seed} ANALYZE; SET client_min_messages = notice;`);
export async function resetDatabase(db, seed) {
  await db.exec('ROLLBACK').catch(() => {});
  await db.exec('RESET ALL; DEALLOCATE ALL; SET client_min_messages = warning; DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await fill(db, seed);
}

export async function runSql({ protocol }, db, source, print) {
  let fine = true, first = true;
  for (const statement of splitSql(source)) {
    const notices = [];
    const { messages } = await db.execProtocol(protocol.serialize.query(statement), { throwOnError: false, onNotice: (n) => notices.push(n) });
    const out = notices.map((n) => `${n.severity || 'NOTICE'}:  ${n.message}`);
    let fields = null, rows = [];
    for (const m of messages) {
      if (m.name === 'rowDescription') { fields = m.fields; rows = []; } else if (m.name === 'dataRow') rows.push(m.fields);
      else if (m.name === 'commandComplete') { out.push(fields ? table(fields, rows) : m.text); fields = null; } else if (m.name === 'error') {
        fine = false;
        out.push(`ERROR:  ${m.message}`);
        if (m.detail) out.push(`DETAIL:  ${m.detail}`);
        if (m.hint) out.push(`HINT:  ${m.hint}`);
      }
    }
    if (out.length) { print(`${first ? '' : '\n'}${out.join('\n')}\n`); first = false; }
  }
  return fine;
}
