import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Script } from 'node:vm';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const manifestName = 'security-headers.json';
const normalize = value => value.replace(/\r\n?/g, '\n');
const sha256 = value => createHash('sha256').update(value, 'utf8').digest('base64');
const hashSource = value => `sha256-${sha256(normalize(value))}`;
const sorted = values => [...new Set(values)].sort();

function decodeAttribute(value) {
  const named = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', colon: ':', sol: '/', period: '.', commat: '@', Tab: '\t', NewLine: '\n' };
  return value.replace(/&(#x[\da-f]+;?|#\d+;?|[A-Za-z][A-Za-z\d]*;)/gi, (entity, name) => {
    if (name.startsWith('#')) {
      const code = name[1].toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
      if (!Number.isInteger(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) throw new Error(`Invalid character reference: ${entity}`);
      return String.fromCodePoint(code);
    }
    const key = name.slice(0, -1);
    if (!(key in named)) throw new Error(`Unsupported attribute character reference: ${entity}`);
    return named[key];
  });
}

function readTag(html, start) {
  const match = /^<(\/?)([A-Za-z][^\t\n\f />]*)/.exec(html.slice(start));
  let quote = '';
  let end = start + 1;
  for (; end < html.length; end++) {
    const character = html[end];
    if (quote) { if (character === quote) quote = ''; }
    else if (character === '"' || character === "'") quote = character;
    else if (character === '>') break;
  }
  if (end === html.length) throw new Error('Unterminated HTML tag');
  if (!match) return { end: end + 1, name: '', attributes: new Map() };
  const attributes = new Map();
  const source = html.slice(start + match[0].length, end);
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const attribute of source.matchAll(pattern)) {
    const name = attribute[1].toLowerCase();
    if (!attributes.has(name)) attributes.set(name, decodeAttribute(attribute[2] ?? attribute[3] ?? attribute[4] ?? ''));
  }
  return { end: end + 1, name: match[2].toLowerCase(), closing: !!match[1], selfClosing: /\/\s*$/.test(source), attributes };
}

