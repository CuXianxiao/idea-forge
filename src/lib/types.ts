export type DimensionKey =
  | 'gameplay'
  | 'theme'
  | 'emotion'
  | 'style'
  | 'failure'
  | 'goal';

export type CollisionMethod = 'common' | 'pair' | 'zwicky' | 'scamper';

export interface Idea {
  id: string;
  title: string;
  body: string;
  tags: string[];
  dimension: DimensionKey | null;
  createdAt: number;
  updatedAt: number;
  favorite: boolean;
  source: 'manual' | 'fusion';
  /** 由哪几条想法撞出来（血缘） */
  parents: string[];
  method: CollisionMethod | null;
  /** 当次碰撞的随机种子，保证结果可复现 */
  seed: string | null;
}

export interface BackupFile {
  app: 'idea-forge';
  version: 1;
  exportedAt: number;
  ideas: Idea[];
}
