// 青螺湾鱼种。前六条是范例：字段齐全、性格鲜明、手法组合有理由。
import type { Species } from '../../core/types';
export const QINGLUO: Species[] = [
  {
    id: 'shading', name: '沙丁', epithet: '一口一个，一网一海', regions: ['qingluo', 'qianyu'], tier: 1, rarity: 1, clan: 'silver', len: [0.08, 0.2], k: 0.009,
    zones: ['shore', 'open'], depth: [0, 10], baits: ['worm', 'shrimp', 'shiny'], style: 'schooler', stat: { stam: 0.6, pull: 0.7, posture: 0.6 },
    moves: [{ id: 'cut', p: { hold: 0.4 } }], motif: { notes: [0, 2], beats: [0.5, 0.5], bpm: 140, timbre: 'pluck' },
    look: { body: 'fusiform', h: 0.19, w: 0.1, tail: 'fork', dorsal: { shape: 'triangle', size: 0.7, at: 0.45 }, col: { back: [0.06, 0.16, 0.26], side: [0.62, 0.7, 0.76], belly: [0.9, 0.93, 0.95], fin: [0.35, 0.42, 0.46] }, pat: { kind: 'spots', scale: 14, amt: 0.35, col: [0.05, 0.1, 0.16] }, shine: 0.95, irid: 0.3, swim: { freq: 1.6 } },
    value: 0.8, tactic: '力气小，只会横切一下。连着钓最划算；留在水里，什么大鱼都爱吃。', lore: '一条沙丁不叫鱼，叫零钱。一万条沙丁叫天气。', schooling: 220,
  },
  {
    id: 'xiaochou', name: '小丑鱼', epithet: '脾气比个头大', regions: ['qingluo'], tier: 1, rarity: 2, clan: 'reef', len: [0.06, 0.14], k: 0.018,
    zones: ['reef'], depth: [2, 14], baits: ['shrimp', 'worm'], style: 'diver', stat: { stam: 0.7, pull: 0.6, temper: 1.3 },
    moves: [{ id: 'reefrun', p: { speed: 1.1, depth: 4 } }, { id: 'charge', w: 0.4, p: { speed: 0.7 } }], motif: { notes: [4, 2, 4], beats: [0.25, 0.25, 0.5], bpm: 150, timbre: 'pluck' },
    look: { body: 'slab', h: 0.42, w: 0.17, eye: 1.15, tail: 'round', dorsal: { shape: 'long', size: 0.8 }, col: { back: [0.95, 0.32, 0.04], side: [1, 0.4, 0.05], belly: [1, 0.55, 0.15], fin: [0.95, 0.36, 0.05], accent: [0.02, 0.02, 0.02] }, pat: { kind: 'bands', scale: 3, amt: 1, col: [0.95, 0.96, 0.98] }, shine: 0.1 },
    value: 1.3, tactic: '一上钩就往海葵里钻，竿要抬得快。急了会反冲过来咬线。', lore: '它守着巴掌大一丛海葵，认为那是世界的全部，并且愿意为此跟船打架。', schooling: 4,
  },
  {
    id: 'shiban', name: '青石斑', epithet: '石头成精', regions: ['qingluo'], tier: 3, rarity: 1, clan: 'bottom', len: [0.4, 0.9], k: 0.017,
    zones: ['reef', 'wreck'], depth: [8, 40], baits: ['fish', 'squid', 'shrimp', 'live'], eats: ['reef', 'silver'], style: 'diver', stat: { pull: 1.15, speed: 0.75, stam: 1.05 },
    moves: [{ id: 'reefrun' }, { id: 'burrow', w: 0.7 }, { id: 'headshake' }],
    strings: [{ seq: ['headshake', 'reefrun'] }], motif: { notes: [0, 0, -1], beats: [1, 0.5, 1.5], bpm: 72, timbre: 'drum' },
    look: { body: 'slab', h: 0.36, w: 0.22, head: 0.36, jaw: 0.5, eye: 0.8, belly: 0.3, tail: 'round', dorsal: { shape: 'spiny', size: 1 }, col: { back: [0.16, 0.17, 0.09], side: [0.34, 0.3, 0.17], belly: [0.55, 0.5, 0.36], fin: [0.2, 0.2, 0.12] }, pat: { kind: 'mottle', scale: 7, amt: 0.8, col: [0.09, 0.08, 0.05] }, shine: 0.05 },
    value: 1.1, tactic: '开场三秒定胜负：抬竿猛收，不让它进洞。进了洞就绷紧弦，按颤动顿三下。', lore: '渔人说它一辈子只搬三次家，每次都是因为上一个洞胖不下了。',
  },
  {
    id: 'guitoudao', name: '鬼头刀', epithet: '海里会变脸的彩虹', regions: ['qingluo'], tier: 4, rarity: 2, clan: 'hunter', len: [0.7, 1.6], k: 0.0085,
    zones: ['open', 'wreck'], depth: [0, 25], times: ['day', 'dusk'], baits: ['fish', 'squid', 'shiny', 'live'], eats: ['silver', 'shading'], style: 'jumper', stat: { speed: 1.25, agility: 1.2, stam: 0.95 },
    moves: [{ id: 'leap' }, { id: 'dash' }, { id: 'cut' }, { id: 'triple', from: 2, w: 0.6 }],
    strings: [{ seq: ['dash', 'leap'] }, { seq: ['leap', 'cut', 'leap'], from: 2 }], motif: { notes: [0, 2, 4, 5], beats: [0.5, 0.25, 0.25, 1], bpm: 126, timbre: 'flute' },
    look: { body: 'slab', h: 0.24, w: 0.1, head: 0.2, hump: 0.55, tail: 'fork', tailSize: 1.3, dorsal: { shape: 'long', size: 1.4 }, col: { back: [0.02, 0.32, 0.42], side: [0.36, 0.72, 0.18], belly: [0.95, 0.82, 0.12], fin: [0.05, 0.36, 0.6] }, pat: { kind: 'spots', scale: 18, amt: 0.5, col: [0.02, 0.25, 0.5] }, shine: 0.7, irid: 0.6, swim: { freq: 1.2 } },
    value: 1.2, tactic: '爱跳。出水那一刻压低竿、松手，落水瞬间顿它一下，它会愣住。', lore: '离水后一分钟里会变七种颜色。渔人不忍心看，通常第三种颜色时就放了。',
  },
  {
    id: 'haima', name: '醉海马', epithet: '抱着海草不撒手', regions: ['qingluo', 'qianyu'], tier: 2, rarity: 3, clan: 'reef', len: [0.12, 0.3], k: 0.006,
    zones: ['reef', 'weed'], depth: [3, 18], times: ['dawn', 'dusk'], baits: ['shrimp', 'plant'], style: 'spinner', stat: { stam: 0.8, pull: 0.5, agility: 0.7, cunning: 1.3 },
    moves: [{ id: 'weedwrap', p: { n: 3 } }, { id: 'roll', p: { turns: 1.5 } }], motif: { notes: [2, 1, 2, 4, 2], beats: [0.5, 0.25, 0.25, 0.5, 1], bpm: 96, timbre: 'bell' },
    look: { body: 'horse', h: 0.22, w: 0.12, snout: 0.5, tail: 'none', dorsal: { shape: 'low', size: 0.8 }, col: { back: [0.62, 0.42, 0.1], side: [0.85, 0.62, 0.18], belly: [0.95, 0.82, 0.45], fin: [0.95, 0.85, 0.6] }, pat: { kind: 'bands', scale: 12, amt: 0.4, col: [0.4, 0.24, 0.06] }, extras: ['crest'], shine: 0.15 },
    value: 1.8, tactic: '它尾巴卷着海草，硬拉只会扯断。顺着弧线把草绕开，再反着画圈。', lore: '一对海马每天清晨要跳一支舞，跳完才去上班。钓到落单的那条，请放回去。',
  },
  {
    id: 'tunzhou', name: '吞舟', epithet: '网漏吞舟之鱼', regions: ['qingluo'], tier: 9, pow: 3, rarity: 5, clan: 'ancient', len: [22, 26], k: 0.02,
    zones: ['wreck'], depth: [20, 40], baits: ['live'], chainOnly: true, eats: ['hunter'], style: 'brawler', stat: { stam: 0.6 },
    moves: [{ id: 'reefrun' }, { id: 'ram' }, { id: 'headshake' }, { id: 'tow', from: 2 }, { id: 'deadweight', from: 2 }, { id: 'sweep', from: 3 }],
    strings: [{ seq: ['headshake', 'reefrun'] }, { seq: ['ram', 'headshake', 'tow'], from: 2 }, { seq: ['sweep', 'deadweight'], from: 3 }], motif: { notes: [0, -2, 0, -3], beats: [2, 1, 1, 4], bpm: 60, timbre: 'horn' },
    look: { body: 'slab', h: 0.42, w: 0.3, head: 0.42, jaw: 0.7, eye: 0.6, belly: 0.5, tail: 'round', dorsal: { shape: 'spiny', size: 1.1 }, col: { back: [0.09, 0.12, 0.1], side: [0.2, 0.24, 0.18], belly: [0.45, 0.44, 0.34], fin: [0.12, 0.14, 0.11], eye: [0.9, 0.7, 0.2] }, pat: { kind: 'mottle', scale: 5, amt: 0.9, col: [0.04, 0.06, 0.05] }, extras: ['shipwreck', 'moss', 'coral'], shine: 0.05 },
    value: 3, tactic: '嘴里那条旧船是它的软肋：船骨卡着，它咬不紧。每次甩头之后有破绽。', lore: '外婆那一代就有它。村里丢过十一条船，它吐出来过三条。',
  },
];
