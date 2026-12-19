'use strict';
// Domain functions are shared by the desktop and portable browser builds.
const Engine = (() => {
  const assert = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const object = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const filled = (v) => typeof v === 'string' && v.trim().length > 0;
  const unique = (list) => new Set(list).size === list.length;
  const date = (s) =>
    typeof s === 'string' &&
    /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  const iso = (s) =>
    typeof s === 'string' &&
    s.length === 24 &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString() === s;
  const same = (u, v) =>
    u
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s\u200b-\u200d\ufeff]/g, '') ===
    v
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s\u200b-\u200d\ufeff]/g, '');
  const hashOK = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
  const bytes = (s) => new TextEncoder().encode(s);
  const hash = async (data) => {
    assert(
      globalThis.crypto?.subtle,
      '此浏览器环境不支持本地 SHA-256，请使用随附桌面程序或支持 Web Crypto 的现代浏览器。'
    );
    const digest = await globalThis.crypto.subtle.digest(
      'SHA-256',
      typeof data === 'string' ? bytes(data) : data
    );
    return [...new Uint8Array(digest)].map((n) => n.toString(16).padStart(2, '0')).join('');
  };
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const record = (val, keys, msg = '档案结构异常') => {
    assert(
      object(val) && Object.keys(val).length === keys.length && keys.every((k) => Object.hasOwn(val, k)),
      msg
    );
  };
  const str = (s, n = 2400, required = true) =>
    assert(
      typeof s === 'string' &&
        s.length <= n &&
        (!required || filled(s)) &&
        !/[\ud800-\udfff\ufffe\uffff]/u.test(s) &&
        !/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(s),
      '文本缺失、过长或含不可用字符'
    );
  const list = (a, n, min = 0) =>
    assert(Array.isArray(a) && a.length <= n && a.length >= min, '记录数量异常');
  const ids = (a, allowed, n, min = 0) => {
    list(a, n, min);
    assert(unique(a) && a.every((x) => allowed.includes(x)), '编号重复或引用不存在');
  };
  const tracks = Object.keys(TRACKS);
  const metaKeys = [
    'name',
    'code',
    'version',
    'env',
    'assessor',
    'authority',
    'scope',
    'exclusions',
    'basis',
    'start',
    'end',
    'standards',
    'tracks',
  ];
  function validateMeta(m) {
    record(m, metaKeys, '项目信息不完整');
    for (const k of metaKeys.slice(0, -2))
      str(m[k], ['scope', 'exclusions', 'basis'].includes(k) ? 1600 : 150);
    assert(date(m.start) && date(m.end) && m.start <= m.end, '日期错误，结束日期应不早于开始日期');
    ids(
      m.standards,
      STANDARDS.map((s) => s.id),
      STANDARDS.length
    );
    ids(m.tracks, tracks, tracks.length, 1);
  }
  const fresh = (meta, items) => ({
    meta: COPY(meta),
    items: COPY(items || CATALOG.filter((c) => meta.tracks.includes(c.track))),
    evidence: [],
    decisions: [],
    review: null,
    events: [],
  });
  function newCase(meta, demo = false) {
    validateMeta(meta);
    return { schema: FORMAT, rules: RULESET, demo, rounds: [fresh(meta)] };
  }
  function addEvent(r, text, at = now()) {
    assert(!r.review, '本轮已经复核锁定');
    assert(r.events.length < 1000, '本轮事件数量已达上限');
    r.events.push({ at, text });
  }
  function validateEvidence(e, r) {
    record(e, [
      'id',
      'title',
      'source',
      'date',
      'track',
      'sha256',
      'bytes',
      'kind',
      'summary',
      'alerts',
      'resolution',
      ...(Object.hasOwn(e, 'policyRef') ? ['policyRef'] : []),
    ]);
    if (e.kind === '双文件基线核对' || Object.hasOwn(e, 'policyRef')) {
      const source = r.evidence.find((x) => x.id === e.policyRef);
      assert(
        e.kind === '双文件基线核对' &&
          source?.kind === '独立基线判据' &&
          source.track === 'BL' &&
          source.id !== e.id &&
          e.track === 'BL',
        '独立核对记录未关联正确的基线判据'
      );
    }
    assert(typeof e.id === 'string' && e.id !== 'E-000' && /^E-[0-9]{3}$/.test(e.id), '证据编号无效');
    str(e.title, 160);
    str(e.source, 400);
    str(e.kind, 100);
    str(e.summary, 1200);
    const kinds = {
      基线对照: 'BL',
      双文件基线核对: 'BL',
      独立基线判据: 'BL',
      授权黑盒汇总: 'BB',
      授权黑盒覆盖清单: 'BB',
      'SARIF 2.1.0': 'CR',
    };
    const expected = /^(?:CycloneDX 1\.[4567]|SPDX-2\.[23])$/.test(e.kind) ? 'CR' : kinds[e.kind];
    assert(e.kind === '文件指纹' || (expected && expected === e.track), '证据类型与工作方向不符');
    assert(date(e.date) && e.date >= r.meta.start && e.date <= r.meta.end, '证据核对日期须在本轮测评期间内');
    assert(e.track === 'ALL' || r.meta.tracks.includes(e.track), '该证据不属于本轮工作范围');
    assert(
      hashOK(e.sha256) && Number.isSafeInteger(e.bytes) && e.bytes > 0 && e.bytes <= 64 * 1024 * 1024,
      '证据指纹或大小无效'
    );
    list(e.alerts, 8);
    e.alerts.forEach((x) => str(x, 500));
    if (e.resolution !== null) {
      record(e.resolution, ['support', 'reason']);
      str(e.resolution.reason, 1200);
      const s = r.evidence.find((q) => q.id === e.resolution.support);
      assert(
        e.alerts.length &&
          s &&
          s.id !== e.id &&
          s.id !== e.policyRef &&
          s.kind !== '独立基线判据' &&
          s.sha256 !== e.sha256 &&
          s.alerts.length === 0 &&
          (s.track === 'ALL' || s.track === e.track),
        '补充证据必须独立、适用且无未决提示'
      );
    }
  }
  function correctEvidence(r, id, fields, reason) {
    assert(!r.review, '本轮已经复核锁定');
    const e = r.evidence.find((q) => q.id === id);
    assert(e, '找不到材料');
    record(fields, ['title', 'source', 'date'], '仅能更正材料名称、来源和核对日期');
    str(reason, 220);
    const labels = { title: '名称', source: '来源', date: '核对日期' };
    const changed = Object.keys(labels)
      .filter((k) => fields[k] !== e[k])
      .map((k) => labels[k]);
    assert(changed.length, '没有需要更正的字段');
    const amended = { ...e, ...fields };
    validateEvidence(amended, r);
    addEvent(r, '更正 ' + id + ' 的' + changed.join('、') + '。原因　' + reason);
    Object.assign(e, fields);
  }
  function validateDecision(d, r) {
    record(d, ['id', 'result', 'basis', 'note', 'eids', 'refs', 'priority', 'owner', 'due', 'fix']);
    const c = r.items.find((c) => c.id === d.id);
    assert(c && ['ok', 'fail', 'na', 'unknown'].includes(d.result), '检查项或判定状态无效');
    const conclusive = d.result !== 'unknown';
    str(d.note, 2400);
    str(d.basis, 800, conclusive);
    ids(d.refs, r.meta.standards, STANDARDS.length);
    ids(
      d.eids,
      r.evidence.filter((e) => e.track === 'ALL' || e.track === c.track).map((e) => e.id),
      200,
      conclusive ? 1 : 0
    );
    if (conclusive)
      assert(
        r.evidence.some((e) => d.eids.includes(e.id) && e.kind !== '独立基线判据'),
        '独立基线判据本身不能证明实测结果，请关联实测记录或独立佐证'
      );
    for (const e of r.evidence.filter((x) => d.eids.includes(x.id) && x.policyRef))
      assert(d.eids.includes(e.policyRef), '引用双文件核对结果时须同时引用对应判据');
    assert(c.optional || d.result !== 'na', '该项不能设为不适用');
    if (d.result === 'fail') {
      assert(LEVELS.includes(d.priority), '请选择处置优先级');
      str(d.fix, 1400);
      str(d.owner, 120);
      assert(date(d.due), '请提供整改期限');
    } else {
      assert(
        [d.priority, d.fix, d.owner, d.due].every((x) => x === ''),
        '非问题项不应包含整改字段'
      );
    }
  }
  const row = (r, id) => r.decisions.find((d) => d.id === id);
  const verdict = (r, id) => row(r, id)?.result || 'todo';
  const linkedFail = (r, eid) =>
    r.decisions.filter((d) => d.result === 'fail' && d.eids.includes(eid)).map((d) => d.id);
  function evidenceStatus(r, e) {
    const failures = linkedFail(r, e.id);
    const notes = [];
    if (failures.length) notes.push('已关联不符合项 ' + failures.join('、'));
    if (e.resolution) notes.push('补充材料 ' + e.resolution.support + '　' + e.resolution.reason);
    return notes.join('。') || (e.alerts.length ? '待核实' : '无自动提示');
  }
  const pendingSignals = (r) =>
    r.evidence.filter((e) => e.alerts.length && !e.resolution && !linkedFail(r, e.id).length);
  function analysis(r) {
    const entries = r.items.map((c) => ({ ...c, decision: row(r, c.id), result: verdict(r, c.id) }));
    const bins = Object.fromEntries(
      Object.keys(LABELS).map((k) => [k, entries.filter((x) => x.result === k).length])
    );
    const pending = pendingSignals(r);
    const unused = r.evidence.filter(
      (e) =>
        !r.decisions.some((d) => d.eids.includes(e.id)) &&
        !r.evidence.some((q) => q.resolution?.support === e.id || q.policyRef === e.id)
    );
    const count = r.items.length;
    const done = bins.ok + bins.fail + bins.na;
    const gaps = bins.unknown + bins.todo;
    const ready = count > 0 && !gaps && pending.length === 0 && bins.ok + bins.fail > 0;
    const checked = !!r.review && ready;
    const state = bins.fail ? 'fail' : !ready ? 'unknown' : checked ? 'ok' : 'review';
    const conclusion = {
      fail: '发现不符合项',
      unknown: '证据不足，暂不判定',
      review: '待独立复核',
      ok: '本次范围内符合',
    }[state];
    return { entries, bins, pending, unused, count, done, gaps, ready, checked, state, conclusion };
  }
  function newEvidenceIds(history, r) {
    const previous = new Set(history.flatMap((x) => x.evidence.map((e) => e.sha256)));
    return new Set(
      r.evidence.filter((e) => e.kind !== '独立基线判据' && !previous.has(e.sha256)).map((e) => e.id)
    );
  }
  function delta(history, r) {
    const prev = history.at(-1);
    if (!prev) return [];
    const usable = newEvidenceIds(history, r);
    return prev.decisions
      .filter((d) => d.result === 'fail')
      .map((d) => {
        const current = verdict(r, d.id);
        const unchanged = current === 'ok' && !row(r, d.id).eids.some((id) => usable.has(id));
        const state =
          current === 'fail'
            ? '仍不符合'
            : current === 'ok'
              ? unchanged
                ? '缺新证据'
                : r.review
                  ? '复测已关闭'
                  : '待复核关闭'
              : '待重新核对';
        return { id: d.id, title: prev.items.find((c) => c.id === d.id).title, state, unchanged };
      });
  }
  function verifyReview(r, history, rev) {
    record(rev, ['by', 'note', 'at']);
    str(rev.by, 150);
    str(rev.note, 1600);
    assert(iso(rev.at), '复核时间无效');
    assert(!same(rev.by, r.meta.assessor), '复核人与测评人不得同名');
    assert(analysis(r).ready, '请完成全部判定并处理证据提示');
    assert(
      !delta(history, r).some((x) => x.unchanged || x.state === '待重新核对'),
      '历史问题须有本轮新证据，不能直接改为不适用'
    );
  }
  function validate(data) {
    record(data, ['schema', 'rules', 'demo', 'rounds'], '工作档案格式不正确');
    assert(
      data.schema === FORMAT && data.rules === RULESET && typeof data.demo === 'boolean',
      '工作档案或规则集版本不兼容'
    );
    list(data.rounds, 30, 1);
    for (const [idx, r] of data.rounds.entries()) {
      record(r, ['meta', 'items', 'evidence', 'decisions', 'review', 'events']);
      validateMeta(r.meta);
      list(r.items, 100, 1);
      const builtin = CATALOG.filter((c) => r.meta.tracks.includes(c.track));
      assert(
        builtin.every((x, i) => eq(x, r.items[i])),
        '内置检查项不完整或与本版规则不一致'
      );
      for (const c of r.items.slice(builtin.length)) {
        record(c, ['id', 'title', 'criterion', 'hint', 'refs', 'optional', 'track']);
        assert(
          typeof c.id === 'string' &&
            c.id !== 'X-000' &&
            /^X-[0-9]{3}$/.test(c.id) &&
            r.meta.tracks.includes(c.track) &&
            typeof c.optional === 'boolean',
          '自定义检查项无效'
        );
        str(c.title, 120);
        str(c.criterion, 1200);
        str(c.hint, 500, false);
        ids(c.refs, r.meta.standards, STANDARDS.length);
      }
      assert(unique(r.items.map((x) => x.id)), '检查项编号重复');
      list(r.evidence, 200);
      list(r.decisions, 100);
      list(r.events, 1000);
      assert(unique(r.evidence.map((x) => x.sha256)) && unique(r.evidence.map((x) => x.id)), '存在重复证据');
      for (const e of r.evidence) validateEvidence(e, r);
      assert(unique(r.decisions.map((d) => d.id)), '同一检查项有多个判定');
      for (const d of r.decisions) validateDecision(d, r);
      for (const a of r.events) {
        record(a, ['at', 'text']);
        assert(iso(a.at), '记录时间格式错误');
        str(a.text, 350);
      }
      if (idx > 0) {
        const prev = data.rounds[idx - 1];
        assert(prev.review && eq(prev.items, r.items), '过往轮次未锁定或检查范围变化');
        for (const k of ['name', 'code', 'scope', 'exclusions', 'basis', 'tracks', 'standards'])
          assert(eq(prev.meta[k], r.meta[k]), '复测不能更换项目或评判依据');
        assert(r.meta.start >= prev.meta.end, '复测开始日应不早于上一轮结束日');
      }
      const history = data.rounds.slice(0, idx);
      if (r.review !== null) verifyReview(r, history, r.review);
      else if (idx > 0)
        assert(
          !delta(history, r).some((x) => x.unchanged || verdict(r, x.id) === 'na'),
          '复测关闭需要本轮新证据，不能将上轮问题直接改为不适用'
        );
    }
    return true;
  }
  function payloadForExport(data) {
    validate(data);
    const payload = JSON.stringify(data);
    // Preflight the *encoded envelope*, including escaped strings, before
    // adopting a change in the UI. The actual digest always occupies 64 bytes.
    const n = bytes(JSON.stringify({ format: FORMAT, sha256: '0'.repeat(64), payload })).length;
    assert(n <= 16 * 1024 * 1024, '本次操作会使档案超过 16 MiB，未保存本次改动。请先导出现有档案。');
    return payload;
  }
  async function seal(data) {
    const payload = payloadForExport(data);
    return JSON.stringify({ format: FORMAT, sha256: await hash(payload), payload });
  }
  async function load(content) {
    assert(bytes(content).length <= 16 * 1024 * 1024, '档案超过 16 MiB 上限');
    const x = Input.json(content, '无法解析档案 JSON');
    record(x, ['format', 'sha256', 'payload'], '请选择工作台导出的完整档案');
    assert(
      x.format === FORMAT &&
        hashOK(x.sha256) &&
        typeof x.payload === 'string' &&
        (await hash(x.payload)) === x.sha256,
      '档案摘要不匹配，已停止载入'
    );
    const data = Input.json(x.payload, '档案内容无法读取');
    validate(data);
    return data;
  }
  const addRound = (s, m) => {
    const r = s.rounds.at(-1);
    assert(r.review, '上一轮须已完成复核');
    const next = fresh(m, r.items);
    addEvent(next, '开始复测，上一轮证据和判定已封存');
    s.rounds.push(next);
    validate(s);
  };
  return {
    assert,
    object,
    filled,
    unique,
    hash,
    hashOK,
    bytes,
    eq,
    validateMeta,
    validateDecision,
    correctEvidence,
    validate,
    verifyReview,
    analysis,
    delta,
    newEvidenceIds,
    verdict,
    row,
    linkedFail,
    evidenceStatus,
    newCase,
    addRound,
    addEvent,
    payloadForExport,
    seal,
    load,
  };
})();

