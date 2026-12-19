'use strict';
const { test } = require('node:test'),
  a = require('node:assert/strict'),
  fs = require('node:fs');
const {
  PROFILES,
  Plans,
  Vault,
  compareOriginals,
  BaselinePair,
  Engine: E,
  Intake: I,
  Demo,
  Report,
  Office,
  CATALOG,
  STANDARDS,
} = require('./runtime.cjs');
const initial = Demo.build('draft'),
  retest = Demo.build('retest');
const clone = structuredClone,
  meta = () => Demo.meta();
const read = (path) => JSON.parse(fs.readFileSync('fixtures/' + path, 'utf8'));
const first = async () => clone(await initial),
  second = async () => clone(await retest);
const replaceValue = (d, key, changes) =>
  Object.assign(
    d.decisions.find((x) => x.id === key),
    changes
  );
const override = async (fn) => {
  let s = await first();
  fn(s.rounds[0], s);
  return s;
};
const bad = (label, fn) =>
  test(label, async () => {
    const s = await override(fn);
    a.throws(() => E.validate(s));
  });
const invalid = (x, v = '2.4.0') => a.throws(() => I.structured(x, v));
test('13 current official catalogue records, unique URLs and reference integrity', () => {
  a.equal(STANDARDS.length, 13);
  a.ok(E.unique(STANDARDS.map((x) => x.url)));
  for (const s of STANDARDS) {
    a.equal(s.status, '现行');
    a.match(s.url, /^https:\/\/openstd\.samr\.gov\.cn\/bzgk\/gb\/newGbInfo\?hcno=[0-9A-F]{32}$/);
  }
  for (const q of CATALOG) for (const id of q.refs) a.ok(STANDARDS.some((x) => x.id === id));
});
test('a blank project has no positive assurance', () => {
  const s = E.newCase(meta());
  E.validate(s);
  const x = E.analysis(s.rounds[0]);
  a.equal(x.state, 'unknown');
  a.equal(x.gaps, 10);
  a.equal(x.ready, false);
});
test('every nonempty combination of tracks can start without a reference standard', () => {
  for (let bits = 1; bits < 16; bits++) {
    const s = E.newCase({
      ...meta(),
      tracks: ['PI', 'BB', 'CR', 'BL'].filter((_, i) => bits & (1 << i)),
      standards: [],
    });
    E.validate(s);
    a.ok(E.analysis(s.rounds[0]).gaps > 0);
  }
});
test('a confirmed finding outweighs a missing result, both stay visible', async () => {
  const s = await override((r) => r.decisions.pop());
  E.validate(s);
  const x = E.analysis(s.rounds[0]);
  a.equal(x.state, 'fail');
  a.equal(x.bins.fail, 1);
  a.equal(x.gaps, 1);
  a.equal(x.ready, false);
});
test('unreviewed success must be held for review', async () => {
  const s = await second(),
    r = s.rounds[1];
  r.review = null;
  E.validate(s);
  a.equal(E.analysis(r).state, 'review');
});
test('reviewed retest retains the adverse first round', async () => {
  const s = await second(),
    [old, r] = s.rounds;
  E.validate(s);
  a.equal(E.analysis(old).state, 'fail');
  a.equal(E.analysis(r).state, 'ok');
  a.equal(E.delta([old], r)[0].state, '复测已关闭');
});
test('removing a failure alone leaves a pending evidence alert', async () => {
  const s = await override((r) =>
    replaceValue(r, 'BL-03', { result: 'ok', owner: '', due: '', priority: '', fix: '' })
  );
  const r = s.rounds[0];
  E.validate(s);
  a.equal(E.analysis(r).pending.length, 1);
  a.equal(E.analysis(r).state, 'unknown');
  r.review = { by: '王乙', note: '核实', at: new Date().toISOString() };
  a.throws(() => E.validate(s));
});
test('gaps cannot be signed away', async () => {
  const s = await second();
  s.rounds[1].decisions[0].result = 'unknown';
  a.throws(() => E.validate(s));
});
test('rejects reuse of old evidence when closing a finding', async () => {
  const s = await second();
  const [old, r] = s.rounds;
  for (const e of r.evidence) e.sha256 = old.evidence.find((q) => q.id === e.id).sha256;
  a.throws(() => E.validate(s), /新证据/);
});
test('rejects name reuse after spaces or Unicode width normalization', async () => {
  const s = await second();
  s.rounds[1].meta.assessor = 'Alice 甲';
  s.rounds[1].review.by = ' ａＬＩＣＥ甲 ';
  a.throws(() => E.validate(s), /同名/);
});
test('retests cannot swap the agreed scope', async () => {
  const s = await second();
  s.rounds[1].meta.scope = '不一致';
  a.throws(() => E.validate(s));
});
bad('duplicate evidence hash', (r) => (r.evidence[0].sha256 = r.evidence[1].sha256));
bad('dangling evidence reference', (r) => r.decisions[0].eids.push('E-099'));
bad('cross-domain evidence', (r) => (r.decisions[0].eids = ['E-004']));
bad('missing rationale', (r) => (r.decisions[0].note = '  '));
bad('missing cited criterion', (r) => (r.decisions[0].basis = ''));
bad('positive flag without evidence', (r) => (r.decisions[0].eids = []));
bad('required item cannot be excluded', (r) => (r.decisions[0].result = 'na'));
bad('overwritten native criterion', (r) => (r.items[0].criterion = 'different'));
bad('deleted required item', (r) => r.items.splice(0, 1));
bad('out-of-window evidence', (r) => (r.evidence[0].date = '2000-02-11'));
bad('invalid calendar date', (r) => (r.meta.end = '2026-02-30'));
bad('missing remediation deadline', (r) => (r.decisions[2].due = ''));
bad('unknown import field', (r) => (r.novel = true));
bad('event bidirectional control character', (r) => (r.events[0].text = 'text\u202ehidden'));
bad('unlinked disposition', (r) => (r.evidence[1].resolution = { support: 'E-002', reason: '自己证明自己' }));
test('case digest change rejected before import', async () => {
  const b = await E.seal(await first());
  a.ok((await E.load(b)).demo);
  const x = JSON.parse(b);
  x.payload = x.payload.replace('青禾', '改名');
  await a.rejects(E.load(JSON.stringify(x)), /摘要/);
});
test('invalid records are rejected even with recomputed checksum', async () => {
  const x = JSON.parse(await E.seal(await first()));
  const d = JSON.parse(x.payload);
  d.rounds[0].items = [];
  x.payload = JSON.stringify(d);
  x.sha256 = await E.hash(x.payload);
  await a.rejects(E.load(JSON.stringify(x)));
});
test('fingerprints match actual files for both synthetic rounds', async () => {
  for (const [idx, r] of (await second()).rounds.entries())
    for (const e of r.evidence) {
      const name = e.source.split(' / ').at(-1);
      const buf = fs.readFileSync('fixtures/round-' + (idx + 1) + '/' + name);
      a.equal(e.sha256, await E.hash(buf));
      a.equal(e.bytes, buf.length);
    }
});
test('baseline comparisons are typed and missing observations are visible', () => {
  const sample = read('round-1/baseline.json');
  a.equal(I.structured(sample, '2.4.0').alerts.length, 1);
  sample.records[2].observed = 180;
  a.equal(I.structured(sample, '2.4.0').alerts.length, 0);
  sample.records[2].observed = null;
  a.equal(I.structured(sample, '2.4.0').alerts.length, 1);
  sample.records[2].observed = '180';
  invalid(sample);
  sample.records[2].observed = 180;
  sample.records.push(sample.records[1]);
  invalid(sample);
});
test('black-box import counts cannot imply compliance', () => {
  const b = read('round-1/blackbox.json');
  invalid({ ...b, planned: 0 });
  invalid({ ...b, executed: 300 });
  invalid({ ...b, disputed: -1 });
  invalid(b, '2.4.1');
  const info = I.structured({ ...b, executed: 2, openFindings: 1 }, '2.4.0');
  a.equal(info.alerts.length, 2);
  a.equal(info.result, undefined);
});
test('SARIF only retains summary, no message or path', () => {
  const s = read('round-1/review.sarif');
  s.runs[0].results.push({ level: 'error', message: { text: 'SECRET INTERNAL CONTENT' } });
  const x = I.structured(s, '2.4.0');
  a.equal(x.alerts.length, 1);
  a.ok(!JSON.stringify(x).includes('SECRET'));
  s.runs[0].results = [];
  delete s.runs[0].invocations;
  a.equal(I.structured(s, '2.4.0').alerts.length, 1);
  invalid({ ...s, version: '2.2' });
  invalid({ ...s, runs: [] });
});
test('SBOM top level completeness only', () => {
  const d = read('round-1/sbom.json');
  a.equal(I.structured(d, '2.4.0').alerts.length, 0);
  d.components[0].components = [{ name: 'nested' }];
  a.equal(I.structured(d, '2.4.0').alerts.length, 1);
  const spdx = {
    spdxVersion: 'SPDX-2.3',
    packages: [{ name: 'X', versionInfo: '1.0', licenseDeclared: 'NOASSERTION' }],
  };
  a.equal(I.structured(spdx, '').alerts.length, 1);
  spdx.packages[0].licenseDeclared = 'MIT';
  a.equal(I.structured(spdx, '').alerts.length, 0);
  invalid({ ...d, ...spdx });
  invalid({ ...d, specVersion: '9.9' });
});
test('empty material, oversized structured data and malformed JSON rejected', async () => {
  await a.rejects(I.inspect(new File([], 'nothing'), 'auto', '1'));
  await a.rejects(I.inspect({ size: 9 * 1024 * 1024, name: 'big.json' }, 'auto', '1'));
  await a.rejects(I.inspect(new File(['bad'], 'malformed.json'), 'auto', '1'));
});
test('report escapes text, excludes metadata from redacted output and never contains scripts', async () => {
  const s = await first(),
    r = s.rounds[0];
  r.meta.name = '<b>披露测试</b>';
  r.decisions[0].note = '=1+2 & <example>';
  const text = await Report.html(s, 0),
    summary = await Report.html(s, 0, true);
  a.ok(text.includes('&lt;b&gt;') && text.includes('&lt;example&gt;'));
  a.ok(!text.includes('<script'));
  for (const token of [
    '披露测试',
    'example',
    'WEB-DEMO-026',
    r.evidence[0].sha256,
    r.meta.assessor,
    r.meta.authority,
    r.meta.scope,
  ])
    a.ok(!summary.includes(token));
  const workbook = Buffer.from(Office.workbook(s, 0)).toString('utf8');
  a.ok(workbook.includes('=1+2 &amp;'));
  a.ok(!workbook.includes('<f>'));
});

