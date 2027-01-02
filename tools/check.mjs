#!/usr/bin/env node
// 零依赖静态门禁：结构 / 内联脚本语法 / import map / 本地链接 / HTTP 200。
// 用法：node tools/check.mjs

import { readFileSync, readdirSync, existsSync, statSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { join, dirname, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { runRegressions } from './regress.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
let checks = 0;

function check(cond, where, msg) {
  checks++;
  if (!cond) failures.push(`${where} — ${msg}`);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const pages = ['index.html'];
for (const name of readdirSync(join(ROOT, 'demos'))) {
  const candidate = join(ROOT, 'demos', name, 'index.html');
  if (existsSync(candidate)) pages.push(`demos/${name}/index.html`);
}

const EXPECTED = {
  'index.html': [
    'id="demos"', 'id="why"', 'id="docs"',
    'href="demos/code2video/"', 'href="demos/code23d/"',
    'href="demos/code2music/"', 'href="demos/code2svg/"',
    'href="demos/code2ui/"', 'href="demos/code2shader/"'
  ],
  'demos/code2video/index.html': ['id="screen"', 'id="code"', 'id="preset"', 'id="run"', 'id="export"'],
  'demos/code23d/index.html': ['id="canvasHost"', 'id="code"', 'id="preset"', 'id="build"', 'id="stl"', 'importmap'],
  'demos/code2music/index.html': ['id="code"', 'id="preset"', 'id="render"', 'id="download"', 'id="wave"', 'id="grid"', 'id="abc"', 'id="json-export"', 'id="json-import"'],
  'demos/code2svg/index.html': ['id="seed"', 'id="palette"', 'id="brush"', 'id="brushCode"', 'id="art"', 'id="download"', 'id="fp"'],
  'demos/code2ui/index.html': ['id="code"', 'id="preset"', 'id="run"', 'id="preview"', 'id="source"', 'id="download"', 'id="err"', 'id="json-export"', 'id="json-import"', 'id="prompt-copy"'],
  'demos/code2shader/index.html': ['id="canvas"', 'id="code"', 'id="preset"', 'id="t"', 'id="play"', 'id="run"', 'id="download"', 'id="status"', 'id="fp"', 'id="fallback"']
};

const tmp = mkdtempSync(join(tmpdir(), 'cta-check-'));
let snippetNo = 0;

function syntaxCheck(code, isModule, where) {
  const file = join(tmp, `snippet-${snippetNo++}.${isModule ? 'mjs' : 'js'}`);
  writeFileSync(file, code);
  const res = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  check(res.status === 0, where, `内联脚本语法错误\n${(res.stderr || '').trim()}`);
}

function checkStructure(page, html) {
  check(/^<!doctype html>/i.test(html.trimStart()), page, '缺少 <!doctype html>');
  check(/<meta\s+charset\s*=\s*["']utf-8["']\s*>/i.test(html), page, '缺少 <meta charset="utf-8">');
  check(/<meta\s+name\s*=\s*["']viewport["']/i.test(html), page, '缺少 viewport meta');
  check(/<html\s+lang\s*=\s*["'][^"']+["']/i.test(html), page, '缺少 <html lang>');
  const title = html.match(/<title>([\s\S]*?)<\/title>/i);
  check(!!title && title[1].trim().length > 0, page, '缺少非空 <title>');
  check(/<\/html>\s*$/i.test(html.trimEnd()), page, '缺少结尾 </html>');
}

function checkScripts(page, html, scriptRe) {
  const src = html.replace(scriptRe, (block, attrs) => {
    const where = `${page} <script${attrs}>`;
    if (/\bsrc\s*=/.test(attrs)) return '';
    const body = block.slice(block.indexOf('>') + 1, block.lastIndexOf('</script'));
    if (/\btype\s*=\s*["']importmap["']/i.test(attrs)) {
      try {
        const map = JSON.parse(body);
        check(!!map.imports && typeof map.imports.three === 'string', where, 'import map 缺少 "three" 映射');
        check(!!map.imports && typeof map.imports['three/addons/'] === 'string', where, 'import map 缺少 "three/addons/" 映射');
      } catch (e) {
        check(false, where, `import map 不是合法 JSON：${e.message}`);
      }
      return '';
    }
    syntaxCheck(body, /\btype\s*=\s*["']module["']/i.test(attrs), where);
    return '';
  });
  return src;
}

function checkLinks(page, htmlWithoutScripts) {
  const attrRe = /\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = attrRe.exec(htmlWithoutScripts))) {
    const raw = m[1].trim();
    if (!raw || /^(?:https?:|mailto:|tel:|data:|javascript:|#)/i.test(raw)) continue;
    const clean = decodeURIComponent(raw.split(/[?#]/)[0]);
    if (!clean) continue;
    const target = clean.startsWith('/')
      ? resolve(ROOT, `.${clean}`)
      : resolve(dirname(join(ROOT, page)), clean);
    let resolved = target;
    if (existsSync(target) && statSync(target).isDirectory()) resolved = join(target, 'index.html');
    check(existsSync(resolved), page, `本地链接指向不存在的文件：${raw}`);
  }
}

for (const page of pages) {
  const html = readFileSync(join(ROOT, page), 'utf8');
  checkStructure(page, html);

  for (const marker of EXPECTED[page] || []) {
    check(html.includes(marker), page, `缺少关键标记：${marker}`);
  }

  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  const htmlWithoutScripts = checkScripts(page, html, scriptRe);
  checkLinks(page, htmlWithoutScripts);
}

// 纯函数回归：从 demo 内联脚本的 // <pure> 块提取纯函数，校验确定性 / 往返 / 错误用例
try {
  runRegressions(check);
} catch (e) {
  check(false, 'regress', `回归测试无法执行：${e.message}`);
}

// HTTP 冒烟：与 GitHub Pages 的目录索引行为一致
const server = createServer((req, res) => {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  let file = resolve(ROOT, `.${path}`);
  if (file !== ROOT && !file.startsWith(ROOT + sep)) {
    res.writeHead(403).end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});

try {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${server.address().port}`;
  const urls = pages.map((page) => (page === 'index.html' ? '/' : '/' + page.replace(/index\.html$/, '')));

  for (const url of urls) {
    try {
      const res = await fetch(base + url, { signal: AbortSignal.timeout(5000) });
      const body = await res.text();
      check(res.status === 200, url, `HTTP ${res.status}`);
      check((res.headers.get('content-type') || '').startsWith('text/html'), url, 'content-type 不是 text/html');
      check(/^<!doctype html>/i.test(body.trimStart()), url, '响应体不是 HTML 文档');
    } catch (e) {
      check(false, url, `请求失败：${e.message}`);
    }
  }

  const missing = await fetch(base + '/__definitely_missing__', { signal: AbortSignal.timeout(5000) });
  check(missing.status === 404, '/__definitely_missing__', `不存在的路径应返回 404，实际 ${missing.status}`);
} finally {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`\n✗ 静态门禁未通过（${failures.length}/${checks} 项失败）\n`);
  for (const f of failures) console.error('  - ' + f);
  console.error('');
  process.exitCode = 1;
} else {
  console.log(`✓ 静态门禁通过 · ${pages.length} 个页面 · ${checks} 项检查`);
}
