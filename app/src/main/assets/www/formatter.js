/* Spotless Mobile - Pure JS Offline Code Formatter & Diff Engine */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SpotlessFormatter = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DEFAULT_OPTIONS = {
    language: 'auto',
    indentStyle: 'spaces', // 'spaces' | 'tabs'
    indentSize: 2,         // 2 | 4
    lineEnding: 'lf',      // 'lf' | 'crlf'
    trimTrailingWhitespace: true,
    endWithNewline: true,
    collapseBlankLines: true,
    sortImports: false,
    licenseHeader: ''
  };

  function makeIndent(options, level) {
    if (level <= 0) return '';
    if (options.indentStyle === 'tabs') {
      return '\t'.repeat(level);
    }
    return ' '.repeat(options.indentSize * level);
  }

  function detectLanguage(code) {
    const trimmed = code.trim();
    if (!trimmed) return 'plain';
    if ((trimmed.startsWith('{') || trimmed.startsWith('['))) {
      try {
        JSON.parse(trimmed);
        return 'json';
      } catch (_) {
        if (/^\{\s*"[^"]+"\s*:/.test(trimmed)) return 'json';
      }
    }
    if (/^<!DOCTYPE html|<html[\s>]|<\/[a-zA-Z][\w-]*>|<[a-zA-Z][\w-]*[^>]*\/>/i.test(trimmed)) {
      return 'xml';
    }
    if (/^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH)\b/im.test(trimmed) && /\b(FROM|WHERE|TABLE|INTO|VALUES|SET)\b/i.test(trimmed)) {
      return 'sql';
    }
    if (/^(package\s+[\w.]+;|import\s+[\w.*]+;|public\s+class\s+|private\s+|protected\s+)/m.test(trimmed)) {
      return 'java';
    }
    if (/^(const|let|var|function|export|import\s+.*\s+from)\b/m.test(trimmed) || /=>\s*\{/.test(trimmed)) {
      return 'js';
    }
    if (/^def\s+\w+\s*\(|^from\s+\w+\s+import\b|^class\s+\w+\s*:/m.test(trimmed)) {
      return 'python';
    }
    if (/^[.#]?[a-zA-Z0-9_-]+\s*\{[^}]*:[^}]*\}/s.test(trimmed) && /:\s*[^;]+;/.test(trimmed)) {
      return 'css';
    }
    if (/^#{1,6}\s+.+/m.test(trimmed) || /^[-*]\s+\[[ xX]\]/m.test(trimmed)) {
      return 'markdown';
    }
    if (/^[a-zA-Z0-9_-]+:\s*(\S|$)/m.test(trimmed) && !/[;{}]/.test(trimmed)) {
      return 'yaml';
    }
    return 'plain';
  }

  function normalizeLineEndingsToLF(text) {
    return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  }

  function sortLeadingImports(text, lang) {
    const lines = text.split('\n');
    const isImportLine = (line) => {
      const t = line.trim();
      if (lang === 'java') return /^import\s+(static\s+)?[\w.*]+\s*;?$/.test(t);
      if (lang === 'js') return /^import\s+.+$/.test(t);
      if (lang === 'python') return /^(import\s+\S+|from\s+\S+\s+import\s+.+)$/.test(t);
      return false;
    };

    const result = [];
    let i = 0;
    while (i < lines.length) {
      if (isImportLine(lines[i])) {
        const block = [];
        while (i < lines.length && isImportLine(lines[i])) {
          block.push(lines[i].trim());
          i++;
        }
        // Deduplicate & sort imports cleanly
        const unique = Array.from(new Set(block));
        unique.sort((a, b) => {
          const aStatic = a.startsWith('import static ');
          const bStatic = b.startsWith('import static ');
          if (lang === 'java' && aStatic !== bStatic) return aStatic ? 1 : -1;
          return a.localeCompare(b);
        });
        result.push(...unique);
      } else {
        result.push(lines[i]);
        i++;
      }
    }
    return result.join('\n');
  }

  function formatBraceLanguage(text, options) {
    const lines = text.split('\n');
    const out = [];
    let indent = 0;
    let inBlockComment = false;

    for (let raw of lines) {
      const trimmed = raw.trim();
      if (!trimmed) {
        out.push('');
        continue;
      }

      if (inBlockComment) {
        const prefix = makeIndent(options, indent) + (trimmed.startsWith('*') ? ' ' : '');
        out.push(prefix + trimmed);
        if (trimmed.includes('*/')) inBlockComment = false;
        continue;
      }

      // Count braces outside strings and single-line comments
      let opens = 0;
      let closes = 0;
      let leadingCloses = 0;
      let sawNonClose = false;
      let inStr = null;

      for (let i = 0; i < trimmed.length; i++) {
        const ch = trimmed[i];
        const next = trimmed[i + 1];

        if (inStr) {
          if (ch === '\\') { i++; continue; }
          if (ch === inStr) inStr = null;
          continue;
        }
        if (ch === '/' && next === '/') break;
        if (ch === '/' && next === '*') {
          const endIdx = trimmed.indexOf('*/', i + 2);
          if (endIdx === -1) {
            inBlockComment = true;
            break;
          }
          i = endIdx + 1;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
          inStr = ch;
          sawNonClose = true;
          continue;
        }
        if (ch === '}' || ch === ']' || ch === ')') {
          if (!sawNonClose) leadingCloses++;
          closes++;
        } else if (ch === '{' || ch === '[' || ch === '(') {
          opens++;
          sawNonClose = true;
        } else if (!/\s/.test(ch)) {
          sawNonClose = true;
        }
      }

      const lineIndent = Math.max(0, indent - leadingCloses);
      out.push(makeIndent(options, lineIndent) + trimmed);
      indent = Math.max(0, indent + opens - closes);
    }

    return out.join('\n');
  }

  function formatJson(text, options) {
    const parsed = JSON.parse(text);
    const space = options.indentStyle === 'tabs' ? '\t' : options.indentSize;
    return JSON.stringify(parsed, null, space);
  }

  function formatXmlHtml(text, options) {
    const voidTags = new Set([
      'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
      'link', 'meta', 'param', 'source', 'track', 'wbr'
    ]);

    const normalized = text.replace(/>\s+</g, '><').trim();
    const tokens = normalized.match(/<!--[\s\S]*?-->|<![\s\S]*?>|<\?[\s\S]*?\?>|<[^>]+>|[^<]+/g) || [];
    const out = [];
    let indent = 0;

    for (let token of tokens) {
      const t = token.trim();
      if (!t) continue;

      if (t.startsWith('</')) {
        indent = Math.max(0, indent - 1);
        out.push(makeIndent(options, indent) + t);
      } else if (t.startsWith('<!--') || t.startsWith('<!') || t.startsWith('<?')) {
        out.push(makeIndent(options, indent) + t);
      } else if (t.startsWith('<')) {
        const tagMatch = t.match(/^<([a-zA-Z0-9:_-]+)/);
        const tagName = tagMatch ? tagMatch[1].toLowerCase() : '';
        const selfClosing = t.endsWith('/>') || voidTags.has(tagName);
        out.push(makeIndent(options, indent) + t);
        if (!selfClosing) indent++;
      } else {
        out.push(makeIndent(options, indent) + t);
      }
    }

    return out.join('\n');
  }

  function formatCss(text, options) {
    let s = text
      .replace(/\s*\{\s*/g, ' {\n')
      .replace(/\s*;\s*/g, ';\n')
      .replace(/\s*\}\s*/g, '\n}\n');
    const lines = s.split('\n');
    const out = [];
    let indent = 0;

    for (let raw of lines) {
      const t = raw.trim();
      if (!t) continue;
      if (t.startsWith('}')) {
        indent = Math.max(0, indent - 1);
        out.push(makeIndent(options, indent) + t);
        if (indent === 0) out.push('');
      } else if (t.endsWith('{')) {
        out.push(makeIndent(options, indent) + t);
        indent++;
      } else {
        out.push(makeIndent(options, indent) + t);
      }
    }
    return out.join('\n');
  }

  function formatSql(text, options) {
    const keywords = [
      'select', 'from', 'where', 'group by', 'order by', 'having',
      'limit', 'offset', 'inner join', 'left join', 'right join',
      'full join', 'join', 'on', 'and', 'or', 'insert into', 'values',
      'update', 'set', 'delete from', 'create table', 'alter table',
      'drop table', 'union all', 'union', 'as', 'distinct', 'count',
      'sum', 'avg', 'min', 'max', 'case', 'when', 'then', 'else', 'end',
      'asc', 'desc', 'in', 'is', 'null', 'not', 'between', 'like'
    ];

    // Protect single-quoted strings
    const strings = [];
    let s = text.replace(/'(?:''|[^'])*'/g, (m) => {
      strings.push(m);
      return `__SQLSTR_${strings.length - 1}__`;
    });

    s = s.replace(/\s+/g, ' ').trim();
    const sorted = [...keywords].sort((a, b) => b.length - a.length);
    for (const kw of sorted) {
      const re = new RegExp(`\\b${kw.replace(/ /g, '\\s+')}\\b`, 'gi');
      s = s.replace(re, kw.toUpperCase());
    }

    const majorClauses = [
      'SELECT', 'FROM', 'WHERE', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN',
      'FULL JOIN', 'JOIN', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT',
      'OFFSET', 'UNION ALL', 'UNION', 'VALUES', 'SET'
    ];
    for (const clause of majorClauses) {
      const re = new RegExp(`\\s+(${clause})\\b`, 'g');
      s = s.replace(re, '\n$1');
    }

    const ind = makeIndent(options, 1);
    s = s.replace(/\s+(AND|OR)\b/g, `\n${ind}$1`);

    s = s.replace(/__SQLSTR_(\d+)__/g, (_, idx) => strings[Number(idx)]);
    return s;
  }

  function formatIndentCleanup(text, options) {
    // Convert leading tabs/spaces cleanly for Python/YAML/Plain
    const unit = options.indentStyle === 'tabs' ? '\t' : ' '.repeat(options.indentSize);
    return text.split('\n').map((line) => {
      const match = line.match(/^([ \t]+)/);
      if (!match) return line;
      const ws = match[1];
      const expanded = ws.replace(/\t/g, ' '.repeat(options.indentSize));
      const rest = line.slice(ws.length);
      if (options.indentStyle === 'tabs') {
        const levels = Math.floor(expanded.length / options.indentSize);
        const rem = expanded.length % options.indentSize;
        return unit.repeat(levels) + ' '.repeat(rem) + rest;
      }
      return expanded + rest;
    }).join('\n');
  }

  function formatMarkdown(text, options) {
    const lines = text.split('\n');
    const out = [];
    let inFence = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^```/.test(line.trim())) {
        inFence = !inFence;
        out.push(line);
        continue;
      }
      if (inFence) {
        out.push(line);
        continue;
      }
      // Ensure space after ATX headings: #Title -> # Title
      const fixed = line.replace(/^(#{1,6})([^\s#])/, '$1 $2');
      if (/^#{1,6}\s+/.test(fixed) && out.length > 0 && out[out.length - 1].trim() !== '') {
        out.push('');
      }
      out.push(fixed);
    }
    return formatIndentCleanup(out.join('\n'), options);
  }

  function applyCommonSpotlessRules(text, options) {
    let lines = text.split('\n');

    if (options.trimTrailingWhitespace) {
      lines = lines.map((l) => l.replace(/[ \t]+$/g, ''));
    }

    if (options.collapseBlankLines) {
      const collapsed = [];
      let prevBlank = false;
      for (const l of lines) {
        const isBlank = l.trim() === '';
        if (isBlank && prevBlank) continue;
        collapsed.push(l);
        prevBlank = isBlank;
      }
      lines = collapsed;
    }

    let result = lines.join('\n');
    // Remove leading blank lines
    result = result.replace(/^\n+/, '');

    if (options.licenseHeader && options.licenseHeader.trim()) {
      const header = normalizeLineEndingsToLF(options.licenseHeader).trimEnd();
      if (!result.startsWith(header)) {
        result = header + '\n\n' + result;
      }
    }

    if (options.endWithNewline) {
      result = result.replace(/\n*$/, '\n');
    } else {
      result = result.replace(/\n*$/, '');
    }

    if (options.lineEnding === 'crlf') {
      result = result.replace(/\n/g, '\r\n');
    }

    return result;
  }

  function format(input, userOptions) {
    const options = Object.assign({}, DEFAULT_OPTIONS, userOptions || {});
    const original = typeof input === 'string' ? input : '';
    const lang = options.language === 'auto' ? detectLanguage(original) : options.language;

    if (!original.trim()) {
      return { formatted: '', language: lang, error: null, changed: false, stats: { added: 0, removed: 0 } };
    }

    let working = normalizeLineEndingsToLF(original);
    let error = null;

    try {
      switch (lang) {
        case 'json':
          working = formatJson(working, options);
          break;
        case 'java':
        case 'js':
          if (options.sortImports) {
            working = sortLeadingImports(working, lang);
          }
          working = formatBraceLanguage(working, options);
          break;
        case 'python':
          if (options.sortImports) {
            working = sortLeadingImports(working, 'python');
          }
          working = formatIndentCleanup(working, options);
          break;
        case 'xml':
          working = formatXmlHtml(working, options);
          break;
        case 'css':
          working = formatCss(working, options);
          break;
        case 'sql':
          working = formatSql(working, options);
          break;
        case 'markdown':
          working = formatMarkdown(working, options);
          break;
        case 'yaml':
        case 'plain':
        default:
          working = formatIndentCleanup(working, options);
          break;
      }
    } catch (e) {
      error = e && e.message ? e.message : String(e);
      return {
        formatted: original,
        language: lang,
        error,
        changed: false,
        stats: { added: 0, removed: 0 }
      };
    }

    const formatted = applyCommonSpotlessRules(working, options);
    const diff = computeDiff(original, formatted);

    return {
      formatted,
      language: lang,
      error: null,
      changed: original !== formatted,
      stats: diff.stats,
      diff: diff.lines
    };
  }

  function computeDiff(oldText, newText) {
    const a = normalizeLineEndingsToLF(oldText).split('\n');
    const b = normalizeLineEndingsToLF(newText).split('\n');
    const m = a.length;
    const n = b.length;

    // For very large files, fall back to simple line comparison
    if (m * n > 250000) {
      const lines = [];
      let added = 0;
      let removed = 0;
      const max = Math.max(m, n);
      for (let i = 0; i < max; i++) {
        if (a[i] === b[i]) {
          lines.push({ type: 'eq', text: a[i] !== undefined ? a[i] : '' });
        } else {
          if (i < m) { lines.push({ type: 'del', text: a[i] }); removed++; }
          if (i < n) { lines.push({ type: 'add', text: b[i] }); added++; }
        }
      }
      return { lines, stats: { added, removed } };
    }

    const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (a[i] === b[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    const lines = [];
    let i = 0, j = 0, added = 0, removed = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) {
        lines.push({ type: 'eq', text: a[i] });
        i++; j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        lines.push({ type: 'del', text: a[i] });
        removed++; i++;
      } else {
        lines.push({ type: 'add', text: b[j] });
        added++; j++;
      }
    }
    while (i < m) { lines.push({ type: 'del', text: a[i++] }); removed++; }
    while (j < n) { lines.push({ type: 'add', text: b[j++] }); added++; }

    return { lines, stats: { added, removed } };
  }

  return {
    DEFAULT_OPTIONS,
    detectLanguage,
    format,
    computeDiff
  };
});
