// Portable archive tool. No extension APIs, persistent storage or outgoing links.
(() => {
  'use strict';
  const R = globalThis.Recipro;
  const records = new Map();
  const bridge = {
    async send(action) {
      if (action.type === 'startup') return { prefs: {} };
      if (action.type === 'settings') return true;
      if (action.type === 'owners') return [...records.keys()];
      const existing = records.get(action.owner) || {
        state: R.empty(action.owner),
        ledger: R.ledgerEmpty(),
      };
      if (action.type === 'load') return existing;
      R.check(['save', 'restore', 'protect', 'choose'].includes(action.type), '离线工具只处理本机文件。');
      const delta = R.advance(existing.state, existing.ledger, action);
      records.set(action.owner, {
        state: delta.state || existing.state,
        ledger: delta.ledger || existing.ledger,
      });
      return delta;
    },
  };
  const app = R.mount({
    mode: 'desk',
    portable: true,
    bridge,
    cssText: document.getElementById('theme').textContent,
  });
  app.ready.catch((e) => {
    document.querySelector('.flag').textContent = e.message;
  });
})();