const fixture = (x, name = 'sample.json') => new File([JSON.stringify(x)], name);
const compareDocs = (p = read('baseline-policy.json'), o = read('baseline-observed.json'), v = '2.4.0') =>
  BaselinePair.compare(fixture(p), fixture(o), v);
test('a reusable profile strips identities, verdicts and case evidence', async () => {
  const s = await first();
  const p = Plans.fromRound(s.rounds[0]);
  const text = JSON.stringify(p);
  a.deepEqual(Plans.read(text), p);
  for (const token of [
    s.rounds[0].meta.name,
    s.rounds[0].meta.assessor,
    'decisions',
    'evidence',
    'issuer',
    'authority',
  ])
    a.ok(!text.includes(token));
  a.equal(Plans.read(JSON.stringify(read('web-plan.json'))).extra[0].id, 'X-001');
});
test('profiles refuse unknown fields, invalid IDs and wrong rule versions', () => {
  const p = read('web-plan.json');
  for (const q of [
    { ...p, added: true },
    { ...p, rules: 'new' },
    { ...p, extra: [...p.extra, ...p.extra] },
    { ...p, tracks: ['BB'] },
    { ...p, extra: [{ ...p.extra[0], id: 'BL-01' }] },
  ])
    a.throws(() => Plans.read(JSON.stringify(q)));
});
test('separate baseline and measurement both have fingerprints', async () => {
  const pair = await compareDocs();
  a.notEqual(pair.baseline.sha256, pair.compared.sha256);
  a.match(pair.compared.summary, /一致 3，偏差 1/);
  a.equal(pair.compared.alerts.length, 1);
});
test('rejects swapped, wrong-version and mixed-role baseline documents', async () => {
  const p = read('baseline-policy.json'),
    d = read('baseline-observed.json');
  await a.rejects(compareDocs(d, p));
  await a.rejects(compareDocs(p, { ...d, policyId: 'another' }));
  await a.rejects(compareDocs(p, d, '9.9.9'));
  d.records[0].expected = true;
  await a.rejects(compareDocs(p, d));
});
test('missing and out-of-plan observations cause separate alerts', async () => {
  const d = read('baseline-observed.json');
  d.records[2].id = 'separate';
  const { compared } = await compareDocs(undefined, d);
  a.equal(compared.alerts.length, 2);
  a.ok(compared.summary.includes('缺失 1'));
});
test('structured comparison must link the independent baseline record', async () => {
  const s = await first(),
    r = s.rounds[0];
  r.evidence[0].kind = '独立基线判据';
  r.evidence[0].track = 'BL';
  r.evidence[1].kind = '双文件基线核对';
  r.evidence[1].policyRef = 'E-001';
  a.throws(() => E.validateDecision(r.decisions[2], r), /同时引用/);
  r.decisions[2].eids.push('E-001');
  E.validateDecision(r.decisions[2], r);
});

