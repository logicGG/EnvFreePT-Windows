'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const { Recovery, Vault, Demo } = require('./runtime.cjs');
const phrase = 'Test-only synthetic project passphrase';
const directory = () => {
  const files = new Map();
  const folder = {
    kind: 'directory',
    files,
    async getFileHandle(name, { create = false } = {}) {
      if (!files.has(name)) {
        if (!create) throw new DOMException('no file', 'NotFoundError');
        files.set(name, new Uint8Array());
      }
      return {
        getFile: async () => new File([files.get(name)], name),
        async createWritable() {
          let value;
          return {
            write: async (bytes) => {
              if (folder.deny) throw Error('simulated write error');
              value = bytes;
              if (folder.onWrite) await folder.onWrite();
            },
            close: async () => files.set(name, folder.corrupt ? new Uint8Array([0]) : value),
            abort: async () => {
              value = null;
            },
          };
        },
      };
    },
  };
  return folder;
};
const fresh = async (n) => {
  const s = await Demo.build('draft');
  s.rounds[0].meta.code = 'TEST-RECOVERY-' + n;
  return s;
};
const open = async (b) => Vault.open(JSON.parse(new TextDecoder().decode(b)), phrase);
const save = async (session, n) => {
  session.schedule(await fresh(n));
  await session.flush();
};
test('explicit opt-in validates passphrase and folder before any writes', () => {
  const dir = directory();
  a.throws(() => Recovery.start(dir, 'tiny'));
  a.throws(() => Recovery.start({}, phrase));
  const session = Recovery.start(dir, phrase);
  a.equal(dir.files.size, 0);
  session.stop();
  a.throws(() => session.schedule({}));
});
test('three saves rotate A/B, are encrypted and reopen without originals', async () => {
  const dir = directory();
  const states = [];
  const session = Recovery.start(dir, phrase, (x) => states.push(x.state));
  try {
    for (let i = 1; i <= 3; i++) await save(session, i);
    a.equal(dir.files.size, 2);
    const names = [...dir.files.keys()];
    a.ok(names[0].endsWith('-A.locked.eft.json') && names[1].endsWith('-B.locked.eft.json'));
    for (const [name, value] of dir.files) {
      a.ok(!Buffer.from(value).includes(phrase));
      a.ok(!Buffer.from(value).includes('TEST-RECOVERY'));
      a.deepEqual(await open(value), await fresh(name === names[0] ? 3 : 2));
    }
    a.equal(states.filter((s) => s === 'saved').length, 3);
    a.ok(session.status.at && session.status.name === names[0]);
  } finally {
    session.stop();
  }
});
test('a change during a write is saved afterwards and earlier queued revisions are coalesced', async () => {
  const dir = directory(),
    session = Recovery.start(dir, phrase);
  try {
    const newest = await fresh(3);
    dir.onWrite = async () => {
      dir.onWrite = null;
      session.schedule(newest);
    };
    session.schedule(await fresh(1));
    session.schedule(await fresh(2));
    await Promise.all([session.flush(), session.flush()]);
    a.equal(dir.files.size, 2);
    a.deepEqual(await open(dir.files.get(session.status.name)), newest);
    a.deepEqual(await open([...dir.files.values()][0]), await fresh(2));
  } finally {
    session.stop();
  }
});
test('a changed file is preserved and disables the session', async () => {
  const dir = directory(),
    session = Recovery.start(dir, phrase);
  await save(session, 1);
  await save(session, 2);
  const key = [...dir.files.keys()][0];
  const external = new Uint8Array([90, 80, 70]);
  dir.files.set(key, external);
  await a.rejects(save(session, 3), /更改/);
  a.equal(session.active, false);
  a.equal(session.status.state, 'failed');
  a.equal(dir.files.get(key), external);
});
test('failed write or failed read-back preserves the last good slot and disables automatic writes', async () => {
  for (const problem of ['deny', 'corrupt']) {
    const dir = directory(),
      session = Recovery.start(dir, phrase);
    await save(session, 1);
    const previous = session.status.name;
    dir[problem] = true;
    await a.rejects(save(session, 2), /手动导出/);
    a.equal(session.active, false);
    a.deepEqual(await open(dir.files.get(previous)), await fresh(1));
    a.equal(session.status.name, previous);
  }
});
test('stop during a pending write never commits the next snapshot', async () => {
  const dir = directory(),
    session = Recovery.start(dir, phrase);
  await save(session, 1);
  const name = session.status.name;
  dir.onWrite = async () => session.stop();
  await save(session, 2);
  a.equal(session.status.state, 'stopped');
  a.equal([...dir.files.values()].filter((x) => x.length).length, 1);
  a.deepEqual(await open(dir.files.get(name)), await fresh(1));
});
test('switching project clears delayed work and isolates filenames', async () => {
  const dir = directory(),
    first = Recovery.start(dir, phrase);
  first.schedule(await fresh(1));
  first.stop();
  await a.rejects(first.flush());
  const second = Recovery.start(dir, phrase);
  await save(second, 2);
  a.equal(dir.files.size, 1);
  second.stop();
  const third = Recovery.start(dir, phrase);
  await save(third, 3);
  a.equal(dir.files.size, 2);
  a.notEqual(second.status.name, third.status.name);
  third.stop();
});
