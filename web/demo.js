'use strict';
// All records and names in this example are synthetic. None describe a real system.
const Demo = (() => {
  function meta(retest = false) {
    return {
      name: '青禾协作门户',
      code: 'WEB-DEMO-026',
      version: retest ? '2.4.1' : '2.4.0',
      env: '隔离验收环境 · 虚构样品',
      assessor: '示例测评员甲',
      authority: retest ? '授权记录 DEMO-A02' : '授权记录 DEMO-A01',
      scope: '门户与后台的交付配置、既有黑盒测评材料、交付代码审查记录及组件清单。',
      exclusions: '不含生产环境、第三方平台、性能与个人信息专项。演示材料完全虚构。',
      basis: '虚构项目验收单 QH-01 第 3 版。审计留存目标为 180 天，来自项目约定。下列国标只作主题参考。',
      start: retest ? '2026-11-02' : '2026-10-12',
      end: retest ? '2026-11-06' : '2026-10-16',
      standards: ['22239', '28448', '28449', '20984', '38674', '43848'],
      tracks: ['BL', 'BB', 'CR'],
    };
  }
  function examples(retest = false) {
    const sampleVersion = meta(retest).version,
      days = retest ? 180 : 90;
    const note = (s) => '演示样品 QH ' + sampleVersion + '。内容为虚构的内部评审记录。\n' + s + '\n';
    return [
      [
        'scope.txt',
        '版本与范围确认单',
        'ALL',
        note(
          '交付构建号与送审记录匹配。授权范围包括门户和后台的批准资料，黑盒计划共 8 项。排除生产及第三方平台。'
        ),
      ],
      [
        'baseline.json',
        '配置基线核对表',
        'BL',
        {
          format: 'eft.baseline/1',
          sampleVersion,
          records: [
            { id: 'change_record', expected: true, observed: true },
            { id: 'account_review', expected: true, observed: true },
            { id: 'audit_retention_days', op: 'gte', expected: 180, observed: days },
            { id: 'recovery_record', expected: true, observed: true },
          ],
        },
      ],
      [
        'operations.txt',
        '运行保障评审单',
        'BL',
        note(
          '角色审批与离岗回收记录齐全。恢复验证记录经运维与业务代表确认。审计字段经复核，查验留存 ' +
            days +
            ' 天。' +
            (retest
              ? '已补入受控历史归档。复核记录确认归档与现有记录合计连续覆盖 180 天。'
              : '偏差已登记，运维负责人负责改进并提供连续性证明。')
        ),
      ],
      [
        'blackbox.json',
        '已授权黑盒测评摘要',
        'BB',
        { format: 'eft.blackbox/1', sampleVersion, planned: 8, executed: 8, openFindings: 0, disputed: 0 },
      ],
      [
        'review.sarif',
        '代码审查结果摘要',
        'CR',
        {
          version: '2.1.0',
          runs: [
            {
              tool: { driver: { name: 'SyntheticReview', version: '1' } },
              invocations: [{ executionSuccessful: true }],
              results: [],
            },
          ],
        },
      ],
      [
        'reviews.txt',
        '人工评审纪要',
        'ALL',
        note(
          '经复核，黑盒记录逐项对应 8 条批准计划，未决清单为空。代码人工审查覆盖本次交付范围，所列意见均已裁定。组件登记、来源和使用审批有对应记录。本纪要为虚构样例。'
        ),
      ],
      [
        'sbom.json',
        '组件清单',
        'CR',
        {
          bomFormat: 'CycloneDX',
          specVersion: '1.6',
          version: 1,
          metadata: { component: { type: 'application', name: 'FictionalPortal', version: sampleVersion } },
          components: [
            {
              type: 'library',
              name: 'example-view',
              version: '1.0.0',
              licenses: [{ license: { id: 'MIT' } }],
            },
            {
              type: 'library',
              name: 'example-editor',
              version: '1.1.0',
              licenses: [{ license: { id: 'Apache-2.0' } }],
            },
          ],
        },
      ],
    ].map(([file, title, track, value]) => ({
      file,
      title,
      track,
      raw: typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n',
    }));
  }
  async function populate(r, retest) {
    const day = r.meta.end;
    Engine.addEvent(r, '确认演示样品和测评边界', r.meta.start + 'T01:00:00.000Z');
    for (const [idx, f] of examples(retest).entries()) {
      const file = new File([f.raw], f.file);
      const facts = await Intake.inspect(file, 'auto', r.meta.version);
      r.evidence.push({
        id: 'E-00' + (idx + 1),
        title: f.title,
        source: '虚构项目材料 / ' + f.file,
        date: day,
        ...facts,
        track: f.track,
        resolution: null,
      });
    }
    Engine.addEvent(r, '登记七份虚构材料并计算文件摘要', day + 'T02:00:00.000Z');
    const notes = [
      [[1, 2, 3], '配置版本已核对，交付变更记录可回溯。留存期限由 BL-03 单列判定。'],
      [[2, 3], '在模拟审批与回收记录中，角色分配均有对应复核记录。'],
      [
        [2, 3],
        retest
          ? '本轮对照结果为 180 天。已核实补入的历史归档与本期记录连续覆盖 180 天，所列偏差已消除。'
          : '项目验收单要求至少 180 天。导出记录与运维复核均为 90 天，少于约定 90 天。',
      ],
      [[3], '恢复验证记录已由运行保障责任人和业务代表共同确认。'],
      [[1, 4], '既有报告与授权编号、版本及隔离验收环境相符。'],
      [[4, 6], '已批准的 8 项均有执行记录，未发现计划外扩展。'],
      [[4, 6], '按原始汇总及评审纪要核对，未关闭和待确认记录均为 0。'],
      [[1, 6], '版本确认单与交付清单对应，审查范围已在纪要注明。'],
      [[5, 6], '工具记录运行成功，人工评审确认本次代码审查范围和处置情况。结论限于所列记录。'],
      [[6, 7], '已查阅两条顶层组件的名称、版本、来源和使用审批记录。'],
    ];
    r.decisions = r.items.map((c, i) => {
      const fail = i === 2 && !retest;
      return {
        id: c.id,
        result: fail ? 'fail' : 'ok',
        basis: '项目验收单 QH-01 / ' + c.id,
        note: notes[i][1],
        eids: notes[i][0].map((n) => 'E-00' + n),
        refs: [],
        priority: fail ? '中' : '',
        owner: fail ? '示例运维组' : '',
        due: fail ? '2026-11-10' : '',
        fix: fail ? '按批准的项目要求修订留存策略，并提交实际留存范围和连续性证明复核。' : '',
      };
    });
    Engine.addEvent(r, '完成 10 条项目判据核对', day + 'T06:00:00.000Z');
  }
  function sign(r) {
    Engine.addEvent(r, '演示复核记录已锁定', r.meta.end + 'T08:00:00.000Z');
    r.review = {
      by: '示例复核员乙',
      note: '仅为演示。已逐项对照模拟材料与项目判据，结果仅适用于本轮范围。',
      at: r.meta.end + 'T08:00:00.000Z',
    };
  }
  async function build(mode = 'draft') {
    const s = Engine.newCase(meta(), true),
      r = s.rounds[0];
    await populate(r, false);
    if (mode !== 'draft') sign(r);
    if (mode === 'retest') {
      s.rounds.push({
        meta: meta(true),
        items: COPY(r.items),
        evidence: [],
        decisions: [],
        review: null,
        events: [],
      });
      await populate(s.rounds[1], true);
      sign(s.rounds[1]);
    }
    Engine.validate(s);
    return s;
  }
  // Deliberately fixed synthetic templates. No project strings enter CSV.
  function sheets() {
    const v = meta().version;
    const rows = JSON.parse(examples().find((f) => f.file === 'baseline.json').raw).records;
    const lines = (a) => a.map((v) => v.join(',')).join('\n') + '\n';
    return {
      'baseline-policy.csv': lines([
        ['policyId', 'id', 'op', 'type', 'expected'],
        ...rows.map((r) => ['QH-01-r3', r.id, r.op || 'eq', typeof r.expected, r.expected]),
      ]),
      'baseline-observed.csv': lines([
        ['policyId', 'sampleVersion', 'id', 'type', 'observed'],
        ...rows.map((r) => ['QH-01-r3', v, r.id, typeof r.observed, r.observed]),
      ]),
      'coverage.csv': lines([
        ['sampleVersion', 'id', 'status', 'openFindings', 'disputed'],
        [v, 'WEB-01', 'done', 0, 0],
        [v, 'WEB-02', 'done', 1, 0],
        [v, 'WEB-03', 'partial', 0, 1],
        [v, 'WEB-04', 'blocked', 0, 0],
        [v, 'WEB-05', 'skipped', 0, 0],
      ]),
    };
  }
  return { build, examples, meta, sheets };
})();
