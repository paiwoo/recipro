'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../extension/model.js');
require('../extension/page.js');
const R = globalThis.Recipro;
const owner = 'tester';
const now = Date.now(),
  T = now - 100000;
const a = (at, rows, uid = '8181') => ({
  owner,
  source: 'archive',
  uid,
  at,
  complete: true,
  rows: rows.map(([id, rel, h]) => ({ id: String(id), rel, h })),
});
const w = (at, rows, complete = true) => ({
  owner,
  source: 'web',
  at,
  complete,
  contiguous: true,
  expected: rows.length,
  rows: rows.map(([h, rel, issue, blue]) => ({ h, rel, issue, blue })),
});
const fresh = () => R.empty(owner);
const st = () =>
  R.merge(
    fresh(),
    a(
      T,
      Array.from({ length: 80 }, (_, i) => [i + 1, 'no', 'name' + i])
    )
  );
const act = (state, ledger, type, options, time = now) =>
  R.advance(state, ledger, { owner, type, rev: state.revision, ...options }, time);
const visit = (s, ledger, n, time) => act(s, ledger, 'visit', { key: '#' + n }, time).ledger;
test('只接受有效登录账号、绝对 X 主页与符合条件的头像', () => {
  assert.equal(R.handle('@DEMO_2'), 'demo_2');
  for (const x of ['i', 'home', 'x.com/name', '/a', 'a.b', 'z'.repeat(16), '@abc!!!'])
    assert.equal(R.handle(x), '');
  assert.equal(
    R.picture('https://pbs.twimg.com/profile_images/13/ok_normal.jpeg'),
    'https://pbs.twimg.com/profile_images/13/ok_normal.jpeg'
  );
  assert.equal(R.picture('https://example.com/profile_images/1/ok.png'), '');
  assert.equal(R.profile({ h: 'a_b' }), 'https://x.com/a_b');
  assert.equal(R.profile({ id: '5555' }), 'https://x.com/i/user/5555');
  assert.equal(R.profile({ h: '@a/b' }), '');
  assert.throws(() => R.empty('home'));
});
test('首次记录没有历史取关，后续按 ID 识别改名、消失与再次回关', () => {
  const base = R.merge(
    fresh(),
    a(T, [
      [1, 'no'],
      [2, 'yes', 'before'],
      [3, 'yes'],
    ])
  );
  const next = R.merge(
    base,
    a(T + 1, [
      [1, 'no'],
      [2, 'no', 'after'],
      [4, 'yes'],
    ])
  );
  const { lists } = R.classify(next);
  assert.equal(R.classify(base).lists.lost.length, 0);
  assert.deepEqual(
    lists.lost.map((u) => u.id),
    ['2']
  );
  assert.equal(lists.back.length, 1);
  assert.equal(lists.mutual.length, 1);
  assert.equal(lists.lost[0].previous, T);
  assert.equal(lists.lost[0].change, T + 1);
  const later = R.merge(next, a(T + 2, [[2, 'no']]));
  assert.equal(R.current(later).rows[0].change, T + 1);
  assert.equal(R.classify(R.merge(later, a(T + 3, [[2, 'yes']]))).lists.lost.length, 0);
});
test('网页与归档单独对比，未完成扫描不覆盖完整名单', () => {
  const a1 = R.merge(fresh(), a(T, [[10, 'yes', 'bbb']]));
  const b = R.merge(
    a1,
    w(T + 1, [
      ['aaa', 'yes'],
      ['bbb', 'maybe'],
      ['ccc', 'unknown', '账号异常'],
    ])
  );
  assert.equal(R.classify(b).lists.lost.length, 0);
  assert.equal(R.classify(b).lists.odd.length, 1);
  const partial = R.merge(b, w(T + 2, [['bbb', 'maybe']], false));
  assert.equal(R.current(partial).complete, false);
  assert.equal(R.classify(partial).lists.unknown.length, 1);
  assert.deepEqual(partial.sets, b.sets);
  assert.equal(partial.sets.archive.rows[0].previous, T);
  const full = R.merge(
    partial,
    w(T + 3, [
      ['aaa', 'maybe'],
      ['bbb', 'yes'],
    ])
  );
  assert.equal(full.draft, null);
  assert.equal(R.classify(full).lists.lost[0].k, 'possible');
  assert.equal(R.classify(act(full, null, 'choose', { value: 'archive' }).state).lists.mutual.length, 1);
});
test('页面全部缺失标记时不推断取关', () => {
  const s = R.merge(
    fresh(),
    w(T, [
      ['a1', 'yes'],
      ['a2', 'yes'],
    ])
  );
  const { lists } = R.classify(
    R.merge(
      s,
      w(T + 1, [
        ['a1', 'maybe'],
        ['a2', 'maybe'],
      ])
    )
  );
  assert.equal(lists.lost.length, 0);
  assert.equal(lists.back.length, 0);
  assert.equal(lists.unknown.length, 2);
});
test('网页扫描按用户名去重，保持已出现的互关证据', () => {
  const s = new R.Session(owner, 2);
  s.push([
    { h: 'some', index: 0, rel: 'yes' },
    { h: 'some', index: 0, rel: 'maybe' },
  ]);
  assert.equal(s.size, 1);
  assert.equal(s.snapshot().rows[0].rel, 'yes');
  assert.throws(() => R.merge(fresh(), s.snapshot(true)));
  s.push([{ h: 'user2', index: 1, rel: 'maybe' }]);
  assert.equal(s.contiguous, true);
  assert.equal(R.current(R.merge(fresh(), s.snapshot(true))).rows.length, 2);
  s.push([{ h: 'some', index: 1, rel: 'yes' }]);
  assert.equal(s.contiguous, false);
  assert.throws(() => R.merge(fresh(), s.snapshot(true)));
  const g = new R.Session(owner, 2);
  g.push([
    { h: 'some', index: 0 },
    { h: 'other', index: 2 },
  ]);
  assert.equal(g.contiguous, false);
});
test('筛选、蓝 V 与数量限制适用于完整 4665 人名单', () => {
  const s = R.merge(
    fresh(),
    w(
      T,
      Array.from({ length: 4665 }, (_, i) => ['person' + i, i < 544 ? 'maybe' : 'yes', '', i % 2 === 0])
    )
  );
  assert.equal(R.classify(s).lists.back.length, 544);
  assert.equal(R.classify(s, { tab: 'back', blue: true }).result.length, 272);
  assert.equal(R.classify(s, { tab: 'all', query: '@PeRSon4664' }).result.length, 1);
  assert.throws(() => R.select(s, ['@person544']));
  assert.throws(() => R.select(s, ['@person0', '@person0']));
  assert.equal(
    R.select(
      s,
      Array.from({ length: 5 }, (_, i) => '@person' + i)
    ).length,
    5
  );
  assert.throws(() =>
    R.select(
      s,
      Array.from({ length: 6 }, (_, i) => '@person' + i)
    )
  );
});
test('同时核验来源、账号、ID、时间、版本，拒绝覆盖原快照', () => {
  const first = st(),
    raw = JSON.stringify(first);
  for (const snapshot of [
    a(T - 1, []),
    a(T, []),
    a(T + 1, [
      [9, 'yes'],
      [9, 'yes'],
    ]),
    a(T + 1, [], '7'),
    a(now + 600000, []),
    { ...a(T + 1, []), owner: 'abc' },
    { ...a(T + 1, []), complete: false },
  ])
    assert.throws(() => R.merge(first, snapshot));
  assert.throws(() => act(first, null, 'visit', { rev: 0, key: '#1' }));
  assert.throws(() => act(first, null, 'visit', { owner: 'abc', key: '#1' }));
  assert.equal(JSON.stringify(first), raw);
});
test('相邻核对至少 30 秒，同一目标 15 分钟内不可重复，暂停后无自动恢复', () => {
  const s = st();
  const ledger = visit(s, null, 1, now);
  assert.throws(() => visit(s, ledger, 2, now + 29999));
  assert.throws(() => visit(s, ledger, 1, now + 30000));
  assert.equal(visit(s, ledger, 2, now + 30000).times.length, 2);
  assert.equal(visit(s, ledger, 1, now + 900000).times.length, 2);
  const p = act(s, ledger, 'pause', { value: true }).ledger;
  assert.throws(() => visit(s, p, 2, now + 90000000));
  const resumed = act(s, p, 'pause', { value: false }).ledger;
  assert.throws(() => visit(s, resumed, 2, now + 29000));
});
test('滚动 15 分钟 5 次，滚动 24 小时 20 次，回拨系统时间不会解锁', () => {
  const s = st();
  let ledger;
  for (let g = 0; g < 4; g++) {
    const t = now + g * 900000;
    for (let i = 0; i < 5; i++) ledger = visit(s, ledger, 1 + g * 5 + i, t + i * 30000);
    assert.throws(() => visit(s, ledger, 77, t + 899999));
  }
  assert.throws(() => visit(s, ledger, 77, now - 3000000));
  assert.throws(() => visit(s, ledger, 77, now + 86400000 - 1));
  assert.equal(visit(s, ledger, 77, now + 86400000).times.length, 20);
});
test('保护名单可单人解除，批量保护不能超人数或跳过间隔', () => {
  const s = st();
  const keys = ['#1', '#2', '#3', '#4', '#5'];
  const a = act(s, null, 'protect', { keys, value: true });
  assert.equal(a.state.safe.length, 5);
  assert.throws(() => act(s, null, 'protect', { keys: [...keys, '#6'], value: true }));
  assert.throws(() => visit(a.state, a.ledger, 1, now));
  assert.throws(() => act(a.state, a.ledger, 'protect', { keys, value: false }));
  assert.throws(() => act(a.state, a.ledger, 'protect', { keys: ['#6', '#7'], value: true }, now + 29999));
  assert.equal(
    act(a.state, a.ledger, 'protect', { keys: ['#6', '#7'], value: true }, now + 30000).state.safe.length,
    7
  );
  const b = act(a.state, a.ledger, 'protect', { keys: ['#1'], value: false });
  assert.equal(b.state.safe.length, 4);
});
test('备份恢复网页和归档，旧备份与错误账号不能覆盖，保留当前保护和计数', () => {
  const s = R.merge(st(), w(T + 1, [['abc', 'yes']]));
  const b = JSON.parse(R.backup(s));
  const x = act(fresh(), null, 'restore', { backup: b });
  assert.deepEqual(x.state.sets, s.sets);
  assert.throws(() => act(s, null, 'restore', { backup: { ...b, owner: 'abc' } }));
  const later = R.merge(s, w(T + 2, [['def', 'yes']]));
  assert.throws(() => act(later, null, 'restore', { backup: b }));
  const protect = act(s, null, 'protect', { keys: ['@abc'], value: true });
  assert.deepEqual(act(protect.state, null, 'restore', { backup: b }).state.safe, ['@abc']);
  const ledger = R.ledgerEmpty();
  ledger.paused = true;
  assert.equal(act(s, ledger, 'restore', { backup: b }).ledger, undefined);
});
test('CSV 防止电子表格将值当作公式或截断超长账号 ID', () => {
  const csv = R.csv([{ name: '=1+1,"test"', h: 'demo', id: '1999999999999999999', k: 'no', blue: true }]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=1+1,"));
  assert.ok(csv.includes('""test""'));
  assert.ok(csv.includes("'1999999999999999999"));
  assert.ok(csv.includes('https://x.com/i/user/1999999999999999999'));
});
