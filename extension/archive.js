// Read selected directory entries by offset. Never extract a ZIP to disk or run the JS files in it.
(() => {
  'use strict';
  const R = globalThis.Recipro;
  const { check } = R;
  const maxPart = 40 * 1024 * 1024,
    maxTotal = 88 * 1024 * 1024;
  const wanted =
    /^(?:(?:account|manifest)|(?:follower|following)(?:-part\d+)?|recipro-backup[\w.-]*)\.(?:js|json)$/i;
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  const read = async (file, at, len) => {
    check(at >= 0 && len >= 0 && at + len <= file.size, '归档文件不完整，请重新下载。');
    return new DataView(await file.slice(at, at + len).arrayBuffer());
  };
  const u16 = (v, i) => v.getUint16(i, true),
    u32 = (v, i) => v.getUint32(i, true);
  const u64 = (v, i) => {
    const n = Number(v.getBigUint64(i, true));
    check(Number.isSafeInteger(n), '归档过大。');
    return n;
  };
  const table = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
    return n >>> 0;
  });
  function crc(bytes) {
    let val = 0xffffffff;
    for (const b of bytes) val = (val >>> 8) ^ table[(val ^ b) & 255];
    return ~val >>> 0;
  }
  async function compressed(file, offset, size, raw, method, checksum, signal) {
    check(
      (method === 0 || method === 8) && size <= maxPart && raw <= maxPart,
      '请解压后单独选择名单文件。'
    );
    const header = await read(file, offset, 30);
    check(
      u32(header, 0) === 0x04034b50 && !(u16(header, 6) & 1) && u16(header, 8) === method,
      '不支持加密或已损坏的归档。'
    );
    const start = offset + 30 + u16(header, 26) + u16(header, 28);
    check(start + size <= file.size, '名单文件不完整。');
    const zip = file.slice(start, start + size);
    let stream = zip.stream();
    if (method === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
    const ptr = stream.getReader(),
      data = new Uint8Array(raw);
    let i = 0;
    try {
      for (;;) {
        signal?.throwIfAborted();
        const entry = await ptr.read();
        if (entry.done) break;
        check(i + entry.value.length <= raw, '文件长度异常。');
        data.set(entry.value, i);
        i += entry.value.length;
      }
    } finally {
      await ptr.cancel().catch(() => {});
    }
    check(i === raw && crc(data) === checksum, '名单数据校验失败，未更改历史记录。');
    return utf8.decode(data);
  }
  async function directory(file) {
    const start = Math.max(0, file.size - 65557),
      view = await read(file, start, file.size - start);
    let i = view.byteLength - 22;
    for (; i >= 0; i--)
      if (u32(view, i) === 0x06054b50 && i + 22 + u16(view, i + 20) === view.byteLength) break;
    check(i >= 0 && u16(view, i + 4) === 0, '无法识别归档。请选完整 ZIP 或解压后的数据文件。');
    let bytes = u32(view, i + 12),
      position = u32(view, i + 16);
    if (bytes === 0xffffffff || position === 0xffffffff || u16(view, i + 10) === 65535) {
      const locator = await read(file, start + i - 20, 20);
      if (u32(locator, 0) === 0x07064b50) {
        const record = await read(file, u64(locator, 8), 56);
        check(u32(record, 0) === 0x06064b50, '无法解析 ZIP64。请解压后选择文件。');
        bytes = u64(record, 40);
        position = u64(record, 48);
      }
    }
    check(bytes <= 64 * 1024 * 1024, '压缩包目录过大，请解压后选择名单文件。');
    const v = await read(file, position, bytes),
      found = [];
    for (let k = 0; k < v.byteLength; ) {
      check(u32(v, k) === 0x02014b50, '压缩包目录已损坏。');
      const nameLen = u16(v, k + 28),
        extraLen = u16(v, k + 30),
        commentLen = u16(v, k + 32),
        method = u16(v, k + 10),
        sum = u32(v, k + 16);
      const base = k + 46,
        off = base + nameLen;
      const path = new TextDecoder().decode(new Uint8Array(v.buffer, base, nameLen)).replaceAll('\\', '/');
      const name = path.split('/').pop().toLowerCase();
      if (
        wanted.test(name) &&
        (!path.includes('/') || /(^|\/)data\/[^/]+$/i.test(path)) &&
        !path.includes('__MACOSX')
      ) {
        let raw = u32(v, k + 24),
          size = u32(v, k + 20),
          at = u32(v, k + 42);
        for (let z = off; z + 4 <= off + extraLen; z += 4 + u16(v, z + 2))
          if (u16(v, z) === 1) {
            let pos = z + 4;
            if (raw === 0xffffffff) {
              raw = u64(v, pos);
              pos += 8;
            }
            if (size === 0xffffffff) {
              size = u64(v, pos);
              pos += 8;
            }
            if (at === 0xffffffff) at = u64(v, pos);
            break;
          }
        const stamp = u16(v, k + 14),
          time = u16(v, k + 12);
        const mtime = new Date(
          1980 + (stamp >>> 9),
          ((stamp >>> 5) & 15) - 1,
          stamp & 31,
          time >>> 11,
          (time >>> 5) & 63,
          (time & 31) * 2
        ).getTime();
        found.push({ name, raw, mtime, read: (s) => compressed(file, at, size, raw, method, sum, s) });
      }
      k = off + extraLen + commentLen;
    }
    return found;
  }
  function decode(input) {
    const txt = input
      .trim()
      .replace(
        /^window\.(?:YTD\.(?:follower|following|account|manifest)\.part\d+|__THAR_CONFIG)\s*=\s*/,
        ''
      )
      .replace(/;\s*$/, '');
    try {
      return JSON.parse(txt);
    } catch {
      throw new Error('文件格式不符，请使用 X 原始归档。');
    }
  }
  const baseName = (name) => name.replace(/\.(js|json)$/, '').split('-part')[0];
  async function parseFiles(list, signal, progress = () => {}) {
    const files = [...list];
    check(files.length, '请选择文件。');
    let parts;
    if (files.length === 1 && /\.zip$/i.test(files[0].name)) parts = await directory(files[0]);
    else if (
      files.length === 1 &&
      /\.json$/i.test(files[0].name) &&
      !/^(manifest|account|follower|following)(-part\d+)?\.json$/i.test(files[0].name)
    ) {
      check(files[0].size <= maxPart, '备份太大。');
      const b = decode(await files[0].text());
      check(b?.app === 'recipro' && b.v === 1 && R.handle(b.owner), '请选择互关清单导出的 JSON 备份。');
      return { backup: b, owner: b.owner };
    } else
      parts = files
        .filter((f) => wanted.test(f.name))
        .map((f) => ({
          name: f.name.toLowerCase(),
          raw: f.size,
          mtime: f.lastModified,
          read: () => f.text(),
        }));
    check(
      parts.length > 0 && parts.length < 300 && parts.reduce((n, p) => n + p.raw, 0) <= maxTotal,
      '请选 X 归档或解压后的名单和账号文件。'
    );
    check(
      new Set(parts.map((p) => p.name)).size === parts.length,
      '发现多份同名数据，请一次选择一份归档。'
    );
    const load = async (p) => {
      signal?.throwIfAborted();
      check(p.raw <= maxPart, '单个名单文件过大。');
      progress(p.name);
      const obj = decode(await p.read(signal));
      signal?.throwIfAborted();
      return obj;
    };
    const manifest = parts.find((p) => baseName(p.name) === 'manifest');
    const meta = manifest ? await load(manifest) : {};
    const acct = parts.find((p) => baseName(p.name) === 'account');
    const identity = meta?.userInfo || {};
    let owner = R.handle(identity.userName || identity.username),
      uid = identity.accountId;
    check(acct || (owner && R.validID(uid)), '请同时选择 account.js、following.js 和 follower.js。');
    if (acct) {
      const file = await load(acct),
        who = file?.[0]?.account;
      check(!uid || uid === who?.accountId, '账号 ID 不一致。');
      check(!owner || owner === R.handle(who?.username), '归档账号名称不一致。');
      owner = R.handle(who?.username);
      uid = who?.accountId;
    }
    check(owner && R.validID(uid), '无法确认归档所属账号。');
    check(
      ![true, 'true'].includes(meta?.archiveInfo?.isPartialArchive),
      '归档标记为不完整，请导入完整归档。'
    );
    const dates = [];
    const sets = {};
    for (const field of ['follower', 'following']) {
      const group = parts.filter((p) => baseName(p.name) === field);
      const declared = meta?.dataTypes?.[field]?.files;
      check(group.length > 0, '缺少 ' + field + '.js。请选择同一份归档里的完整名单。');
      const indexes = group.map((p) => Number(p.name.match(/-part(\d+)/)?.[1] || 0)).sort((a, b) => a - b);
      check(
        indexes.every((n, i) => n === i),
        '归档分卷不连续。请重新选择完整 ZIP。'
      );
      if (declared != null)
        check(
          Array.isArray(declared) &&
            group.length === declared.length &&
            group.every((g) =>
              declared.some(
                (p) =>
                  typeof p?.fileName === 'string' && p.fileName.split('/').pop().toLowerCase() === g.name
              )
            ),
          '归档缺少名单分卷。'
        );
      const store = (sets[field] = new Map());
      for (const p of group) {
        dates.push(p.mtime);
        const content = await load(p);
        const expected = declared?.find((d) => d.fileName.split('/').pop().toLowerCase() === p.name)?.count;
        check(
          Array.isArray(content) && (expected == null || content.length === Number(expected)),
          '名单数量与清单不符。'
        );
        for (const entry of content) {
          const a = entry?.[field],
            id = a?.accountId;
          check(R.validID(id) && id !== uid && !store.has(id), '名单含重复或无效的账号 ID。');
          check(store.size < R.limits.rows, '暂时只支持单份 10 万人以内的名单。');
          store.set(id, { id, h: R.handle(a.screenName || a.username), name: R.clean(a.name) });
        }
      }
    }
    const timestamp = meta?.archiveInfo?.generationDate;
    const at = timestamp ? Date.parse(timestamp) : Math.max(...dates);
    check(Number.isFinite(at) && at > 0 && at <= Date.now() + 300000, '缺少归档日期，请重新下载。');
    const rows = Array.from(sets.following.values(), (u) => ({
      ...u,
      rel: sets.follower.has(u.id) ? 'yes' : 'no',
    }));
    return {
      owner,
      uid,
      source: 'archive',
      at,
      complete: true,
      rows,
      expected: rows.length,
      followers: sets.follower.size,
      dated: !!meta?.archiveInfo?.generationDate,
      verified: !!meta?.dataTypes?.following?.files && !!meta?.dataTypes?.follower?.files,
    };
  }
  Object.assign(R, { parseFiles, crc });
})();
