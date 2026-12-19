'use strict';
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('node:fs');
const { Input, Engine, Intake, BaselinePair, Office, Demo, Plans } = require('./runtime.cjs');
const file = (name, contents = fs.readFileSync('fixtures/' + name)) => new File([contents], name);
const policy = file('baseline-policy.csv');
const observed = file('baseline-observed.csv');
const coverage = file('coverage.csv');
const compare = (p = policy, o = observed, version = '2.4.0') => BaselinePair.compare(p, o, version);
test('rejects duplicate keys, including escaped aliases, even inside arrays', () => {
  for (const s of ['{"sample":1,"sample":2}', '[{"n":0,"\\u006e":5}]', '{"a":{"k":{},"k":null}}']) {
    a.throws(() => Input.json(s), /重复/);
  }
  a.deepEqual(Input.json('{"x":"\\\"\\\\\\\"{[]}", "a":[{"id":1},{"id":2}]}'), {
    x: '"\\"{[]}',
    a: [{ id: 1 }, { id: 2 }],
  });
});
test('invalid UTF-8, unsafe numeric values and excessive nesting are rejected', () => {
  a.throws(() => Input.text(new Uint8Array([0xc2, 0x23])), /UTF-8/);
  for (const s of ['1e800', '1e-500', '9007199254740992']) a.throws(() => Input.json(s));
  a.throws(() => Input.json('['.repeat(81) + ']'.repeat(81)), /嵌套/);
  a.deepEqual(Input.json('[0.1,1e-3,99.0,-2,0e-5]'), [0.1, 0.001, 99, -2, 0]);
});
test('a duplicated archive header or plan field cannot shadow the original', async () => {
  const payload = await Engine.seal(await Demo.build('draft'));
  await a.rejects(Engine.load('{"format":"envfreept.web/1",' + payload.slice(1)), /重复/);
  const plan = fs.readFileSync('fixtures/web-plan.json', 'utf8');
  a.throws(() => Plans.read(plan.replace('{', '{"extra":[], ')), /重复/);
});
test('CSV, matching JSON and mixed pairs produce the same four comparisons', async () => {
  const csv = await compare(),
    json = await compare(file('baseline-policy.json'), file('baseline-observed.json'));
  const mixed = await compare(policy, file('baseline-observed.json'));
  a.deepEqual(csv.rows, json.rows);
  a.deepEqual(csv.rows, mixed.rows);
  a.deepEqual(
    csv.rows.map((x) => x.state),
    ['一致', '一致', '偏差', '一致']
  );
  a.notEqual(csv.compared.sha256, json.compared.sha256);
  a.equal(csv.baseline.sha256, await Engine.hash(await policy.arrayBuffer()));
  a.ok(!JSON.stringify(csv).includes('observed'));
  a.ok(!JSON.stringify(csv).includes('expected'));
  const x = Buffer.from(Office.baselineSheet(csv)).toString('utf8');
  a.ok(x.includes('audit_retention_days') && x.includes('偏差') && !x.includes('<f>'));
});
test('spreadsheet quoting, UTF-8 signature, CRLF and final line without a newline', async () => {
  const input = '\uFEFFpolicyId,id,op,type,expected\r\nABC,record,eq,string,"one, two ""quoted""\r\nnext"';
  a.equal(Input.csv(input, 'policy').records[0].expected, 'one, two "quoted"\r\nnext');
  for (const x of ['"not closed', 'a"b', '"a"b', '"x","extra"', '']) {
    a.throws(() => Input.csv(input.slice(0, input.indexOf('"')) + x, 'policy'));
  }
});
test('CSV missing, mismatched, extra and out of order observations stay distinct', async () => {
  const input =
    'policyId,sampleVersion,id,type,observed\nQH-01-r3,2.4.0,recovery_record,boolean,\nQH-01-r3,2.4.0,account_review,boolean,false\nQH-01-r3,2.4.0,extra,number,0\n';
  const r = await compare(policy, file('measured.csv', input));
  a.deepEqual(
    r.rows.map((x) => x.state),
    ['缺实测值', '偏差', '缺实测值', '缺实测值', '计划外']
  );
  a.equal(r.compared.alerts.length, 3);
});
test('CSV rejects extra precision, bad operations, invalid boolean and misplaced data', async () => {
  const raw = await policy.text();
  for (const bad of [
    raw.replace('180', '1e3'),
    raw.replace('180', '1234567890123456'),
    raw.replace('true', '1'),
    raw.replace('expected', 'observed'),
    raw.replace('eq', '!='),
    raw.replace('QH-01', 'QH-11'),
    raw.replace('account_review', 'change_record'),
    raw.replace('true', 'true,'),
    raw.replace('true', '"true'),
  ]) {
    await a.rejects(compare(file('p.csv', bad)));
  }
  await a.rejects(compare(policy, observed, 'other'), /版本/);
  await a.rejects(compare(observed, policy));
});
test('a completed list cannot be inferred from partial, blocked or skipped records', async () => {
  const summarize = async (f) => Intake.inspect(f, 'auto', '2.4.0');
  const csv = await summarize(coverage),
    json = await summarize(file('coverage.json'));
  a.equal(csv.summary, json.summary);
  a.match(csv.summary, /2 \/ 5/);
  a.match(csv.summary, /部分执行 1，受阻 1，跳过 1/);
  a.match(csv.summary, /待核编号.*WEB-02/);
  a.equal(csv.alerts.length, 2);
  a.ok(!Object.hasOwn(csv, 'result') && !Object.hasOwn(csv, 'records'));
});
test('coverage rejects unknown statuses, duplicate IDs, missing fields and mixed versions', async () => {
  for (const [token, to] of [
    ['WEB-02', 'WEB-01'],
    ['partial', 'other'],
    ['done,1', 'done,-1'],
    ['2.4.0', '2.4.1'],
    ['done,0,0', 'done,0,'],
  ]) {
    await a.rejects(
      Intake.inspect(file('items.csv', (await coverage.text()).replace(token, to)), 'parse', '2.4.0')
    );
  }
  const clean = {
    format: 'eft.coverage/1',
    sampleVersion: '2.4.0',
    records: [{ id: 'R1', status: 'done', openFindings: 0, disputed: 0 }],
  };
  a.equal(Intake.structured(clean, '2.4.0').alerts.length, 0);
  a.throws(() => Intake.structured({ ...clean, runs: [] }, '2.4.0'));
  a.throws(() => Intake.structured({ ...clean, records: [] }, '2.4.0'));
});
test('invalid evidence types, broad relabelling and invalid UTF-16 cannot be imported', async () => {
  for (const mutate of [
    (r) => (r.evidence[1].kind = 'fake'),
    (r) => (r.evidence[1].track = 'ALL'),
    (r) => (r.meta.version = '\ud800'),
    (r) => (r.evidence[0].id = 'E-000'),
  ]) {
    const c = await Demo.build('draft');
    mutate(c.rounds[0]);
    a.throws(() => Engine.payloadForExport(c));
  }
});

