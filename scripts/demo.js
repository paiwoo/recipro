// This offline preview never sends navigation messages to the extension or X.
(() => {
  'use strict';
  const R = globalThis.Recipro,
    owner = 'mutual_demo';
  const names = [
    ['林间记事', 'woods_notes'],
    ['小北的胶片', 'film_north'],
    ['乔安 · Joanne', 'joan_notes'],
    ['遇见海风', 'seawind_log'],
    ['纸上漫游', 'pencil_trip'],
    ['Leo 写代码', 'leo_codes'],
    ['云上散步', 'cloudwalker'],
    ['一只梨', 'pearlime'],
    ['南方来信', 'south_mail'],
    ['树下喝茶', 'tea_times'],
    ['山野手记', 'hills_diary'],
    ['摄影师 阿予', 'photo_yu'],
  ];
  const at = Date.now() - 300000;
  const rows = Array.from({ length: 4665 }, (_, i) => {
    const [name, h] = names[i % names.length];
    const n = Math.floor(i / names.length);
    return {
      name: name + (n ? ' ' + n : ''),
      h: n ? 'note_' + i : h,
      blue: i % 3 !== 1,
      rel: i < 544 ? 'maybe' : 'yes',
      issue: i === 4664 ? '账号状态异常' : '',
    };
  });
  let state = R.merge(R.empty(owner), {
    source: 'web',
    owner,
    at,
    rows,
    expected: rows.length,
    contiguous: true,
    complete: true,
  });
  state.safe = ['@pearlime'];
  let ledger = R.ledgerEmpty();
  const bridge = {
    async send(a) {
      if (a.type === 'startup') return { prefs: {} };
      if (a.type === 'settings') return true;
      if (a.type === 'load') return { state, ledger };
      const out = R.advance(state, ledger, a);
      state = out.state || state;
      ledger = out.ledger || ledger;
      return { state: out.state, ledger: out.ledger };
    },
  };
  const app = R.mount({
    mode: 'demo',
    bridge,
    cssText: document.getElementById('theme').textContent,
    owner,
    demoStart: () => {},
  });
  app.ready.catch((e) => {
    document.querySelector('.flag').textContent = e.message;
  });
})();