const Intake = (() => {
  const { assert, object, filled, unique } = Engine;
  function fields(row, allowed) {
    assert(
      object(row) && Object.keys(row).every((key) => allowed.includes(key)),
      '材料存在未知字段，请检查拼写和格式版本'
    );
  }
  const count = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1000000;
  const array = (a, limit = 20000) => Array.isArray(a) && a.length <= limit;
  const observed = (x) =>
    ['number', 'boolean', 'string'].includes(typeof x) &&
    (typeof x !== 'number' || Number.isFinite(x)) &&
    (typeof x !== 'string' || (filled(x) && x.length <= 200));
  function baseline(doc, rows = null) {
    const a = doc.records;
    assert(
      array(a, 2000) &&
        a.length &&
        a.every((q) => object(q) && typeof q.id === 'string' && /^[\w.-]{1,48}$/.test(q.id)) &&
        unique(a.map((q) => q.id)),
      '基线记录为空、过多、编号重复或格式不正确'
    );
    let ok = 0,
      missing = 0,
      mismatch = [];
    const details = [];
    for (const q of a) {
      const op = q.op === undefined ? 'eq' : q.op;
      assert(
        ['eq', 'gte', 'lte'].includes(op) &&
          observed(q.expected) &&
          (op === 'eq' || typeof q.expected === 'number'),
        '基线预期值须明确，数值比较仅接受数字'
      );
      let state;
      if (q.observed === null || !Object.hasOwn(q, 'observed')) {
        missing++;
        state = '缺实测值';
      } else {
        assert(observed(q.observed) && typeof q.expected === typeof q.observed, '基线预期与实际值类型不同');
        const consistent =
          op === 'eq'
            ? q.observed === q.expected
            : op === 'gte'
              ? q.observed >= q.expected
              : q.observed <= q.expected;
        if (consistent) {
          ok++;
          state = '一致';
        } else {
          mismatch.push(q.id);
          state = '偏差';
        }
      }
      if (rows) rows.push({ id: q.id, op, state });
      if (details.length < 10 && state !== '一致') details.push(q.id + ' ' + state);
    }
    const alerts = [];
    if (mismatch.length) alerts.push('有 ' + mismatch.length + ' 个基线偏差，需人工核对。');
    if (missing) alerts.push('有 ' + missing + ' 项缺少实测值。');
    return {
      kind: '基线对照',
      track: 'BL',
      summary:
        '按材料声明的项目判据比对 ' +
        a.length +
        ' 项，一致 ' +
        ok +
        '，偏差 ' +
        mismatch.length +
        '，缺失 ' +
        missing +
        '。' +
        (details.length ? '例外记录（最多 10 项）为 ' + details.join('、') + '。' : '') +
        '未连接被测系统。',
      alerts,
    };
  }
  function blackbox(d) {
    for (const key of ['planned', 'executed', 'openFindings', 'disputed'])
      assert(count(d[key]), '黑盒汇总数量缺失或超界');
    assert(d.planned > 0 && d.executed <= d.planned, '实际执行数量不得超过有效计划数量');
    const alerts = [];
    if (d.planned !== d.executed) alerts.push('计划内还有 ' + (d.planned - d.executed) + ' 项未执行。');
    if (d.openFindings || d.disputed) alerts.push('存在未关闭问题或待确认记录。');
    return {
      kind: '授权黑盒汇总',
      track: 'BB',
      summary:
        '已有报告记录完成 ' +
        d.executed +
        ' / ' +
        d.planned +
        ' 项，未关闭 ' +
        d.openFindings +
        '，待确认 ' +
        d.disputed +
        '。数量仅来自导入材料。',
      alerts,
    };
  }
  function coverage(doc) {
    const rows = doc.records;
    assert(
      array(rows, 2000) &&
        rows.length &&
        rows.every((q) => object(q) && typeof q.id === 'string' && /^[\w.-]{1,48}$/.test(q.id)) &&
        unique(rows.map((row) => row.id)),
      '覆盖清单须有 1 至 2,000 个不同的项目编号'
    );
    const summary = { planned: rows.length, executed: 0, openFindings: 0, disputed: 0 };
    const states = { done: 0, partial: 0, blocked: 0, skipped: 0 };
    for (const q of rows) {
      assert(
        typeof q.status === 'string' &&
          Object.hasOwn(states, q.status) &&
          count(q.openFindings) &&
          count(q.disputed),
        '覆盖清单中存在未知状态或无效计数'
      );
      states[q.status]++;
      if (q.status === 'done') summary.executed++;
      summary.openFindings += q.openFindings;
      summary.disputed += q.disputed;
    }
    const facts = blackbox(summary);
    const ids = rows
      .filter((q) => q.status !== 'done' || q.openFindings || q.disputed)
      .slice(0, 10)
      .map((q) => q.id);
    facts.kind = '授权黑盒覆盖清单';
    facts.summary +=
      '部分执行 ' +
      states.partial +
      '，受阻 ' +
      states.blocked +
      '，跳过 ' +
      states.skipped +
      '。' +
      (ids.length ? '待核编号（最多 10 项）为 ' + ids.join('、') + '。' : '');
    return facts;
  }
  function sarif(d) {
    assert(
      d.version === '2.1.0' && array(d.runs, 100) && d.runs.length,
      '仅支持有有效运行记录的 SARIF 2.1.0'
    );
    const levels = { error: 0, warning: 0, note: 0, none: 0, unspecified: 0 };
    let total = 0,
      incomplete = 0;
    for (const r of d.runs) {
      assert(filled(r?.tool?.driver?.name), '缺少 SARIF 工具名称');
      if (r.results === undefined || r.results === null) {
        incomplete++;
        continue;
      }
      assert(array(r.results), '结果数量超限或格式不正确');
      if (
        !Array.isArray(r.invocations) ||
        !r.invocations.length ||
        r.invocations.some((i) => i?.executionSuccessful !== true)
      )
        incomplete++;
      for (const x of r.results) {
        assert(
          object(x) &&
            object(x.message) &&
            (filled(x.message.text) || filled(x.message.id) || filled(x.message.markdown)),
          'SARIF 结果缺少有效消息'
        );
        const k = x.level === undefined ? 'unspecified' : x.level;
        assert(typeof k === 'string' && Object.hasOwn(levels, k), 'SARIF 结果级别无效');
        levels[k]++;
        total++;
      }
    }
    const alerts = [];
    if (total)
      alerts.push('导入了 ' + total + ' 条原始提示，须核对人工裁定。工具级别不会直接转成问题优先级。');
    if (incomplete) alerts.push('有 ' + incomplete + ' 次运行缺少完整结果或成功标记。');
    return {
      kind: 'SARIF 2.1.0',
      track: 'CR',
      summary:
        d.runs.length +
        ' 次运行，' +
        total +
        ' 条提示。error ' +
        levels.error +
        '，warning ' +
        levels.warning +
        '，note ' +
        levels.note +
        '，none ' +
        levels.none +
        '，未标注 ' +
        levels.unspecified +
        '。不保留代码、路径和消息文本。',
      alerts,
    };
  }
  function sbom(d) {
    const cycl = d.bomFormat === 'CycloneDX';
    const ver = cycl ? d.specVersion : d.spdxVersion;
    assert(
      cycl ? ['1.4', '1.5', '1.6', '1.7'].includes(ver) : ['SPDX-2.2', 'SPDX-2.3'].includes(ver),
      '此版本的组件清单暂不支持'
    );
    const a = cycl ? d.components : d.packages;
    assert(array(a), '组件清单缺失或条目过多');
    let noName = 0,
      noVer = 0,
      noLic = 0;
    const known = (x) => filled(x) && !['NOASSERTION', 'NONE'].includes(x.trim().toUpperCase());
    for (const p of a) {
      assert(object(p), '无效组件条目');
      if (!known(p.name)) noName++;
      if (!known(cycl ? p.version : p.versionInfo)) noVer++;
      const lic = cycl
        ? Array.isArray(p.licenses) &&
          p.licenses.some((l) => known(l?.license?.id) || known(l?.license?.name) || known(l?.expression))
        : known(p.licenseDeclared) || known(p.licenseConcluded);
      if (!lic) noLic++;
    }
    const alerts = [];
    if (!a.length || noName || noVer || noLic)
      alerts.push('顶层组件为空或存在关键字段缺失，请复核原始清单。');
    if (cycl && a.some((p) => Array.isArray(p.components) && p.components.length))
      alerts.push('存在未统计的嵌套组件。');
    return {
      kind: cycl ? 'CycloneDX ' + ver : ver,
      track: 'CR',
      summary:
        '顶层组件记录 ' +
        a.length +
        ' 条，缺名称 ' +
        noName +
        '，缺版本 ' +
        noVer +
        '，未见明确许可字段 ' +
        noLic +
        '。仅核对字段，不判定许可或组件安全。',
      alerts,
    };
  }
  function structured(doc, version) {
    assert(object(doc), '仅接受 JSON 对象');
    const signals = [
      doc.format === 'eft.baseline/1',
      doc.format === 'eft.blackbox/1' || doc.format === 'eft.coverage/1',
      Object.hasOwn(doc, 'runs'),
      doc.bomFormat === 'CycloneDX',
      Object.hasOwn(doc, 'spdxVersion'),
    ];
    assert(signals.filter(Boolean).length === 1, '材料类型未知或有歧义。可选择仅登记指纹，手工填写观察。');
    if (signals[0] || signals[1])
      assert(filled(doc.sampleVersion) && doc.sampleVersion === version, '导入材料的样品版本与项目不一致');
    if (signals[0] || doc.format === 'eft.coverage/1') {
      fields(doc, ['format', 'sampleVersion', 'records']);
      assert(array(doc.records, 2000), '请提供不超过 2,000 行的记录');
      for (const q of doc.records)
        fields(
          q,
          signals[0] ? ['id', 'expected', 'op', 'observed'] : ['id', 'status', 'openFindings', 'disputed']
        );
      return signals[0] ? baseline(doc) : coverage(doc);
    }
    if (signals[1]) {
      fields(doc, ['format', 'sampleVersion', 'planned', 'executed', 'openFindings', 'disputed']);
      return blackbox(doc);
    }
    if (signals[2]) return sarif(doc);
    return sbom(doc);
  }
  async function inspect(file, mode, version) {
    assert(file && file.size > 0 && file.size <= 64 * 1024 * 1024, '文件须非空且不超过 64 MiB');
    const parse = mode !== 'fingerprint' && (mode === 'parse' || /\.(sarif|json|csv)$/i.test(file.name));
    assert(!parse || file.size <= 8 * 1024 * 1024, '结构化材料上限为 8 MiB，也可只登记指纹');
    const body = await file.arrayBuffer();
    assert(body.byteLength === file.size, '读取时文件发生变化，请重新核对');
    let facts = {
      kind: '文件指纹',
      track: 'ALL',
      summary: '仅记录文件大小和 SHA-256，内容及其适用性需人工查验。',
      alerts: [],
    };
    if (parse) {
      const doc = Input.document(body, file.name, 'coverage');
      facts = structured(doc, version);
    }
    return { ...facts, bytes: body.byteLength, sha256: await Engine.hash(body) };
  }
  return { structured, inspect, baseline, fields };
})();

