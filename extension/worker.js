'use strict';
importScripts('model.js', 'store.js');
const R = globalThis.Recipro;
const db = R.database();
function entry(key) {
  return 'begin:' + key;
}
async function start(s) {
  const value = await chrome.storage.session.get(entry(s.tab.id));
  const intent = value[entry(s.tab.id)];
  if (intent) await chrome.storage.session.remove(entry(s.tab.id));
  return intent?.until > Date.now() ? intent : null;
}
async function handle(action, sender) {
  if (sender.id !== chrome.runtime.id || !action) throw Error('来源无效。');
  const url = new URL(sender.url);
  const onX = url.origin === 'https://x.com' && sender.tab && sender.frameId === 0;
  const desk = url.href === chrome.runtime.getURL('desk.html');
  R.check(onX || desk, '无法在此页面使用。');
  const h = R.handle(action.owner);
  switch (action.type) {
    case 'startup': {
      const prefs = await chrome.storage.local.get(['theme', 'offset']);
      if (onX) prefs.hidden = true;
      const begin = onX ? await navigator.locks.request('recipro-startup', () => start(sender)) : null;
      return { prefs, begin };
    }
    case 'settings': {
      const p = {};
      if (['auto', 'dark', 'light'].includes(action.theme)) p.theme = action.theme;
      if (Number.isFinite(action.offset)) p.offset = Math.min(0.96, Math.max(0.04, action.offset));
      await chrome.storage.local.set(p);
      return true;
    }
    case 'openScan': {
      R.check(onX && h && h === action.owner, '请在 X 确认登录账号。');
      return navigator.locks.request('recipro-startup', async () => {
        const { ledger } = await db({ type: 'ledger', owner: h });
        R.check(!ledger.paused, '已暂停，请先核对账号状态。');
        const key = 'launch:' + h,
          prev = (await chrome.storage.session.get(key))[key];
        if (prev && prev.time > Date.now() - 15000) {
          try {
            const tab = await chrome.tabs.get(prev.tab);
            const pending = (await chrome.storage.session.get(entry(prev.tab)))[entry(prev.tab)];
            const match =
              pending || (await chrome.tabs.sendMessage(tab.id, { checkList: h }, { frameId: 0 }));
            if (match) {
              await chrome.tabs.update(tab.id, { active: true });
              return true;
            }
          } catch {
            /* Closed or no longer displaying the list. */
          }
        }
        const tab = await chrome.tabs.create({ url: 'https://x.com/' + h + '/following', active: true });
        await chrome.storage.session.set({
          [entry(tab.id)]: { owner: h, expected: Number(action.expected) || 0, until: Date.now() + 60000 },
          [key]: { time: Date.now(), tab: tab.id },
        });
        return true;
      });
    }
    case 'openX':
      R.check(desk, '请在本地归档页操作。');
      await chrome.tabs.create({ url: 'https://x.com/home' });
      return true;
    case 'helpArchive':
      await chrome.tabs.create({
        url: 'https://help.x.com/en/managing-your-account/how-to-download-your-x-archive',
      });
      return true;
    case 'desk':
      await chrome.tabs.create({ url: chrome.runtime.getURL('desk.html') });
      return true;
    case 'owners':
      R.check(desk, '请在本地工具中切换归档。');
      return db(action);
    case 'load':
    case 'ledger':
      return db(action);
    case 'choose':
    case 'protect':
    case 'save':
    case 'restore':
    case 'visit':
    case 'pause': {
      if (action.type === 'visit') R.check(onX, '请在 X 上确认当前账号。');
      if (action.type === 'pause' && !action.value) R.check(onX, '请先在 X 上核对限制提示。');
      const out = await db(action);
      // Reserve this visit before opening a tab. A failure never causes an automatic retry.
      const notice = { h, rev: out.state?.revision, when: Date.now(), id: crypto.randomUUID() };
      await chrome.storage.local.set({ refresh: notice });
      if (out.url) {
        try {
          await chrome.tabs.create({ url: out.url, active: true });
        } catch {
          throw new Error('未能打开主页，已保留本次间隔。请稍后手动核对。');
        }
      }
      return out;
    }
    default:
      throw new Error('不支持该操作。');
  }
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.recipro !== 1) return;
  (async () => {
    try {
      reply({ ok: true, data: await handle(message.action, sender) });
    } catch (e) {
      reply({ ok: false, message: e.message });
    }
  })();
  return true;
});
chrome.tabs.onRemoved.addListener((id) => {
  void chrome.storage.session.remove(entry(id));
});
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.tabs.sendMessage(tab.id, { toggleRecipro: true }, { frameId: 0 });
  } catch {
    await chrome.tabs.create({ url: chrome.runtime.getURL('desk.html') });
  }
});
