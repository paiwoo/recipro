// Pure local model. No page, network or extension APIs are needed here.
(() => {
  'use strict';
  const R = (globalThis.Recipro ||= {});
  const limits = Object.freeze({
    batch: 5,
    gap: 30_000,
    window: 900_000,
    day: 86_400_000,
    perDay: 20,
    rows: 100_000,
  });
  const reserved = new Set(
    'home explore search notifications messages settings bookmarks login logout compose i intent account privacy tos help download about jobs communities lists premium flow'.split(
      ' '
    )
  );
  function handle(value) {
    const h = String(value ?? '')
      .trim()
      .replace(/^@/, '')
      .toLowerCase();
    return /^[a-z0-9_]{1,15}$/.test(h) && !reserved.has(h) ? h : '';
  }
  const validID = (id) => typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id);
  const validKey = (k) =>
    typeof k === 'string' &&
    (/^#/.test(k) ? validID(k.slice(1)) : k.startsWith('@') && !!handle(k) && '@' + handle(k) === k);
  const clean = (s, n = 80) =>
    String(s || '')
      .replace(/[\x00-\x1F\x7F\u202a-\u202e\u2066-\u2069]/g, ' ')
      .trim()
      .slice(0, n);
  function picture(url) {
    return /^https:\/\/pbs\.twimg\.com\/profile_images\/[\w-]+\/[\w.-]{1,150}$/.test(url) ? url : '';
  }
  function check(test, message) {
    if (!test) throw new Error(message);
  }
  function empty(owner) {
    check(handle(owner) && owner === handle(owner), '请先确认当前 X 账号。');
    return { v: 1, owner, uid: '', active: '', sets: {}, draft: null, safe: [], revision: 0 };
  }
  const date = (ms) => {
    const d = new Date(ms);
    const p = (a) => String(a).padStart(2, '0');
    return (
      d.getFullYear() +
      '-' +
      p(d.getMonth() + 1) +
      '-' +
      p(d.getDate()) +
      ' ' +
      p(d.getHours()) +
      ':' +
      p(d.getMinutes())
    );
  };
  function item(raw, source) {
    const h = handle(raw.h),
      id = validID(raw.id) ? raw.id : '';
    check(source === 'archive' ? id : h, '名单里有无法识别的账号，请重新读取。');
    check(source !== 'web' || !id, '网页名单应按用户名核对。');
    const key = id ? '#' + id : '@' + h;
    return {
      key,
      h,
      id,
      name: clean(raw.name),
      avatar: picture(raw.avatar),
      blue: typeof raw.blue === 'boolean' ? raw.blue : null,
      rel: ['yes', 'no', 'maybe', 'unknown'].includes(raw.rel) ? raw.rel : 'unknown',
      issue: clean(raw.issue, 32),
      previous: 0,
      change: 0,
    };
  }
  function normalize(input, owner) {
    check(input && input.owner === owner, '账号不同，已停止。请切回原账号再操作。');
    const { source, at, rows, uid } = input;
    check(source === 'archive' || source === 'web', '无法识别名单来源。');
    check(
      Number.isSafeInteger(at) && at > 0 && at < Date.now() + 300000,
      '数据日期无效，请检查文件和系统时间。'
    );
    check(Array.isArray(rows) && rows.length <= limits.rows, '名单不可用或超过 10 万条。');
    check(source !== 'archive' || validID(uid), '归档中缺少账号 ID。');
    const keys = new Set();
    const normalized = rows.map((r) => {
      check(r && typeof r === 'object', '名单项目无效。');
      const next = item(r, source);
      check(!keys.has(next.key), '名单里出现重复账号，本次没有替换原记录。');
      keys.add(next.key);
      return next;
    });
    const complete = input.complete === true;
    if (source === 'web') check(!uid, '网页名单不含归档账号 ID。');
    if (source === 'archive') check(complete, '归档数据不完整。');
    if (source === 'web' && complete) {
      check(
        rows.length > 0 && input.expected === rows.length && input.contiguous === true,
        '关注数与已读名单不符。请保留进度，或用 X 归档对比。'
      );
    }
    return {
      source,
      at,
      uid: validID(uid) ? uid : '',
      complete,
      rows: normalized,
      verified: input.verified === true,
      contiguous: input.contiguous === true,
      expected: Number.isSafeInteger(input.expected) && input.expected > 0 ? input.expected : 0,
    };
  }
  // Do not conflate account ID sets from the archive with username-only observations.
  function merge(original, input) {
    const state = { ...original, sets: { ...original.sets } };
    const next = normalize(input, state.owner);
    const old = state.sets[next.source];
    if (next.uid && state.uid) check(next.uid === state.uid, '归档的账号 ID 已变化，未覆盖旧记录。');
    check(!old || next.at > old.at, '这份名单已读过或日期更早。请按时间顺序导入。');
    const prev = new Map((old?.rows || []).map((u) => [u.key, u]));
    const positive = next.rows.some((u) => u.rel === 'yes');
    if (next.source === 'web' && !positive) {
      for (const u of next.rows) if (u.rel === 'maybe') u.rel = 'unknown';
    }
    for (const u of next.rows) {
      const before = prev.get(u.key);
      u.previous = before?.previous || 0;
      if (u.rel === 'yes' && !u.issue && next.complete) u.previous = next.at; // Last observed, never inferred.
      if (u.previous && u.rel !== 'yes' && next.complete) {
        if (u.rel === 'no' && !u.issue) u.change = before?.change || next.at;
      }
    }
    if (!next.complete) {
      check(next.source === 'web' && next.rows.length, '没有可保存的记录。');
      state.draft = next;
    } else {
      if (next.uid) state.uid = next.uid;
      state.sets[next.source] = next;
      if (next.source === 'web') state.draft = null;
    }
    state.active = next.complete ? next.source : 'draft';
    state.revision++;
    return state;
  }
  function current(st) {
    return st.active === 'draft' ? st.draft : st.sets[st.active];
  }
  const safeKey = (u) => (u.id ? '#' + u.id : '@' + u.h);
  const profile = (u) =>
    u.id && validID(u.id)
      ? 'https://x.com/i/user/' + u.id
      : handle(u.h)
        ? 'https://x.com/' + handle(u.h)
        : '';
  function kind(u, snap) {
    if (u.issue) return 'odd';
    if (u.rel === 'yes') return 'mutual';
    if (!snap?.complete || u.rel === 'unknown') return 'unknown';
    if (u.previous) return u.rel === 'no' ? 'lost' : 'possible';
    return u.rel === 'no' ? 'no' : 'maybe';
  }
  function classify(st, opts = {}) {
    const snap = current(st),
      guards = new Set(st.safe);
    const lists = { lost: [], odd: [], back: [], unknown: [], mutual: [], safe: [], all: [] };
    const term = String(opts.query || '')
      .toLowerCase()
      .trim()
      .replace(/^@/, '');
    const visible = new Set();
    const push = (u, k, protectedRow) => {
      const bucket = { lost: 'lost', possible: 'lost', no: 'back', maybe: 'back' }[k] || k;
      const row = { ...u, k, protected: protectedRow };
      if (protectedRow) lists.safe.push(row);
      if (opts.blue && u.blue !== true) return;
      lists.all.push(row);
      lists[bucket].push(row);
    };
    for (const u of snap?.rows || []) {
      visible.add(u.key);
      if (u.h) visible.add('@' + u.h);
      push(u, kind(u, snap), guards.has(u.key) || !!(u.h && guards.has('@' + u.h)));
    }
    for (const key of guards)
      if (!visible.has(key)) {
        lists.safe.push({
          key,
          h: key[0] === '@' ? key.slice(1) : '',
          id: key[0] === '#' ? key.slice(1) : '',
          name: '',
          protected: true,
          k: 'unknown',
        });
      }
    const tab = Object.hasOwn(lists, opts.tab) ? opts.tab : 'lost';
    const result = filterRows(lists[tab], term);
    return { lists, result };
  }
  function filterRows(rows, query) {
    const term = String(query || '')
      .toLowerCase()
      .trim()
      .replace(/^@/, '');
    return term
      ? rows.filter((r) => [r.h, r.name, r.id].some((s) => s.toLowerCase().includes(term)))
      : rows;
  }
  function select(st, keys, allowUnknown = false) {
    const snap = current(st),
      target = new Set(keys),
      guard = new Set(st.safe);
    check(
      Array.isArray(keys) && keys.length && keys.length <= limits.batch && target.size === keys.length,
      '一次最多选择 5 人。'
    );
    const rows = (snap?.rows || []).filter((u) => target.has(u.key));
    check(rows.length === keys.length, '名单变了，请重新选择。');
    for (const u of rows) {
      check(!guard.has(u.key) && !(u.h && guard.has('@' + u.h)), '该账号已受保护。');
      if (!allowUnknown)
        check(
          ['lost', 'no', 'maybe', 'possible'].includes(kind(u, snap)),
          '关系未确认，无法加入批量操作。'
        );
    }
    return rows;
  }
  function waitFor(times, now) {
    const sorted = times
      .filter((t) => Number.isSafeInteger(t) && t > now - limits.day)
      .sort((a, b) => b - a);
    const rules = [
      [sorted[0], limits.gap],
      [sorted[limits.batch - 1], limits.window],
      [sorted[limits.perDay - 1], limits.day],
    ];
    return Math.max(0, ...rules.map(([time, span]) => (time === undefined ? 0 : time + span - now)));
  }
  const eta = (ms) =>
    ms >= 3_600_000
      ? Math.ceil(ms / 3_600_000) + ' 小时'
      : ms > 60_000
        ? Math.ceil(ms / 60_000) + ' 分钟'
        : Math.ceil(ms / 1000) + ' 秒';
  const ledgerEmpty = () => ({ times: [], lastGroup: 0, seen: {}, paused: false });
  function advance(st, old, action, now = Date.now()) {
    const ledger = { ...ledgerEmpty(), ...old };
    const revision = st.revision;
    check(action.owner === st.owner, '请先切回原账号。');
    if (action.type === 'pause') return { ledger: { ...ledger, paused: !!action.value } };
    check(action.rev === revision, '名单刚刚更新，请重新核对。');
    if (action.type === 'save') return { state: merge(st, action.snapshot) };
    if (action.type === 'choose') {
      check(
        ['web', 'archive', 'draft'].includes(action.value) && current({ ...st, active: action.value }),
        '暂无该来源的扫描记录。'
      );
      return { state: { ...st, revision: revision + 1, active: action.value } };
    }
    if (action.type === 'protect') {
      const { keys, value } = action;
      check(
        Array.isArray(keys) && keys.length && keys.length <= limits.batch && keys.every(validKey),
        '每组最多 5 人。'
      );
      const safe = new Set(st.safe);
      if (keys.length > 1) {
        check(value === true, '请逐个解除保护。');
        const left = (ledger.lastGroup || 0) + limits.gap - now;
        check(left <= 0, '批量保护请间隔 30 秒，还需等待 ' + eta(left) + '。');
        ledger.lastGroup = now;
      }
      if (value) {
        const valid = new Set((current(st)?.rows || []).map((r) => r.key));
        for (const k of keys) {
          check(valid.has(k), '名单已更新。');
          safe.add(k);
        }
      } else {
        safe.delete(keys[0]);
        const u = current(st)?.rows.find((r) => r.key === keys[0]);
        if (u?.h) safe.delete('@' + u.h);
      }
      return { state: { ...st, safe: [...safe], revision: revision + 1 }, ledger };
    }
    if (action.type === 'visit') {
      check(!ledger.paused, '核对已暂停，请先检查账号状态。');
      const [u] = select(st, [action.key], true);
      check(
        profile(u) && !u.issue && u.h !== st.owner && !(u.id && u.id === st.uid),
        '该项需要先核实账号状态。'
      );
      const wait = waitFor(ledger.times, now);
      check(!wait, '请等待 ' + eta(wait) + '，到时需手动继续。');
      const recent = Object.entries(ledger.seen).filter(([, t]) => t > now - limits.day);
      check(
        !recent.some(([k, t]) => k === u.key && t > now - limits.window),
        '刚查看过这个账号，请稍后再核对。'
      );
      ledger.seen = { ...Object.fromEntries(recent), [u.key]: now };
      ledger.times = [...ledger.times.filter((t) => t > now - limits.day), now];
      return { ledger, url: profile(u) };
    }
    if (action.type === 'restore') {
      const b = action.backup;
      check(
        b?.v === 1 &&
          b.owner === st.owner &&
          b.app === 'recipro' &&
          Array.isArray(b.safe) &&
          b.safe.every(validKey),
        '备份格式或账号不符。'
      );
      check(!st.uid || !b.uid || st.uid === b.uid, '备份账号 ID 不符。');
      const restored = empty(st.owner);
      for (const k of ['web', 'archive'])
        if (b.sets?.[k]) {
          const src = b.sets[k];
          const set = normalize({ ...src, owner: st.owner }, st.owner);
          check(
            set.complete && set.source === k && (!st.sets[k] || set.at >= st.sets[k].at),
            '备份更早或不完整，已保留当前数据。'
          );
          if (k === 'archive') {
            check(set.uid === b.uid, '归档账号 ID 不匹配。');
            restored.uid = set.uid;
          }
          set.rows.forEach((u, i) => {
            for (const f of ['previous', 'change']) {
              const v = src.rows[i][f];
              u[f] = Number.isSafeInteger(v) && v > 0 && v <= set.at ? v : 0;
            }
          });
          restored.sets[k] = set;
        }
      const sets = { ...st.sets, ...restored.sets };
      check(Object.keys(restored.sets).length, '备份中没有完整记录。');
      return {
        state: {
          ...st,
          sets,
          active: ['web', 'archive'].includes(b.active) && sets[b.active] ? b.active : Object.keys(sets)[0],
          revision: revision + 1,
          uid: restored.uid || st.uid,
          safe: [...new Set([...st.safe, ...b.safe])],
        },
      };
    }
    throw new Error('操作无法识别。');
  }
  const backup = (st) =>
    JSON.stringify({
      app: 'recipro',
      v: 1,
      owner: st.owner,
      uid: st.uid,
      active: st.active,
      sets: st.sets,
      safe: st.safe,
    });
  const titles = {
    lost: '上次互关，本次未回关',
    possible: '上次互关，标记消失',
    odd: '账号异常',
    no: '未回关',
    maybe: '未见回关标记',
    unknown: '关系待核实',
    mutual: '互关',
  };
  function csv(list) {
    function cell(s) {
      let value = String(s ?? '');
      if (/^\s*[=+\-@\t\r]/.test(value) || /^\d{15,}$/.test(value)) value = "'" + value;
      return '"' + value.replace(/"/g, '""') + '"';
    }
    const data = list.map((u) => [
      u.name,
      u.h,
      u.id,
      profile(u),
      titles[u.k],
      u.issue,
      u.blue == null ? '未知' : u.blue ? '是' : '否',
      u.protected ? '是' : '否',
      u.previous ? date(u.previous) : '',
      u.change ? date(u.change) : '',
    ]);
    data.unshift([
      '名称',
      '用户名',
      '账号 ID',
      '主页',
      '状态',
      '说明',
      '认证标记',
      '已保护',
      '最近互关',
      '变化时间',
    ]);
    return '\uFEFF' + data.map((r) => r.map(cell).join(',')).join('\r\n');
  }
  Object.assign(R, {
    limits,
    handle,
    validID,
    validKey,
    clean,
    picture,
    check,
    empty,
    date,
    item,
    normalize,
    merge,
    current,
    safeKey,
    profile,
    kind,
    classify,
    filterRows,
    select,
    waitFor,
    eta,
    advance,
    ledgerEmpty,
    backup,
    titles,
    csv,
  });
})();
