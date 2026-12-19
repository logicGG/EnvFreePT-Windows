'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const { Demo, Engine, Handoff, VERSION } = require('./runtime.cjs');
const files = (retest = false) => Demo.examples(retest).map(({ raw, file }) => new File([raw], file));
const retest = Demo.build('retest');
test('reviewed failure and retest can both be handed over and regenerated independently', async () => {
  const s = await retest;
  for (const idx of [0, 1]) {
    const { content, sha256, manifest: m } = await Handoff.create(s, idx, files(!!idx));
    const result = await Handoff.verify(s, idx, content);
    a.deepEqual(result, { manifest: m, sha256 });
    a.equal(m.version, VERSION);
    a.equal(m.round, idx + 1);
    a.equal(m.demo, true);
    a.equal(m.state, idx ? 'ok' : 'fail');
    a.equal(m.files.length, 4);
    a.equal(m.roundDigest, await Engine.hash(JSON.stringify(s.rounds[idx])));
    a.deepEqual(
      m.files.map((x) => x.name),
      ['report.html', 'record.docx', 'ledger.xlsx', 'inventory.json']
    );
    a.ok(!Buffer.from(content).includes('envfreept.sealed/1'));
    a.equal(sha256, await Engine.hash(content));
  }
});
test('a historical package remains reproducible after adding a subsequent round', async () => {
  const s = await retest;
  const { content } = await Handoff.create(await Demo.build('first'), 0, files());
  a.ok(await Handoff.verify(s, 0, content));
  await a.rejects(Handoff.verify(s, 1, content), /不一致/);
});
test('mismatched history and current round are independently rejected', async () => {
  const s = await retest;
  const { content } = await Handoff.create(s, 1, files(true));
  for (const i of [0, 1]) {
    const other = structuredClone(s);
    other.rounds[i].review.note += ' changed';
    await a.rejects(Handoff.verify(other, 1, content), /不一致/);
  }
});
test('manifest, local header, document, central directory and appended data must all match', async () => {
  const s = await retest;
  const { content } = await Handoff.create(s, 1, files(true));
  for (const i of [0, 4, 9, 14, 26, 31, 64, 500, 2500, content.length - 35, content.length - 1]) {
    const copy = content.slice();
    copy[i] ^= 1;
    await a.rejects(Handoff.verify(s, 1, copy));
  }
  await a.rejects(Handoff.verify(s, 1, content.slice(0, -1)));
  await a.rejects(Handoff.verify(s, 1, new Uint8Array([...content, 0])));
  await a.rejects(Handoff.verify(s, 1, new Uint8Array(1)));
});
test('non-review, empty, missing, extra, repeated, mismatched or unreadable files fail closed', async () => {
  const s = await retest;
  const a1 = files();
  await a.rejects(Handoff.create(await Demo.build('draft'), 0, a1), /复核/);
  for (const set of [
    [],
    a1.slice(1),
    [...a1, new File(['other'], 'other')],
    [...a1, a1[1]],
    files(true),
    [
      {
        size: a1[0].size,
        arrayBuffer() {
          throw Error('unreadable');
        },
      },
      ...a1.slice(1),
    ],
  ]) {
    await a.rejects(Handoff.create(s, 0, set));
  }
});
test('different filenames and order are immaterial to original evidence verification', async () => {
  const s = await retest;
  const originals = files()
    .reverse()
    .map((f, i) => new File([f], 'renamed-' + i + '.bin'));
  const { content } = await Handoff.create(s, 0, originals);
  a.ok(await Handoff.verify(s, 0, content));
  a.ok(!Buffer.from(content).includes('renamed-'));
});
