// 全部格子，按先后排。做好一批接一批。
import { PART1 } from './part1';
import { PART2 } from './part2';
import { PART3 } from './part3';
import type { Beat } from './types';

export const BEATS: Beat[] = [...PART1, ...PART2, ...PART3];
