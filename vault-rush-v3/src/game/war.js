// 战书短码（空壳：由战书那个包写进来）。只读 run，不碰存档
export const writeWar = (run) => { void run; return ''; };
/** → { ok, err:'len'|'char'|'sum', old, war } */
export const readWar = (text) => { void text; return { ok: false, err: 'len', old: false, war: null }; };
/** 照对方那一单开局：给 createRun 的 { card, opt }，card.script = { war } */
export const warRun = (war, save, own) => { void war; void save; void own; return null; };
export const judge = (mine, his) => { void mine; void his; return { win: 0, rows: [] }; };
/** 这一单能不能写成战书。结算时为真才把短码推进 save.recent */
export const canWrite = (run) => { void run; return false; };