/** HTML preprocessing normalizes CRLF/CR before CSP hashes; raw script text is not entity-decoded. */
export function inspectHtml(input, filename = 'HTML') {
  const html = normalize(input);
  if (html.includes('\0')) throw new Error(`${filename}: NUL is not supported in exported HTML`);
  const scripts = [], styles = [], externalScripts = [];
  let index = 0, foreignDepth = 0, styleAttributes = 0;
  while ((index = html.indexOf('<', index)) !== -1) {
    if (html.startsWith('<!--', index)) {
      const end = html.indexOf('-->', index + 4);
      if (end < 0) throw new Error(`${filename}: unterminated HTML comment`);
      index = end + 3;
      continue;
    }
    const tag = readTag(html, index);
    index = tag.end;
    if (tag.name === 'svg' || tag.name === 'math') foreignDepth += tag.closing ? -1 : tag.selfClosing ? 0 : 1;
    if (tag.closing) continue;
    if (tag.attributes.has('style')) styleAttributes++;
    for (const [name, value] of tag.attributes) {
      if (/^on/i.test(name)) throw new Error(`${filename}: inline event handler ${name} is forbidden`);
      if (['href', 'src', 'action'].includes(name) && /^\s*javascript:/i.test(value)) throw new Error(`${filename}: javascript: URL is forbidden`);
    }
    if (!['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'plaintext'].includes(tag.name)) continue;
    if (tag.name === 'plaintext') break;
    const closing = new RegExp(`</${tag.name}(?=[\\t\\n\\f />])`, 'gi');
    closing.lastIndex = index;
    const close = closing.exec(html);
    if (!close) throw new Error(`${filename}: unclosed ${tag.name}`);
    const body = html.slice(index, close.index);
    index = readTag(html, close.index).end;
    if (tag.name !== 'script' && tag.name !== 'style') continue;
    if (foreignDepth > 0) throw new Error(`${filename}: scripts/styles in SVG/MathML require a separate parser review`);
    if (tag.name === 'script' && body.includes('<!--')) throw new Error(`${filename}: legacy script-escaped HTML is unsupported`);
    if (tag.name === 'script' && tag.attributes.has('src')) {
      externalScripts.push(tag.attributes.get('src'));
      continue;
    }
    if (!body.length) continue;
    const type = tag.attributes.get('type') ?? '';
    if (tag.name === 'script' && /^(?:|(?:text|application)\/(?:x-)?(?:java|ecma)script)(?:\s*;.*)?$/i.test(type.trim())) {
      new Script(body, { filename }); // Compile only; never execute bootstrap/RSC payloads here.
    }
    const record = { id: tag.attributes.get('id') ?? null, type, hash: hashSource(body), bytes: Buffer.byteLength(body, 'utf8') };
    (tag.name === 'script' ? scripts : styles).push(record);
  }
  return { inlineScripts: scripts, inlineStyles: styles, externalScripts, styleAttributes };
}

function origin(value, wildcard) {
  if (typeof value !== 'string' || /[\s\r\n]/.test(value)) throw new Error('Ticket origins must be canonical HTTPS origins');
  const hasWildcard = value.startsWith('https://*.');
  if (value.includes('*') && (!wildcard || !hasWildcard || value.slice(10).includes('*'))) throw new Error(`Invalid wildcard origin: ${value}`);
  const url = new URL(hasWildcard ? value.replace('https://*.', 'https://csp-wildcard.') : value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash || !/^[a-z\d.-]+$/i.test(url.hostname)) throw new Error(`Invalid ticket origin: ${value}`);
  const canonical = hasWildcard ? url.origin.replace('https://csp-wildcard.', 'https://*.') : url.origin;
  if (canonical !== value) throw new Error(`Use canonical ticket origin ${canonical}, not ${value}`);
  return value;
}

export function ticketPolicy(rules) {
  const frames = [], scripts = [], connections = [];
  for (const [operator, rule] of Object.entries(rules)) {
    if (!rule || !Array.isArray(rule.frameSrc) || !Array.isArray(rule.scriptSrc)) throw new Error(`Invalid origin rules for ${operator}`);
    frames.push(...rule.frameSrc.map(value => origin(value, true)));
    for (const value of rule.scriptSrc) {
      origin(value, false);
      const paths = rule.scriptPaths?.[value];
      if (!Array.isArray(paths) || paths.length === 0) throw new Error(`Missing exact scriptPaths for ${operator}: ${value}`);
      for (const pathname of paths) {
        if (typeof pathname !== 'string' || !/^\/[A-Za-z\d_./-]+$/.test(pathname) || pathname.endsWith('/')) throw new Error(`Invalid script path: ${pathname}`);
        const url = new URL(pathname, value);
        if (url.origin !== value || url.pathname !== pathname) throw new Error(`Noncanonical script path: ${pathname}`);
        scripts.push(url.href);
      }
    }
    connections.push(...rule.frameSrc, ...rule.scriptSrc);
  }
  return { frameSrc: sorted(frames), scriptSrc: sorted(scripts), connectSrc: sorted(connections) };
}

async function htmlFiles(directory, prefix = '') {
  const found = [];
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) throw new Error(`Export must not contain symlinks: ${relative}`);
    if (entry.isDirectory()) found.push(...await htmlFiles(path.join(directory, entry.name), relative));
    else if (entry.isFile() && entry.name.endsWith('.html')) found.push(relative);
  }
  return found;
}

