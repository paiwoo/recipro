(() => {
  'use strict';
  const R = globalThis.Recipro;
  function scanner(c) {
    const {
      state: s,
      v,
      actions,
      live,
      desk,
      demo,
      perform,
      notify,
      request,
      dismiss,
      sheet,
      verify,
      render,
      top,
    } = c;
    const { el, button } = v;
    const p = (message, cls = '') => el('p', cls, message);
    const controls = (...items) => el('div', 'actions', ...items);
    const main = (title, fn) => button(title, 'primary', fn);
    const alt = (title, fn) => button(title, 'ghost', fn);
    function end() {
      s.run?.watcher?.end();
      s.run = null;
      s.error = '';
      dismiss(false);
      render();
    }
    function start() {
      if (desk) {
        actions.pick();
        return;
      }
      if (s.run) {
        finish();
        return;
      }
      if (s.ledger.paused) {
        actions.resume();
        return;
      }
      if (s.busy || s.loading) return;
      if (demo) {
        demoScan();
        return;
      }
      perform(async () => {
        await c.reconcile();
        if (!s.owner || !s.record) {
          sheet('identity', '暂时无法识别账号', [
            p('请确认 X 已登录，等侧栏的个人资料加载后再试。'),
            p('也可以打开本地归档页，直接选择从 X 下载的 ZIP。', 'muted'),
            controls(
              alt('本地归档页', () => c.send({ type: 'desk' }).catch(c.report)),
              main('重新识别', () => {
                dismiss();
                start();
              })
            ),
          ]);
          return;
        }
        verify();
        const expected = R.declaredCount(s.owner);
        if (R.onList(s.owner)) {
          begin(expected);
          return;
        }
        s.error = '';
        v.status.textContent = '正在打开本人的关注列表…';
        v.scan.disabled = true;
        try {
          await request('openScan', { expected });
          if (!s.run) v.status.textContent = '请在关注列表页继续扫描。';
        } catch (e) {
          s.error = e.message;
          top();
        } finally {
          v.scan.disabled = false;
        }
      });
    }
    function begin(expected) {
      if (s.run || !live || !R.onList(s.owner) || s.ledger.paused || R.identity() !== s.owner) return;
      const session = new R.Session(s.owner, expected || 0);
      const run = (s.run = { session, rev: s.record.revision, ended: false, watcher: null });
      s.chosen.clear();
      s.error = '';
      render();
      run.watcher = R.observe(
        session,
        () => {
          if (s.run === run) top();
        },
        (reason, danger) => {
          if (s.run !== run) return;
          run.ended = true;
          if (danger) c.pauseFor(reason);
          else if (R.identity() !== s.owner) {
            end();
            void c.reconcile();
            return;
          } else {
            s.error = reason;
            notify(reason, true);
            top();
          }
        }
      );
    }
    function finish() {
      const run = s.run;
      if (!run) return;
      if (demo) {
        end();
        return;
      }
      if (R.identity() !== s.owner) {
        end();
        void c.reconcile();
        return;
      }
      if (!run.ended) {
        run.watcher?.finish();
        run.ended = true;
      }
      if (s.run !== run) return;
      const { session } = run;
      function abandon() {
        if (!session.size) {
          end();
          return;
        }
        sheet('discard', '放弃这次扫描？', [
          p('本次已读 ' + session.size + ' 人。放弃后这次进度会丢失，已保存的名单仍会保留。'),
          controls(alt('确认放弃', end), main('返回', finish)),
        ]);
      }
      if (run.conflict) {
        sheet('conflict', '其他窗口已更新扫描记录', [
          p('本次已读 ' + session.size + ' 人。你可以导出 CSV 供核对，保留另一窗口的扫描结果。'),
          controls(
            alt('放弃本次', abandon),
            main('导出本次 CSV', () => actions.draftCsv(session))
          ),
        ]);
        return;
      }
      const resume = () => {
        dismiss();
        if (!R.onList(s.owner) || s.run !== run || s.ledger.paused) return;
        if (R.identity() !== s.owner) {
          end();
          void c.reconcile();
          return;
        }
        run.ended = false;
        s.error = '';
        run.watcher = R.observe(session, top, (reason, danger) => {
          run.ended = true;
          if (danger) c.pauseFor(reason);
          else {
            s.error = reason;
            notify(reason, true);
            top();
          }
        });
      };
      const discard = alt('放弃本次', abandon);
      const back = R.onList(s.owner) && !s.ledger.paused ? alt('继续扫描', resume) : null;
      if (!session.size) {
        sheet('finish', '还没读到账号', [
          p('确认本人关注列表已加载。页面布局发生变化时，可使用 X 归档。'),
          controls(
            discard,
            back,
            main('导入归档', () => {
              end();
              actions.pick();
            })
          ),
        ]);
        return;
      }
      const label = el('label', 'fieldname', '主页显示的准确关注总数');
      const field = el('input', 'field');
      field.inputMode = 'numeric';
      field.type = 'text';
      field.maxLength = 9;
      field.autocomplete = 'off';
      field.id = 'recipro-total';
      label.htmlFor = field.id;
      field.placeholder = '不知道可留空，只保存部分记录';
      if (session.expected) field.value = session.expected;
      const msg = p('', 'muted');
      msg.setAttribute('role', 'status');
      const valid = () => {
        const value = field.value.trim();
        const good = /^(?:[1-9]\d{0,5}|[1-9]\d{0,2}[,\u202f ]\d{3})$/.test(value);
        session.expected = good ? Number(value.replace(/\D/g, '')) : 0;
        return !s.ledger.paused && session.size === session.expected && session.contiguous;
      };
      const save = main('保存部分', () =>
        perform(async () => {
          c.accountGuard();
          if (s.run !== run) return;
          const warning = R.warning();
          if (warning && !s.ledger.paused) {
            c.pauseFor(warning);
            return;
          }
          const complete = valid();
          const snapshot = session.snapshot(complete);
          save.disabled = true;
          try {
            const data = await request('save', { rev: run.rev, snapshot });
            if (s.run !== run) return;
            run.watcher?.end();
            s.run = null;
            dismiss(false);
            c.accept(data, true);
            notify(complete ? '已保存完整扫描。' : '已保存部分结果，原完整记录未覆盖。');
          } finally {
            save.disabled = false;
          }
        })
      );
      const update = () => {
        const ok = valid();
        save.textContent = ok ? '保存扫描' : '保存部分';
        msg.textContent = ok
          ? '人数相符，记录连续。未见标记仍需逐人核实。'
          : s.ledger.paused
            ? '当前已暂停，只能保存部分记录。'
            : session.moved
              ? '列表顺序变动，只保存部分记录。'
              : !session.expected
                ? '没有准确总数，先保留部分结果。已有的完整记录不会被覆盖。'
                : session.size !== session.expected
                  ? '总数和已读人数不符。可继续滚动，或只保留部分结果。'
                  : '列表中间有缺行，请检查遗漏或改用归档。';
      };
      field.oninput = update;
      update();
      sheet('finish', '已读 ' + session.size + ' 人', [
        p('请按个人主页的准确数字核对。缩写数字不能用来确认完整性。'),
        label,
        field,
        msg,
        controls(discard, back, save),
      ]);
      // Dismissing without saving must leave a clear, non-running state.
      top();
    }
    function demoScan() {
      if (!c.demoStart) return;
      const session = { size: 0, expected: c.snap()?.rows.length || 0 };
      const run = (s.run = { session, watcher: null });
      s.chosen.clear();
      render();
      const start = performance.now();
      let frame;
      run.watcher = {
        end() {
          cancelAnimationFrame(frame);
        },
      };
      const paint = (now) => {
        if (s.run !== run) return;
        const progress = Math.min(1, (now - start) / 1100);
        session.size = Math.round(session.expected * progress);
        top();
        v.status.textContent = '示例扫描 · 已读 ' + session.size + ' / ' + session.expected;
        if (progress < 1) frame = requestAnimationFrame(paint);
        else {
          end();
          c.demoStart();
          c.changeTab('back');
          notify('演示扫描完成。仅使用内置示例。');
        }
      };
      frame = requestAnimationFrame(paint);
    }
    return { start, begin, finish };
  }
  R.scanner = scanner;
})();
