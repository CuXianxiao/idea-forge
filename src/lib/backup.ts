import { isDimensionKey } from './dimensions';
import type { CollisionMethod, BackupFile, Idea } from './types';

export const BACKUP_APP = 'idea-forge';
export const BACKUP_VERSION = 1;

const METHODS: CollisionMethod[] = ['common', 'pair', 'zwicky', 'scamper'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asTimestamp(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

/** 把来源不明的数据清洗成合法的 Idea；不像一条想法就返回 null */
export function sanitizeIdea(raw: unknown, now = Date.now()): Idea | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id).trim();
  if (!id) return null;

  const title = asString(raw.title).slice(0, 200);
  const body = asString(raw.body).slice(0, 20000);
  if (!title.trim() && !body.trim()) return null;

  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.map((t) => asString(t).trim()).filter(Boolean))].slice(0, 30)
    : [];

  const createdAt = asTimestamp(raw.createdAt, now);
  const updatedAt = asTimestamp(raw.updatedAt, createdAt);
  const parents = Array.isArray(raw.parents)
    ? [...new Set(raw.parents.map((p) => asString(p).trim()).filter(Boolean))]
    : [];
  const method = typeof raw.method === 'string' && (METHODS as string[]).includes(raw.method)
    ? (raw.method as CollisionMethod)
    : null;

  return {
    id,
    title,
    body,
    tags,
    dimension: isDimensionKey(raw.dimension) ? raw.dimension : null,
    createdAt,
    updatedAt,
    favorite: raw.favorite === true,
    source: raw.source === 'fusion' ? 'fusion' : 'manual',
    parents,
    method,
    seed: typeof raw.seed === 'string' ? raw.seed : null,
  };
}

export function buildBackup(ideas: Idea[]): string {
  const data: BackupFile = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    ideas,
  };
  return JSON.stringify(data, null, 2);
}

/** 解析备份文件，返回其中合法的想法；格式不对时抛出带中文说明的错误 */
export function parseBackup(text: string): Idea[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('这个文件不是有效的备份文件（内容不是 JSON）。');
  }
  if (!isRecord(data) || data.app !== BACKUP_APP || !Array.isArray(data.ideas)) {
    throw new Error('这不是「灵感熔炉」导出的备份文件。');
  }
  const result: Idea[] = [];
  const seen = new Set<string>();
  for (const raw of data.ideas) {
    const idea = sanitizeIdea(raw);
    if (idea && !seen.has(idea.id)) {
      seen.add(idea.id);
      result.push(idea);
    }
  }
  return result;
}

export interface MergeResult {
  ideas: Idea[];
  added: number;
  updated: number;
  unchanged: number;
}

/** 按 id 合并：新 id 直接加入；同 id 取更新时间较新的那条 */
export function mergeIdeas(existing: Idea[], incoming: Idea[]): MergeResult {
  const map = new Map(existing.map((idea) => [idea.id, idea]));
  let added = 0;
  let updated = 0;
  let unchanged = 0;
  for (const item of incoming) {
    const current = map.get(item.id);
    if (!current) {
      map.set(item.id, item);
      added += 1;
    } else if (item.updatedAt > current.updatedAt) {
      map.set(item.id, item);
      updated += 1;
    } else {
      unchanged += 1;
    }
  }
  const ideas = [...map.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  return { ideas, added, updated, unchanged };
}
