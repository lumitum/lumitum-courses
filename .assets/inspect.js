// Formats values the way developers expect a JavaScript console to.
// Must stay self-contained: its source text is also injected into page previews.
export function inspect(value, nested = false, seen = []) {
  const quote = (s) => (s.includes("'") ? JSON.stringify(s) : `'${s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n')}'`);
  if (value === null) return 'null';
  const type = typeof value;
  if (type === 'string') return nested ? quote(value) : value;
  if (type === 'bigint') return `${value}n`;
  if (type === 'number') return Object.is(value, -0) ? '-0' : String(value);
  if (type === 'symbol') return value.toString();
  if (type === 'function') {
    if (/^class\b/.test(Function.prototype.toString.call(value))) return `[class ${value.name || '(anonymous)'}]`;
    return value.name ? `[Function: ${value.name}]` : '[Function (anonymous)]';
  }
  if (type !== 'object') return String(value);
  if (seen.includes(value)) return '[Circular]';
  const next = [...seen, value];
  const show = (v) => inspect(v, true, next);
  const tag = Object.prototype.toString.call(value).slice(8, -1);
  if (value instanceof Error || tag === 'Error') return nested ? `[${value.name}: ${value.message}]` : `${value.name}: ${value.message}`;
  if (tag === 'Date') return Number.isNaN(+value) ? 'Invalid Date' : value.toISOString();
  if (tag === 'RegExp') return String(value);
  if (tag === 'Promise') return 'Promise { <pending> }';
  if (typeof Node !== 'undefined' && value instanceof Node) return value.outerHTML ?? value.nodeName;
  const wrap = (open, items, close) => (items.length ? `${open} ${items.join(', ')} ${close}` : open + close);
  if (Array.isArray(value)) {
    const items = [];
    for (let i = 0; i < value.length; i++) items.push(i in value ? show(value[i]) : '<empty>');
    return wrap('[', items, ']');
  }
  if (tag === 'Map') return `Map(${value.size}) ` + wrap('{', [...value].map(([k, v]) => `${show(k)} => ${show(v)}`), '}');
  if (tag === 'Set') return `Set(${value.size}) ` + wrap('{', [...value].map(show), '}');
  const name = value.constructor?.name;
  const prefix = Object.getPrototypeOf(value) === null ? '[Object: null prototype] ' : name && name !== 'Object' ? `${name} ` : '';
  const fields = Object.entries(Object.getOwnPropertyDescriptors(value))
    .filter(([, d]) => d.enumerable)
    .map(([k, d]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : quote(k)}: ${d.get ? '[Getter]' : show(d.value)}`);
  return prefix + wrap('{', fields, '}');
}
