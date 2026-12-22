(() => {
  'use strict';
  const R = globalThis.Recipro;
  function dialogs(c) {
    const {
      v,
      state: s,
      desk,
      portable,
      demo,
      live,
      request,
      send,
      perform,
      notify,
      sheet,
      dismiss,
      snap,
      accountGuard,
      verify,
      accept,
    } = c;
    const { el, button, text } = v;
    const p = (value, cls = '') => el('p', cls, value);
    const row = (...items) => el('div', 'actions', ...items);
    const go = (label, fn) => button(label, 'primary', fn);
    const alt = (label, fn) => button(label, 'ghost', fn);
    const cancel = () => alt('取消', () => dismiss());
    const option = (key, label, hint, fn, selected = false) => {
      const b = button(v.icon(key), 'menuItem' + (selected ? ' picked' : ''), fn);
      b.append(label, text(hint));
      return b;
    };
    function download(text, name, type) {
      const a = el('a');
      const href = URL.createObjectURL(new Blob([text], { type }));
      a.href = href;
      a.download = name;
      v.shadow.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    }
    function csv() {
      if (!s.result.length) return;
      try {
        accountGuard();
        download(
          R.csv(s.result),
          'recipro-' + s.owner + '-' + c.names[s.tab] + '.csv',
          'text/csv;charset=utf-8'
        );
        notify('已准备 ' + s.result.length + ' 条 CSV 记录。');
      } catch (e) {
        c.report(e);
      }
    }
    function draftCsv(session) {
      try {
        accountGuard();
        const draft = R.merge(R.empty(s.owner), session.snapshot(false));
        draft.safe = [...s.record.safe];
        download(
          R.csv(R.classify(draft).lists.all),
          'recipro-' + s.owner + '-部分扫描.csv',
          'text/csv;charset=utf-8'
        );
        notify('已准备本次 CSV。另一窗口保存的完整记录未变。');
      } catch (e) {
        c.report(e);
      }
    }
    function backup() {
      try {
        accountGuard();
        R.check(Object.keys(s.record.sets).length, '请先完成扫描或导入归档。');
        download(
          R.backup(s.record),
          'recipro-backup-' + s.owner + '-' + Date.now() + '.json',
          'application/json'
        );
        dismiss();
        notify('已准备完整记录和保护名单备份。');
      } catch (e) {
        c.report(e);
      }
    }
    function protect(keys, value = true) {
      perform(async () => {
        accountGuard();
        const who = s.owner;
        const data = await request('protect', { keys, value });
        if (who !== s.owner) return;
        dismiss(false);
        for (const key of keys) s.chosen.delete(key);
        accept(data);
        notify(value ? '已保护 ' + keys.length + ' 人，勾选会跳过。' : '已解除保护。');
      });
    }
    function evidence(u) {
      const lines = [];
      if (u.issue) lines.push(u.issue);
      else if (u.k === 'possible' || u.k === 'maybe')
        lines.push('这次没看到回关标记，可能与页面加载有关。');
      else if (u.k === 'lost') lines.push('这次仍在你的关注列表，已不在归档的粉丝名单里。');
      else if (!snap()?.complete || u.k === 'unknown')
        lines.push('记录不完整。请到 X 上确认账号和关注状态。');
      else lines.push(R.titles[u.k]);
      if (u.previous) lines.push('最近一次互关 · ' + R.date(u.previous));
      if (u.change) lines.push('首次发现变化 · ' + R.date(u.change));
      if (u.id) lines.push('账号 ID · ' + u.id);
      return el('div', 'facts', ...lines.map((t, i) => p(t, i ? 'muted' : '')));
    }
    function person(u, caption) {
      return el('div', 'reviewer', R.avatar(v, u, live), R.identityBlock(v, u, caption));
    }
    function remaining(u) {
      const now = Date.now();
      const seen = s.ledger.seen[u.key];
      return Math.max(R.waitFor(s.ledger.times, now), seen ? seen + R.limits.window - now : 0);
    }
    function review() {
      try {
        accountGuard();
        const keys = [...s.chosen];
        R.select(s.record, keys);
        const people = keys.map((k) => s.result.find((u) => u.key === k));
        R.check(people.every(Boolean), '名单已更新，请重新勾选。');
        const group = el('div', 'group', ...people.map((u) => person(u)));
        const batch = alt('全部保护', () => protect(keys));
        const confirm = go('逐人核对', () => details(people[0], people));
        const delay = el('p', 'muted');
        sheet(
          'batch',
          '已选 ' + people.length + ' 人',
          [
            group,
            p(
              desk
                ? '这里可以核对归档证据、保护账号，也可以导出名单。'
                : '一次只打开一个主页，是否取关由你在 X 上确认。'
            ),
            desk ? null : p('每次间隔 30 秒，15 分钟最多 5 人，24 小时最多 20 人。不会自动继续。', 'muted'),
            delay,
            row(batch, cancel(), confirm),
          ],
          () => {
            const wait = keys.length > 1 ? s.ledger.lastGroup + R.limits.gap - Date.now() : 0;
            batch.disabled = wait > 0;
            delay.hidden = wait <= 0;
            delay.textContent = wait > 0 ? '批量保护还需等 ' + R.eta(wait) + '。' : '';
          }
        );
      } catch (e) {
        c.report(e);
      }
    }
    function details(u, group = null) {
      const batch = !!group;
      const done = batch ? group.findIndex((r) => r.key === u.key) : 0;
      const next = group?.[done + 1];
      const allow = !u.protected && !u.issue && !portable;
      const title = batch ? '逐人核对 · ' + (done + 1) + ' / ' + group.length : '账号详情';
      const action = go('打开主页', () => {
        if (desk) {
          void send({ type: 'openX' }).catch(c.report);
          return;
        }
        if (s.ledger.paused) {
          resume();
          return;
        }
        perform(async () => {
          verify();
          const who = s.owner;
          if (batch) R.select(s.record, [u.key]);
          R.check(!s.run, '请先结束扫描。');
          const out = await request('visit', { key: u.key });
          if (s.owner !== who) return;
          s.ledger = out.ledger;
          s.chosen.delete(u.key);
          c.selection();
          if (s.view !== 'detail' || v.sheet.getAttribute('aria-label') !== title) return;
          if (next) details(next, group);
          else {
            dismiss();
            notify(demo ? '仅模拟核对，未打开 X。' : '已打开一个主页。未执行取关。');
          }
        });
      });
      const skip = alt(desk ? (next ? '下一位' : '完成') : '跳过', () => {
        s.chosen.delete(u.key);
        c.selection();
        if (next) details(next, group);
        else dismiss();
      });
      const protectBtn = alt(u.protected ? '解除保护' : '保护', () => protect([u.key], !u.protected));
      const info = p('', 'muted');
      const content = [
        person(u, u.h ? '@' + u.h : R.titles[u.k]),
        evidence(u),
        info,
        row(protectBtn, batch ? skip : alt('关闭', () => dismiss()), allow ? action : null),
      ];
      sheet('detail', title, content, () => {
        const wait = remaining(u);
        action.disabled = !!s.run || s.busy || (!desk && !s.ledger.paused && wait > 0);
        action.textContent = desk
          ? '回到 X'
          : s.ledger.paused
            ? '检查状态'
            : wait > 0
              ? '等待 ' + R.eta(wait)
              : demo
                ? '模拟核对'
                : '打开主页';
        const copy = portable
          ? '本页只显示归档里的关系，不会连接 X。'
          : desk
            ? '请在 X 登录相同账号，在浮窗逐人核对。'
            : demo
              ? '演示只模拟查看，不会打开 X。'
              : '打开后请核对本人和关注状态。插件不会替你取关。';
        info.textContent = u.protected
          ? '已列入保护名单。解除后才能继续核对。'
          : u.issue
            ? '账号状态不明，暂不提供操作。'
            : s.run
              ? '请先结束扫描。'
              : copy + (wait > 0 && !desk ? '等待结束后需手动继续。' : '');
      });
    }
    function resume() {
      const btn = go('已检查，恢复核对', () =>
        perform(async () => {
          accountGuard();
          if (live) R.check(!R.warning(), 'X 仍显示异常，暂时无法恢复。');
          const who = s.owner;
          const out = await request('pause', { value: false });
          if (s.owner !== who) return;
          dismiss();
          accept(out);
          notify('已恢复。没有自动执行任何操作。');
        })
      );
      if (!live && !demo) btn.disabled = true;
      sheet('resume', '核对已暂停', [
        p(c.lastWarning() || '请先检查 X 的登录状态、验证或限制通知。'),
        p('确认限制已解除后再继续。原有的数量和间隔限制仍然有效。', 'muted'),
        row(cancel(), desk ? go('回到 X', () => void send({ type: 'openX' }).catch(c.report)) : btn),
      ]);
    }
    function pause() {
      if (s.ledger.paused) {
        resume();
        return;
      }
      c.pauseFor('已手动暂停。你仍可以查看和导出本地名单。');
    }
    function choose(value) {
      perform(async () => {
        accountGuard();
        R.check(!s.run, '请先结束扫描。');
        const who = s.owner;
        const out = await request('choose', { value });
        if (who !== s.owner) return;
        dismiss(false);
        accept(out, true);
        notify('已切换到' + c.sources[value] + '。');
      });
    }
    function menu() {
      const blocks = [];
      if (s.record && snap()) {
        const lists = R.classify(s.record).lists;
        const tabs = el('div', 'inline');
        for (const key of ['all', 'mutual', 'unknown', 'safe']) {
          const b = button(c.names[key] + ' ' + lists[key].length, 'chip', () => c.changeTab(key));
          b.setAttribute('aria-pressed', String(s.tab === key));
          tabs.append(b);
        }
        blocks.push(tabs);
        const group = el('div', 'group');
        for (const k of ['web', 'draft', 'archive']) {
          const data = k === 'draft' ? s.record.draft : s.record.sets[k];
          if (!data) continue;
          const b = option(
            s.record.active === k ? 'check' : 'clock',
            c.sources[k] + ' · ' + data.rows.length + ' 人',
            R.date(data.at),
            () => choose(k),
            s.record.active === k
          );
          b.disabled = !!s.run;
          group.append(b);
        }
        blocks.push(text('查看记录', 'caption'), group);
      }
      const files = el('div', 'group');
      if (!demo) {
        const upload = option('file', '导入 X 归档或备份', 'ZIP / JS / JSON', pick);
        upload.disabled = !!s.run;
        files.append(upload);
        if (live)
          files.append(
            option('scroll', '本地归档页', '无需打开 X', () => void send({ type: 'desk' }).catch(c.report))
          );
        if (desk) files.append(option('user', '切换本机账号', s.owner ? '@' + s.owner : '', owners));
      }
      if (s.record && Object.keys(s.record.sets).length)
        files.append(option('file', '备份完整记录', 'JSON', backup));
      if (!demo)
        files.append(
          option(
            portable ? 'file' : 'external',
            '如何获取 X 归档',
            portable ? '操作步骤' : '官方说明',
            help
          )
        );
      if (files.childElementCount) blocks.push(files);
      const options = el('div', 'group');
      if (s.record && !desk)
        options.append(
          option(
            'pause',
            s.ledger.paused ? '检查并恢复核对' : '暂停扫描和核对',
            s.ledger.paused ? '已暂停' : '',
            pause
          )
        );
      options.append(option('clock', '核对限制', '每组 5 人 · 间隔 30 秒', limits));
      blocks.push(options);
      const themes = el('div', 'inline', text('外观'));
      for (const [theme, label] of Object.entries({ auto: '跟随', light: '浅色', dark: '深色' })) {
        const b = button(label, 'chip', () => {
          c.savePref({ theme });
          c.theme();
          for (const n of themes.querySelectorAll('button'))
            n.setAttribute('aria-pressed', String(n === b));
        });
        b.setAttribute('aria-pressed', String(s.prefs.theme === theme));
        themes.append(b);
      }
      blocks.push(themes);
      sheet('menu', '更多选项', blocks);
    }
    function limits() {
      sheet('limits', '核对限制', [
        p(
          '每次最多选 5 人。每次只打开一个主页，至少间隔 30 秒。任意 15 分钟最多 5 次，任意 24 小时最多 20 次。'
        ),
        p('同一账号的多个标签页共用计数。同一个人 15 分钟内不重复打开。批量保护也需间隔 30 秒。'),
        p(
          '以上是工具自行设置的限制，无法保证账号不会受限。插件不会自动关注或取关，也管不到你在 X 上的其他操作。',
          'muted'
        ),
        row(
          alt('返回', menu),
          go('知道了', () => dismiss())
        ),
      ]);
    }
    async function owners() {
      try {
        const entries = await send({ type: 'owners' });
        sheet('owners', '本地账号', [
          entries.length
            ? el(
                'div',
                'group',
                ...entries.map((h) =>
                  option(h === s.owner ? 'check' : 'user', '@' + h, '', () => c.switchTo(h), h === s.owner)
                )
              )
            : p('本机还没有归档。'),
          row(alt('返回', menu), go('选择归档', pick)),
        ]);
      } catch (e) {
        c.report(e);
      }
    }
    function help() {
      if (portable) {
        sheet('help', '如何获取 X 归档', [
          p('在 X 打开“设置和隐私”，进入“你的账号”，选择“下载你的数据归档”。按 X 的提示申请。'),
          p('收到通知后下载原始 ZIP，回到这里点“导入归档”。不要把整份归档发给别人。', 'muted'),
          row(
            alt('关闭', () => dismiss()),
            go('导入归档', pick)
          ),
        ]);
        return;
      }
      if (!demo) send({ type: 'helpArchive' }).catch(c.report);
    }
    function pick() {
      if (s.run || s.abort || demo) return;
      if (live && !s.owner) {
        send({ type: 'desk' }).catch(c.report);
        return;
      }
      v.upload.click();
    }
    async function read(files) {
      if (s.run || s.abort || demo || s.busy) return;
      const abort = new AbortController();
      s.abort = abort;
      c.top();
      const progress = p('正在检查 ZIP 目录…', 'muted');
      sheet('parse', '本地读取文件', [
        progress,
        p('只解析账号、关注和粉丝名单。不会上传或执行文件里的代码。'),
        row(cancel()),
      ]);
      try {
        const result = await R.parseFiles(files, abort.signal, (name) => {
          progress.textContent = '正在读取 ' + name;
        });
        abort.signal.throwIfAborted();
        if (live) accountGuard();
        R.check(
          !live || s.owner === result.owner,
          '归档与登录账号不同。请切换到对应账号，或使用本地归档页。'
        );
        const data = await send({ type: 'load', owner: result.owner });
        abort.signal.throwIfAborted();
        const check = {
          type: result.backup ? 'restore' : 'save',
          rev: data.state.revision,
          owner: result.owner,
        };
        if (result.backup) check.backup = result.backup;
        else check.snapshot = result;
        const changed = R.advance(data.state, data.ledger, check).state;
        confirmImport(result, check, changed, data.state);
      } catch (e) {
        if (!abort.signal.aborted && s.view === 'parse') {
          const msg =
            e.name === 'Error' && /[\u4e00-\u9fff]/.test(e.message)
              ? e.message
              : '无法读取文件，请检查格式和完整性。';
          sheet('import-error', '导入未完成', [
            p(msg),
            p(
              '原记录没有更改。可直接选择 ZIP，或同时选择 account.js、following.js、follower.js 和所有分卷。',
              'muted'
            ),
            row(cancel(), go('重新选择', pick)),
          ]);
        }
      } finally {
        if (s.abort === abort) s.abort = null;
        c.top();
      }
    }
    function confirmImport(result, action, changed, prev) {
      const { owner, backup } = result;
      const lines = [p('@' + owner + ' · ' + (backup ? '互关清单备份' : R.date(result.at)))];
      if (backup) {
        lines.push(
          p(
            '恢复 ' +
              Object.keys(backup.sets)
                .map((k) => c.sources[k])
                .join('、') +
              '。会合并保护名单，保留当前核对限制。'
          )
        );
      } else {
        const counts = R.classify(changed).lists;
        lines.push(
          el(
            'div',
            'facts',
            p('关注 ' + result.rows.length + ' · 粉丝 ' + result.followers),
            p(
              '互关 ' +
                counts.mutual.length +
                ' · 未回关 ' +
                counts.back.length +
                ' · 关系变化 ' +
                counts.lost.length,
              'muted'
            )
          )
        );
        if (!result.verified)
          lines.push(p('没有完整的分卷清单。请确认所有文件来自同一份归档，且没有遗漏。', 'warning'));
        if (!result.dated) lines.push(p('缺少归档生成日期，将使用文件修改时间。', 'muted'));
        if (
          !result.followers ||
          !result.rows.length ||
          counts.lost.length > Math.max(5, counts.all.length * 0.15)
        ) {
          lines.push(p('人数为零或变化较大。文件可能不完整，请检查后再保存。', 'warning'));
        }
        if (prev.sets.archive)
          lines.push(
            p('确认后会更新 ' + R.date(prev.sets.archive.at) + ' 的归档记录。网页扫描单独保留。', 'muted')
          );
        else lines.push(p('首次导入建立对比基准。X 归档通常只提供 ID，不包含昵称和认证信息。', 'muted'));
      }
      const save = go(backup ? '恢复备份' : '确认导入', () =>
        perform(async () => {
          if (live) {
            accountGuard();
            R.check(s.owner === owner, '账号已变化，请重新选择。');
          }
          save.disabled = true;
          try {
            const out = await send(action);
            if (live && s.owner !== owner) return;
            dismiss(false);
            if (s.owner !== owner) await c.switchTo(owner);
            else accept(out, true);
            notify(
              portable
                ? '已读取。关闭前请在更多选项中备份。'
                : backup
                  ? '已恢复记录和保护名单。'
                  : '已在本机保存归档结果。'
            );
          } finally {
            save.disabled = false;
          }
        })
      );
      sheet('import', backup ? '确认恢复备份' : '确认归档', lines.concat(row(cancel(), save)));
    }
    return { menu, read, pick, help, resume, protect, review, details, csv, draftCsv, limits };
  }
  R.dialogs = dialogs;
})();
