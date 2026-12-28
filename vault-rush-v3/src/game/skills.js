// 五招手艺：记数、学会。门槛在 tune/kit.js 的 SKILL[id].need，记哪种次数看 data/skills.js 的 move
// 次数够了不会当场打断：plan.treat 轮到它（'skill.slide'）、而且 ready 了，那一晚开场才说“学会了”，所以一单最多学一招
import { SKILLS, SKILL_IDS } from '../data/skills.js';
import { SKILL } from '../data/tune.js';
const MOVES = [...new Set(SKILL_IDS.map((id) => SKILLS[id].move))], has = (id) => Object.hasOwn(SKILLS, id);
/** 这一单用了多少次，结算时加进存档 */
export const count = (save, moves) => { for (const k of MOVES) save.skill.n[k] = (save.skill.n[k] || 0) + Math.max(0, moves?.[k] || 0); };
/** 会哪几招，按表里的次序；存档里不认识的不算 */
export const learned = (save) => SKILL_IDS.filter((id) => save.skill.has.includes(id));
/** 次数够了、还没学 */
export const ready = (save, id) => has(id) && !save.skill.has.includes(id) && (save.skill.n[SKILLS[id].move] || 0) >= SKILL[id].need;
export const learn = (save, id) => { if (has(id) && !save.skill.has.includes(id)) save.skill.has.push(id); };
/** 今晚要教的那一招：计划里轮到它、次数也够了 | null。main 进场前问它：是就 learn，开场说 SKILLS[id].tip */
export const lesson = (save, plan) => { const id = plan?.treat?.startsWith('skill.') ? plan.treat.slice(6) : null; return id && ready(save, id) ? id : null; };
/** 还差多少次：{ n, need }，给成就页和调试看 */
export const left = (save, id) => ({ n: Math.min(save.skill.n[SKILLS[id].move] || 0, SKILL[id].need), need: SKILL[id].need });
