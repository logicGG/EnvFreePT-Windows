'use strict';
// Presentation adapter for replaceable browser capabilities. The domain
// modules are tested without a DOM and receive no browser globals from here.
function workspaceTools({ modal, btn, alert, notify, password, state, saveFile, dateStamp }) {
  let recovery = null;
  const labels = {
    idle: '准备加密',
    queued: '待保存副本',
    writing: '正在保护',
    saved: '副本已核对',
    failed: '副本未保存',
    stopped: '加密备份',
  };
  const backupLabel = () => labels[recovery?.status.state] || '加密备份';
  function status() {
    const flag = document.getElementById('backup-chip');
    if (flag) {
      flag.dataset.state = recovery?.status.state || 'idle';
      flag.querySelector('span').textContent = backupLabel();
    }
  }
  function reset() {
    recovery?.stop();
    recovery = null;
    status();
  }
  function changed(data) {
    if (recovery?.active) recovery.schedule(data);
  }
  function backup() {
    const current = recovery?.status;
    const explanation =
      '<p class="muted">加密副本保留已提交到工作台的各轮记录，不包含原始文件或正在输入的表单。操作完成后仍应另存档案。关闭页面或切换项目后需重新开启。</p>';
    if (recovery?.active) {
      const last = current.at ? new Date(current.at).toLocaleString('zh-CN') : '尚未写入';
      modal(
        '加密恢复副本',
        `${alert('当前项目会在选定目录内轮换写入 A、B 两份加密档案。可从“打开档案”恢复最后修改的一份。')}
      <div class="digest"><small>最近成功写入并回读　${esc(last)}</small><code>${esc(current.name || '正在准备')}</code></div>
      <p class="backup-info">停止后不会删除之前的文件。请按项目的资料管理要求妥善保管或清理。</p>
      ${explanation}<div class="actions backup-controls">${btn('backup-stop', '停止备份', 'close')}${btn('save', '另存档案', 'down')}</div>`,
        '立即保存',
        async () => {
          if (!recovery.active) throw Error('请重新开启备份。');
          recovery.schedule(state().project);
          await recovery.flush();
          notify('已回读并核对加密副本。');
        }
      );
      return;
    }
    const error = current?.error ? alert(esc(current.error), 'warn') : '';
    if (typeof window.showDirectoryPicker !== 'function') {
      modal(
        '本机数据保护',
        error +
          alert('当前浏览器不支持选择恢复目录。请用 Ctrl / ⌘ + S 定期导出加密档案。', 'warn') +
          explanation +
          '<div class="actions backup-controls">' +
          btn('save', '导出档案', 'down', 'primary') +
          '</div>'
      );
      return;
    }
    modal(
      '开启加密恢复副本',
      `${error}${alert('选择一个获准写入的本地目录。每次保存判定或登记材料后，将在这里轮换写入 A、B 两份加密档案。')}
      <div class="fields">${password('设置恢复口令', 'password')}${password('确认恢复口令', 'confirmPassword')}</div>
      <p class="backup-info">至少 12 个字符。口令只在本次页面会话中使用，丢失后不能恢复。打开最近的 .locked.eft.json 即可继续。</p>
      ${explanation}`,
      '选择目录并开启',
      async (fd) => {
        const secret = fd.get('password');
        Recovery.checkPassword(secret);
        Engine.assert(secret === fd.get('confirmPassword'), '两次口令不一致');
        let directory;
        try {
          directory = await window.showDirectoryPicker({ id: 'envfreept-recovery', mode: 'readwrite' });
        } catch (e) {
          throw new Error(
            e.name === 'AbortError' ? '已取消选择，尚未开始备份。' : '目录访问失败，请改用手动导出。'
          );
        }
        recovery = Recovery.start(directory, secret, (info) => {
          status();
          if (info.state === 'failed') notify(info.error, true);
        });
        changed(state().project);
        await recovery.flush();
        notify('加密恢复已开启，首份副本已写入并回读。');
      }
    );
  }
  function handoff(create) {
    const { project, idx } = state();
    const r = project.rounds[idx];
    Engine.assert(Engine.analysis(r).checked, '请先完成复核并锁定本轮。');
    const description = create
      ? '重新选择本轮全部 ' +
        r.evidence.length +
        ' 份原件。只在文件逐一匹配且没有额外文件时导出。ZIP 内含明文报告、台账和校验清单，不含原件和项目档案。'
      : '请选择原样保存的交接 ZIP。程序会从当前档案和轮次重新生成整包并核对字节，不会运行包内文件。请使用生成时相同的版本。';
    const prompt = create ? '选择本轮所有原件' : '选择交接 ZIP';
    modal(
      create ? '导出复核交接包' : '核对复核交接包',
      `${alert(description, create ? 'warn' : 'info')}
      <h3>${esc(r.meta.name)}　·　第 ${idx + 1} 轮</h3>
      <p class="muted">版本 ${esc(r.meta.version)}　 /　${esc(Engine.analysis(r).conclusion)}</p>
      <label class="field"><span>${prompt}</span><input name="handoff" type="file" ${create ? 'multiple' : 'accept=".zip"'} required></label>
      <p class="mini" id="handoff-progress" role="status">${create ? '每次至多 250 份，总计不超过 512 MiB。' : '仅接受工作台生成的 ZIP，最大 64 MiB。'}</p>`,
      create ? '核对并导出 ZIP' : '逐字节核对',
      async (fd) => {
        const node = document.getElementById('handoff-progress');
        const list = fd.getAll('handoff');
        let result;
        if (create) {
          result = await Handoff.create(
            project,
            idx,
            list,
            (i, n) => (node.textContent = '正在核对原件 ' + i + ' / ' + n)
          );
          const label = project.demo ? 'demo-' : '';
          saveFile(
            'EnvFreePT-' + label + 'R' + (idx + 1) + '-handoff-' + dateStamp() + '.zip',
            result.content,
            'application/zip'
          );
        } else {
          Engine.assert(
            list.length === 1 && list[0].size > 0 && list[0].size <= Handoff.max,
            '请选择不超过 64 MiB 的交接包'
          );
          node.textContent = '正在重新生成并核对本轮记录…';
          result = await Handoff.verify(project, idx, new Uint8Array(await list[0].arrayBuffer()));
        }
        const { manifest, sha256 } = result;
        modal(
          create ? '交接包已生成' : '核对一致',
          `${alert(create ? '已请求下载。请确认文件已保存，并通过独立渠道记录或传递整包摘要。' : '交接包与当前档案的本轮及此前记录逐字节一致。')}
          <div class="digest"><small>整包 SHA-256</small><code>${sha256}</code></div>
          <p class="backup-info">第 ${manifest.round} 轮　 /　核对 ${r.evidence.length} 份原件的记录　 /　${esc(manifest.generatedAt)}</p>
          ${manifest.files.map((f) => `<div class="sample"><strong>${esc(f.name)}</strong><span>${f.bytes.toLocaleString('zh-CN')} 字节</span></div>`).join('')}
          <p class="muted">一致性核对不能证明来源、签发身份或测评充分性。每次交接仍须核对受控原件与审批手续。</p>`
        );
      }
    );
  }
  return {
    status,
    reset,
    changed,
    commands: {
      backup,
      'backup-stop': () => {
        reset();
        backup();
      },
      deliver: () => handoff(true),
      'verify-delivery': () => handoff(false),
    },
  };
}
