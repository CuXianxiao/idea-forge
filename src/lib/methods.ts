import type { CollisionMethod } from './types';

export interface MethodDef {
  key: CollisionMethod;
  name: string;
  desc: string;
}

export const METHODS: MethodDef[] = [
  { key: 'common', name: '找共同点', desc: '它们其实都在琢磨什么？' },
  { key: 'pair', name: '强行配对', desc: '把不相关的点子硬凑到一起' },
  { key: 'zwicky', name: '维度抽卡', desc: '玩法 × 题材 × 失败代价…抽一张草案' },
  { key: 'scamper', name: '提问清单', desc: '用 8 个怪问题撬开一条想法' },
];

export const METHOD_NAMES: Record<CollisionMethod, string> = {
  common: '找共同点',
  pair: '强行配对',
  zwicky: '维度抽卡',
  scamper: '提问清单',
};