const Plans = (() => {
  const policy = 'eft.plan/1';
  function fromRound(r) {
    return {
      format: policy,
      rules: RULESET,
      tracks: COPY(r.meta.tracks),
      standards: COPY(r.meta.standards),
      extra: COPY(r.items.filter((x) => x.id.startsWith('X-'))),
    };
  }
  function read(text) {
    Engine.assert(Engine.bytes(text).length <= 1024 * 1024, '判据模板不能超过 1 MiB');
    const p = Input.json(text, '无法读取判据模板 JSON');
    Engine.assert(
      Engine.object(p) &&
        Object.keys(p).length === 5 &&
        p.format === policy &&
        p.rules === RULESET &&
        Array.isArray(p.extra) &&
        p.extra.length <= 100 &&
        p.extra.every((x) => typeof x?.id === 'string' && /^X-[0-9]{3}$/.test(x.id)),
      '判据模板的格式或版本不匹配'
    );
    const temp = Engine.newCase({
      name: '模板',
      code: 'TEST',
      env: '模板',
      assessor: '模板',
      authority: '模板',
      version: '模板',
      basis: '模板',
      scope: '模板',
      exclusions: '模板',
      start: '2026-01-01',
      end: '2026-01-01',
      standards: p.standards,
      tracks: p.tracks,
    });
    temp.rounds[0].items.push(...p.extra);
    Engine.validate(temp);
    return p;
  }
  return { fromRound, read };
})();
const BaselinePair = (() => {
  const { assert, object, unique, hash } = Engine;
  async function read(file, role) {
    assert(file && file.size > 0 && file.size <= 8388608, '请选择两份非空 JSON 或 CSV，每份不超过 8 MiB');
    const bytes = await file.arrayBuffer();
    assert(bytes.byteLength === file.size, '读取时文件发生变化');
    const data = Input.document(bytes, file.name, role);
    assert(
      object(data) && Array.isArray(data.records) && data.records.length <= 2000,
      '基线文件的 records 字段无效或超过 2,000 条'
    );
    Intake.fields(
      data,
      role === 'policy'
        ? ['format', 'policyId', 'records']
        : ['format', 'policyId', 'sampleVersion', 'records']
    );
    for (const q of data.records)
      Intake.fields(q, role === 'policy' ? ['id', 'op', 'expected'] : ['id', 'observed']);
    const ids = data.records.map((x) => x?.id);
    assert(
      unique(ids) && ids.every((x) => typeof x === 'string' && /^[A-Za-z0-9_.-]{1,48}$/.test(x)),
      '基线记录的编号重复或格式错误'
    );
    return { data, bytes: file.size, sha256: await hash(bytes) };
  }
  async function compare(policyFile, observedFile, version) {
    const policy = await read(policyFile, 'policy'),
      evidence = await read(observedFile, 'observed'),
      p = policy.data,
      d = evidence.data;
    assert(
      p.format === 'eft.policy/1' && d.format === 'eft.observed/1',
      '请选择正确顺序的判据文件和实测文件'
    );
    assert(
      typeof p.policyId === 'string' &&
        /^[A-Za-z0-9_.-]{1,64}$/.test(p.policyId) &&
        d.policyId === p.policyId,
      '两份材料的判据版本号不一致'
    );
    assert(d.sampleVersion === version, '实测文件的样品版本与当前项目不同');
    assert(
      p.records.length &&
        p.records.every((x) => !Object.hasOwn(x, 'observed')) &&
        d.records.every((x) => !Object.hasOwn(x, 'expected') && !Object.hasOwn(x, 'op')),
      '判据和实测字段应分别提供'
    );
    const measured = new Map(d.records.map((x) => [x.id, x.observed]));
    const combined = p.records.map((x) => {
      const observed = measured.get(x.id) ?? null;
      measured.delete(x.id);
      return { id: x.id, expected: x.expected, op: x.op, observed };
    });
    const rows = [];
    const result = Intake.baseline({ records: combined }, rows);
    for (const id of measured.keys()) rows.push({ id, op: '', state: '计划外' });
    if (measured.size)
      result.alerts.push('实测文件额外包含 ' + measured.size + ' 条计划外记录，未纳入一致性计数。');
    const baseline = {
      sha256: policy.sha256,
      bytes: policy.bytes,
      kind: '独立基线判据',
      track: 'BL',
      alerts: [],
      summary: '判据标识 ' + p.policyId + '，列出 ' + p.records.length + ' 项要求。批准状态需核对原件。',
    };
    const compared = { ...result, kind: '双文件基线核对', sha256: evidence.sha256, bytes: evidence.bytes };
    return { baseline, compared, rows };
  }
  return { compare };
})();