test('thresholds are rejected when decimal rounding could change the comparison', () => {
  for (const s of [
    '1.0000000000000001',
    '0.10000000000000001234',
    '-3.00000000000000001',
    '0.90071992547409911e16',
    '1e-324',
    '0.' + '9'.repeat(520),
  ])
    a.throws(() => Input.json(s), /数值/);
  for (const s of ['0.10e1', '0.000001000e+006', '1.00', '1e+0']) a.equal(Input.json(s), 1);
  a.deepEqual(Input.json('[-0,0.20,1e-8,1.80e2,9007199254740991]'), [-0, 0.2, 1e-8, 180, 9007199254740991]);
});
test('misspellings and extra fields cannot silently choose the default comparison', async () => {
  const p = JSON.parse(await file('baseline-policy.json').text());
  p.records[2].operator = 'lte';
  delete p.records[2].op;
  await a.rejects(compare(file('x.json', JSON.stringify(p))), /未知字段/);
  const d = JSON.parse(await file('round-1/baseline.json').text());
  d.records[0].expect = true;
  a.throws(() => Intake.structured(d, '2.4.0'), /未知字段/);
  const list = JSON.parse(await file('coverage.json').text());
  list.limits = [];
  a.throws(() => Intake.structured(list, '2.4.0'), /未知字段/);
});

test('embedded blank-workflow CSV examples are exactly the distributed files', () => {
  const files = Demo.sheets();
  a.deepEqual(Object.keys(files), ['baseline-policy.csv', 'baseline-observed.csv', 'coverage.csv']);
  for (const [name, body] of Object.entries(files))
    a.equal(body, fs.readFileSync('fixtures/' + name, 'utf8'));
});
test('an evidence correction is scoped, reasoned and cannot change the facts', async () => {
  const s = await Demo.build('draft'),
    r = s.rounds[0],
    e = r.evidence[0];
  const original = structuredClone(e),
    decisions = JSON.stringify(r.decisions);
  const fields = { title: '更正代号', source: '资料索引 A1', date: r.meta.end };
  for (const changes of [
    { ...fields, date: '2011-01-01' },
    { ...fields, sha256: 'a'.repeat(64) },
    { ...fields, alerts: [] },
    { ...fields, track: 'CR' },
  ]) {
    a.throws(() => Engine.correctEvidence(r, e.id, changes, 'test'));
  }
  a.throws(() => Engine.correctEvidence(r, e.id, fields, ' '));
  a.deepEqual(e, original);
  Engine.correctEvidence(r, e.id, fields, '核实交付单号');
  a.deepEqual(e, { ...original, ...fields });
  a.match(r.events.at(-1).text, /更正 E-001.*核实交付单号/);
  a.equal(JSON.stringify(r.decisions), decisions);
  Engine.validate(s);
  a.throws(() => Engine.correctEvidence(r, e.id, fields, '无变化'));
  const locked = (await Demo.build('first')).rounds[0];
  a.throws(() => Engine.correctEvidence(locked, e.id, fields, '改动'), /锁定/);
});
