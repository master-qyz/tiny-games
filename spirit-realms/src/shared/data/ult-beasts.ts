import type { UltStyle } from './ult-styles';

export type UltVariant = {
  set: Partial<Record<'radius' | 'shieldRadius' | 'shieldSeconds' | 'splashRadius' | 'reach' | 'span' | 'wind' | 'life' | 'line' | 'behind' |
    'initialEmbers' | 'emberInterval' | 'tolerance' | 'maxRange', number>>;
} | {
  trigger: 'hit' | 'launch' | 'healed' | 'stack' | 'return' | 'inside' | 'exit';
  target: 'self' | 'ally' | 'party' | 'foe';
  condition: 'any' | 'hpBelow40' | 'low' | 'focusLow' | 'full' | 'early' | 'charged' | 'focus' | 'split' |
    'beat3' | 'onBeat' | 'layers2' | 'layers3' | 'layers5' | 'targets2' | 'targets3' | 'cuts2' | 'cuts3' | 'embers9';
  effect: 'heal' | 'regen' | 'shield' | 'haste' | 'slow' | 'damageBonus' | 'reveal';
  value: number; seconds?: number;
};
export interface UltBeast {
  style: UltStyle; star: 1 | 2 | 3; color: string; pattern: string; motif: string; change: string; variant: UltVariant;
}

