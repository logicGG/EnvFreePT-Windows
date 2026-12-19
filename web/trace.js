'use strict';
// Traceability views are projections, never a second source of verdicts.
// Every occurrence starts on the first failing round after the last closure.
const Trace = (() => {
  const titles = (ids) => ids.map((id) => STANDARDS.find((s) => s.id === id).number).join('、');
  const normalize = (raw) => String(raw).normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  function history(rounds, asOf) {
    const issues = [],
      open = new Map(),
      ever = new Set();
    for (const [idx, r] of rounds.entries()) {
      const n = idx + 1;
      for (const c of r.items) {
        const d = Engine.row(r, c.id);
        let episode = open.get(c.id);
        if (d?.result === 'fail') {
          if (!episode) {
            episode = {
              key: c.id + '/R' + n,
              id: c.id,
              title: c.title,
              opened: n,
              repeated: ever.has(c.id),
              closed: null,
            };
            issues.push(episode);
            open.set(c.id, episode);
            ever.add(c.id);
          }
          Object.assign(episode, {
            lastFailed: n,
            due: d.due,
            owner: d.owner,
            priority: d.priority,
            fix: d.fix,
            state: n > episode.opened ? '仍不符合' : episode.repeated ? '再次不符合' : '本轮不符合',
          });
        } else if (!episode) continue;
        else if (d?.result === 'ok') {
          episode.state = r.review ? '复测已关闭' : '待复核关闭';
          if (r.review) {
            episode.closed = n;
            open.delete(c.id);
          }
        } else episode.state = '待重新核对';
        episode.asOfRound = n;
        episode.eids = (d?.eids || []).map((id) => 'R' + n + '/' + id);
      }
    }
    return issues.map((x) => ({ ...x, overdue: !x.closed && x.due < asOf }));
  }
  function derive(project, index, asOf = project.rounds[index].meta.end) {
    const r = project.rounds[index],
      a = Engine.analysis(r);
    const byId = new Map(r.evidence.map((e) => [e.id, e]));
    const pending = new Set(a.pending.map((e) => e.id));
    const rows = a.entries.map((c) => {
      const d = c.decision,
        refs = d?.refs || [],
        suggestions = c.refs.filter((id) => r.meta.standards.includes(id));
      const evidence = (d?.eids || []).map((id) => byId.get(id));
      const hasPending = evidence.some((e) => pending.has(e.id));
      const gap = !d || d.result === 'unknown';
      const basis = d?.basis || '',
        eids = evidence.map((e) => e.id);
      const corpus = normalize(
        [
          c.id,
          c.title,
          c.criterion,
          c.hint,
          TRACKS[c.track].name,
          basis,
          d?.note,
          d?.owner,
          d?.fix,
          titles(refs),
          titles(suggestions),
          ...evidence.flatMap((e) => [e.id, e.title, e.source]),
        ].join(' ')
      );
      return {
        id: c.id,
        title: c.title,
        track: c.track,
        criterion: c.criterion,
        hint: c.hint,
        refs,
        suggestions,
        basis,
        eids,
        hasPending,
        gap,
        result: c.result,
        note: d?.note || '',
        corpus,
      };
    });
    const standards = r.meta.standards.map((id) => {
      const s = STANDARDS.find((z) => z.id === id);
      return {
        ...s,
        planned: rows.filter((row) => row.suggestions.includes(id)).map((row) => row.id),
        used: rows.filter((row) => row.refs.includes(id)).map((row) => row.id),
      };
    });
    const issues = history(project.rounds.slice(0, index + 1), asOf);
    const evidence = r.evidence.map((e) => ({
      id: e.id,
      title: e.title,
      kind: e.kind,
      source: e.source,
      hash: e.sha256,
      links: rows.filter((x) => x.eids.includes(e.id)).map((x) => x.id),
      usedBy: r.evidence
        .filter((x) => x.resolution?.support === e.id || x.policyRef === e.id)
        .map((x) => x.id),
      pending: pending.has(e.id),
      note: e.alerts.join(' '),
      disposition: Engine.evidenceStatus(r, e),
    }));
    return {
      rows,
      issues,
      standards,
      evidence,
      asOf,
      summary: {
        addressed: rows.filter((row) => row.refs.length).length,
        used: standards.filter((x) => x.used.length).length,
        open: issues.filter((x) => !x.closed).length,
        overdue: issues.filter((x) => x.overdue).length,
        unused: evidence.filter((x) => !x.links.length && !x.usedBy.length).length,
      },
    };
  }
  function matches(row, query = '', mode = 'all', standard = '') {
    if (standard && !row.refs.includes(standard) && !row.suggestions.includes(standard)) return false;
    if (mode === 'gap' && !row.gap) return false;
    if (mode === 'alert' && !row.hasPending) return false;
    if (mode === 'fail' && row.result !== 'fail') return false;
    if (mode === 'used' && !row.refs.length) return false;
    if (mode === 'unlinked' && row.refs.length) return false;
    if (mode === 'na' && row.result !== 'na') return false;
    const key = normalize(query);
    if (/^(?:(?:bl|bb|cr|pi)-\d{2}|x-\d{3})$/.test(key)) return normalize(row.id) === key;
    if (/^e-\d{3}$/.test(key)) return row.eids.some((id) => normalize(id) === key);
    return !key || row.corpus.includes(key);
  }
  function workbook(project, idx) {
    Engine.validate(project);
    const r = project.rounds[idx],
      t = derive(project, idx);
    const status = Engine.analysis(r),
      context = [
        ['性质', project.demo ? '虚构案例，仅供演示' : '内部对照底稿，非签发报告'],
        ['项目', r.meta.code + ' · ' + r.meta.name],
        ['样品', r.meta.version + ' · ' + r.meta.env],
        ['轮次', idx + 1],
        ['核对截至', t.asOf],
        ['本轮记录', status.conclusion],
        ['复核状态', r.review ? '已记录复核' : '尚未复核'],
        ['项目判据', r.meta.basis],
        ['范围限制', r.meta.exclusions],
        ['读表提示', '主题建议用于筛选。人工关联表示填报人员选择了该标准，不等同于覆盖条款或通过认证。'],
        ['问题跟踪', '跨轮次保留独立问题，复测后再次出现的偏差另计。逾期按所选轮次结束日核对。'],
        ['版本', VERSION + ' / ' + RULESET],
      ];
    return Office.workbookSheets([
      ['阅读说明', ['字段', '内容'], context, [23, 85]],
      [
        '判据对照',
        [
          '编号',
          '方向',
          '项目检查项',
          '项目判据',
          '主题建议',
          '人工关联',
          '实际依据',
          '材料编号',
          '结论',
          '待核实材料',
          '判断理由',
        ],
        t.rows.map((q) => [
          q.id,
          TRACKS[q.track].name,
          q.title,
          q.criterion,
          titles(q.suggestions),
          titles(q.refs),
          q.basis,
          q.eids.join('、'),
          LABELS[q.result],
          q.hasPending ? '有' : '',
          q.note,
        ]),
        [13, 17, 28, 46, 33, 33, 46, 29, 16, 18, 48],
      ],
      [
        '标准选用',
        ['标准', '名称', '实施日', '建议检查项', '人工关联项', '使用提示'],
        t.standards.map((z) => [
          z.number,
          z.name,
          z.effective,
          z.planned.join('、'),
          z.used.join('、') || '未关联',
          z.use,
        ]),
        [25, 42, 15, 35, 35, 50],
      ],
      [
        '材料引用',
        [
          '编号',
          '名称',
          '类型',
          '来源',
          'SHA-256',
          '关联检查项',
          '引用此材料的其他记录',
          '待处置',
          '提示原文',
          '关联问题与补充处置',
        ],
        t.evidence.map((e) => [
          e.id,
          e.title,
          e.kind,
          e.source,
          e.hash,
          e.links.join('、'),
          e.usedBy.join('、'),
          e.pending ? '是' : '',
          e.note,
          e.disposition,
        ]),
        [13, 26, 23, 37, 68, 31, 28, 14, 50, 52],
      ],
      [
        '历次问题',
        [
          '问题标识',
          '检查项',
          '首次轮次',
          '末次不符合轮次',
          '关闭轮次',
          '当前状态',
          '责任人',
          '期限',
          '未关闭且已逾期',
          '优先级',
          '整改要求',
          '本次跟踪证据',
        ],
        t.issues.map((q) => [
          q.key,
          q.title,
          q.opened,
          q.lastFailed,
          q.closed || '',
          q.state,
          q.owner,
          q.due,
          q.overdue ? '是' : '',
          q.priority,
          q.fix,
          q.eids.join('、'),
        ]),
        [19, 28, 15, 18, 14, 21, 23, 17, 19, 13, 50, 28],
      ],
    ]);
  }
  // A separate, small request form. Default output uses an allowlist of
  // catalogue text and generated IDs. Never pass through project prose.
  function requests(project, idx, internal = false) {
    Engine.validate(project);
    const t = derive(project, idx);
    const gaps = t.rows.filter((q) => q.gap);
    const pending = t.evidence.filter((e) => e.pending);
    Engine.assert(gaps.length || pending.length, '本轮没有待补判据或待处置材料');
    const cover = [
      ['用途', project.demo ? '虚构样例，仅供演示' : '补件沟通记录，不能作为测评结论'],
      [
        '导出范围',
        internal
          ? '内部版含项目名称、材料名称及人工说明，限授权人员使用'
          : '精简版仅列编号、方向、内置材料建议和状态，请按项目规定确认可见范围',
      ],
      ['轮次', 'R' + (idx + 1)],
      ['待补判据', gaps.length],
      ['待核材料', pending.length],
      ['统计方式', '判据按未判或证据不足统计。待核材料独立计数，含尚未关联判据的材料。两项可能交叉。'],
      ['反馈方法', '请在空白列填写回复和受控材料代号。原件经约定渠道单独提供，不在此表粘贴凭据或客户数据。'],
      ['登记方法', '工作台不自动导入回执，请在证据工具中登记返回材料并重新核对判定。'],
      ['版本', VERSION + ' / ' + RULESET],
    ];
    if (internal) cover.push(['项目', project.rounds[idx].meta.name + ' · ' + project.rounds[idx].meta.code]);
    const checks = gaps.map((q) => {
      const item = internal ? q : CATALOG.find((c) => c.id === q.id);
      return [
        q.id,
        TRACKS[q.track].name,
        item?.title || '项目自定义判据',
        LABELS[q.result],
        item?.hint || '请按约定的项目判据补齐材料',
        ...(internal ? [q.note] : []),
        '',
        '',
      ];
    });
    const materials = pending.map((e) => [
      e.id,
      e.kind,
      e.links.join('、') || '未关联',
      ...(internal ? [e.title, e.note] : []),
      '',
      '',
    ]);
    return Office.workbookSheets([
      ['填写说明', ['项目', '说明'], cover, [22, 85]],
      [
        '待补判据',
        [
          '编号',
          '工作方向',
          '核对项',
          '状态',
          '建议材料',
          ...(internal ? ['内部判定说明'] : []),
          '回复',
          '材料代号',
        ],
        checks,
        [14, 18, 29, 17, 47, ...(internal ? [46] : []), 36, 23],
      ],
      [
        '待核材料',
        ['证据编号', '材料类型', '关联判据', ...(internal ? ['内部名称', '提示'] : []), '回复', '材料代号'],
        materials,
        [14, 23, 32, ...(internal ? [28, 50] : []), 36, 23],
      ],
    ]);
  }
  return { derive, history, matches, workbook, requests, titles };
})();
