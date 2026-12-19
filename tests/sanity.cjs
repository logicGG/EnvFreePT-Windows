'use strict';
const fs = require('node:fs');
const { Engine, Demo, PROFILES, Plans, Intake } = require('./runtime.cjs');
// Optional staging directory lets CI check fixtures without changing a checkout.
if (process.argv[2]) {
  fs.mkdirSync(process.argv[2], { recursive: true });
  process.chdir(process.argv[2]);
  fs.mkdirSync('fixtures', { recursive: true });
}
// A separate negative-control project. A report with zero confirmed findings
// and incomplete execution must not be presented as a successful assessment.
async function gapExample() {
  const r = (await Demo.build('retest')).rounds[1];
  r.review = null;
  r.meta.code = 'WEB-GAP-026';
  r.meta.name = '青禾协作门户（缺件演练）';
  r.events = r.events.slice(0, 2);
  const dir = 'fixtures/gaps';
  fs.mkdirSync(dir, { recursive: true });
  const examples = Demo.examples(true);
  for (const [i, x] of examples.entries()) {
    let text = x.raw;
    if (x.file === 'blackbox.json') {
      const data = JSON.parse(text);
      data.executed = 6;
      text = JSON.stringify(data, null, 2) + '\n';
    }
    if (x.file === 'review.sarif') {
      const data = JSON.parse(text);
      delete data.runs[0].invocations;
      text = JSON.stringify(data, null, 2) + '\n';
    }
    if (x.file === 'reviews.txt') {
      text =
        '虚构项目 QH 2.4.1 部分评审材料。已收到黑盒计划 8 项中 6 项的执行记录，另 2 项及全量问题台账待补。已确认代码送审范围，未收到审查运行成功记录及人工裁定表。已核对组件来源和审批记录。\n';
    }
    fs.writeFileSync(dir + '/' + x.file, text);
    const facts = await Intake.inspect(new File([text], x.file), 'auto', r.meta.version);
    Object.assign(r.evidence[i], facts, { source: '缺件演练 / ' + x.file, track: x.track });
  }
  const gaps = {
    'BB-02': '计划有 8 项，只收到 6 项的执行记录。缺少其余两项的记录或经批准的范围变更说明。',
    'BB-03': '汇总中的未关闭问题数为零，尚未收到完整问题台账，无法确认所有计划项的处置情况。',
    'CR-02': 'SARIF 没有提示，但未声明运行成功，且缺少人工裁定表。请补齐原始运行记录与人工意见。',
  };
  for (const d of r.decisions)
    if (Object.hasOwn(gaps, d.id)) {
      d.note = gaps[d.id];
      d.result = 'unknown';
    }
  Engine.addEvent(r, '记录三项证据缺口，等待补充材料', r.meta.end + 'T06:00:00.000Z');
  const s = Engine.newCase(r.meta, true);
  s.rounds[0] = r;
  fs.writeFileSync('fixtures/demo-gaps.eft.json', await Engine.seal(s));
  console.log('gaps', Engine.analysis(r).conclusion);
}
(async () => {
  await gapExample();
  fs.mkdirSync('fixtures/plans', { recursive: true });
  for (const { key, plan } of PROFILES) {
    const text = JSON.stringify(plan, null, 2) + '\n';
    Plans.read(text);
    fs.writeFileSync('fixtures/plans/' + key + '.json', text);
  }
  for (const mode of ['draft', 'first', 'retest']) {
    const d = await Demo.build(mode),
      r = d.rounds.at(-1);
    const blob = await Engine.seal(d);
    console.log(mode, Engine.analysis(r).conclusion, Engine.delta(d.rounds.slice(0, -1), r), blob.length);
    await Engine.load(blob);
    if (mode !== 'draft') fs.writeFileSync('fixtures/demo-' + mode + '.eft.json', blob);
  }
  for (const cycle of [false, true]) {
    const path = 'fixtures/' + (cycle ? 'round-2' : 'round-1');
    fs.mkdirSync(path, { recursive: true });
    for (const x of Demo.examples(cycle)) fs.writeFileSync(path + '/' + x.file, x.raw);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
