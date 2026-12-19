'use strict';
// Generate ONLY synthetic report examples. A fixed fixture clock makes
// byte comparisons possible across rebuilds, including the handoff ZIPs.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const outdir = process.argv[2] || 'dist/reports';
const { Engine, Report, Office, Handoff, Trace, BaselinePair } = require('./runtime.cjs');
const NativeDate = Date;
const timestamp = '2026-12-19T00:00:00.000Z';
const put = (name, bytes) => fs.writeFileSync(path.join(outdir, name), bytes);
const original = (f) => new File([fs.readFileSync(f)], path.basename(f));
async function generate() {
  fs.mkdirSync(outdir, { recursive: true });
  globalThis.Date = class TestDate extends NativeDate {
    constructor(...args) {
      super(...(args.length ? args : [timestamp]));
    }
  };
  for (const name of ['first', 'retest', 'gaps']) {
    const d = await Engine.load(fs.readFileSync('fixtures/demo-' + name + '.eft.json', 'utf8'));
    const idx = d.rounds.length - 1;
    assert.equal(d.demo, true);
    const context = await Handoff.proof(d, idx);
    for (const [ext, fn] of [
      ['xlsx', Office.workbook],
      ['docx', Office.docx],
      ['trace.xlsx', Trace.workbook],
    ])
      put(name + '.' + ext, fn(d, idx, context));
    const html = await Report.html(d, idx, false, timestamp, context);
    assert.ok(!html.includes('undefined') && !html.includes('<script'));
    assert.ok(html.includes(context.historyDigest) && html.includes(context.roundDigest));
    put(name + '.html', html);
    const redacted = await Report.html(d, idx, true, timestamp);
    for (const term of ['青禾', '示例测评员', 'DEMO-026', context.roundDigest, context.historyDigest])
      assert.ok(!redacted.includes(term));
    put(name + '.summary.html', redacted);
    if (name === 'gaps') {
      put('gaps.requests.xlsx', Trace.requests(d, idx));
      put('gaps.requests-internal.xlsx', Trace.requests(d, idx, true));
    } else {
      const folder = 'fixtures/round-' + (idx + 1);
      const files = fs
        .readdirSync(folder)
        .sort()
        .map((f) => original(path.join(folder, f)));
      const pack = await Handoff.create(d, idx, files);
      const check = await Handoff.verify(d, idx, pack.content);
      assert.equal(check.sha256, pack.sha256);
      put(name + '.handoff.zip', pack.content);
    }
    console.log(name, Engine.analysis(d.rounds[idx]).conclusion);
  }
  const pair = await BaselinePair.compare(
    original('fixtures/baseline-policy.csv'),
    original('fixtures/baseline-observed.csv'),
    '2.4.0'
  );
  put('baseline.xlsx', Office.baselineSheet(pair));
}
generate()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    globalThis.Date = NativeDate;
  });
