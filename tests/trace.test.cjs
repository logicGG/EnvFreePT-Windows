'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const { Demo, Engine, Trace } = require('./runtime.cjs');
const loaded = async (n) => Engine.load(fs.readFileSync('fixtures/demo-' + n + '.eft.json', 'utf8'));
test('theme suggestions alone are not counted as adopted references', async () => {
  const s = await loaded('first'),
    r = s.rounds[0];
  const original = JSON.stringify(s);
  const t = Trace.derive(s, 0);
  a.equal(t.summary.used, 0);
  a.equal(t.standards.length, 6);
  a.equal(t.standards.find((z) => z.id === '38674').planned.length, 2);
  a.equal(original, JSON.stringify(s));
  r.decisions[2].refs = ['22239'];
  const next = Trace.derive(s, 0);
  a.equal(next.summary.used, 1);
  a.deepEqual(next.standards[0].used, ['BL-03']);
  a.ok(next.rows[2].basis);
});
test('ID queries are precise even when another decision mentions the ID in its note', async () => {
  const s = await loaded('first');
  const t = Trace.derive(s, 0);
  const find = (...params) => t.rows.filter((q) => Trace.matches(q, ...params)).map((q) => q.id);
  a.deepEqual(find('ｂｌ－０３'), ['BL-03']);
  a.deepEqual(find('E-002'), ['BL-01', 'BL-02', 'BL-03']);
  a.deepEqual(find('', 'fail'), ['BL-03']);
  a.deepEqual(find('', 'all', '38674'), ['CR-01', 'CR-02']);
  a.deepEqual(find('示例运维组'), ['BL-03']);
  a.deepEqual(find('', 'used'), []);
});
test('an earlier round never exposes later materials or closures', async () => {
  const s = await loaded('retest');
  const first = Trace.derive(s, 0),
    retest = Trace.derive(s, 1);
  a.equal(first.issues[0].key, 'BL-03/R1');
  a.equal(first.summary.open, 1);
  a.equal(first.issues[0].closed, null);
  a.equal(retest.issues[0].closed, 2);
  a.equal(retest.summary.open, 0);
  a.ok(!Buffer.from(Trace.workbook(s, 0)).includes('复测已关闭'));
  a.ok(Buffer.from(Trace.workbook(s, 1)).includes('复测已关闭'));
  a.equal(Trace.derive(s, 0, '2026-11-10').summary.overdue, 0);
  a.equal(Trace.derive(s, 0, '2026-11-11').summary.overdue, 1);
});
test('a failed to failed chain stays a single episode, and recurrence after closure starts a new one', async () => {
  const [fail, pass] = (await loaded('retest')).rounds;
  const t = Trace.history([fail, fail, pass, fail], '2026-12-31');
  a.equal(t.length, 2);
  a.equal(t[0].lastFailed, 2);
  a.equal(t[0].closed, 3);
  a.equal(t[0].overdue, false);
  a.equal(t[1].key, 'BL-03/R4');
  a.equal(t[1].repeated, true);
  a.equal(t[1].overdue, true);
  a.equal(t[1].state, '再次不符合');
  pass.review = null;
  a.equal(Trace.history([fail, pass], '2026-11-10')[0].state, '待复核关闭');
});
test('gaps in source material are never hidden by the search UI', async () => {
  const t = Trace.derive(await loaded('gaps'), 0);
  a.deepEqual(
    t.rows.filter((x) => Trace.matches(x, '', 'gap')).map((x) => x.id),
    ['BB-02', 'BB-03', 'CR-02']
  );
  a.equal(t.evidence.filter((e) => e.pending).length, 2);
  a.deepEqual(
    t.rows.filter((x) => Trace.matches(x, '', 'alert')).map((x) => x.id),
    ['BB-01', 'BB-02', 'BB-03', 'CR-02']
  );
  a.equal(t.summary.open, 0);
});
test('new projects with only a local basis can still generate a trace workbook', () => {
  const s = Engine.newCase({ ...Demo.meta(), standards: [], tracks: ['BB'] });
  const t = Trace.derive(s, 0);
  a.equal(t.standards.length, 0);
  a.equal(t.rows.length, 3);
  a.ok(t.rows.every((x) => x.gap));
  a.ok(Trace.workbook(s, 0).byteLength > 1000);
});

test('request workbook separates outstanding checks and unassigned evidence', async () => {
  const s = await loaded('gaps'),
    r = s.rounds[0];
  const e = r.evidence[4];
  const additional = {
    ...e,
    id: 'E-008',
    sha256: await Engine.hash('unassigned'),
    title: 'private-name-5678',
    alerts: ['private-alert-123'],
  };
  r.evidence.push(additional);
  r.items.push({
    id: 'X-001',
    track: 'BB',
    title: 'private-control-123',
    criterion: 'private-criterion-123',
    hint: 'private-hint-123',
    refs: [],
    optional: false,
  });
  const minimal = Buffer.from(Trace.requests(s, 0)).toString('utf8');
  const internal = Buffer.from(Trace.requests(s, 0, true)).toString('utf8');
  for (const v of ['BB-02', 'BB-03', 'CR-02', 'E-008', 'X-001', '未关联', '待补判据', '待核材料'])
    a.ok(minimal.includes(v), v);
  for (const v of [
    'private-',
    r.meta.name,
    r.meta.assessor,
    r.meta.code,
    r.decisions.find((d) => d.id === 'CR-02').note,
    e.sha256,
    e.source,
  ])
    a.ok(!minimal.includes(v), v);
  for (const v of [
    'private-name-5678',
    'private-alert-123',
    'private-control-123',
    'private-hint-123',
    r.meta.name,
  ])
    a.ok(internal.includes(v), v);
  a.ok(!internal.includes(e.sha256));
  const first = await loaded('first');
  a.throws(() => Trace.requests(first, 0), /没有/);
});

test('supplemental evidence never hides a linked finding in HTML, Word or Excel', async () => {
  const { Office, Report } = require('./runtime.cjs');
  const d = await Demo.build('draft'),
    r = d.rounds[0];
  const e = r.evidence.find((q) => q.id === 'E-002');
  e.resolution = { support: 'E-003', reason: '独立核对旧台账，另有偏差' };
  Engine.validate(d);
  const status = Engine.evidenceStatus(r, e);
  a.match(status, /已关联不符合项 BL-03/);
  a.match(status, /补充材料 E-003/);
  for (const result of [
    await Report.html(d, 0),
    Office.docx(d, 0),
    Office.workbook(d, 0),
    Trace.workbook(d, 0),
  ]) {
    const text = Buffer.from(result).toString('utf8');
    a.ok(text.includes(status));
  }
});
test('policy referenced by a measurement is consistently counted in review and trace views', async () => {
  const d = await Demo.build('draft'),
    r = d.rounds[0];
  const p = {
    ...r.evidence[1],
    id: 'E-008',
    kind: '独立基线判据',
    alerts: [],
    sha256: await Engine.hash('policy'),
  };
  const e = {
    ...p,
    id: 'E-009',
    kind: '双文件基线核对',
    policyRef: p.id,
    sha256: await Engine.hash('measurement'),
  };
  r.evidence.push(p, e);
  Engine.validate(d);
  a.deepEqual(
    Engine.analysis(r).unused.map((q) => q.id),
    [e.id]
  );
  a.equal(Trace.derive(d, 0).summary.unused, 1);
});
