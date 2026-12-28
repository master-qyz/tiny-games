// 存档写成文件。只用 node 自带的 fs，不碰 Electron，所以测试里能直接跑。
//
//   存档目录/<键>.json        最新的一份
//   存档目录/<键>.json.bak    上一份      每隔两分钟往后挪一次，防的是断电、硬盘坏道
//   存档目录/<键>.json.bak2   再上一份
//   存档目录/<键>.json.broken-时间   读不出来的那份，留着查原因，最多留三份
//
// 游戏自己还有一份 “键-bak” 的备份，防的是游戏写错；这里防的是文件坏掉，两层互不相干。
// 云存档只收 *.json，所以备份都不以 .json 结尾。
const fs = require('node:fs'), path = require('node:path');

const GAP = 120e3, BAKS = ['.bak', '.bak2'], JUNK = 3, RETRY = 5; // 备份隔多少毫秒挪一次；坏文件最多留几份；改名被占用时试几次
/** 是一份完整的 JSON 才算数：断电写一半、整个文件全是 0、空文件，都过不了这一关 */
const whole = (t) => { try { return JSON.parse(t) !== null; } catch { return false; } };
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); // 同步等一小会儿：存档是同步的，不能用定时器

/** 打开一个目录。io、now 只给测试用（模拟断电、磁盘满、时间过去） */
exports.open = (dir, { io = fs, now = Date.now } = {}) => {
  const last = new Map();                                                          // 每个键上次挪备份是什么时候
  const file = (k) => path.join(dir, String(k).replace(/[^\w-]/g, '_') + '.json');  // 键名里的斜杠和点出不了这个目录
  /** 没有这个文件 → null；有但读不出来（被占用，试几次还不行）→ 空串，按坏了算 */
  const get = (p) => { for (let i = 1; ; i++) try { return io.readFileSync(p, 'utf8'); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; if (i >= RETRY) return ''; nap(20 * i); } };
  const rm = (p) => { try { io.rmSync(p, { force: true }); } catch { /* 删不掉就留着，不碍事 */ } };
  /** 改名顶替。Windows 上杀毒软件、同步盘正读着那个文件时会报“被占用”，隔几十毫秒再试 */
  const swap = (a, b) => { for (let i = 1; ; i++) try { return io.renameSync(a, b); } catch (e) { if (i >= RETRY || !/^(EPERM|EACCES|EBUSY)$/.test(e.code)) throw e; nap(20 * i); } };
  /** 写到硬盘上才算完，光写进系统缓存不算 */
  const put = (p, t) => { const fd = io.openSync(p, 'w'); try { io.writeFileSync(fd, t); io.fsyncSync(fd); } finally { io.closeSync(fd); } };
  /** 坏文件改名留着，太多了就删最老的 */
  const shelve = (p) => {
    try { io.renameSync(p, `${p}.broken-${now()}`); const head = path.basename(p) + '.broken-', old = io.readdirSync(dir).filter((f) => f.startsWith(head)).sort(); for (const f of old.slice(0, -JUNK)) rm(path.join(dir, f)); } catch { /* 改不了名就算了 */ }
  };
  /** 挪备份：主档是坏的就不动，免得把坏的写进备份。挪不成不耽误这次存档 */
  const rotate = (k, p) => { try { if (whole(get(p) ?? '')) { if (io.existsSync(p + BAKS[0])) swap(p + BAKS[0], p + BAKS[1]); io.copyFileSync(p, p + BAKS[0]); } last.set(k, now()); } catch { /* 下一次存档再试 */ } };
  try { io.mkdirSync(dir, { recursive: true }); } catch { /* 这里建不了，写的时候再报 */ }

  return {
    dir, file,
    /** 最近一次出了什么事，给日志用：{ key, what:'bak'|'lost'|'write', from, why } */
    trouble: null,
    /** → 文本 | null。主档坏了依次试两份备份，都坏就当没有，坏的留一份 */
    read(k) {
      const p = file(k); let bad = false;
      for (const x of ['', ...BAKS]) {
        const t = get(p + x); if (t === null) continue;
        if (whole(t)) { if (bad) this.trouble = { key: k, what: 'bak', from: x }; return t; }
        bad = true; if (!x) shelve(p);
      }
      if (bad) this.trouble = { key: k, what: 'lost' }; return null;
    },
    /** 先写旁边的临时文件，确认落盘，再改名顶上去：任何一刻断电，盘上至少有一份完整的。返回存上没有，不抛错 */
    write(k, t) {
      const p = file(k), tmp = p + '.tmp'; if (typeof t !== 'string' || !whole(t)) return false;
      try {
        try { put(tmp, t); } catch (e) { if (e.code !== 'ENOENT') throw e; io.mkdirSync(dir, { recursive: true }); put(tmp, t); } // 玩到一半目录被人删了，重新建
        if (now() - (last.get(k) ?? -Infinity) > GAP) rotate(k, p);
        swap(tmp, p); return true;
      } catch (e) { rm(tmp); this.trouble = { key: k, what: 'write', why: e.code || e.message }; return false; }
    },
    /** 连备份一起删 */
    del(k) { for (const x of ['', ...BAKS, '.tmp']) rm(file(k) + x); last.delete(k); },
  };
};