test('Web Crypto protected archive interoperates with exported workflow data', async () => {
  const s = await second(),
    password = 'Sample test case 说明 42!';
  const text = await Vault.save(s, password);
  a.ok(!text.includes(s.rounds[0].meta.name));
  a.ok(!text.includes(password));
  const x = await Vault.open(JSON.parse(text), password);
  a.deepEqual(x, s);
  const x2 = JSON.parse(await Vault.save(s, password)),
    x1 = JSON.parse(text);
  a.notEqual(x1.salt, x2.salt);
  a.notEqual(x1.iv, x2.iv);
});
test('protected archive rejects a mismatched secret and malformed input', async () => {
  const s = await first(),
    pw = 'Sample private wording!!';
  await a.rejects(Vault.save(s, 'too short'));
  const packet = JSON.parse(await Vault.save(s, pw));
  await a.rejects(Vault.open(packet, 'other example'));
  await a.rejects(Vault.open({ ...packet, iv: '' }, pw));
  await a.rejects(Vault.open({ ...packet, format: 'invalid' }, pw));
});

test('batch intake verifies originals independent of names and exposes missing files', async () => {
  const r = (await first()).rounds[0];
  const files = Demo.examples().map((f, i) => new File([f.raw], 'alternative' + i));
  const complete = await compareOriginals(r, files);
  a.equal(complete.matched, 7);
  a.equal(complete.missing, 0);
  const item = await compareOriginals(r, [
    files[1],
    files[1],
    new File(['unknown'], 'local-private-name.txt'),
  ]);
  a.equal(item.matched, 1);
  a.equal(item.repeated, 1);
  a.equal(item.unknown, 1);
  a.equal(item.missing, 6);
  a.ok(!JSON.stringify(item).includes('local-private'));
});
test('batch read failures and limits do not produce a match', async () => {
  const r = (await first()).rounds[0];
  const check = await compareOriginals(r, [
    {
      size: r.evidence[0].bytes,
      arrayBuffer() {
        throw Error('read failure');
      },
    },
  ]);
  a.equal(check.unreadable, 1);
  a.equal(check.matched, 0);
  await a.rejects(compareOriginals(r, []));
  await a.rejects(compareOriginals(r, [{ size: 600 * 1024 * 1024 }]));
});