// Optional archive confidentiality, using only the browser's Web Crypto implementation.
// Revision 1 fixes the algorithms and parameters. Authentication is not a digital signature.
const Vault = (() => {
  const format = 'envfreept.sealed/1',
    alg = { name: 'AES-GCM', length: 256 };
  const encode = (b) => {
    let text = '';
    for (let i = 0; i < b.length; i += 24576) text += btoa(String.fromCharCode(...b.subarray(i, i + 24576)));
    return text;
  };
  const decode = (t, min, max) => {
    Engine.assert(typeof t === 'string' && t.length <= Math.ceil(max / 3) * 4, '加密档案字段长度有误');
    let b;
    try {
      b = atob(t);
    } catch {
      throw Error('加密档案编码有误');
    }
    Engine.assert(b.length >= min && b.length <= max, '加密档案字段长度有误');
    const a = new Uint8Array(b.length);
    for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i);
    return a;
  };
  async function derive(password, salt, usage) {
    const raw = Engine.bytes(password);
    try {
      const source = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
      return await crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
        source,
        alg,
        false,
        [usage]
      );
    } finally {
      raw.fill(0);
    }
  }
  const settings = (iv) => ({ name: 'AES-GCM', iv, additionalData: Engine.bytes(format), tagLength: 128 });
  async function save(data, password) {
    Engine.assert(
      typeof password === 'string' && password.trim().length >= 12 && password.length <= 256,
      '请使用至少 12 个字符的长口令'
    );
    const blob = await Engine.seal(data);
    const salt = crypto.getRandomValues(new Uint8Array(16)),
      iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await derive(password, salt, 'encrypt');
    const plaintext = Engine.bytes(blob);
    try {
      const ciphertext = new Uint8Array(await crypto.subtle.encrypt(settings(iv), key, plaintext));
      return JSON.stringify({ format, salt: encode(salt), iv: encode(iv), ciphertext: encode(ciphertext) });
    } finally {
      plaintext.fill(0);
    }
  }
  async function open(packet, password) {
    Engine.assert(
      Engine.object(packet) && packet.format === format && Object.keys(packet).length === 4,
      '不支持该加密档案版本'
    );
    const salt = decode(packet.salt, 16, 16),
      iv = decode(packet.iv, 12, 12),
      ct = decode(packet.ciphertext, 17, 16 * 1024 * 1024 + 16);
    const key = await derive(password, salt, 'decrypt');
    let plaintext;
    try {
      plaintext = new Uint8Array(await crypto.subtle.decrypt(settings(iv), key, ct));
    } catch {
      throw Error('口令不匹配或档案完整性校验失败，未更改当前项目。');
    }
    try {
      return await Engine.load(new TextDecoder('utf-8', { fatal: true }).decode(plaintext));
    } finally {
      plaintext.fill(0);
    }
  }
  return { format, save, open };
})();

