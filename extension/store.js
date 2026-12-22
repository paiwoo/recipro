(() => {
  'use strict';
  const R = globalThis.Recipro;
  function database(name = 'recipro-v1') {
    // IDB serializes transactions across extension tabs and service-worker restarts.
    function open() {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open(name, 1);
        req.onupgradeneeded = () => req.result.createObjectStore('accounts');
        req.onblocked = () => reject(new Error('请关闭其他互关清单窗口后重试。'));
        req.onerror = () => reject(new Error('本机存储不可用，请检查浏览器权限。'));
        req.onsuccess = () => resolve(req.result);
      });
    }
    return async (action) => {
      const db = await open();
      try {
        return await new Promise((resolve, reject) => {
          const read = ['load', 'owners', 'ledger'].includes(action.type);
          const tx = db.transaction('accounts', read ? 'readonly' : 'readwrite');
          const table = tx.objectStore('accounts');
          let result, reason;
          tx.oncomplete = () => resolve(result);
          tx.onabort = () => reject(reason || new Error('无法保存，请检查剩余磁盘空间。原记录未更新。'));
          if (action.type === 'owners') {
            const req = table.getAllKeys();
            req.onsuccess = () => {
              result = req.result.filter((x) => x.startsWith('s/')).map((x) => x.slice(2));
            };
            return;
          }
          const h = R.handle(action.owner);
          if (!h || h !== action.owner) {
            reason = new Error('请确认当前账号。');
            tx.abort();
            return;
          }
          if (action.type === 'ledger') {
            const req = table.get('l/' + h);
            req.onsuccess = () => {
              result = { ledger: req.result || R.ledgerEmpty() };
            };
            return;
          }
          const stateReq = table.get('s/' + h),
            ledgerReq = table.get('l/' + h);
          ledgerReq.onsuccess = () => {
            try {
              const st = stateReq.result || R.empty(h),
                ledger = ledgerReq.result || R.ledgerEmpty();
              if (read) {
                result = { state: st, ledger };
                return;
              }
              const delta = R.advance(st, ledger, action);
              if (delta.state) table.put(delta.state, 's/' + h);
              if (delta.ledger) table.put(delta.ledger, 'l/' + h);
              result = delta;
            } catch (e) {
              reason = e;
              tx.abort();
            }
          };
        });
      } finally {
        db.close();
      }
    };
  }
  function extensionBridge() {
    const send = async (action) => {
      let res;
      try {
        res = await chrome.runtime.sendMessage({ recipro: 1, action });
      } catch {
        throw new Error('扩展已更新或断开。请重新打开此页。');
      }
      if (!res?.ok) throw new Error(res?.message || '暂时无法保存，请重试。');
      return res.data;
    };
    const changed = (fn) => {
      const cb = (c, area) => {
        if (area === 'local' && c.refresh?.newValue) fn(c.refresh.newValue);
      };
      chrome.storage.onChanged.addListener(cb);
      return () => chrome.storage.onChanged.removeListener(cb);
    };
    return { send, changed, valid: () => !!chrome.runtime?.id };
  }
  Object.assign(R, { database, extensionBridge });
})();
