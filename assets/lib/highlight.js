// Tiny syntax highlighter for Java, YAML/properties and logs. Escapes first, then wraps tokens.
import { esc } from './dom.js';

const JAVA_KW = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record sealed permits non-sealed yield when null true false').split(' '));

const JAVA_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])')|(@[A-Za-z_][\w.]*)|\b(\d[\d_]*(?:\.\d+)?[LlFfDd]?)\b|\b([A-Za-z_]\w*)\b/g;

function java(src) {
  let out = '', last = 0;
  for (const m of src.matchAll(JAVA_RE)) {
    out += esc(src.slice(last, m.index));
    const [tok, com, str, ann, num, word] = m;
    if (com) out += `<span class="tk-c">${esc(tok)}</span>`;
    else if (str) out += `<span class="tk-s">${esc(tok)}</span>`;
    else if (ann) out += `<span class="tk-a">${esc(tok)}</span>`;
    else if (num) out += `<span class="tk-n">${esc(tok)}</span>`;
    else if (word && JAVA_KW.has(word)) out += `<span class="tk-k">${tok}</span>`;
    else if (word && /^[A-Z]/.test(word)) out += `<span class="tk-t">${tok}</span>`;
    else out += esc(tok);
    last = m.index + tok.length;
  }
  return out + esc(src.slice(last));
}

function yaml(src) {
  return src.split('\n').map((line) => {
    const c = line.match(/^(\s*)(#.*)$/);
    if (c) return `${c[1]}<span class="tk-c">${esc(c[2])}</span>`;
    const kv = line.match(/^(\s*-?\s*)([\w.\-\[\]]+)(\s*[:=])(.*)$/);
    if (kv) return `${esc(kv[1])}<span class="tk-k">${esc(kv[2])}</span>${esc(kv[3])}<span class="tk-s">${esc(kv[4])}</span>`;
    return esc(line);
  }).join('\n');
}

function log(src) {
  return esc(src)
    .replace(/\b(ERROR|WARN)\b/g, '<span class="tk-err">$1</span>')
    .replace(/\b(INFO|DEBUG|TRACE)\b/g, '<span class="tk-k">$1</span>');
}

export function highlight(src, lang = 'java') {
  if (lang === 'java') return java(src);
  if (lang === 'yaml' || lang === 'properties') return yaml(src);
  if (lang === 'log') return log(src);
  return esc(src);
}
