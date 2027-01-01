import { DIMENSIONS, DIMENSION_MAP } from './dimensions';
import type { DimensionKey, Idea } from './types';
import { createRng, pickOne, shuffle } from './rng';

/** 想法在界面/文案里的短名字 */
export function ideaLabel(idea: Idea, max = 16): string {
  const raw = (idea.title.trim() || idea.body.trim()).replace(/\s+/g, ' ');
  return raw.length > max ? `${raw.slice(0, max)}…` : raw;
}

/** 想法全文（标题 + 正文） */
export function ideaText(idea: Idea): string {
  return [idea.title.trim(), idea.body.trim()].filter(Boolean).join(' ');
}

// ─────────────────────────────── 找共同点 ───────────────────────────────

export interface SharedItem {
  key: string;
  count: number;
}

export interface CommonResult {
  tags: SharedItem[];
  dimensions: SharedItem[];
  keywords: { word: string; count: number }[];
  summary: string;
  draftText: string;
  hasCommon: boolean;
}

const STOP_WORDS = new Set([
  '游戏', '玩家', '想法', '点子', '灵感', '感觉', '东西', '时候', '可以', '一个', '一种',
  '我们', '你们', '他们', '非常', '比较', '应该', '需要', '能够', '可能', '这样', '那样',
  '什么', '怎么', '为什么', '因为', '所以', '但是', '然后', '如果', '或者', '以及', '还有',
  '就是', '不是', '没有', '这个', '那个', '一种', '一些', '自己', '别人', '起来', '一下',
  '之后', '之前', '进行', '比如', '例如', '关于', '上面', '下面', '里面', '外面', '那里',
  '这里', '同时', '已经', '正在', '只有', '只是', '而且', '并且', '不过', '虽然', '于是',
  '通过', '用来', '变成', '成为', '是一', '是个', '一种', '有点', '一点', '很多', '许多',
]);

const STOP_EDGE_CHARS = new Set(
  '的了是在和着过吗呢吧啊呀哦嗯把被让我你他她它们这那有就都也还要会能可以与及或但而如因所为之于其'.split(''),
);

const STOP_ENGLISH = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'game', 'idea', 'ideas', 'you', 'your',
  'are', 'was', 'were', 'have', 'has', 'not', 'but', 'can', 'will', 'from', 'into',
  'its', 'it\u2019s', 'than', 'then', 'there', 'their', 'them', 'they', 'what', 'when',
]);

function cjkRuns(text: string): string[] {
  const runs = text.match(/[\u4e00-\u9fff]+/g);
  return runs ?? [];
}

function englishTokens(text: string): string[] {
  const tokens = text.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g);
  return tokens ?? [];
}

