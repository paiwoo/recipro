// The panel lives in an isolated shadow tree. All account strings are text nodes.
(() => {
  'use strict';
  const R = globalThis.Recipro;
  const paths = {
    cross: 'M5 5l14 14M5 19L19 5',
    more: 'M4 12h.15M12 12h.15M20 12h.15',
    swap: 'M4 8h15l-4-4M20 16H5l4 4',
    check: 'M5 12l4 4L19 6',
    back: 'M19 12H5m6-6-6 6 6 6',
    next: 'M5 12h14m-6-6 6 6-6 6',
    file: 'M5 3h9l5 5v13H5zM14 3v6h5m-7 2v6m-3-3 3 3 3-3',
    pause: 'M8 5v14M16 5v14',
    shield: 'M12 3 4 6v5c0 5 4 8 8 10 4-2 8-5 8-10V6zM9 12l2 2 4-4',
    scroll: 'M4 6h16M4 12h12M4 18h9',
    user: 'M5 20a7 6 0 0 1 14 0M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
    external: 'M13 5h6v6m0-6L9 15M9 5H5v14h14v-4',
    reset: 'M5 9a8 8 0 1 1 0 6M5 4v5h5',
  };
  const create = (doc, mode, cssURL, cssText, testing) => {
    function el(tag, cls, ...children) {
      const node = doc.createElement(tag);
      if (cls) node.className = cls;
      node.append(...children.filter((v) => v !== null && v !== undefined));
      return node;
    }
    function icon(key, size = 18) {
      const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const line = doc.createElementNS(svg.namespaceURI, 'path');
      const attrs = {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': key === 'more' ? 3.3 : 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': true,
      };
      for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
      line.setAttribute('d', paths[key]);
      svg.append(line);
      return svg;
    }
    function button(label, cls, fn, title) {
      const b = el('button', cls, label);
      b.type = 'button';
      if (title) {
        b.title = title;
        b.setAttribute('aria-label', title);
      }
      if (fn) b.addEventListener('click', fn);
      return b;
    }
    const small = (key, label, fn) => button(icon(key), 'icon', fn, label);
    const check = (label) => {
      const b = el('input');
      b.type = 'checkbox';
      b.setAttribute('aria-label', label);
      return b;
    };
    const text = (value = '', cls = 'muted') => el('span', cls, value);
    const host = el('div');
    host.setAttribute('data-recipro', '1');
    const shadow = host.attachShadow({ mode: testing ? 'open' : 'closed' });
    const ui = el('div', 'surface ' + mode);
    const panel = el('section', 'panel');
    panel.setAttribute('aria-label', '互关清单');
    panel.lang = 'zh-CN';
    const body = el('div', 'paper');
    const more = small('more', '更多选项'),
      close = small('cross', '收起面板');
    const title = el('h2', '', '互关清单');
    const meta = el('div', 'meta muted', '正在识别账号…');
    const heading = el('div', 'heading', title, more, close);
    const scan = button('开始扫描', 'primary');
    const status = el('div', 'status muted');
    status.setAttribute('role', 'status');
    const top = el('header', '', heading, meta, el('div', 'scanbar', scan, status));
    const lost = button('取关了我 0', 'tab'),
      back = button('未回关 0', 'tab');
    const nav = el('nav', 'tabs', lost, back);
    nav.setAttribute('aria-label', '主要结果');
    const lostOnly = button('取关记录 0', 'chip'),
      odd = button('账号异常 0', 'chip');
    const sub = el('div', 'sub', lostOnly, odd);
    const extra = el('div', 'sub');
    const blue = check('仅蓝V');
    const blueLabel = el('label', 'blueOnly', blue, '仅蓝V');
    const query = el('input', 'search');
    query.type = 'search';
    query.placeholder = '搜索名称 / 用户名';
    query.maxLength = 80;
    query.setAttribute('aria-label', '搜索名称、用户名或账号 ID');
    query.autocomplete = 'off';
    query.spellcheck = false;
    const filters = el('div', 'filters', blueLabel, query);
    const hint = el('div', 'hint');
    const filterBox = el('div', 'filterBox', sub, extra, filters, hint);
    const spacer = el('div', 'spacer'),
      empty = el('div', 'empty');
    const list = el('div', 'list', spacer, empty);
    list.tabIndex = 0;
    list.setAttribute('aria-label', '账号列表');
    list.setAttribute('role', 'region');
    const select = check('选择本页最多 5 人'),
      selectText = text('选 5 人', '');
    const selectBox = el('label', 'batchpick', select, selectText);
    const csv = button('导出 CSV', 'ghost csv'),
      review = button('核对选中', 'primary review');
    const footer = el('footer', '', selectBox, csv, review);
    body.append(top, nav, filterBox, list, footer);
    const toast = el('div', 'toast');
    toast.setAttribute('role', 'status');
    toast.hidden = true;
    const cover = el('div', 'cover');
    cover.hidden = true;
    const sheet = el('section', 'sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.tabIndex = -1;
    cover.append(sheet);
    panel.append(body, cover, toast);
    const bubble = button(icon('swap', 26), 'bubble', null, '打开互关清单');
    const badge = el('span', 'counter');
    badge.hidden = true;
    bubble.append(badge);
    const upload = el('input');
    upload.type = 'file';
    upload.multiple = true;
    upload.accept = '.zip,.js,.json';
    upload.hidden = true;
    ui.append(panel, bubble, upload);
    let style;
    if (cssText) {
      style = el('style', '', cssText);
    } else {
      style = el('link');
      style.rel = 'stylesheet';
      style.href = cssURL;
    }
    ui.hidden = true;
    panel.hidden = true;
    shadow.append(style, ui);
    (mode === 'live' ? doc.documentElement : doc.body).append(host);
    const ready =
      cssText || style.sheet
        ? Promise.resolve()
        : new Promise((ok, fail) => {
            style.onload = ok;
            style.onerror = () => fail(new Error('互关清单样式加载失败，请重新加载扩展。'));
          });
    return {
      doc,
      el,
      button,
      check,
      text,
      icon,
      small,
      host,
      shadow,
      ui,
      panel,
      body,
      more,
      close,
      meta,
      scan,
      status,
      nav,
      lost,
      back,
      sub,
      lostOnly,
      odd,
      extra,
      blue,
      blueLabel,
      query,
      filters,
      hint,
      list,
      spacer,
      empty,
      select,
      selectText,
      selectBox,
      csv,
      review,
      footer,
      toast,
      cover,
      sheet,
      bubble,
      badge,
      upload,
      ready,
    };
  };
  function display(u) {
    return u.name || (u.h ? '@' + u.h : 'ID ' + u.id);
  }
  function secondary(u) {
    return u.name && u.h ? '@' + u.h : u.h && u.id ? 'ID ' + u.id : R.titles[u.k] || '仅提供账号 ID';
  }
  function avatar(v, u, images) {
    const s = display(u).replace(/^(@|ID )/, '');
    const a = v.el(
      'span',
      'avatar hue' + ((s.charCodeAt(0) || 0) % 7),
      u.h || u.name ? Array.from(s)[0]?.toUpperCase() : v.icon('user', 20)
    );
    a.setAttribute('aria-hidden', 'true');
    if (images && u.avatar) {
      const img = v.el('img');
      img.alt = '';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.draggable = false;
      img.onerror = () => img.remove();
      img.src = u.avatar;
      a.append(img);
    }
    return a;
  }
  function identityBlock(v, u, caption) {
    const name = v.el('b', 'username', display(u));
    name.dir = 'auto';
    const tick = u.blue ? v.el('span', 'verified', v.icon('check', 11)) : null;
    if (tick) {
      tick.title = '已认证';
      tick.setAttribute('aria-label', '已认证');
    }
    const tag = u.protected ? v.el('span', 'guard', v.icon('shield', 14)) : null;
    if (tag) tag.title = '已保护';
    const line = v.el('span', 'userline', name, tick, tag);
    const sub = v.text(caption || secondary(u), 'subline');
    sub.dir = 'auto';
    return v.el('span', 'person', line, sub);
  }
  // Keep the live DOM small even when an account follows thousands of people.
  function viewport(v, rowFactory) {
    const H = 64,
      pad = 5;
    const nodes = new Map();
    let data = [],
      pending = 0;
    function layout() {
      pending = 0;
      const start = Math.max(0, Math.floor(v.list.scrollTop / H) - pad);
      const end = Math.min(data.length, Math.ceil((v.list.scrollTop + v.list.clientHeight) / H) + pad);
      for (const [i, node] of nodes) {
        if ((i < start || i >= end) && !node.contains(v.shadow.activeElement)) {
          node.remove();
          nodes.delete(i);
        }
      }
      const frag = v.doc.createDocumentFragment();
      for (let i = start; i < end; i++)
        if (!nodes.has(i)) {
          const node = rowFactory(data[i], i);
          node.style.top = i * H + 'px';
          nodes.set(i, node);
          const next = nodes.get(i + 1);
          if (next?.isConnected) {
            frag.append(node);
            v.spacer.insertBefore(frag, next);
          } else frag.append(node);
        }
      v.spacer.append(frag);
    }
    const update = () => {
      if (!pending) pending = requestAnimationFrame(layout);
    };
    v.list.addEventListener('scroll', update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(v.list);
    function render(rows, reset) {
      data = rows;
      nodes.clear();
      v.spacer.replaceChildren();
      v.spacer.style.height = H * rows.length + 'px';
      v.empty.hidden = !!rows.length;
      v.spacer.hidden = !rows.length;
      if (reset) v.list.scrollTop = 0;
      if (pending) cancelAnimationFrame(pending);
      layout();
    }
    return {
      nodes,
      render,
      update,
      first: () => Math.floor(v.list.scrollTop / H),
      destroy() {
        resize.disconnect();
        if (pending) cancelAnimationFrame(pending);
      },
    };
  }
  Object.assign(R, { create, display, secondary, avatar, identityBlock, viewport });
})();
