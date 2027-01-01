import { describe, expect, it } from 'vitest';
import { buildPairPrompts, buildScamper, drawZwicky, findCommon, ideaLabel } from './collision';
import { createRng } from './rng';
import { buildBackup, mergeIdeas, parseBackup, sanitizeIdea } from './backup';
import type { DimensionKey, Idea } from './types';

let counter = 0;
function makeIdea(partial: Partial<Idea> & { body: string }): Idea {
  counter += 1;
  const now = 1_700_000_000_000 + counter;
  return {
    id: `idea-${counter}`,
    title: '',
    tags: [],
    dimension: null,
    createdAt: now,
    updatedAt: now,
    favorite: false,
    source: 'manual',
    parents: [],
    method: null,
    seed: null,
    ...partial,
  };
}

describe('createRng', () => {
  it('同一 seed 结果一致，不同 seed 不同', () => {
    const a = createRng('alpha');
    const b = createRng('alpha');
    const c = createRng('beta');
    const seqA = Array.from({ length: 5 }, () => a());
    const seqB = Array.from({ length: 5 }, () => b());
    const seqC = Array.from({ length: 5 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('findCommon', () => {
  const a = makeIdea({ body: '时间循环的侦探', tags: ['悬疑'], dimension: 'theme' });
  const b = makeIdea({ body: '时间循环里的深夜食堂', tags: ['悬疑', '治愈'], dimension: 'theme' });
  const c = makeIdea({ body: '猫咪当主角的潜行游戏', tags: ['可爱'], dimension: 'gameplay' });

  it('能找到重复出现的关键词和共享标签、维度', () => {
    const result = findCommon([a, b]);
    expect(result.hasCommon).toBe(true);
    expect(result.keywords.map((k) => k.word)).toContain('时间循环');
    expect(result.tags.map((t) => t.key)).toEqual(['悬疑']);
    expect(result.dimensions.map((d) => d.key)).toEqual(['题材世界']);
    expect(result.summary).toContain('时间循环');
  });

  it('毫无交集时给出提示而不是硬凑', () => {
    const x = makeIdea({ body: '火星种土豆', dimension: 'theme' });
    const y = makeIdea({ body: '钢琴弹奏音游', dimension: 'gameplay' });
    const result = findCommon([x, y]);
    expect(result.keywords).toEqual([]);
    expect(result.tags).toEqual([]);
    expect(result.hasCommon).toBe(false);
    expect(result.summary).toContain('强行配对');
  });

  it('过滤“游戏”“玩家”这类空泛的词', () => {
    const x = makeIdea({ body: '一个玩家在游戏里种田' });
    const y = makeIdea({ body: '玩家在游戏里钓鱼' });
    const result = findCommon([x, y]);
    const words = result.keywords.map((k) => k.word);
    expect(words).not.toContain('游戏');
    expect(words).not.toContain('玩家');
  });

  it('多条里只出现在一条的线索不算共同点', () => {
    const result = findCommon([a, b, c]);
    expect(result.keywords.map((k) => k.word)).toContain('时间循环');
    expect(result.tags.map((t) => t.key)).toEqual(['悬疑']);
  });
});

describe('buildPairPrompts', () => {
  const ideas = [
    makeIdea({ body: '时间循环的侦探' }),
    makeIdea({ body: '经营一家深夜食堂' }),
    makeIdea({ body: '猫咪当主角的潜行游戏' }),
  ];

  it('少于两条想法时不给结果', () => {
    expect(buildPairPrompts([ideas[0]], 's').prompts).toEqual([]);
  });

  it('同 seed 结果相同，且每个问题都引用了被配对的点子', () => {
    const first = buildPairPrompts(ideas, 'same-seed');
    const second = buildPairPrompts(ideas, 'same-seed');
    expect(first.prompts).toEqual(second.prompts);
    expect(first.pool.length === 2 || first.pool.length === 3).toBe(true);
    expect(first.prompts).toHaveLength(4);
    for (const prompt of first.prompts) {
      expect(prompt.text).toContain('「');
    }
  });

  it('不同 seed 可能配出不同组合', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const result = buildPairPrompts(ideas, `seed-${i}`);
      seen.add(result.pool.map((idea) => idea.id).join('|'));
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('drawZwicky', () => {
  const ideas = [
    makeIdea({ body: '潜行暗杀', dimension: 'gameplay' }),
    makeIdea({ body: '回合制卡牌', dimension: 'gameplay' }),
    makeIdea({ body: '赛博朋克都市', dimension: 'theme' }),
    makeIdea({ body: '失败会丢掉所有金币', dimension: 'failure' }),
  ];

  it('每个维度从对应想法的候选里抽一张', () => {
    const result = drawZwicky(ideas, 'z-1');
    const gameplay = result.slots.find((s) => s.dimension === 'gameplay')!;
    expect(['潜行暗杀', '回合制卡牌']).toContain(gameplay.idea?.body);
    expect(gameplay.candidateCount).toBe(2);
    const theme = result.slots.find((s) => s.dimension === 'theme')!;
    expect(theme.idea?.body).toBe('赛博朋克都市');
    expect(result.slots.find((s) => s.dimension === 'emotion')!.idea).toBeNull();
    expect(result.filledCount).toBe(3);
    expect(result.draftText).toContain('【维度抽卡草案】');
  });

  it('锁定的维度保持不动，其余维度可以重抽', () => {
    const base = drawZwicky(ideas, 'z-1');
    const lockedId = base.slots.find((s) => s.dimension === 'theme')!.idea!.id;
    const result = drawZwicky(ideas, 'z-2', { theme: lockedId });
    const theme = result.slots.find((s) => s.dimension === 'theme')!;
    expect(theme.idea?.id).toBe(lockedId);
    expect(theme.locked).toBe(true);
    const gameplay = result.slots.find((s) => s.dimension === 'gameplay')!;
    expect(gameplay.locked).toBe(false);
  });

  it('同一 seed 抽卡结果完全一致', () => {
    expect(drawZwicky(ideas, 'stable')).toEqual(drawZwicky(ideas, 'stable'));
  });

  it('多数维度没有素材时给出空槽和引导问题', () => {
    const onlyTheme = [makeIdea({ body: '外太空的快递员', dimension: 'theme' as DimensionKey })];
    const result = drawZwicky(onlyTheme, 'empty');
    const gameplay = result.slots.find((s) => s.dimension === 'gameplay')!;
    expect(gameplay.idea).toBeNull();
    expect(gameplay.prompt.length).toBeGreaterThan(0);
    expect(result.draftText).toContain('？');
  });
});

describe('buildScamper', () => {
  it('针对随机挑中的一条想法给出 8 个问题', () => {
    const ideas = [makeIdea({ body: '时间循环的侦探' }), makeIdea({ body: '深夜食堂' })];
    const result = buildScamper(ideas, 'sc-1')!;
    expect(result.questions).toHaveLength(8);
    expect(new Set(result.questions.map((q) => q.key)).size).toBe(8);
    expect(ideas.map((i) => i.id)).toContain(result.target.id);
    expect(result.draftText).toContain(ideaLabel(result.target));
  });

  it('没有想法时返回空', () => {
    expect(buildScamper([], 'x')).toBeNull();
  });
});

describe('备份与合并', () => {
  const idea = makeIdea({
    body: '时间循环的侦探',
    title: '时间侦探',
    tags: ['循环', '悬疑'],
    dimension: 'theme',
    favorite: true,
    source: 'fusion',
    parents: ['a', 'b'],
    method: 'pair',
    seed: 'seed-1',
  });

  it('导出再导入结果不变', () => {
    const text = buildBackup([idea]);
    const parsed = parseBackup(text);
    expect(parsed).toEqual([idea]);
  });

  it('不是备份文件时报错说明原因', () => {
    expect(() => parseBackup('not json')).toThrow(/不是有效的备份文件/);
    expect(() => parseBackup('{"app":"other","ideas":[]}')).toThrow(/不是「灵感熔炉」/);
  });

  it('清洗掉不合法字段，缺正文没标题的条目被丢弃', () => {
    const cleaned = sanitizeIdea({
      id: 'x',
      body: '深渊里的灯塔',
      dimension: 'nope',
      tags: [' 海洋 ', '海洋', 3],
      method: 'bogus',
      parents: ['p1', 'p1'],
      source: 'unknown',
    })!;
    expect(cleaned.dimension).toBeNull();
    expect(cleaned.method).toBeNull();
    expect(cleaned.tags).toEqual(['海洋']);
    expect(cleaned.parents).toEqual(['p1']);
    expect(cleaned.source).toBe('manual');
    expect(sanitizeIdea({ id: 'y', body: '   ', title: '' })).toBeNull();
  });

  it('合并时新增新条目、更新较新的同 id、忽略较旧的同 id', () => {
    const existing = makeIdea({ body: '旧内容' });
    const newer = { ...existing, body: '新内容', updatedAt: existing.updatedAt + 10 };
    const older = { ...existing, body: '更旧的内容', updatedAt: existing.updatedAt - 10 };
    const extra = makeIdea({ body: '另一条' });

    const first = mergeIdeas([existing], [newer, extra]);
    expect(first.added).toBe(1);
    expect(first.updated).toBe(1);
    expect(first.ideas.find((i) => i.id === existing.id)?.body).toBe('新内容');

    const second = mergeIdeas([existing], [older]);
    expect(second.updated).toBe(0);
    expect(second.unchanged).toBe(1);
    expect(second.ideas[0].body).toBe('旧内容');
  });
});
