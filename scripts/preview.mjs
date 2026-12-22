import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const src = async (...paths) => (await readFile(join(root, ...paths), 'utf8')).replaceAll('\r\n', '\n');
const dir = process.argv[2] ? resolve(process.argv[2]) : join(root, 'release');
await mkdir(dir, { recursive: true });
const manifest = JSON.parse(await src('extension', 'manifest.json'));
const license = (await src('LICENSE')).trim();
if (license.includes('-->')) throw new Error('Invalid HTML license comment');

for (const mode of ['demo', 'portable']) {
  const demo = mode === 'demo';
  const omit = ['content.js', 'store.js', 'page.js'];
  if (demo) omit.push('archive.js');
  const code = await Promise.all(
    manifest.content_scripts[0].js.filter((f) => !omit.includes(f)).map((f) => src('extension', f))
  );
  code.push(await src('scripts', mode + '.js'));
  const scripts = code.map((js) => '\n' + js.replaceAll('</script', '<\\/script') + '\n');
  const hashes = scripts.map((js) => "'sha256-" + createHash('sha256').update(js).digest('base64') + "'");
  const policy = [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    'script-src ' + hashes.join(' '),
    "base-uri 'none'",
    "form-action 'none'",
  ];
  const title = demo ? '交互预览' : '离线归档工具';
  const flag = demo ? '交互预览 · 4,665 条虚构记录 · 无需登录' : '离线归档工具 · 无需登录 · 关闭前请备份';
  const page = [
    '<!doctype html>',
    '<html lang="zh-CN"><head><meta charset="utf-8">',
    '<meta http-equiv="Content-Security-Policy" content="' + policy.join('; ') + '">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="recipro-version" content="' + manifest.version + '">',
    '<title>互关清单 · ' + title + '</title>',
    '<!--\n' + license + '\n-->',
    '<style>' + (await src('extension', 'desk.css')) + '</style>',
    '<script type="text/plain" id="theme">' + (await src('extension', 'panel.css')) + '</script>',
    '</head><body><main><div class="flag">' + flag + '</div></main>',
    ...scripts.map((js) => '<script>' + js + '</script>'),
    '</body></html>\n',
  ].join('\n');
  const name = demo ? 'recipro-demo.html' : 'recipro-offline.html';
  await writeFile(join(dir, name), page);
  console.log('Built', name, Buffer.byteLength(page));
}
