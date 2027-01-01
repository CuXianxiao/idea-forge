import type { DimensionKey } from './types';

export interface DimensionDef {
  key: DimensionKey;
  label: string;
  /** 记录时的提示：这个维度在问什么 */
  hint: string;
  /** 维度抽卡空槽时的引导问题 */
  slotPrompt: string;
}

export const DIMENSIONS: DimensionDef[] = [
  {
    key: 'gameplay',
    label: '玩法机制',
    hint: '玩家反复做什么？核心规则是什么？',
    slotPrompt: '玩家反复做什么？核心规则是什么？',
  },
  {
    key: 'theme',
    label: '题材世界',
    hint: '故事发生在哪？玩家扮演谁？',
    slotPrompt: '故事发生在哪？玩家扮演谁？',
  },
  {
    key: 'emotion',
    label: '情绪体验',
    hint: '想让玩家感到紧张、治愈还是别的？',
    slotPrompt: '玩家应该感到紧张、治愈，还是别的什么？',
  },
  {
    key: 'style',
    label: '美术风格',
    hint: '画面、声音长什么样？',
    slotPrompt: '画面或声音给人什么感觉？',
  },
  {
    key: 'failure',
    label: '失败代价',
    hint: '玩家输了会怎样？',
    slotPrompt: '玩家失败后会失去什么？',
  },
  {
    key: 'goal',
    label: '目标奖励',
    hint: '玩家为什么想继续玩？',
    slotPrompt: '玩家为什么想继续玩下去？',
  },
];

export const DIMENSION_KEYS: DimensionKey[] = DIMENSIONS.map((d) => d.key);

export const DIMENSION_MAP: Record<DimensionKey, DimensionDef> = Object.fromEntries(
  DIMENSIONS.map((d) => [d.key, d]),
) as Record<DimensionKey, DimensionDef>;

export function dimensionLabel(key: DimensionKey | null | undefined): string {
  return key ? DIMENSION_MAP[key].label : '未分类';
}

export function isDimensionKey(value: unknown): value is DimensionKey {
  return typeof value === 'string' && (DIMENSION_KEYS as string[]).includes(value);
}