// Independent, read-only inventory check. Names and file contents are not returned.
async function compareOriginals(round, files, progress = () => {}) {
  Engine.assert(files.length && files.length <= 250, '一次请选择 1 至 250 份材料');
  Engine.assert(
    files.reduce((n, f) => n + f.size, 0) <= 512 * 1024 * 1024,
    '一次选择的材料总量不能超过 512 MiB'
  );
  const found = new Map(),
    sizes = new Set(round.evidence.map((e) => e.bytes)),
    known = new Set(round.evidence.map((e) => e.sha256));
  let unreadable = 0,
    unknown = 0,
    repeated = 0;
  for (const [i, file] of Array.from(files).entries()) {
    progress(i + 1, files.length);
    if (!sizes.has(file.size)) {
      unknown++;
      continue;
    }
    try {
      const h = (await Intake.inspect(file, 'fingerprint', '')).sha256;
      if (!known.has(h)) {
        unknown++;
        continue;
      }
      if (found.has(h)) repeated++;
      found.set(h, true);
    } catch {
      unreadable++;
    }
  }
  const rows = round.evidence.map((e) => ({ id: e.id, matched: found.has(e.sha256) }));
  return {
    format: 'eft.inventory/1',
    roundDigest: await Engine.hash(JSON.stringify(round)),
    at: now(),
    selected: files.length,
    matched: found.size,
    missing: rows.filter((r) => !r.matched).length,
    unreadable,
    unknown,
    repeated,
    rows,
  };
}
