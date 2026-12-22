'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const directory = path.join(__dirname, '..', 'extension');
const src = (file) => fs.readFileSync(path.join(directory, file), 'utf8');
const manifest = JSON.parse(src('manifest.json'));
test('MV3 加载顺序、资源路径和权限', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.deepEqual(manifest.content_scripts[0].matches, ['https://x.com/*']);
  assert.deepEqual(manifest.content_scripts[0].js, [
    'model.js',
    'archive.js',
    'page.js',
    'store.js',
    'view.js',
    'dialogs.js',
    'scan.js',
    'panel.js',
    'content.js',
  ]);
  assert.equal(manifest.background.service_worker, 'worker.js');
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_permissions, undefined);
  assert.equal(manifest.externally_connectable, undefined);
  assert.deepEqual(manifest.web_accessible_resources[0].resources, ['panel.css']);
  for (const srcFile of [
    ...manifest.content_scripts[0].js,
    manifest.background.service_worker,
    'panel.css',
    'desk.css',
    'desk.html',
    'desk.js',
  ])
    assert.ok(src(srcFile).length);
  for (const [size, file] of Object.entries(manifest.icons)) {
    const buf = fs.readFileSync(path.join(directory, file));
    assert.equal(buf.readUInt32BE(16), Number(size));
    assert.equal(buf.readUInt32BE(20), Number(size));
  }
});
test('不包含平台写入请求、网页自动点击或自动滚动的调用', () => {
  const scripts = fs.readdirSync(directory).filter((f) => f.endsWith('.js'));
  const all = scripts.map(src).join('\n');
  assert.doesNotMatch(
    all,
    /\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|eval|Function|scrollTo|scrollBy|scrollIntoView|dispatchEvent)\s*\(/
  );
  assert.doesNotMatch(
    all,
    /chrome\.(cookies|debugger|scripting|webRequest)|document\.cookie|\.innerHTML\s*=/
  );
  const clicks = all.match(/[\w.]+\.click\(\)/g) || [];
  assert.deepEqual(clicks.sort(), ['a.click()', 'v.upload.click()']);
  assert.match(src('dialogs.js'), /a\.download\s*=\s*name/);
  assert.ok(!src('desk.html').includes('https://'));
  assert.doesNotMatch(src('page.js'), /\.click\(|\.focus\(|\.submit\(/);
});
