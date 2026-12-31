const words = (s) => new Set(s.split(' '));
const KEYWORDS = {
  cpp: words('alignas auto bool break case catch char class concept const constexpr continue default delete do double else enum explicit extern false final float for friend if inline int long mutable namespace new noexcept nullptr operator override private protected public requires return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void volatile while'),
  php: words('abstract and array as bool break callable case catch class clone const continue declare default do echo else elseif enum extends false final finally float fn for foreach function if implements instanceof int interface isset iterable match mixed namespace never new null or parent print private protected public readonly require require_once return self static string switch this throw trait true try unset use var void while yield'),
  javascript: words('async await break case catch class const continue default delete do else export extends false finally for from function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while yield'),
  bash: words('cd mkdir composer php git npm cp mv rm ls cat if then else fi for in do done echo exit set sudo systemctl apt ssh scp rsync curl gcloud docker drush wp grep find chmod chown journalctl certbot nginx apachectl tail less'),
  sql: words('SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE INDEX DROP ALTER ADD COLUMN PRIMARY KEY FOREIGN REFERENCES NOT NULL UNIQUE DEFAULT JOIN LEFT ON GROUP BY ORDER HAVING LIMIT AS AND OR IN IS LIKE BETWEEN DATABASE USER ROLE GRANT REVOKE ALL TO IDENTIFIED WITH PASSWORD OWNER BEGIN COMMIT ROLLBACK EXPLAIN ANALYZE SHOW FLUSH PRIVILEGES COUNT SUM AVG MIN MAX DESC ASC CASCADE CHECK IF EXISTS CHARACTER COLLATE RETURNING USING FULL RIGHT INNER OUTER CROSS UNION EXCEPT INTERSECT DISTINCT CASE WHEN THEN ELSE END OVER PARTITION RECURSIVE VIEW MATERIALIZED FUNCTION RETURNS LANGUAGE TRIGGER BEFORE AFTER FOR EACH ROW EXECUTE START TRANSACTION ISOLATION LEVEL SAVEPOINT CONSTRAINT GENERATED ALWAYS IDENTITY CONFLICT DO NOTHING FILTER ROWS PRECEDING CURRENT INTERVAL DATE INTEGER BIGINT TEXT NUMERIC BOOLEAN TIMESTAMPTZ JSONB TRUE FALSE ILIKE OFFSET PREPARE SCHEMA DECIMAL VARCHAR NULLS LAST FIRST'),
};
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const STRINGS = String.raw`"(?:\\[\s\S]|[^"\\])*"?|'(?:\\[\s\S]|[^'\\])*'?`;
const RULES = {
  cpp: new RegExp(String.raw`(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(#\s*\w+(?:\s*<[^>\n]*>)?|${STRINGS})|(\b\d[\w.']*)|([A-Za-z_]\w*)`, 'g'),
  php: new RegExp(String.raw`(\/\/[^\n]*|#(?!\[)[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(${STRINGS})|(\b\d[\w.]*)|(\$?[A-Za-z_]\w*)`, 'g'),
  javascript: new RegExp(String.raw`(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(${STRINGS}|\x60(?:\\[\s\S]|[^\x60\\])*\x60?)|(\b\d[\w.]*)|([A-Za-z_$][\w$]*)`, 'g'),
  bash: new RegExp(String.raw`((?:^|(?<=\s))#[^\n]*)|(${STRINGS})|(\b\d+\b)|([A-Za-z_][\w-]*)`, 'gm'),
  html: /(<!--[\s\S]*?(?:-->|$)|\{\{--[\s\S]*?--\}\})|("[^"\n]*"|'[^'\n]*')|(\b\d+\b)|(<\/?[A-Za-z][\w:-]*|\/?>|@[a-z]\w*)/g,
};
RULES.sql = new RegExp(String.raw`(--[^\n]*|\/\*[\s\S]*?\*\/)|('[^']*')|(\b\d[\d.]*)|([A-Za-z_]\w*)`, 'g');
RULES.nginx = /(#[^\n]*)|("[^"\n]*"|'[^'\n]*')|(\b\d+[a-z]?\b)|((?<=^\s*)[a-z_]+(?=[\s;{])|\$\w+)/gm;
RULES.apache = /(^\s*#[^\n]*)|("[^"\n]*")|(\b\d+\b)|((?<=^\s*)<?\/?[A-Z]\w+|%\{\w+\})/gm;
RULES.ini = /(^\s*[#;][^\n]*)|("[^"\n]*")|(\b\d+[A-Za-z]?\b)|((?<=^\s*)[\w.-]+(?=\s*=)|^\[[^\]\n]+\])/gm;
RULES.yaml = /(#[^\n]*)|("[^"\n]*"|'[^'\n]*')|(\b\d+\b)|((?<=^\s*(?:- )?)[\w.\/-]+(?=:))/gm;
const WHOLE = new Set(['html', 'blade', 'twig', 'nginx', 'apache', 'ini', 'yaml']);
RULES.twig = RULES.blade = RULES.html;
RULES.json = RULES.javascript; KEYWORDS.json = KEYWORDS.javascript;

export function highlight(code, lang) {
  const rule = RULES[lang];
  if (!rule) return escape(code);
  let html = '', last = 0;
  for (const m of code.matchAll(rule)) {
    html += escape(code.slice(last, m.index));
    const [text, comment, string, number, word] = m;
    let kind = comment ? 'c' : string ? 's' : number ? 'n' : '';
    if (word) {
      const after = code[m.index + text.length];
      if (WHOLE.has(lang) || KEYWORDS[lang]?.has(word)) kind = 'k';
      else if (word[0] === '$') kind = 'v';
      else if (after === '(') kind = 'f';
      else if (/^[A-Z]/.test(word)) kind = 't';
    }
    html += kind ? `<span class="h-${kind}">${escape(text)}</span>` : escape(text);
    last = m.index + text.length;
  }
  return html + escape(code.slice(last));
}