/** 从多条想法里找“至少有两条都提到”的线索 */
export function findCommon(ideas: Idea[]): CommonResult {
  const n = ideas.length;

  // 共享标签（忽略大小写）
  const tagIdeas = new Map<string, { label: string; ids: Set<string> }>();
  for (const idea of ideas) {
    for (const rawTag of idea.tags) {
      const tag = rawTag.trim();
      if (!tag) continue;
      const key = tag.toLowerCase();
      let entry = tagIdeas.get(key);
      if (!entry) {
        entry = { label: tag, ids: new Set() };
        tagIdeas.set(key, entry);
      }
      entry.ids.add(idea.id);
    }
  }
  const tags: SharedItem[] = [...tagIdeas.entries()]
    .filter(([, v]) => v.ids.size >= 2 && n >= 2)
    .map(([, v]) => ({ key: v.label, count: v.ids.size }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));

  // 共享维度
  const dimCount = new Map<DimensionKey, number>();
  for (const idea of ideas) {
    if (idea.dimension) dimCount.set(idea.dimension, (dimCount.get(idea.dimension) ?? 0) + 1);
  }
  const dimensions: SharedItem[] = [...dimCount.entries()]
    .filter(([, count]) => count >= 2 && n >= 2)
    .map(([key, count]) => ({ key: DIMENSION_MAP[key].label, count }))
    .sort((a, b) => b.count - a.count);

  // 共享关键词：中文 2~6 字片段 + 英文单词
  const occurrences = new Map<string, Set<string>>();
  const addOccurrence = (word: string, ideaId: string) => {
    let set = occurrences.get(word);
    if (!set) {
      set = new Set();
      occurrences.set(word, set);
    }
    set.add(ideaId);
  };

  for (const idea of ideas) {
    const text = ideaText(idea);
    const seen = new Set<string>();
    for (const run of cjkRuns(text)) {
      const maxLen = Math.min(6, run.length);
      for (let len = 2; len <= maxLen; len++) {
        for (let start = 0; start + len <= run.length; start++) {
          const word = run.slice(start, start + len);
          if (seen.has(word)) continue;
          seen.add(word);
          if (STOP_WORDS.has(word)) continue;
          if (STOP_EDGE_CHARS.has(word[0]) || STOP_EDGE_CHARS.has(word[word.length - 1])) continue;
          addOccurrence(word, idea.id);
        }
      }
    }
    for (const token of englishTokens(text)) {
      if (STOP_ENGLISH.has(token)) continue;
      if (seen.has(`en:${token}`)) continue;
      seen.add(`en:${token}`);
      addOccurrence(token, idea.id);
    }
  }

  const candidates = [...occurrences.entries()]
    .filter(([, ids]) => ids.size >= 2 && n >= 2)
    .map(([word, ids]) => ({ word, count: ids.size }))
    .sort((a, b) => b.count - a.count || b.word.length - a.word.length || a.word.localeCompare(b.word));

  // 去掉互相包含的重复词：优先保留更长、更具体的
  const picked: { word: string; count: number }[] = [];
  for (const candidate of candidates) {
    if (picked.length >= 5) break;
    const overlaps = picked.some(
      (p) => p.word.includes(candidate.word) || candidate.word.includes(p.word),
    );
    if (!overlaps) picked.push(candidate);
  }

  const hasCommon = tags.length > 0 || dimensions.length > 0 || picked.length > 0;

  let summary: string;
  if (!hasCommon) {
    summary = '它们看起来各想各的——这其实是好事。试试「强行配对」或「维度抽卡」，硬凑一下反而容易出火花。';
  } else {
    const bits: string[] = [];
    if (picked.length) bits.push(`重复出现的词：${picked.map((k) => `「${k.word}」`).join('、')}`);
    if (tags.length) bits.push(`共享标签：${tags.map((t) => `「${t.key}」`).join('、')}`);
    if (dimensions.length) bits.push(`都在关注的方面：${dimensions.map((d) => `「${d.key}」`).join('、')}`);
    summary = `这几条想法并非各想各的——${bits.join('；')}。能不能抓住其中一条线索，把它们往同一个方向再推一步？`;
  }

  const draftLines: string[] = ['【共同点】', summary];
  if (hasCommon) {
    draftLines.push('');
    draftLines.push('可以继续追问：');
    if (picked.length) {
      draftLines.push(`- 「${picked[0].word}」在每条想法里分别扮演什么角色？能不能合成一个更完整的核心？`);
    }
    draftLines.push('- 如果只保留这个共同点、其它全部扔掉，会剩下一个什么样的游戏？');
  }

  return {
    tags,
    dimensions,
    keywords: picked,
    summary,
    draftText: draftLines.join('\n'),
    hasCommon,
  };
}

// ─────────────────────────────── 强行配对 ───────────────────────────────

export interface PromptItem {
  id: string;
  text: string;
}

export interface PairResult {
  pool: Idea[];
  prompts: PromptItem[];
}

type PromptTemplate = (labels: string[]) => string;

const PAIR_TEMPLATES: PromptTemplate[] = [
  (l) => `如果把「${l[0]}」的核心玩法塞进「${l[1]}」的世界里，会变成什么样？`,
  (l) => `如果「${l[0]}」的主角跑进了「${l[1]}」，故事会怎么发展？`,
  (l) => `「${l[0]}」最让人上头的体验，和「${l[1]}」的哪一点结合，会更上头？`,
  (l) => `把「${l[0]}」的失败惩罚搬进「${l[1]}」，玩家会被逼出什么新策略？`,
  (l) => `用「${l[1]}」的氛围重新讲一遍「${l[0]}」，第一眼会是什么画面？`,
  (l) => `「${l[0]}」和「${l[1]}」只能留一个：输掉的那个会把什么“遗产”留给赢家？`,
  (l) => `把「${l[0]}」的规则倒过来，再放进「${l[1]}」，最反常但最好玩的点是什么？`,
  (l) => `如果只能从「${l[0]}」和「${l[1]}」各带走一个元素，你会带哪两个？它们凑在一起会发生什么？`,
  (l) => `「${l[0]}」里最不起眼的小设计，搬到「${l[1]}」里会不会变成主角？`,
];

const TRI_TEMPLATE: PromptTemplate = (l) =>
  `「${l[0]}」×「${l[1]}」×「${l[2]}」：从每个想法里只留一个词，你会留哪三个？它们凑在一起会发生什么？`;

/**
 * 从选中的想法里随机挑 2 条（有时 3 条），生成一组“强行配对”的引导问题。
 * 同一个 seed 结果固定，点“换一批”换新 seed 即可重来。
 */
export function buildPairPrompts(ideas: Idea[], seed: string): PairResult {
  if (ideas.length < 2) return { pool: [], prompts: [] };
  const rng = createRng(seed);
  const shuffled = shuffle(ideas, rng);
  const pickThree = shuffled.length >= 3 && rng() < 0.45;
  const pool = pickThree ? shuffled.slice(0, 3) : shuffled.slice(0, 2);
  const labels = pool.map((idea) => ideaLabel(idea));

  const prompts: PromptItem[] = [];
  if (pickThree) {
    prompts.push({ id: 'pair-tri', text: TRI_TEMPLATE(labels) });
  }
  const order = shuffle(
    PAIR_TEMPLATES.map((_, index) => index),
    rng,
  );
  for (const index of order) {
    if (prompts.length >= 4) break;
    prompts.push({ id: `pair-${index}`, text: PAIR_TEMPLATES[index](labels) });
  }
  return { pool, prompts };
}

