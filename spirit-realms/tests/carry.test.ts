// 身份码：复制出去的整段话，隔着聊天软件与备忘录贴回来仍要认得
import { describe, expect, it } from 'vitest';
import { carryText, readCarry } from '../src/client/net/been';

const id = '90b35a1c2d3e4f50617283940a1b4adc';
describe('身份码', () => {
  it('前后带空格、换行、说明文字都认得；大小写不论', () => {
    for (const t of [id, ' ' + id, '\n' + id + '\n', '身份码：' + id, `我的码是${id.toUpperCase()}，别丢`, carryText(id, '')]) expect(readCarry(t)).toEqual({ token: id, rooms: [] });
  });
  it('缺位、多位、混进别的字母的都不收', () => { for (const t of ['', id.slice(1), id + 'a', 'x' + id, id + 'z', 'g'.repeat(32)]) expect(readCarry(t)).toBeNull(); });
  it('附带的房间码一并取回，粘贴时换行被吃掉也不影响', () => { expect(readCarry(`灵幻万界身份码：${id}；去过的房间：Y75A2、A2BWG、Y75A2`)).toEqual({ token: id, rooms: ['Y75A2', 'A2BWG'] }); expect(readCarry(`${id}去过的房间：y75a2`)).toEqual({ token: id, rooms: ['Y75A2'] }); });
});