test('each built-in profile round-trips as an empty, scoped and editable project', async () => {
  a.equal(PROFILES.length, 10);
  a.ok(E.unique(PROFILES.map((p) => p.key)));
  const used = new Set(),
    usedTopics = new Set();
  for (const { key, plan } of PROFILES) {
    const loaded = Plans.read(fs.readFileSync('fixtures/plans/' + key + '.json', 'utf8'));
    a.deepEqual(plan, loaded);
    const p = E.newCase({ ...meta(), tracks: plan.tracks, standards: plan.standards });
    const r = p.rounds[0];
    r.items.push(...clone(plan.extra));
    E.validate(p);
    const fresh = await E.load(await E.seal(p));
    const x = E.analysis(fresh.rounds[0]);
    a.equal(x.state, 'unknown');
    a.equal(x.done, 0);
    a.equal(x.gaps, r.items.length);
    a.deepEqual(Plans.fromRound(fresh.rounds[0]), plan);
    a.ok(!p.demo && !r.review && !r.evidence.length && !r.decisions.length);
    for (const c of plan.extra) {
      a.ok(c.hint.length > 0 && c.criterion.length > 10 && plan.tracks.includes(c.track));
      usedTopics.add(c.id);
      for (const ref of c.refs) {
        a.ok(plan.standards.includes(ref));
        used.add(ref);
      }
    }
  }
  a.equal(usedTopics.size, 26);
  a.equal(used.size, 13);
});
test('a government or language-specific standard is only selected by the relevant profile', () => {
  const matches = (id) => PROFILES.filter((p) => p.plan.standards.includes(id)).map((p) => p.key);
  a.deepEqual(matches('31506'), ['web-government']);
  a.deepEqual(matches('34944'), ['code-java']);
  a.deepEqual(matches('34943'), ['code-cpp']);
  a.deepEqual(matches('34946'), ['code-csharp']);
  a.deepEqual(matches('47470'), ['development']);
  for (const id of ['35273', '39335']) a.deepEqual(matches(id), ['privacy']);
});
test('a policy alone is not an observation for any conclusive result', async () => {
  const r = (await first()).rounds[0];
  r.evidence[1].kind = '独立基线判据';
  for (const result of ['ok', 'fail', 'na']) {
    const d = clone(E.row(r, result === 'ok' ? 'BL-01' : result === 'fail' ? 'BL-03' : 'BL-04'));
    d.result = result;
    d.eids = ['E-002'];
    a.throws(() => E.validateDecision(d, r), /不能证明实测结果/);
    d.eids.push('E-003');
    E.validateDecision(d, r);
  }
});
test('a retest cannot close a finding by changing only the approved policy', async () => {
  const p = await second(),
    [r1, r2] = p.rounds;
  r2.evidence[1].kind = '独立基线判据';
  r2.evidence[2].sha256 = r1.evidence[2].sha256;
  a.equal(E.delta([r1], r2)[0].state, '缺新证据');
  a.throws(() => E.validate(p), /新证据/);
  r2.review = null;
  a.throws(() => E.validate(p), /新证据/);
});
test('third round rejects recycled first-round evidence even when absent from round two', async () => {
  const p = await second(),
    [r1, r2] = p.rounds,
    r3 = clone(r2);
  r3.meta.start = r3.meta.end;
  r3.meta.version = '2.4.2';
  r2.decisions[2] = clone(r1.decisions[2]);
  p.rounds.push(r3);
  r3.evidence[1].sha256 = r1.evidence[1].sha256;
  r3.evidence[2].sha256 = r1.evidence[2].sha256;
  a.equal(E.delta([r1, r2], r3)[0].state, '缺新证据');
  a.throws(() => E.validate(p), /新证据/);
  r3.evidence[2].sha256 = await E.hash('new fictional observation for R3');
  a.equal(E.delta([r1, r2], r3)[0].state, '复测已关闭');
  a.ok(E.validate(p));
  a.deepEqual(await E.load(await E.seal(p)), p);
});
test('a failed optional control cannot silently become inapplicable in an imported draft', async () => {
  const p = await second(),
    [first, retest] = p.rounds;
  first.decisions[3] = { ...clone(first.decisions[2]), id: 'BL-04' };
  retest.review = null;
  retest.decisions[3].result = 'na';
  a.throws(() => E.validate(p), /不适用/);
});