// ─────────────────────────────── 维度抽卡 ───────────────────────────────

export interface ZwickySlot {
  dimension: DimensionKey;
  label: string;
  idea: Idea | null;
  locked: boolean;
  candidateCount: number;
  prompt: string;
}

export interface ZwickyResult {
  slots: ZwickySlot[];
  filledCount: number;
  draftText: string;
}

/**
 * 把游戏拆成 6 个维度，每个维度从对应标签的想法里抽一张。
 * locked 里传入的维度保持不动；其余维度按 seed 抽取。
 */
export function drawZwicky(
  ideas: Idea[],
  seed: string,
  locked: Partial<Record<DimensionKey, string>> = {},
): ZwickyResult {
  const rng = createRng(seed);
  const slots: ZwickySlot[] = DIMENSIONS.map((dim) => {
    const candidates = ideas.filter((idea) => idea.dimension === dim.key);
    const lockedId = locked[dim.key];
    const lockedIdea = lockedId ? candidates.find((idea) => idea.id === lockedId) : undefined;
    let idea: Idea | null = null;
    let isLocked = false;
    if (lockedIdea) {
      idea = lockedIdea;
      isLocked = true;
    } else if (candidates.length > 0) {
      idea = pickOne(candidates, rng) ?? null;
    }
    return {
      dimension: dim.key,
      label: dim.label,
      idea,
      locked: isLocked,
      candidateCount: candidates.length,
      prompt: dim.slotPrompt,
    };
  });

  const lines: string[] = ['【维度抽卡草案】'];
  for (const slot of slots) {
    if (slot.idea) {
      lines.push(`${slot.label}：${ideaText(slot.idea)}`);
    } else {
      lines.push(`${slot.label}：？（还没想好——${slot.prompt}）`);
    }
  }
  lines.push('');
  lines.push('（把空着的维度补上，就是一张新的游戏雏形。）');

  return {
    slots,
    filledCount: slots.filter((slot) => slot.idea !== null).length,
    draftText: lines.join('\n'),
  };
}

// ─────────────────────────────── 提问清单（SCAMPER） ───────────────────────────────

export interface ScamperQuestion {
  key: string;
  name: string;
  question: string;
}

export interface ScamperResult {
  target: Idea;
  questions: ScamperQuestion[];
  draftText: string;
}

const SCAMPER: { key: string; name: string; question: string }[] = [
  {
    key: 'substitute',
    name: '替换',
    question: '把其中最核心的一个元素（主角、玩法、场景……）换成完全不同的东西，会怎样？',
  },
  {
    key: 'combine',
    name: '合并',
    question: '把它和另一个看起来最不搭的东西拼在一起，会出现什么新玩法？',
  },
  {
    key: 'adapt',
    name: '调整',
    question: '把它借到另一个完全不同的类型或领域里（比如从恐怖到治愈、从桌游到手机），会变成什么样？',
  },
  {
    key: 'magnify',
    name: '放大',
    question: '把其中最不起眼的一点放大十倍、做到极致，会是什么？',
  },
  {
    key: 'other-use',
    name: '他用',
    question: '把其中的某个东西换一种用途（把敌人当资源、把失败当线索、把场景当角色……），会怎样？',
  },
  {
    key: 'eliminate',
    name: '删减',
    question: '把它里面最习以为常的东西（血条、存档、任务列表、主角……）删掉，会怎样？',
  },
  {
    key: 'reverse',
    name: '反转',
    question: '把因果倒过来（先看结局、失败变成奖励、让 BOSS 来闯关），会怎样？',
  },
  {
    key: 'rearrange',
    name: '重组',
    question: '把它的顺序、结构或角色重新排一遍，最妙的新变化是什么？',
  },
];

/** 随机挑一条想法，围绕它给出 8 个 SCAMPER 追问 */
export function buildScamper(ideas: Idea[], seed: string): ScamperResult | null {
  if (ideas.length === 0) return null;
  const rng = createRng(seed);
  const target = pickOne(ideas, rng);
  if (!target) return null;
  const questions: ScamperQuestion[] = SCAMPER.map((item) => ({ ...item }));
  const draft = [
    `【SCAMPER 追问 · 围绕《${ideaLabel(target)}》】`,
    ...questions.map((q, index) => `${index + 1}. ${q.name}：${q.question}`),
    '',
    '挑一两个问题认真回答，答出来的就是新想法。',
  ].join('\n');
  return { target, questions, draftText: draft };
}
