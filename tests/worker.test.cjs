'use strict';
// Chrome messaging and tabs are test doubles. The production worker, validation and policy run unchanged.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const file = (n) => readFileSync(join(__dirname, '..', 'extension', n), 'utf8');
function setup() {
  const heard = {},
    opens = [],
    changes = [],
    actions = [],
    tabs = new Map(),
    states = new Map();
  let lock = Promise.resolve();
  const listener = (n) => ({
    addListener(fn) {
      heard[n] = fn;
    },
  });
  const local = () => {
    const list = {};
    return {
      async get(keys) {
        return Object.fromEntries(
          [keys]
            .flat()
            .filter((k) => k in list)
            .map((k) => [k, list[k]])
        );
      },
      async remove(k) {
        delete list[k];
      },
      async set(props) {
        Object.assign(list, props);
      },
    };
  };
  const runtime = {
    id: 'local-test',
    getURL: (p) => 'chrome-extension://local-test/' + p,
    onMessage: listener('message'),
  };
  const chrome = {
    storage: { local: local(), session: local() },
    runtime,
    action: { onClicked: listener('click') },
    tabs: {
      async create(input) {
        if (chrome.badURL) throw Error('failed');
        const t = { ...input, id: 100 + opens.length };
        opens.push(t);
        tabs.set(t.id, t);
        return t;
      },
      async get(id) {
        if (!tabs.has(id)) throw Error('no tab');
        return tabs.get(id);
      },
      async update(id, values) {
        changes.push([id, values]);
      },
      async sendMessage(id, msg) {
        if (!tabs.has(id)) throw Error('not on X');
        actions.push([id, msg]);
        return true;
      },
      onRemoved: listener('removed'),
    },
  };
  const ctx = vm.createContext({
    console,
    chrome,
    URL,
    crypto,
    navigator: {
      locks: {
        request(k, callback) {
          const n = lock.then(callback);
          lock = n.catch(() => {});
          return n;
        },
      },
    },
  });
  ctx.importScripts = (...files) => {
    files.forEach((src) => vm.runInContext(file(src), ctx));
    const R = ctx.Recipro;
    R.database = () => async (action) => {
      if (action.type === 'owners') return [...states.keys()];
      const h = action.owner;
      const prev = states.get(h) || { state: R.empty(h), ledger: R.ledgerEmpty() };
      if (action.type === 'load' || action.type === 'ledger') return prev;
      const data = R.advance(prev.state, prev.ledger, action);
      states.set(h, { state: data.state || prev.state, ledger: data.ledger || prev.ledger });
      return data;
    };
  };
  vm.runInContext(file('worker.js'), ctx);
  const x = { id: runtime.id, url: 'https://x.com/tester', tab: { id: 21 }, frameId: 0 },
    desk = { ...x, url: runtime.getURL('desk.html') };
  async function send(type, rest = {}, sender = x) {
    const response = await new Promise((resolve) =>
      heard.message({ recipro: 1, action: { type, owner: 'tester', ...rest } }, sender, resolve)
    );
    if (!response.ok) throw new Error(response.message);
    return response.data;
  }
  return { heard, chrome, x, desk, send, opens, changes, actions, tabs, states };
}
const snapshot = {
  source: 'web',
  at: Date.now(),
  owner: 'tester',
  complete: true,
  contiguous: true,
  expected: 2,
  rows: [
    { h: 'friend', rel: 'yes' },
    { h: 'other', rel: 'maybe' },
  ],
};
test('权限限定在 X 顶层及扩展的归档页', async () => {
  const { x, send, desk } = setup();
  for (const sender of [
    { ...x, id: 'not-us' },
    { ...x, url: 'https://example.com' },
    { ...x, frameId: 2 },
    { ...x, url: 'https://x.com.example.org/' },
    { ...x, tab: null },
  ]) {
    await assert.rejects(send('load', {}, sender));
  }
  await assert.rejects(send('owners'));
  await assert.rejects(send('visit', { rev: 0, key: '@friend' }, desk));
  assert.equal((await send('owners', {}, desk)).length, 0);
  assert.equal((await send('startup')).prefs.hidden, true);
});
test('工具栏在 X 切换面板，在其他页面打开本地归档工具', async () => {
  const { tabs, actions, heard, opens } = setup();
  tabs.set(88, { id: 88 });
  await heard.click({ id: 88 });
  assert.equal(actions[0][1].toggleRecipro, true);
  assert.equal(opens.length, 0);
  await heard.click({ id: 89 });
  assert.equal(opens.length, 1);
  assert.equal(opens[0].url, 'chrome-extension://local-test/desk.html');
});
test('重复点击扫描只打开一次本人列表，启动意图绑定单个标签页且只取一次', async () => {
  const { x, send, opens, changes } = setup();
  await Promise.all([send('openScan', { expected: 12 }), send('openScan', { expected: 12 })]);
  assert.equal(opens.length, 1);
  assert.equal(changes.length, 1);
  assert.equal(opens[0].url, 'https://x.com/tester/following');
  const target = { ...x, tab: opens[0], url: opens[0].url };
  assert.equal((await send('startup')).begin, null);
  const first = (await send('startup', {}, target)).begin;
  assert.equal(first.expected, 12);
  assert.equal(first.owner, 'tester');
  assert.equal((await send('startup', {}, target)).begin, null);
  await send('pause', { value: true });
  await assert.rejects(send('openScan'), /暂停/);
});
test('读取、保存和保护不打开主页，核对只允许一个固定地址', async () => {
  const { send, opens } = setup();
  const base = await send('save', { rev: 0, snapshot });
  assert.equal(base.state.revision, 1);
  await send('protect', { rev: 1, keys: ['@friend'], value: true });
  await assert.rejects(send('visit', { rev: 2, key: '@friend' }), /保护/);
  assert.equal(opens.length, 0);
  await send('visit', { rev: 2, key: '@other', url: 'https://bad.invalid/' });
  assert.equal(opens[0].url, 'https://x.com/other');
  await assert.rejects(send('visit', { rev: 2, key: '@other' }), /等待/);
  assert.equal(opens.length, 1);
});
test('打不开主页也不重试，不退回本次间隔', async () => {
  const { send, opens, chrome } = setup();
  await send('save', { rev: 0, snapshot });
  chrome.badURL = true;
  await assert.rejects(send('visit', { rev: 1, key: '@other' }), /保留本次间隔/);
  chrome.badURL = false;
  await assert.rejects(send('visit', { rev: 1, key: '@friend' }), /等待/);
  assert.equal(opens.length, 0);
});
test('样式和批次限制分开保存，设置不能改写间隔', async () => {
  const { send, chrome } = setup();
  await send('settings', { theme: 'dark', offset: 2, gap: 1, hidden: false });
  const prefs = (await send('startup')).prefs;
  assert.equal(prefs.theme, 'dark');
  assert.equal(prefs.offset, 0.96);
  assert.equal(prefs.hidden, true);
  assert.equal((await chrome.storage.local.get('gap')).gap, undefined);
});