export const ULT_BEASTS: Record<string, UltBeast> = {
  mossbun: { style: 'bloom', star: 1, color: '#8fbf6a', pattern: '月杵', motif: '捣药', change: '急救多回2%', variant: { trigger: 'healed', target: 'ally', condition: 'hpBelow40', effect: 'heal', value: .02 } },
  leafox: { style: 'nine', star: 1, color: '#5aa845', pattern: '尾羽', motif: '尾刃', change: '命中补2%盾', variant: { trigger: 'hit', target: 'self', condition: 'any', effect: 'shield', value: .02, seconds: 2 } },
  galehawk: { style: 'mark', star: 2, color: '#4fa9a3', pattern: '羽眼', motif: '鹰眼', change: '印留14秒', variant: { set: { life: 14 } } },
  pebblehog: { style: 'brace', star: 1, color: '#a98a63', pattern: '山印', motif: '滚岩', change: '震圈大1米', variant: { set: { radius: 6 } } },
  dewmoth: { style: 'pack', star: 2, color: '#7fb8ee', pattern: '蝶翅', motif: '露蝶', change: '集火减速', variant: { trigger: 'hit', target: 'foe', condition: 'focus', effect: 'slow', value: .18, seconds: 1.2 } },
  verdantstag: { style: 'field', star: 2, color: '#7a5a3a', pattern: '枝角', motif: '角墙', change: '阵内减速', variant: { trigger: 'inside', target: 'foe', condition: 'any', effect: 'slow', value: .1 } },
  cindercub: { style: 'beat', star: 3, color: '#c8562e', pattern: '拳焰', motif: '连拳', change: '末拍加速', variant: { trigger: 'hit', target: 'self', condition: 'beat3', effect: 'haste', value: .18, seconds: 1.5 } },
  magmole: { style: 'nine', star: 1, color: '#5b4a55', pattern: '钻齿', motif: '钻击', change: '斩长加2米', variant: { set: { reach: 11 } } },
  sandviper: { style: 'mark', star: 2, color: '#d6ac5e', pattern: '毒牙', motif: '毒鳞', change: '炸五印减速', variant: { trigger: 'hit', target: 'foe', condition: 'layers5', effect: 'slow', value: .25, seconds: 1.5 } },
  ashvulture: { style: 'recall', star: 3, color: '#4a4046', pattern: '镰翎', motif: '回镰', change: '双切回血', variant: { trigger: 'hit', target: 'self', condition: 'cuts2', effect: 'heal', value: .015 } },
  glassscarab: { style: 'pack', star: 2, color: '#37b6b0', pattern: '棱镜', motif: '折光', change: '分扑圈大半米', variant: { set: { splashRadius: 3.5 } } },
  magmadon: { style: 'brace', star: 1, color: '#4b3a3c', pattern: '火山', motif: '引怪', change: '命中减速两成', variant: { trigger: 'hit', target: 'foe', condition: 'any', effect: 'slow', value: .2, seconds: 1.2 } },
  snowpaw: { style: 'nine', star: 1, color: '#f4f8ff', pattern: '雪爪', motif: '踏雪', change: '斩后加速', variant: { trigger: 'hit', target: 'self', condition: 'any', effect: 'haste', value: .2, seconds: 1.5 } },
  frostowl: { style: 'brace', star: 1, color: '#c9d6ec', pattern: '瞳月', motif: '弹反', change: '命中减速三成', variant: { trigger: 'hit', target: 'foe', condition: 'any', effect: 'slow', value: .3, seconds: .8 } },
  icicrab: { style: 'field', star: 2, color: '#6db8e6', pattern: '钳齿', motif: '冰墙', change: '离阵迟缓', variant: { trigger: 'exit', target: 'foe', condition: 'any', effect: 'slow', value: .2, seconds: 1 } },
  auroray: { style: 'bloom', star: 1, color: '#57d9b8', pattern: '霞带', motif: '虹桥', change: '花开远1米', variant: { set: { radius: 7 } } },
  yetimp: { style: 'pack', star: 2, color: '#e6eef9', pattern: '雪团', motif: '雪童', change: '分扑减速', variant: { trigger: 'hit', target: 'foe', condition: 'split', effect: 'slow', value: .2, seconds: 1.4 } },
  frostwyrm: { style: 'mark', star: 2, color: '#2b4a8c', pattern: '烛目', motif: '冰封', change: '炸三敌减速', variant: { trigger: 'hit', target: 'foe', condition: 'targets3', effect: 'slow', value: .25, seconds: 1.3 } },
  bubblefin: { style: 'brace', star: 1, color: '#4fb4f2', pattern: '刺泡', motif: '鼓腮', change: '友盾久1秒', variant: { set: { shieldSeconds: 3 } } },
  coralturtle: { style: 'bloom', star: 1, color: '#3f8f7a', pattern: '礁枝', motif: '潮盾', change: '满花添盾', variant: { trigger: 'healed', target: 'ally', condition: 'full', effect: 'shield', value: .02, seconds: 2 } },
  voltel: { style: 'mark', star: 2, color: '#2c3560', pattern: '电弧', motif: '雷链', change: '炸两敌加速', variant: { trigger: 'hit', target: 'self', condition: 'targets2', effect: 'haste', value: .2, seconds: 1.2 } },
  inkoct: { style: 'shadow', star: 3, color: '#43306b', pattern: '腕涡', motif: '墨雾', change: '起点慢敌', variant: { trigger: 'hit', target: 'foe', condition: 'any', effect: 'slow', value: .25, seconds: 1.5 } },
  pearlclam: { style: 'beat', star: 3, color: '#f3b8d4', pattern: '蚌扇', motif: '开阖', change: '准拍补盾', variant: { trigger: 'hit', target: 'self', condition: 'onBeat', effect: 'shield', value: .01, seconds: 1 } },
  leviakun: { style: 'nine', star: 1, color: '#1f5f9e', pattern: '鲸尾', motif: '巨戟', change: '斩宽加1米', variant: { set: { span: 5 } } },
  cloudsheep: { style: 'bloom', star: 1, color: '#f6f3ff', pattern: '羊角', motif: '云垫', change: '早开添盾', variant: { trigger: 'healed', target: 'ally', condition: 'early', effect: 'shield', value: .015, seconds: 2 } },
  thunderlark: { style: 'nine', star: 1, color: '#5746b8', pattern: '雷羽', motif: '锻羽', change: '举刃快0.1秒', variant: { set: { wind: .25 } } },
  windkoi: { style: 'brace', star: 1, color: '#ff7f5c', pattern: '锦鳞', motif: '护身', change: '震中自疗', variant: { trigger: 'hit', target: 'self', condition: 'any', effect: 'heal', value: .02 } },
  starbeetle: { style: 'field', star: 2, color: '#22336b', pattern: '星斗', motif: '星位', change: '阵大半米', variant: { set: { radius: 5.5 } } },
  pinwheel: { style: 'pack', star: 2, color: '#ff9fb5', pattern: '纸鸢', motif: '风车', change: '出击后加速', variant: { trigger: 'launch', target: 'self', condition: 'any', effect: 'haste', value: .15, seconds: 2 } },
  skyqilin: { style: 'mark', star: 2, color: '#2c5aa6', pattern: '麟角', motif: '巡雷', change: '炸五印补盾', variant: { trigger: 'hit', target: 'self', condition: 'layers5', effect: 'shield', value: .02, seconds: 2 } },
  soulcat: { style: 'nine', star: 1, color: '#231d35', pattern: '魂灯', motif: '勾魂', change: '斩中回2%', variant: { trigger: 'hit', target: 'self', condition: 'any', effect: 'heal', value: .02 } },
  gravebat: { style: 'recall', star: 3, color: '#5a2b52', pattern: '蝠翼', motif: '声刃', change: '回线宽半米', variant: { set: { line: 3 } } },
  bonewolf: { style: 'pack', star: 2, color: '#e8e1cf', pattern: '月牙', motif: '狼群', change: '集火残敌增伤', variant: { trigger: 'hit', target: 'foe', condition: 'focusLow', effect: 'damageBonus', value: .08 } },
  lanternfungus: { style: 'bloom', star: 1, color: '#2f8088', pattern: '菌丝', motif: '菌毯', change: '再缓回2秒', variant: { trigger: 'healed', target: 'ally', condition: 'any', effect: 'regen', value: .008, seconds: 2 } },
  mirrorwraith: { style: 'shadow', star: 3, color: '#a9b4d8', pattern: '裂镜', motif: '换身', change: '回影补盾', variant: { trigger: 'return', target: 'self', condition: 'any', effect: 'shield', value: .03, seconds: 2 } },
  ninefox: { style: 'field', star: 2, color: '#4a1b38', pattern: '狐焰', motif: '画皮', change: '进阵即添一火', variant: { set: { initialEmbers: 1 } } },
  gearmouse: { style: 'brace', star: 1, color: '#c98a3d', pattern: '棘轮', motif: '上弦', change: '护盾圈大2米', variant: { set: { shieldRadius: 6 } } },
  magnetoad: { style: 'mark', star: 2, color: '#4a5563', pattern: '磁极', motif: '磁柱', change: '炸三印拖慢', variant: { trigger: 'hit', target: 'foe', condition: 'layers3', effect: 'slow', value: .15, seconds: 1.2 } },
  dronebee: { style: 'bloom', star: 1, color: '#f2b81f', pattern: '蜂房', motif: '抢修', change: '疗后加速', variant: { trigger: 'healed', target: 'ally', condition: 'any', effect: 'haste', value: .12, seconds: 1.5 } },
  furnagolem: { style: 'field', star: 2, color: '#5a3b34', pattern: '熔缝', motif: '铁水', change: '添火快0.1秒', variant: { set: { emberInterval: .5 } } },
  clockowl: { style: 'beat', star: 3, color: '#e9dfc3', pattern: '钟摆', motif: '停时', change: '早晚各宽0.03秒', variant: { set: { tolerance: .18 } } },
  mechtitan: { style: 'pack', star: 2, color: '#3f6f68', pattern: '榫卯', motif: '机将', change: '出击护己', variant: { trigger: 'launch', target: 'self', condition: 'any', effect: 'shield', value: .025, seconds: 2 } },
  chaosmochi: { style: 'brace', star: 1, color: '#3b3350', pattern: '两仪', motif: '吞弹', change: '接招后加速', variant: { trigger: 'hit', target: 'self', condition: 'charged', effect: 'haste', value: .2, seconds: 1.5 } },
  phoenixling: { style: 'pack', star: 2, color: '#ff5a36', pattern: '凰羽', motif: '火雀', change: '三灵出击群疗', variant: { trigger: 'launch', target: 'party', condition: 'full', effect: 'heal', value: .015 } },
  baize: { style: 'mark', star: 2, color: '#f7f9fc', pattern: '篆眼', motif: '真名', change: '二印显形', variant: { trigger: 'stack', target: 'foe', condition: 'layers2', effect: 'reveal', value: 1, seconds: 2 } },
  taotiecub: { style: 'nine', star: 1, color: '#4b2e4f', pattern: '兽牙', motif: '吞咬', change: '斩残敌回3%', variant: { trigger: 'hit', target: 'self', condition: 'low', effect: 'heal', value: .03 } },
  jadeserpent: { style: 'field', star: 2, color: '#4fc4a0', pattern: '水脉', motif: '连枝', change: '满火护队', variant: { trigger: 'hit', target: 'party', condition: 'embers9', effect: 'shield', value: .02, seconds: 2 } },
  primordragon: { style: 'recall', star: 3, color: '#e8b83a', pattern: '日月', motif: '开天', change: '落剑远1米', variant: { set: { behind: 3 } } },
  swordspirit: { style: 'recall', star: 3, color: '#8f9bb0', pattern: '剑锷', motif: '祭剑', change: '三切加速', variant: { trigger: 'hit', target: 'self', condition: 'cuts3', effect: 'haste', value: .2, seconds: 1.5 } },
  mimicchest: { style: 'field', star: 2, color: '#7a4a24', pattern: '箱锁', motif: '诱饵', change: '炸后减速', variant: { trigger: 'hit', target: 'foe', condition: 'any', effect: 'slow', value: .25, seconds: 1.2 } },
  dreamtapir: { style: 'bloom', star: 1, color: '#2f2658', pattern: '蝶梦', motif: '梦绒', change: '急救添盾', variant: { trigger: 'healed', target: 'ally', condition: 'hpBelow40', effect: 'shield', value: .03, seconds: 2 } },
  voidmantis: { style: 'shadow', star: 3, color: '#3d2180', pattern: '镰痕', motif: '折空', change: '回程远2米', variant: { set: { maxRange: 14 } } },
};
