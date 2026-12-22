'use strict';
const { crc32, deflateRawSync } = require('node:zlib');
const { writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
function sample({
  owner = 'tester',
  uid = '6001',
  ids = ['201', '202', '203', '204'],
  fans = ['203', '204', '205'],
  split = false,
  date = '2026-03-04T07:15:00Z',
  names = false,
} = {}) {
  const manifest = {
    userInfo: { userName: owner, accountId: uid },
    archiveInfo: { generationDate: date, isPartialArchive: false },
    dataTypes: {},
  };
  const who = [{ account: { username: owner, accountId: uid } }];
  const wrap = (key, part, data) =>
    'window.YTD.' + key + '.part' + part + ' = ' + JSON.stringify(data) + ';\n';
  const files = { 'data/account.js': wrap('account', 0, who) };
  for (const [field, list] of Object.entries({ following: ids, follower: fans })) {
    const groups = split ? [list.slice(0, 1), list.slice(1)] : [list];
    const details = [];
    for (const [part, batch] of groups.entries()) {
      const fileName = 'data/' + field + (part ? '-part' + part : '') + '.js';
      const rows = batch.map((id) => ({
        [field]: {
          accountId: id,
          ...(names ? { screenName: 'friend_' + id, name: '示例用户 ' + id } : {}),
        },
      }));
      files[fileName] = wrap(field, part, rows);
      details.push({ fileName, count: String(rows.length) });
    }
    manifest.dataTypes[field] = { files: details };
  }
  files['data/manifest.js'] = 'window.__THAR_CONFIG = ' + JSON.stringify(manifest) + ';';
  files['data/tweets.js'] = 'throw new Error("must not run");';
  return files;
}
// Independent, small ZIP/ZIP64 writer for fixtures. Production only reads ZIPs.
function zip(files, { store = false, zip64 = false, badCRC = false } = {}) {
  const blocks = [],
    central = [];
  let offset = 0;
  for (const [name, body] of Object.entries(files)) {
    const path = Buffer.from(name);
    const source = Buffer.from(body);
    const data = store ? source : deflateRawSync(source);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(store ? 0 : 8, 8);
    header.writeUInt16LE((45 << 9) + (1 << 5) + 15, 12);
    header.writeUInt32LE(badCRC && name.endsWith('following.js') ? 123 : crc32(source), 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(source.length, 22);
    header.writeUInt16LE(path.length, 26);
    blocks.push(header, path, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50);
    header.copy(entry, 6, 4, 30);
    entry.writeUInt32LE(offset, 42);
    if (zip64) {
      const extra = Buffer.alloc(28);
      extra.writeUInt16LE(1);
      extra.writeUInt16LE(24, 2);
      [source.length, data.length, offset].forEach((n, i) => extra.writeBigUInt64LE(BigInt(n), 4 + i * 8));
      [20, 24, 42].forEach((at) => entry.writeUInt32LE(0xffffffff, at));
      entry.writeUInt16LE(28, 30);
      central.push(entry, path, extra);
    } else central.push(entry, path);
    offset += header.length + path.length + data.length;
  }
  const dir = Buffer.concat(central);
  blocks.push(dir);
  const count = Object.keys(files).length;
  if (zip64) {
    const record = Buffer.alloc(56);
    record.writeUInt32LE(0x06064b50);
    record.writeBigUInt64LE(44n, 4);
    [count, count, dir.length, offset].forEach((n, i) => record.writeBigUInt64LE(BigInt(n), 24 + i * 8));
    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(0x07064b50);
    locator.writeBigUInt64LE(BigInt(offset + dir.length), 8);
    locator.writeUInt32LE(1, 16);
    blocks.push(record, locator);
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(zip64 ? 65535 : count, 8);
  end.writeUInt16LE(zip64 ? 65535 : count, 10);
  end.writeUInt32LE(zip64 ? 0xffffffff : dir.length, 12);
  end.writeUInt32LE(zip64 ? 0xffffffff : offset, 16);
  return Buffer.concat([...blocks, end]);
}
if (require.main === module) {
  const dir = join(__dirname, '../qa');
  mkdirSync(dir, { recursive: true });
  const values = {
    first: zip(sample({ split: true })),
    second: zip(sample({ fans: ['204', '202', '205'], date: '2026-03-05T07:15:00Z' }), { zip64: true }),
    broken: zip(sample(), { badCRC: true }),
    different: zip(sample({ owner: 'second_demo', uid: '6002' })),
    many: zip(
      sample({
        owner: 'mutual_demo',
        ids: Array.from({ length: 4665 }, (_, i) => String(30000 + i)),
        fans: Array.from({ length: 4121 }, (_, i) => String(30000 + i + 544)),
        names: true,
      })
    ),
  };
  for (const [key, bytes] of Object.entries(values)) writeFileSync(join(dir, key + '.zip'), bytes);
}
module.exports = { zip, sample };
