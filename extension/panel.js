// UI controller shared by the extension, its local archive page and the offline demo.
(() => {
  'use strict';
  const R = globalThis.Recipro;
  function mount({
    mode = 'live',
    bridge,
    cssURL,
    cssText,
    testing = false,
    owner = '',
    demoStart,
    portable = false,
  }) {
    const v = R.create(document, mode, cssURL, cssText, testing);
    const { el, button, icon, text } = v;
    const live = mode === 'live',
      desk = mode === 'desk',
      demo = mode === 'demo';
    const state = {
      owner: '',
      record: null,
      ledger: R.ledgerEmpty(),
      tab: 'lost',
      query: '',
      blue: false,
      chosen: new Set(),
      lists: null,
      result: [],
      busy: false,
      loading: false,
      error: '',
      run: null,
      abort: null,
      view: '',
      prefs: { theme: 'auto', offset: 0.74, hidden: false },
    };
    const { chosen } = state;
    const names = {
      lost: '取关了我',
      odd: '账号异常',
      back: '未回关',
      unknown: '待核实',
      mutual: '互关',
      safe: '保护名单',
      all: '全部关注',
    };
    const sources = { web: '网页扫描', archive: 'X 归档', draft: '部分扫描' };
    const send = bridge.send;
    const snap = () => state.record && R.current(state.record);
    const request = (type, extra = {}) =>
      send({ type, owner: state.owner, rev: state.record?.revision, ...extra });
    const savePref = (delta) => {
      Object.assign(state.prefs, delta);
      send({ type: 'settings', ...delta }).catch((e) => notify(e.message));
    };
    let timer = 0,
      styleCheck = 0,
      epoch = 0,
      stopped = false,
      requery = 0,
      unsub,
      focusBefore = null,
      refresh = false;
    let tickSheet = null,
      lastWarning = '',
      firstPage = null,
      checkID = 0;
    function notify(value, long = false) {
      clearTimeout(timer);
      v.toast.textContent = value;
      v.toast.hidden = !value;
      if (value)
        timer = setTimeout(
          () => {
            v.toast.hidden = true;
          },
          long ? 5700 : 2900
        );
    }
    function report(err) {
      if (err?.name === 'AbortError') return;
      const message = String(err?.message || '操作失败，请重试。');
      notify(message, true);
      if (!v.cover.hidden && state.view === 'parse') dismiss();
      if (message.includes('名单刚刚更新')) void sync();
    }
    function accountGuard() {
      R.check(
        state.owner && state.record && (!live || state.owner === R.identity()),
        '账号不同或尚未加载。请先检查登录账号。'
      );
    }
    function verify() {
      accountGuard();
      if (live) {
        const warning = R.warning();
        if (warning) {
          pauseFor(warning);
          throw Error(warning);
        }
      }
      R.check(!state.ledger.paused, '已暂停，请先核对账号状态。');
    }
    async function perform(fn) {
      if (state.busy) return;
      const who = state.owner;
      state.busy = true;
      v.panel.setAttribute('aria-busy', 'true');
      tick();
      try {
        await fn();
      } catch (e) {
        if (who === state.owner) report(e);
      } finally {
        state.busy = false;
        v.panel.removeAttribute('aria-busy');
        if (refresh && !stopped) {
          const note = refresh;
          refresh = false;
          void sync(note);
        }
        tick();
      }
    }
    function dismiss(restore = true) {
      if (v.cover.hidden) return;
      if (state.view === 'finish' && state.run?.ended) {
        top();
        v.status.textContent = '扫描已停 · 点击保存或继续';
      }
      if (state.view === 'parse') state.abort?.abort();
      v.cover.hidden = true;
      v.sheet.replaceChildren();
      state.view = '';
      tickSheet = null;
      v.body.inert = false;
      if (restore) {
        const target = focusBefore?.isConnected ? focusBefore : v.more;
        target.focus({ preventScroll: true });
      }
      focusBefore = null;
    }
    function sheet(key, title, content, ticker = null) {
      if (v.cover.hidden) focusBefore = v.shadow.activeElement;
      v.toast.hidden = true;
      const close = v.small('cross', '关闭当前窗口', () => dismiss());
      v.sheet.setAttribute('aria-label', title);
      state.view = key;
      v.sheet.dataset.view = key;
      v.sheet.replaceChildren(
        el('div', 'sheetHead', el('h3', '', title), close),
        ...content.filter(Boolean)
      );
      v.body.inert = true;
      v.cover.hidden = false;
      v.sheet.scrollTop = 0;
      tickSheet = ticker;
      tickSheet?.();
      v.sheet.focus({ preventScroll: true });
    }
    v.cover.addEventListener('click', (e) => {
      if (e.target === v.cover) dismiss();
    });
    v.ui.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        if (e.isComposing) return;
        e.preventDefault();
        if (!v.cover.hidden) dismiss();
        else if (v.shadow.activeElement === v.query && state.query) setQuery('');
        else show(false);
      }
      if (e.key === 'Tab' && !v.cover.hidden) {
        const inputs = [...v.sheet.querySelectorAll('button:enabled,input:enabled')].filter(
          (b) => !b.hidden
        );
        const first = inputs[0],
          last = inputs.at(-1);
        if (e.shiftKey && [v.sheet, first].includes(v.shadow.activeElement)) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && v.shadow.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    });
    for (const event of [
      'keyup',
      'keypress',
      'click',
      'pointerdown',
      'pointerup',
      'input',
      'change',
      'paste',
      'copy',
    ])
      v.ui.addEventListener(event, (e) => e.stopPropagation());
    const system = matchMedia('(prefers-color-scheme: dark)');
    function theme() {
      const pref = state.prefs.theme;
      let dark = system.matches;
      if (live) {
        const rgb = getComputedStyle(document.body)
          .backgroundColor.match(/[\d.]+/g)
          ?.map(Number);
        if (rgb?.length >= 3 && rgb[3] !== 0) dark = 0.21 * rgb[0] + 0.72 * rgb[1] + 0.07 * rgb[2] < 127;
      }
      if (pref && pref !== 'auto') dark = pref === 'dark';
      v.ui.classList.toggle('dark', dark);
      if (!live) {
        document.documentElement.classList.toggle('night', dark);
        document.documentElement.classList.toggle('light', !dark);
      }
    }
    function place() {
      v.bubble.style.top =
        Math.max(8, Math.min(innerHeight - 52, (state.prefs.offset || 0.74) * innerHeight - 22)) + 'px';
    }
    let drag = null,
      moved = false;
    v.bubble.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      v.bubble.setPointerCapture(e.pointerId);
      moved = false;
      drag = { y: e.clientY, dy: e.clientY - v.bubble.getBoundingClientRect().top - 22 };
    });
    v.bubble.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (Math.abs(drag.y - e.clientY) > 4) moved = true;
      if (moved) {
        state.prefs.offset = Math.max(0.04, Math.min(0.96, (e.clientY - drag.dy) / innerHeight));
        place();
      }
    });
    v.bubble.addEventListener('lostpointercapture', () => {
      if (drag && moved) savePref({ offset: state.prefs.offset });
      drag = null;
    });
    v.bubble.addEventListener('click', (e) => {
      if (!moved || !e.detail) show(true);
      moved = false;
    });
    function show(open, remember = true) {
      if (!open) {
        dismiss(false);
        v.panel.querySelector('.photoPreview')?.remove();
      }
      v.panel.hidden = !open;
      v.bubble.hidden = open;
      if (remember) state.prefs.hidden = !open;
      if (open) {
        theme();
        virtual.update();
        if (live) void reconcile();
        if (remember && v.close.isConnected) v.close.focus({ preventScroll: true });
      } else {
        place();
        if (remember) v.bubble.focus({ preventScroll: true });
      }
    }
    const eligible = (u) => !u.protected && ['lost', 'no', 'maybe', 'possible'].includes(u.k);
    function toggle(u) {
      if (chosen.has(u.key)) chosen.delete(u.key);
      else if (chosen.size < R.limits.batch && eligible(u)) chosen.add(u.key);
      else notify('每次最多选 5 人。');
      selection();
    }
    function photoPreview(card) {
      const face = card.querySelector('.avatar');
      const img = face?.querySelector('img');
      if (!img) return;
      let timer = 0,
        preview;
      const remove = () => {
        clearTimeout(timer);
        preview?.remove();
        preview = null;
        v.list.removeEventListener('scroll', remove);
      };
      face.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse' || !img.complete || !img.naturalWidth) return;
        timer = setTimeout(() => {
          if (!face.isConnected || !face.matches(':hover') || !v.cover.hidden) return;
          const rect = face.getBoundingClientRect(),
            panel = v.panel.getBoundingClientRect();
          preview = el('div', 'photoPreview', img.cloneNode(false));
          preview.setAttribute('aria-hidden', 'true');
          preview.style.top = Math.max(8, Math.min(panel.height - 136, rect.top - panel.top - 44)) + 'px';
          preview.style.left = rect.right - panel.left + 8 + 'px';
          v.panel.append(preview);
          v.list.addEventListener('scroll', remove, { once: true });
        }, 220);
      });
      for (const evt of ['pointerleave', 'pointerdown', 'pointercancel'])
        face.addEventListener(evt, remove);
    }
    function row(u, i) {
      const checked = v.check('选择 ' + R.display(u));
      checked.addEventListener('change', () => toggle(u));
      const card = button(R.avatar(v, u, live), 'user', () => actions.details(u), '查看 ' + R.display(u));
      card.append(R.identityBlock(v, u));
      if (live && u.avatar) photoPreview(card);
      const guard = button(
        u.protected ? '解除' : '保护',
        'plain',
        () => actions.protect([u.key], !u.protected),
        u.protected ? '解除保护 ' + R.display(u) : '保护 ' + R.display(u)
      );
      const act = button(
        u.protected ? '详情' : '核对',
        'ghost',
        () => actions.details(u),
        u.protected ? '查看保护详情' : '核对 ' + R.display(u)
      );
      const node = el('div', 'row', el('label', 'checkArea', checked), card, guard, act);
      node.title = [R.titles[u.k], u.issue, u.previous ? '最近互关 ' + R.date(u.previous) : '']
        .filter(Boolean)
        .join(' · ');
      node.dataset.row = i;
      node.box = checked;
      paint(node, u);
      return node;
    }
    const virtual = R.viewport(v, row);
    function paint(node, u) {
      const yes = chosen.has(u.key);
      node.box.checked = yes;
      node.classList.toggle('selected', yes);
      node.box.disabled = !eligible(u) || (!yes && chosen.size >= R.limits.batch);
      node.firstElementChild.title = u.protected
        ? '已保护'
        : !eligible(u)
          ? '此项只可单独核对'
          : node.box.disabled
            ? '每组最多勾选 5 人'
            : '';
    }
    function selection() {
      for (const [i, n] of virtual.nodes) paint(n, state.result[i]);
      const n = chosen.size;
      v.select.checked = n > 0;
      let count = 0;
      for (const u of state.result) if (eligible(u) && ++count === R.limits.batch) break;
      v.select.indeterminate = n > 0 && n < count;
      v.select.disabled = !n && !count;
      v.selectText.textContent = n ? '已选 ' + n + ' 人' : count ? '选 ' + count + ' 人' : '选 5 人';
      v.select.setAttribute('aria-label', n ? '清空已选 ' + n + ' 人' : '从当前行起选择最多 5 人');
      v.review.disabled = !n || state.busy || !!state.run;
      v.review.textContent = n ? '核对选中 ' + n : '核对选中';
      v.csv.disabled = !state.result.length;
    }
    v.select.addEventListener('change', () => {
      if (chosen.size) chosen.clear();
      else {
        for (let i = virtual.first(); i < state.result.length && chosen.size < R.limits.batch; i++) {
          const u = state.result[i];
          if (eligible(u)) chosen.add(u.key);
        }
        if (!chosen.size) notify('下方没有可选的账号。');
      }
      selection();
    });
    v.review.addEventListener('click', () => actions.review());
    const mark = (b, value) => b.setAttribute('aria-pressed', String(value));
    function changeTab(tab) {
      dismiss(false);
      state.tab = tab;
      state.query = '';
      v.query.value = '';
      chosen.clear();
      if (tab === 'safe') state.blue = false;
      render(true);
    }
    v.lost.onclick = () => changeTab('lost');
    v.lostOnly.onclick = v.lost.onclick;
    v.back.onclick = () => changeTab('back');
    v.odd.onclick = () => changeTab('odd');
    v.blue.onchange = () => {
      state.blue = v.blue.checked;
      chosen.clear();
      render(true);
    };
    function setQuery(value) {
      state.query = value;
      if (v.query.value !== value) v.query.value = value;
      chosen.clear();
      filter(true);
    }
    v.query.oninput = () => {
      cancelAnimationFrame(requery);
      requery = requestAnimationFrame(() => {
        requery = 0;
        setQuery(v.query.value);
      });
    };
    function top() {
      const { owner, run, ledger, loading } = state,
        s = snap();
      const line = s
        ? (s.source === 'archive' ? '归档 ' : !s.complete ? '部分扫描 ' : '上次扫描 ') +
          R.date(s.at) +
          ' · ' +
          (s.complete ? '关注 ' : '已读 ') +
          s.rows.length
        : '尚无扫描记录';
      v.meta.textContent = owner
        ? '@' + owner + ' · ' + line
        : loading
          ? '正在识别账号…'
          : live
            ? '请确认已在 X 登录'
            : '只在本机处理 · 不上传文件';
      v.meta.title = v.meta.textContent;
      v.scan.disabled = !!loading || !!state.abort;
      v.scan.textContent = run
        ? run.conflict
          ? '查看记录'
          : run.ended
            ? '保存结果'
            : '结束扫描'
        : live && ledger.paused
          ? '检查状态'
          : desk
            ? '导入归档'
            : '开始扫描';
      let m = state.error || '';
      if (run) {
        const n = run.session.size,
          expect = run.session.expected;
        const tip =
          expect > 0 && expect === n
            ? '已达关注总数，可结束扫描'
            : n
              ? '请手动滚动关注列表'
              : '等待列表加载';
        m = run.ended
          ? '已停 · 已读 ' + n + ' 人，点击保存或继续'
          : '已读 ' + n + (expect ? ' / ' + expect : '') + ' 人 · ' + tip;
      } else if (ledger.paused) m = '核对已暂停 · 请先检查 X 提示';
      else if (!m) {
        if (loading) m = '正在读取本机记录…';
        else if (demo) m = '示例数据 · 不连接 X';
        else if (desk)
          m = portable
            ? s
              ? '本页临时保存 · 关闭前请备份'
              : '本地读取 · 关闭后清除记录'
            : '选择 X 的 ZIP 或本工具备份';
        else if (!owner) m = '未识别到账号，点击重试';
        else if (!s) m = '在本人的关注页读取已显示的账号';
        else if (!s.complete) m = '部分结果已保存 · 完整记录未覆盖';
        else m = s.source === 'archive' ? '正在查看 X 归档' : '扫描完成 · 已保存到本机';
      }
      if (run?.conflict) m = '另一窗口已更新名单，请导出本次记录。';
      if (run?.ended && ledger.paused) m = '已暂停 · 可保留本次已读记录';
      if (state.error) m = state.error;
      v.status.textContent = m;
      v.status.title = m;
      v.status.classList.toggle('warning', !!state.error || ledger.paused);
      v.badge.hidden = !run && !ledger.paused;
      v.badge.textContent = run ? String(run.session.size) : '停';
      v.bubble.title = run ? m : '打开互关清单';
    }
    function note() {
      const s = snap(),
        t = state.tab;
      if (state.run?.conflict) return '为保留另一窗口的更新，本次记录可以单独导出。';
      if (state.run)
        return state.run.ended
          ? '扫描已停止。请保存本次结果，或放弃本次扫描。'
          : '只读取你翻到的行。离开前点“结束扫描”保存。';
      if (!s)
        return portable
          ? '无需联网。可导入 ZIP 或备份文件，在本页核对。'
          : '结果保存在这台设备。可以随时收起，再打开查看。';
      if (t === 'safe') return '已保护的账号会跳过批量勾选。按 ID 和用户名分别识别。';
      if (t === 'odd') return '状态异常的账号单独列出，无法加入批量核对。';
      if (!s.complete) return '只读到部分名单。没有回关标记的账号留在“待核实”。';
      if (t === 'mutual') return '当前名单中双方都在关注对方的账号。';
      if (t === 'unknown') return '记录不足，暂时无法确认关系。请单独核对。';
      if (t === 'all') return '显示本次名单里的所有账号。点名称查看上次互关时间。';
      if (s.source === 'web')
        return t === 'lost'
          ? '这里列出曾经互关、本次未见标记的账号。标记可能暂时缺失。'
          : '这些账号未显示回关标记，请逐人核实。';
      if (t === 'lost') return '上次互关，这次仍在关注却不在粉丝名单。原因需核实。';
      if (t === 'back') return '还在你的关注里，本次归档的粉丝名单里没有对方。';
      return '按归档里的账号 ID 对比。部分记录可能只有 ID。';
    }
    function empty() {
      const s = snap(),
        t = state.tab;
      let label,
        description,
        extra = null,
        glyph = 'swap';
      if (!s) {
        label = state.run ? '扫描进行中' : live ? '先扫描一次关注列表' : '从 X 归档开始';
        description = state.run
          ? '手动向下滚动关注页面，结束扫描后查看本次结果。'
          : live
            ? '点“开始扫描”，在关注页向下滚动。关注较多时，导入归档可以一次核对完整名单。'
            : '选择从 X 下载的 ZIP，直接在本机核对关注与粉丝。不需要解压。';
        extra = state.run
          ? null
          : live
            ? button('导入归档', 'ghost', () => actions.pick())
            : button('如何获取 X 归档', 'link', () => actions.help());
      } else if (state.query || state.blue) {
        label = '没有符合条件的账号';
        description = '换个关键词，或清除筛选再查看。';
        glyph = 'scroll';
        extra = button('清除筛选', 'ghost', () => {
          state.blue = false;
          state.query = '';
          v.query.value = '';
          render(true);
        });
      } else {
        const pending = state.lists.unknown.length;
        label = {
          lost: '暂未发现取关记录',
          back: '暂无未回关记录',
          safe: '保护名单为空',
          odd: '暂无异常账号',
          all: '名单为空',
          mutual: '暂无互关记录',
          unknown: '没有待核实的账号',
        }[t];
        description =
          t === 'lost'
            ? '两次完整记录可以对比变化。首次记录用来建立基准。'
            : t === 'safe'
              ? '在账号旁点“保护”，下次勾选会跳过这个人。'
              : t === 'back' && pending
                ? '有些账号还需要单独确认。'
                : '可在右上角的更多选项中查看其他名单。';
        glyph = 'check';
        if (pending && t !== 'unknown')
          extra = button('待核实 ' + pending, 'ghost', () => changeTab('unknown'));
        else if (t !== 'all' && s.rows.length)
          extra = button('全部关注 ' + s.rows.length, 'ghost', () => changeTab('all'));
      }
      v.empty.replaceChildren(
        icon(glyph, 26),
        el('b', '', label),
        text(description),
        ...(extra ? [extra] : [])
      );
    }
    function filter(reset) {
      const a = state.lists[state.tab];
      state.result = R.filterRows(a, state.query);
      v.hint.textContent = state.query
        ? '找到 ' + state.result.length + ' 人，导出只包含当前搜索结果。'
        : note();
      v.hint.title = v.hint.textContent;
      if (!state.result.length) empty();
      virtual.render(state.result, reset);
      selection();
    }
    function render(reset = false) {
      const s = snap(),
        t = state.tab,
        canBlue = !!s?.rows.some((r) => r.blue === true) && t !== 'safe';
      if (!canBlue) state.blue = false;
      const { lists } = R.classify(state.record || R.empty('example'), { tab: t, blue: state.blue });
      state.lists = lists;
      top();
      const onLost = ['odd', 'lost'].includes(t),
        onBack = t === 'back';
      v.panel.querySelector('.photoPreview')?.remove();
      v.lost.textContent = names.lost + ' ' + lists.lost.length;
      v.back.textContent = names.back + ' ' + lists.back.length;
      mark(v.lost, onLost);
      mark(v.back, onBack);
      v.sub.hidden = !onLost;
      v.lostOnly.textContent = (s?.source === 'web' ? '待核对' : '取关记录') + ' ' + lists.lost.length;
      v.odd.textContent = '账号异常 ' + lists.odd.length;
      mark(v.lostOnly, t === 'lost');
      mark(v.odd, t === 'odd');
      v.extra.hidden = onLost || onBack;
      v.extra.replaceChildren();
      if (!v.extra.hidden) {
        const tabs = t === 'safe' ? ['safe', 'all'] : ['all', 'mutual', 'unknown'];
        for (const key of tabs) {
          const b = button(names[key] + ' ' + lists[key].length, 'chip', () => changeTab(key));
          mark(b, key === t);
          v.extra.append(b);
        }
      }
      v.blue.checked = state.blue;
      v.blue.disabled = !canBlue;
      v.blueLabel.title = canBlue
        ? '按网页可见认证标记筛选，可能包含其他认证类型'
        : '当前名单没有可用的认证信息';
      v.query.placeholder = s?.source === 'archive' ? '搜索名称 / 用户名 / ID' : '搜索名称 / 用户名';
      filter(reset);
    }
    function preferred() {
      const s = snap();
      if (!s) return 'lost';
      if (!s.complete) return s.rows.some((u) => R.kind(u, s) === 'unknown') ? 'unknown' : 'all';
      const { lists } = R.classify(state.record);
      return lists.lost.length
        ? 'lost'
        : lists.back.length
          ? 'back'
          : lists.unknown.length
            ? 'unknown'
            : 'lost';
    }
    function accept(data, reset = false) {
      if (data.state) state.record = data.state;
      if (data.ledger) state.ledger = data.ledger;
      if (reset) {
        state.query = '';
        v.query.value = '';
        state.blue = false;
        chosen.clear();
        state.tab = preferred();
      }
      state.error = '';
      render(reset);
    }
    async function sync(note = {}) {
      if (!state.owner || stopped || (note.h && note.h !== state.owner)) return;
      if (state.busy || state.loading) {
        refresh = {};
        return;
      }
      const prev = epoch,
        seq = ++checkID;
      try {
        const data = await request(
          note.rev != null && note.rev === state.record?.revision ? 'ledger' : 'load'
        );
        if (prev !== epoch || seq !== checkID || stopped || state.busy) {
          if (state.busy) refresh = {};
          return;
        }
        if (data.ledger.paused && !state.ledger.paused) {
          lastWarning = '另一个窗口已暂停核对，请先检查账号状态。';
          if (state.run) {
            state.run.watcher?.end();
            state.run.ended = true;
          }
          dismiss(false);
          notify(lastWarning, true);
        }
        if (data.state && data.state.revision !== state.record?.revision) {
          const session = state.run;
          const webChanged =
            session &&
            (data.state.sets.web?.at !== state.record?.sets.web?.at ||
              data.state.draft?.at !== state.record?.draft?.at);
          if (webChanged) {
            session.watcher?.end();
            session.ended = true;
            session.conflict = true;
          } else if (session) session.rev = data.state.revision;
          dismiss(false);
          chosen.clear();
          accept(data, true);
          notify(
            webChanged
              ? '另一窗口已更新扫描记录。本次数据可单独导出。'
              : '其他窗口更新了名单，请重新核对。',
            true
          );
        } else {
          state.ledger = data.ledger;
          top();
          tick();
        }
      } catch (e) {
        report(e);
      }
    }
    async function switchTo(h) {
      const id = ++epoch;
      dismiss(false);
      state.abort?.abort();
      state.abort = null;
      if (state.run) {
        state.run.watcher?.end();
        state.run = null;
      }
      lastWarning = '';
      notify('');
      state.owner = h;
      state.record = null;
      state.ledger = R.ledgerEmpty();
      state.loading = !!h;
      accept({}, true);
      if (!h) return;
      try {
        const data = await request('load');
        if (id !== epoch || stopped) return;
        state.loading = false;
        accept(data, true);
      } catch (e) {
        if (id === epoch) {
          state.error = e.message;
          state.loading = false;
          top();
        }
      }
      if (refresh) {
        refresh = false;
        void sync();
      }
    }
    function pauseFor(reason) {
      if (!state.owner || state.ledger.paused) return;
      lastWarning = reason;
      state.run?.watcher?.end();
      if (state.run) state.run.ended = true;
      state.ledger.paused = true;
      dismiss(false);
      state.error = reason;
      top();
      notify(reason, true);
      void request('pause', { value: true }).catch(report);
    }
    async function reconcile() {
      if (stopped || !live) return;
      const who = R.identity(),
        warning = R.warning();
      if (warning && state.owner && (!who || who === state.owner)) {
        pauseFor(warning);
        return;
      }
      if (who !== state.owner) {
        if (v.panel.hidden && !firstPage && !state.run) {
          if (state.owner) await switchTo('');
          return;
        }
        await switchTo(who);
      }
      if (!who || state.loading || !state.record) return;
      if (warning) {
        pauseFor(warning);
        return;
      }
      if (firstPage && (firstPage.until <= Date.now() || who !== firstPage.owner)) {
        firstPage = null;
        state.error = '页面或账号已变化，请重新开始扫描。';
        top();
        return;
      }
      if (firstPage && R.onList(who)) {
        const target = firstPage;
        firstPage = null;
        show(true, false);
        scanner.begin(target.expected);
      }
    }
    function tick() {
      if (stopped) return;
      if (!v.panel.hidden) {
        tickSheet?.();
        v.review.disabled = !chosen.size || state.busy || !!state.run;
      }
    }
    const ctx = {
      v,
      state,
      names,
      sources,
      mode,
      live,
      demo,
      desk,
      portable,
      request,
      send,
      notify,
      report,
      perform,
      accountGuard,
      verify,
      dismiss,
      sheet,
      changeTab,
      savePref,
      theme,
      render,
      top,
      snap,
      accept,
      sync,
      switchTo,
      selection,
      pauseFor,
      reconcile,
      lastWarning: () => lastWarning,
      demoStart,
    };
    const actions = R.dialogs(ctx);
    ctx.actions = actions;
    const scanner = R.scanner(ctx);
    ctx.scanner = scanner;
    v.more.onclick = () => actions.menu();
    v.close.onclick = () => show(false);
    v.scan.onclick = () => scanner.start();
    v.csv.onclick = () => actions.csv();
    v.upload.onchange = () => {
      const files = [...v.upload.files];
      v.upload.value = '';
      if (files.length) actions.read(files);
    };
    function destroy() {
      if (stopped) return;
      stopped = true;
      epoch++;
      state.abort?.abort();
      state.run?.watcher?.end();
      clearTimeout(timer);
      clearInterval(styleCheck);
      cancelAnimationFrame(requery);
      removeEventListener('resize', place);
      system.removeEventListener('change', theme);
      unsub?.();
      virtual.destroy();
      v.host.remove();
    }
    const ready = (async () => {
      await v.ready;
      let boot = {};
      try {
        boot = await send({ type: 'startup' });
      } catch (e) {
        report(e);
      }
      if (stopped) return;
      Object.assign(state.prefs, boot.prefs);
      firstPage = boot.begin;
      system.addEventListener('change', theme);
      addEventListener('resize', place, { passive: true });
      theme();
      place();
      render(true);
      show(!live || !!firstPage || !state.prefs.hidden, false);
      v.ui.hidden = false;
      unsub = bridge.changed?.((note) => {
        if (note.h === state.owner) void sync(note);
      });
      if (live) {
        if (!v.panel.hidden) await reconcile();
      } else if (owner) await switchTo(owner);
      else if (desk) {
        const names = await send({ type: 'owners' });
        if (names.length) await switchTo(names[0]);
      }
      styleCheck = setInterval(() => {
        if (!v.host.isConnected || (live && bridge.valid && !bridge.valid())) {
          destroy();
          return;
        }
        if (!document.hidden) {
          if (live && (!v.panel.hidden || state.run || firstPage || state.owner)) void reconcile();
          if (!v.panel.hidden) theme();
          tick();
        }
      }, 1000);
    })();
    return { ready, destroy, toggle: () => show(v.panel.hidden), ...(testing ? { ctx } : {}) };
  }
  R.mount = mount;
})();