test('missing execution evidence stays unresolved despite zero tool results and zero confirmed issues', async () => {
  const s = await E.load(fs.readFileSync('fixtures/demo-gaps.eft.json', 'utf8'));
  const r = s.rounds[0],
    x = E.analysis(r);
  a.equal(x.state, 'unknown');
  a.equal(x.ready, false);
  a.equal(x.gaps, 3);
  a.equal(x.bins.fail, 0);
  a.equal(x.bins.ok, 7);
  a.equal(x.pending.length, 2);
  a.equal(r.review, null);
  const files = fs
    .readdirSync('fixtures/gaps')
    .map((name) => new File([fs.readFileSync('fixtures/gaps/' + name)], name));
  a.equal((await compareOriginals(r, files)).matched, 7);
  a.throws(() => E.verifyReview(r, [], { by: '乙', at: new Date().toISOString(), note: '已核对' }));
  const html = await Report.html(s, 0);
  a.ok(html.includes('证据不足，暂不判定') && html.includes('尚未处理') && html.includes('内部草稿'));
  a.ok(!html.includes('本次范围内符合'));
  for (const output of [Office.workbook(s, 0), Office.docx(s, 0)]) {
    const body = Buffer.from(output).toString('utf8');
    a.ok(body.includes('证据不足，暂不判定'));
    a.ok(!body.includes('本次范围内符合'));
  }
});
test('review still blocked when a gap is labelled resolved but raw signals have not been handled', async () => {
  const s = await E.load(fs.readFileSync('fixtures/demo-gaps.eft.json', 'utf8'));
  const r = s.rounds[0];
  for (const d of r.decisions.filter((d) => d.result === 'unknown')) d.result = 'ok';
  const x = E.analysis(r);
  a.equal(x.done, 10);
  a.equal(x.pending.length, 2);
  a.equal(x.ready, false);
  a.equal(x.state, 'unknown');
  r.review = { by: '乙', at: new Date().toISOString(), note: '复核' };
  a.throws(() => E.validate(s));
});
