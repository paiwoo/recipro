'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sample, zip } = require('./fixtures.cjs');
require('../extension/model.js');
require('../extension/archive.js');
const R = globalThis.Recipro;
const file = (bytes) => new File([bytes], 'X.zip');
const loose = (files) =>
  Object.entries(files).map(
    ([path, src]) => new File([src], path.split('/').pop(), { lastModified: 1710200000000 })
  );
const parse = (files, opts) => R.parseFiles([file(zip(files, opts))]);
const edit = (raw, fn) => {
  const m = JSON.parse(raw['data/manifest.js'].split(' = ')[1].slice(0, -1));
  fn(m);
  raw['data/manifest.js'] = JSON.stringify(m);
  return raw;
};
for (const [key, opts] of Object.entries({ stored: { store: true }, deflated: {}, zip64: { zip64: true } }))
  test('导入分卷 ZIP · ' + key, async () => {
    const output = await parse(sample({ split: true }), opts);
    assert.equal(output.rows.length, 4);
    assert.equal(output.followers, 3);
    assert.equal(output.verified, true);
    assert.equal(output.dated, true);
    assert.deepEqual(
      output.rows.map((r) => r.rel),
      ['no', 'no', 'yes', 'yes']
    );
    assert.equal(output.at, Date.parse('2026-03-04T07:15:00Z'));
    assert.equal(output.owner, 'tester');
    assert.equal(output.uid, '6001');
  });
test('解压后可多选 JS，缺少 manifest 时标明文件日期与未验证的分卷', async () => {
  const raw = sample();
  delete raw['data/manifest.js'];
  const r = await R.parseFiles(loose(raw));
  assert.equal(r.verified, false);
  assert.equal(r.dated, false);
  assert.equal(r.at, 1710200000000);
});
test('跳过帖子内容与非名单文件，归档脚本没有执行权限', async () => {
  const raw = sample();
  const names = [];
  await R.parseFiles([file(zip(raw))], null, (n) => names.push(n));
  assert.deepEqual(names, ['manifest.js', 'account.js', 'follower.js', 'following.js']);
  raw['data/follower.js'] += 'globalThis.executed=true;';
  await assert.rejects(parse(raw), /格式不符/);
  assert.equal(globalThis.executed, undefined);
});
test('损坏、截断、重复 ID、缺失名单、重复分卷都拒绝', async () => {
  await assert.rejects(parse(sample(), { badCRC: true }), /校验失败/);
  await assert.rejects(R.parseFiles([file(zip(sample()).subarray(0, -8))]), /完整 ZIP/);
  await assert.rejects(parse(sample({ fans: ['1', '1'] })), /无效/);
  const a = sample({ split: true });
  delete a['data/following-part1.js'];
  await assert.rejects(parse(a), /缺少名单分卷/);
  const b = sample();
  delete b['data/follower.js'];
  await assert.rejects(parse(b), /缺少 follower/);
  const c = sample({ split: true });
  c['data/follower-part3.js'] = c['data/follower-part1.js'];
  await assert.rejects(parse(c), /不连续/);
  const d = loose(sample());
  await assert.rejects(R.parseFiles([...d, d[0]]), /同名/);
});
test('归档清单的账号、数量、日期和完整性都要核对', async () => {
  await assert.rejects(parse(edit(sample(), (m) => (m.userInfo.userName = 'other'))), /名称不一致/);
  await assert.rejects(parse(edit(sample(), (m) => (m.userInfo.accountId = '1222'))), /ID 不一致/);
  await assert.rejects(parse(edit(sample(), (m) => (m.archiveInfo.isPartialArchive = 'true'))), /不完整/);
  await assert.rejects(parse(edit(sample(), (m) => (m.dataTypes.follower.files[0].count = 10))), /数量/);
  await assert.rejects(parse(edit(sample(), (m) => (m.archiveInfo.generationDate = 'bad date'))), /日期/);
});
test('用户取消时丢弃未完成结果，JSON 备份按应用与格式识别', async () => {
  const control = new AbortController();
  await assert.rejects(
    R.parseFiles([file(zip(sample()))], control.signal, () => control.abort()),
    { name: 'AbortError' }
  );
  const backup = R.backup(R.empty('tester'));
  const out = await R.parseFiles([new File([backup], 'backup.json')]);
  assert.equal(out.owner, 'tester');
  await assert.rejects(R.parseFiles([new File(['{}'], 'wrong.json')]), /JSON 备份/);
});
test('超长 ID 精度与空名单', async () => {
  const a = await parse(sample({ ids: ['1976888999888888888'], fans: [] }));
  assert.equal(a.rows[0].id, '1976888999888888888');
  assert.equal(a.followers, 0);
  const b = await parse(sample({ ids: [], fans: [] }));
  assert.equal(b.rows.length, 0);
});
