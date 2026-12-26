// 身份码：复制出去的整段话，隔着聊天软件与备忘录贴回来仍要认得
import { describe, expect, it } from 'vitest';
import { carryText, readCarry } from '../src/client/net/been';
import { looksSave, pack, packCarry, readCarried, unpack } from '../src/client/net/carry';
import { newSave } from '../src/sim/game';

const id = '90b35a1c2d3e4f50617283940a1b4adc';
describe('身份码', () => {
  it('前后带空格、换行、说明文字都认得；大小写不论', () => {
    for (const t of [id, ' ' + id, '\n' + id + '\n', '身份码：' + id, `我的码是${id.toUpperCase()}，别丢`, carryText(id, '')]) expect(readCarry(t)).toEqual({ token: id, rooms: [] });
  });
  it('缺位、多位、混进别的字母的都不收', () => { for (const t of ['', id.slice(1), id + 'a', 'x' + id, id + 'z', 'g'.repeat(32)]) expect(readCarry(t)).toBeNull(); });
  it('附带的房间码一并取回，粘贴时换行被吃掉也不影响', () => { expect(readCarry(`灵幻万界身份码：${id}；去过的房间：Y75A2、A2BWG、Y75A2`)).toEqual({ token: id, rooms: ['Y75A2', 'A2BWG'] }); expect(readCarry(`${id}去过的房间：y75a2`)).toEqual({ token: id, rooms: ['Y75A2'] }); });
});

describe('带进主屏幕图标的进度', () => {
  const who = { token: id, name: '云舒', look: { hue: 160, hair: 0, skin: 0, robe: 0 } }, been = [{ server: '', code: 'A2BWG', name: '旧屋' }], save = newSave('s1', '青岚旧梦', 7, 2);
  it('网址里只有安全字符，取出来一字不差', async () => { const t = await packCarry({ id: who, been, save }); expect(t).toMatch(/^[A-Za-z0-9_-]+$/); expect(await readCarried(t)).toEqual({ id: who, been, save: JSON.parse(JSON.stringify(save)) }); });
  it('存档残了身份照用；身份不对或网址被截断则整份不收', async () => {
    expect((await readCarried(await packCarry({ id: who, been, save: { v: 9 } as never }))).save).toBeUndefined(); await expect(packCarry({ id: { ...who, token: 'x' }, been }).then(readCarried)).rejects.toThrow(); await expect(packCarry({ id: who, been, save }).then(t => readCarried(t.slice(0, -40)))).rejects.toThrow();
  });
  it('导出的存档文字能原样导入，中间被插进换行也行', async () => { const t = await pack(save); expect(looksSave(t)).toBe(true); expect(await unpack(` ${t.slice(0, 50)}\n${t.slice(50)}\n`)).toEqual(JSON.parse(JSON.stringify(save))); });
});
