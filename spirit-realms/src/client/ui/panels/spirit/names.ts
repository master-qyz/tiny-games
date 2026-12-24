import type { ArmorType, RelicType, WeaponType, WingType } from '../../../../shared/types';
/** 幻化装备种类的中文名 */
export const KIND: Record<string, string> = {
  sword: '剑', greatsword: '巨剑', dagger: '双匕', spear: '枪', hammer: '锤', scythe: '镰', bow: '弓', gun: '铳', staff: '杖', fist: '拳套', whip: '鞭', fan: '扇', ring: '环', umbrella: '伞', lute: '琵琶', cannon: '炮',
  plate: '重甲', robe: '法袍', shell: '甲壳', cloak: '斗篷', exo: '机铠', scale: '鳞甲', bark: '木甲', crystal: '晶饰',
  feather: '羽翼', bat: '蝠翼', butterfly: '蝶翼', dragon: '龙翼', jet: '喷翼', cloud: '云翼', fin: '鳍翼', leaf: '叶翼', spirit: '灵翼', board: '飞剑', tails: '尾翼',
  lantern: '灯', bell: '铃', orb: '宝珠', mirror: '镜', gourd: '葫芦', tome: '书卷', totem: '图腾', mask: '面具', hourglass: '沙漏', drum: '鼓', compass: '罗盘', chest: '宝匣', brush: '笔', seal: '印', flute: '笛', mortar: '药臼',
} satisfies Record<WeaponType | ArmorType | WingType | RelicType, string>;
