'use strict';
// One explicitly chosen folder, one project per session, two rotating copies.
// No directory enumeration, stored credentials, localStorage, or server API.
const Recovery = (() => {
  const { assert, hash } = Engine;
  const conflict = '恢复副本在工作台外发生了更改，已停止写入。请手动导出并核对目录。';
  const stamp = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  function checkPassword(password) {
    assert(
      typeof password === 'string' && password.trim().length >= 12 && password.length <= 256,
      '请使用至少 12 个字符的长口令'
    );
  }
  async function agrees(file, mark) {
    return file.size === mark.bytes && (await hash(await file.arrayBuffer())) === mark.sha256;
  }
  async function write(directory, name, packet, previous, live) {
    const bytes = Engine.bytes(packet);
    const mark = { bytes: bytes.length, sha256: await hash(bytes) };
    let handle;
    try {
      handle = await directory.getFileHandle(name);
      assert(previous && (await agrees(await handle.getFile(), previous)), conflict);
    } catch (err) {
      if (err.name !== 'NotFoundError') throw err;
      assert(!previous, conflict);
      if (!live()) return null;
      handle = await directory.getFileHandle(name, { create: true });
      assert((await handle.getFile()).size === 0, conflict);
    }
    if (!live()) return null;
    const writer = await handle.createWritable();
    try {
      if (!live()) {
        await writer.abort();
        return null;
      }
      await writer.write(bytes);
      if (!live()) {
        await writer.abort();
        return null;
      }
      await writer.close();
    } catch (err) {
      try {
        await writer.abort();
      } catch {}
      throw err;
    }
    assert(await agrees(await handle.getFile(), mark), '恢复副本回读失败。请手动导出并检查剩余空间。');
    return mark;
  }
  function start(directory, password, onStatus = () => {}, delay = 1500) {
    checkPassword(password);
    assert(directory?.kind === 'directory', '请先选择恢复目录');
    const id = stamp();
    const slots = ['A', 'B'].map((s) => ({
      name: 'EnvFreePT-' + id + '-' + s + '.locked.eft.json',
      mark: null,
    }));
    let requested = 0,
      confirmed = 0,
      stored = 0,
      latest = null,
      running = null,
      timeout = null,
      active = true;
    let info = { state: 'idle', at: null, name: '', error: '' };
    const publish = (state, patch = {}) => {
      info = { ...info, ...patch, state };
      onStatus({ ...info });
    };
    function stop(message = '') {
      if (!active) return;
      active = false;
      clearTimeout(timeout);
      password = '';
      directory = null;
      latest = null;
      publish(message ? 'failed' : 'stopped', { error: message });
    }
    function schedule(snapshot) {
      assert(active, '恢复功能已停止');
      latest = snapshot;
      requested++;
      if (running) return;
      publish('queued');
      clearTimeout(timeout);
      timeout = setTimeout(() => flush().catch(() => {}), delay);
    }
    async function processPending() {
      while (active && confirmed < requested) {
        const sequence = requested,
          snapshot = latest,
          slot = slots[stored % 2];
        publish('writing');
        const packet = await Vault.save(snapshot, password);
        if (!active) return;
        const mark = await write(directory, slot.name, packet, slot.mark, () => active);
        if (!active || !mark) return;
        slot.mark = mark;
        stored++;
        confirmed = sequence;
        if (confirmed === requested) latest = null;
        publish(confirmed === requested ? 'saved' : 'queued', { name: slot.name, at: now() });
      }
    }
    function flush() {
      if (!active) return Promise.reject(new Error('恢复功能已停止'));
      clearTimeout(timeout);
      if (!running)
        running = processPending()
          .catch((err) => {
            if (!active) return;
            const message =
              err.message === conflict
                ? conflict
                : '恢复副本保存失败，已停止自动写入。请手动导出，检查权限和磁盘空间。';
            stop(message);
            throw new Error(message);
          })
          .finally(() => {
            running = null;
          });
      return running;
    }
    return {
      schedule,
      flush,
      stop,
      get active() {
        return active;
      },
      get status() {
        return { ...info };
      },
    };
  }
  return { checkPassword, start };
})();