export async function generate(outDirectory = path.join(projectRoot, 'out'), rulesFile = path.join(projectRoot, 'src/data/ticket-origins.json')) {
  const ticketOrigins = ticketPolicy(JSON.parse(await readFile(rulesFile, 'utf8')));
  const files = await htmlFiles(outDirectory);
  if (!files.includes('index.html') || !files.some(file => /(?:^|\/)404(?:\/index)?\.html$/.test(file))) throw new Error('Expected a complete Next static export with index.html and 404 HTML');
  const routes = [];
  for (const file of files) {
    const bytes = await readFile(path.join(outDirectory, file));
    const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const inspection = inspectHtml(html, file);
    for (const src of inspection.externalScripts) {
      const url = new URL(src, 'https://static-export.invalid/');
      const local = !/^(?:[A-Za-z][A-Za-z\d+.-]*:|\/\/)/.test(src) && url.origin === 'https://static-export.invalid';
      if (!local && !ticketOrigins.scriptSrc.some(allowed => { const rule = new URL(allowed); return url.origin === rule.origin && url.pathname === rule.pathname; })) throw new Error(`${file}: unapproved external script ${src}`);
    }
    routes.push({ file, htmlBytes: bytes.length, htmlSha256: createHash('sha256').update(bytes).digest('hex'), ...inspection });
  }
  const scriptHashes = sorted(routes.flatMap(route => route.inlineScripts.map(script => script.hash)));
  const styleHashes = sorted(routes.flatMap(route => route.inlineStyles.map(style => style.hash)));
  const quote = values => values.map(value => `'${value}'`);
  const csp = [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'",
    `script-src ${["'self'", ...quote(scriptHashes), ...ticketOrigins.scriptSrc].join(' ')}`,
    "script-src-attr 'none'", `style-src ${["'self'", ...quote(styleHashes)].join(' ')}`,
    `style-src-elem ${["'self'", ...quote(styleHashes)].join(' ')}`, "style-src-attr 'unsafe-inline'",
    "img-src 'self'", "font-src 'self'", `connect-src ${["'self'", ...ticketOrigins.connectSrc].join(' ')}`,
    `frame-src ${ticketOrigins.frameSrc.length ? ticketOrigins.frameSrc.join(' ') : "'none'"}`,
    "worker-src 'self'", "form-action 'none'",
  ].join('; ');
  const headers = {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': `camera=(), microphone=(), geolocation=(), usb=(), payment=(self${ticketOrigins.frameSrc.map(value => ` "${value}"`).join('')})`,
    'X-Frame-Options': 'DENY',
  };
  if (Buffer.byteLength(csp, 'utf8') > 8192) throw new Error('CSP exceeds the conservative 8 KiB header budget; review route-specific delivery');
  const headersText = `/*\n${Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`).join('\n')}\n`;
  const maxHeaderLineLength = Math.max(...headersText.split('\n').map(line => line.length));
  // Cloudflare Pages counts the entire line, including indentation/name/value.
  if (maxHeaderLineLength > 2000) throw new Error('_headers exceeds Cloudflare Pages 2,000-character line limit; use route-specific policies or reviewed server delivery');
  const nginxText = Object.entries(headers).map(([name, value]) => `add_header ${name} "${value.replace(/[\\"$]/g, character => `\\${character}`)}" always;`).join('\n') + '\n';
  const manifest = { version: 1, headers, scriptHashes, styleHashes, ticketOrigins, routes, delivery: { headersFile: '_headers', nginxFile: 'security-headers.nginx.conf', maxHeaderLineLength } };
  return { manifest, headersText, nginxText, manifestText: `${JSON.stringify(manifest, null, 2)}\n` };
}

export function selfTest() {
  const sample = '<!-- <script>notExecuted()</script> --><script id="theme" data-value="a>b">var x="Сцена";\r\nx++;\r</script><style>body{color:red}</style><script src="/_next/a.js"></script><textarea><script>textOnly()</script></textarea>';
  const result = inspectHtml(sample);
  if (result.inlineScripts.length !== 1 || result.inlineStyles.length !== 1 || result.externalScripts[0] !== '/_next/a.js' || result.inlineScripts[0].hash !== hashSource('var x="Сцена";\nx++;\n')) throw new Error('HTML/hash self-test failed');
  if (hashSource('a\r\nb\rc') !== hashSource('a\nb\nc')) throw new Error('Line ending self-test failed');
  for (const bad of ['https://bad.example/path', 'http://bad.example', 'https://bad.example:8443', 'https://bad.example\nX: y']) {
    let failed = false; try { origin(bad, true); } catch { failed = true; }
    if (!failed) throw new Error(`Origin self-test accepted ${bad}`);
  }
}

async function main() {
  selfTest();
  const args = process.argv.slice(2);
  const allowed = new Set(['--check', '--self-test', '--out', '--rules']);
  let outDirectory = path.join(projectRoot, 'out'), rulesFile = path.join(projectRoot, 'src/data/ticket-origins.json');
  for (let index = 0; index < args.length; index++) {
    if (!allowed.has(args[index])) throw new Error(`Unknown option: ${args[index]}`);
    if (args[index] === '--out' || args[index] === '--rules') {
      const flag = args[index], value = args[++index];
      if (!value || value.startsWith('--')) throw new Error(`Missing path for ${flag}`);
      if (flag === '--out') outDirectory = path.resolve(value); else rulesFile = path.resolve(value);
    }
  }
  if (args.includes('--self-test') && args.length === 1) { console.log('Security headers self-test passed.'); return; }
  const output = await generate(outDirectory, rulesFile);
  const files = [['_headers', output.headersText], [manifestName, output.manifestText], ['security-headers.nginx.conf', output.nginxText]];
  for (const [name, text] of files) {
    const filename = path.join(outDirectory, name);
    if (args.includes('--check')) {
      if (await readFile(filename, 'utf8') !== text) throw new Error(`${name} is stale; regenerate after the final HTML build`);
    } else await writeFile(filename, text, 'utf8');
  }
  console.log(`Security headers ${args.includes('--check') ? 'verified' : 'generated'}: ${output.manifest.routes.length} HTML files, ${output.manifest.scriptHashes.length} inline script hashes.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => { console.error(`Security headers: ${error.message}`); process.exitCode = 1; });
}
