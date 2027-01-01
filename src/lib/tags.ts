import type { Idea } from './types';

/** 出现次数最多的标签（忽略大小写去重），用于记录时的一键建议 */
export function topTags(ideas: Idea[], limit = 8): string[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const idea of ideas) {
    for (const raw of idea.tags) {
      const tag = raw.trim();
      if (!tag) continue;
      const key = tag.toLowerCase();
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { label: tag, count: 1 });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map((entry) => entry.label);
}
