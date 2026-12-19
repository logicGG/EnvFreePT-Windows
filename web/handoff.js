'use strict';
// A handoff is reproducible from the reviewed history, including its key order.
// It carries no archive, password or originals. It is not a signature.
const Handoff = (() => {
  const { assert, hash, bytes } = Engine;
  const max = 64 * 1024 * 1024;
  const format = 'envfreept.handoff/1';
  const filename = 'manifest.json';
  const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  const jsonBytes = (doc) => bytes(JSON.stringify(doc, null, 2) + '\n');
  const stamp = (s) =>
    typeof s === 'string' &&
    s.length === 24 &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString() === s;
  function getRound(project, idx, reviewed) {
    Engine.validate(project);
    assert(Number.isInteger(idx) && idx >= 0 && idx < project.rounds.length, '请选择有效轮次');
    const round = project.rounds[idx];
    if (reviewed) assert(Engine.analysis(round).checked, '仅已复核锁定的轮次可以生成或核对交接包');
    return round;
  }
  async function proof(project, idx) {
    const r = getRound(project, idx, false);
    const { schema, rules, demo } = project;
    const historical = { schema, rules, demo, rounds: project.rounds.slice(0, idx + 1) };
    return {
      roundDigest: await hash(JSON.stringify(r)),
      historyDigest: await hash(JSON.stringify(historical)),
    };
  }
  function verifiedInventory(r, roundDigest, at) {
    return {
      format: 'eft.inventory/1',
      roundDigest,
      at,
      selected: r.evidence.length,
      matched: r.evidence.length,
      missing: 0,
      unreadable: 0,
      unknown: 0,
      repeated: 0,
      rows: r.evidence.map((e) => ({ id: e.id, matched: true })),
    };
  }
  async function render(project, idx, generatedAt, inventory, context) {
    const r = getRound(project, idx, true);
    assert(stamp(generatedAt) && stamp(inventory.at), '无效的交接时间');
    assert(
      Engine.eq(inventory, verifiedInventory(r, context.roundDigest, inventory.at)),
      '交接前须匹配本轮全部原件，且没有重复、额外或不可读的文件'
    );
    const files = {
      'report.html': bytes(await Report.html(project, idx, false, generatedAt, context)),
      'record.docx': Office.docx(project, idx, context),
      'ledger.xlsx': Office.workbook(project, idx, context),
      'inventory.json': jsonBytes(inventory),
    };
    const entries = [];
    for (const [name, content] of Object.entries(files)) {
      entries.push({ name, bytes: content.byteLength, sha256: await hash(content) });
    }
    const manifest = {
      format,
      version: VERSION,
      rules: project.rules,
      round: idx + 1,
      demo: project.demo,
      state: Engine.analysis(r).state,
      generatedAt,
      checkedAt: inventory.at,
      ...context,
      files: entries,
    };
    const content = Office.zip({ [filename]: jsonBytes(manifest), ...files });
    assert(content.length <= max, '交接包超过 64 MiB，请改为分别导出并核对');
    return { content, manifest, sha256: await hash(content) };
  }
  async function create(project, idx, originals, progress) {
    const r = getRound(project, idx, true);
    const inventory = await compareOriginals(r, Array.from(originals), progress);
    assert(
      !inventory.missing && !inventory.unreadable && !inventory.repeated && !inventory.unknown,
      '核对未通过。缺失 ' +
        inventory.missing +
        '，额外 ' +
        inventory.unknown +
        '，重复 ' +
        inventory.repeated +
        '，读取失败 ' +
        inventory.unreadable +
        '。请重新选择本轮原件。'
    );
    return render(project, idx, now(), inventory, await proof(project, idx));
  }

  // Read only the small, uncompressed manifest prefix. Never extract ZIP
  // members or run the submitted reports. Recreate and compare the ENTIRE ZIP.
  function readManifest(data) {
    const bad = '请选择此版工作台原样导出的交接 ZIP，勿解压后重新压缩。';
    assert(data instanceof Uint8Array && data.length > 64 && data.length <= max, bad);
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    assert(v.getUint32(0, true) === 0x04034b50 && v.getUint16(8, true) === 0, bad);
    const size = v.getUint32(18, true),
      len = v.getUint16(26, true);
    const pos = 30 + filename.length;
    assert(
      len === filename.length &&
        v.getUint16(28, true) === 0 &&
        size <= 8192 &&
        size > 0 &&
        pos + size < data.length,
      bad
    );
    assert(sameBytes(data.subarray(30, pos), bytes(filename)), bad);
    const m = Input.json(Input.text(data.subarray(pos, pos + size)), bad);
    assert(
      m?.format === format && m.version === VERSION && m.rules === RULESET,
      '交接格式、工具或规则集版本不匹配，请用生成时的版本核对'
    );
    return m;
  }
  async function verify(project, idx, data) {
    const r = getRound(project, idx, true),
      manifest = readManifest(data);
    const context = await proof(project, idx);
    assert(
      manifest.round === idx + 1 &&
        manifest.roundDigest === context.roundDigest &&
        manifest.historyDigest === context.historyDigest,
      '所选档案、轮次或历史记录与交接包不一致'
    );
    const inventory = verifiedInventory(r, context.roundDigest, manifest.checkedAt);
    const expected = await render(project, idx, manifest.generatedAt, inventory, context);
    assert(sameBytes(data, expected.content), '交接包与本轮重新生成的报告不一致，请核对原始文件或交接记录');
    return { manifest: expected.manifest, sha256: expected.sha256 };
  }
  return { proof, create, verify, max };
})();
