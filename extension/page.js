// Read the signed-in account's own *rendered* list only. No clicks, scrolling or HTTP calls.
(() => {
  'use strict';
  const R = globalThis.Recipro;
  const text = (node) => node?.textContent?.trim() || '';
  const one = (set) => (set.size === 1 ? [...set][0] : '');
  function pathOwner(href) {
    const hit = String(href || '').match(/^\/(\w{1,15})\/?(?:[?#].*)?$/);
    return hit ? R.handle(hit[1]) : '';
  }
  const isProfile = (el) =>
    el.getAttribute('data-testid') === 'AppTabBar_Profile_Link' ||
    /^(Profile|个人资料|个人主页|個人資料|プロフィール|Perfil|Profil)$/i.test(
      el.getAttribute('aria-label') || text(el)
    );
  function identity(doc = document) {
    const links = new Set(),
      menus = new Set();
    for (const link of doc.querySelectorAll(
      'nav a[href],header a[href],a[data-testid="AppTabBar_Profile_Link"]'
    )) {
      if (!isProfile(link)) continue;
      const h = pathOwner(link.getAttribute('href'));
      if (h) links.add(h);
    }
    for (const button of doc.querySelectorAll(
      '[data-testid="SideNav_AccountSwitcher_Button"],button[aria-label="账号菜单"],button[aria-label="帳戶選單"],button[aria-label="Account menu" i],button[aria-label="账户菜单"],button[aria-label="アカウントメニュー"]'
    )) {
      const labels = [...button.querySelectorAll('[dir=ltr]')]
        .map(text)
        .filter((t) => /^@[a-z0-9_]{1,15}$/i.test(t));
      if (!labels.length)
        labels.push(...((button.innerText || text(button)).match(/@[a-z0-9_]{1,15}\b/gi) || []));
      for (const val of labels) {
        const h = R.handle(val);
        if (h) menus.add(h);
      }
    }
    if (menus.size > 1 || links.size > 1 || (menus.size && links.size && one(menus) !== one(links)))
      return '';
    return one(links) || one(menus);
  }
  function onList(owner, path = location.pathname) {
    return !!owner && path.toLowerCase().replace(/\/$/, '') === '/' + owner + '/following';
  }
  function declaredCount(owner, doc = document, path = location.pathname) {
    if (!owner || path.toLowerCase().replace(/\/$/, '') !== '/' + owner) return 0;
    for (const a of doc.querySelectorAll('main a[href]')) {
      if (!onList(owner, a.getAttribute('href')) || a.closest('article,aside')) continue;
      for (const t of [a.getAttribute('title'), a.getAttribute('aria-label'), text(a)]) {
        const m = String(t || '')
          .trim()
          .match(/^([0-9][0-9,\u202f\x20]*)(?:正在关注|正在關注|following|关注|人关注|フォロー中)?$/i);
        if (m) return Number(m[1].replace(/[^0-9]/g, '')) || 0;
      }
    }
    return 0;
  }
  function warning(doc = document, path = location.pathname) {
    if (/^\/(account\/access|i\/flow\/(login|challenge)|login|account\/locked)/i.test(path))
      return '页面要求登录或验证，请先在 X 检查。';
    for (const notice of doc.querySelectorAll(
      '[role=alert],[role=dialog],[data-testid=toast],main [role=status]'
    )) {
      if (
        /rate limit|too many requests|suspicious activity|unusual activity|account.{0,20}(?:locked|suspend|limited)|verify you are human|操作过于频繁|超出频率|请求过多|已超出.*限额|账号.{0,8}(已锁定|受限|被冻结|异常活动)|验证你是人类/i.test(
          text(notice).slice(0, 620)
        )
      )
        return 'X 提示限制或验证，已暂停。请先处理页面上的提示。';
    }
    return '';
  }
  function parseRow(el, owner) {
    if (el.closest('aside,article,[role=dialog]')) return null;
    const anchors = Array.from(el.querySelectorAll('a[href]'));
    const link = anchors.find((a) => {
      const val = text(a);
      return val.startsWith('@') && R.handle(val) && pathOwner(a.getAttribute('href')) === R.handle(val);
    });
    const h = link ? pathOwner(link.getAttribute('href')) : pathOwner(el.getAttribute('data-href'));
    if (!h || h === owner) return null;
    const titleLink = anchors.find(
      (a) => pathOwner(a.getAttribute('href')) === h && text(a) && !text(a).startsWith('@')
    );
    const title = titleLink?.querySelector('[dir=auto]') || titleLink;
    const name = R.clean(text(title));
    const head = link?.parentElement;
    const following = Array.from(el.querySelectorAll('button,[role=button]')).find((b) => {
      const label = b.getAttribute('aria-label') || '';
      if (label.includes('@') && !label.toLowerCase().endsWith('@' + h)) return false;
      return (
        /^(?:取消关注|取消關注|正在关注|正在關注|unfollow|following|フォロー中)(?:\s|@|$)/i.test(label) ||
        /^(正在关注|正在關注|取消关注|取消關注|following|unfollow|フォロー中)$/i.test(text(b)) ||
        /-unfollow$/.test(b.getAttribute('data-testid') || '')
      );
    });
    const alt = el.querySelector('[data-testid="userFollowIndicator"]');
    const badge =
      !!alt ||
      (!!head &&
        Array.from(head.querySelectorAll('span,div')).some((n) =>
          /^(关注了你|正在关注你|跟随你|跟隨你|跟隨您|已關注你|關注了你|Follows you|フォローされています)$/i.test(
            text(n)
          )
        ));
    const info = link?.parentElement?.parentElement || el;
    const blue = Array.from(
      info.querySelectorAll('svg[aria-label],span[aria-label],[data-testid=icon-verified]')
    ).some(
      (n) =>
        /^(认证账号|已认证账号|已驗證的帳戶|verified account|verified|認証済みアカウント)$/i.test(
          n.getAttribute('aria-label') || ''
        ) || n.getAttribute('data-testid') === 'icon-verified'
    );
    const status =
      !following && /account (?:suspended|restricted)|账号被冻结|账号受限|帳戶已停用/i.test(name)
        ? '账号状态异常'
        : '';
    const avatar = el.querySelector('img[src]')?.getAttribute('src');
    const position = el.closest('[data-index]')?.getAttribute('data-index');
    return {
      h,
      name,
      blue,
      avatar: R.picture(avatar),
      issue: status,
      rel: !following ? 'unknown' : badge ? 'yes' : link && head ? 'maybe' : 'unknown',
      index: position != null && /^\d{1,6}$/.test(position) ? Number(position) : null,
    };
  }
  function rows(doc, owner) {
    const area = doc.querySelector('main [data-testid=primaryColumn]') || doc.querySelector('main');
    if (!area) return [];
    const out = [];
    const candidates = area.querySelectorAll(
      'li [role=link][data-href], [data-testid=UserCell], [role=listitem] [role=link][data-href]'
    );
    for (const n of candidates) {
      const u = parseRow(n, owner);
      if (u) out.push(u);
    }
    return out;
  }
  class Session {
    constructor(owner, expected = 0) {
      this.owner = owner;
      this.expected = expected;
      this.users = new Map();
      this.byPosition = new Map();
      this.moved = false;
    }
    push(list) {
      for (const u of list) {
        if (u.index != null) {
          const pre = this.byPosition.get(u.index);
          if (pre && pre !== u.h) this.moved = true;
          this.byPosition.set(u.index, u.h);
        }
        const prev = this.users.get(u.h);
        if (prev?.index != null && u.index != null && prev.index !== u.index) this.moved = true;
        if (prev && prev.rel === 'yes' && u.rel !== 'yes') continue;
        if (prev && u.rel === 'unknown' && !u.issue) continue;
        this.users.set(u.h, u);
      }
      R.check(this.size <= R.limits.rows, '本次读取太多，请改用归档。');
    }
    get size() {
      return this.users.size;
    }
    get contiguous() {
      if (this.moved || !this.size) return false;
      if (!this.byPosition.size) return this.expected > 0 && this.size === this.expected;
      if (this.byPosition.size !== this.size) return false;
      const first = this.byPosition.has(0) ? 0 : 1;
      for (let i = first; i < this.size + first; i++) if (!this.byPosition.has(i)) return false;
      return true;
    }
    snapshot(complete = false, now = Date.now()) {
      return {
        source: 'web',
        owner: this.owner,
        at: now,
        complete,
        contiguous: this.contiguous,
        expected: this.expected,
        rows: [...this.users.values()],
      };
    }
  }
  function observe(session, onProgress, onStop, doc = document) {
    const win = doc.defaultView;
    let timer = 0,
      closed = false;
    function end() {
      closed = true;
      observer.disconnect();
      win.clearTimeout(timer);
      win.removeEventListener('scroll', request);
    }
    function update() {
      timer = 0;
      if (closed) return;
      try {
        const reason = warning(doc, win.location.pathname);
        if (reason || identity(doc) !== session.owner || !onList(session.owner, win.location.pathname)) {
          end();
          onStop(reason || '已离开本人的关注列表，扫描已停止。', !!reason);
          return;
        }
        session.push(rows(doc, session.owner));
        onProgress(session);
      } catch (e) {
        end();
        onStop(e.message, false);
      }
    }
    function request() {
      if (!timer && !closed) timer = win.setTimeout(update, 110);
    }
    const observer = new MutationObserver(request);
    observer.observe(doc.querySelector('main') || doc.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    win.addEventListener('scroll', request, { passive: true });
    update();
    return {
      finish() {
        if (!closed) update();
        end();
      },
      end,
    };
  }
  Object.assign(R, { identity, declaredCount, onList, warning, rows, Session, observe });
})();
