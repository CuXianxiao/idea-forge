import type { CollisionMethod, Idea } from './types';

/**
 * 预留的「AI 串联」接口（第二期用）。
 *
 * 第一版只跑本地算法（src/lib/collision.ts），不联网。
 * 以后想接大模型时，新写一个对象实现 AiCollisionProvider：
 *   - 把请求里的 ideas / method / prompt 拼成提示词发给你的模型服务；
 *   - 返回整理好的文本；
 *   - 在界面上把它作为「第五种碰撞方式」暴露出来即可。
 * 本地算法和这个接口互不影响。
 */
export interface AiCollisionRequest {
  ideas: Idea[];
  method: CollisionMethod | 'free';
  /** 用户额外补充的要求，例如「再天马行空一点」 */
  prompt?: string;
}

export interface AiCollisionResult {
  /** 生成结果正文，可以直接存成一张新的合成想法 */
  text: string;
  /** 可选：模型名称，便于界面标注 */
  model?: string;
}

export interface AiCollisionProvider {
  id: string;
  name: string;
  /** 没有配置 API Key / 没联网时返回 false，界面据此隐藏入口 */
  available(): boolean;
  collide(request: AiCollisionRequest): Promise<AiCollisionResult>;
}

/** 当前没有接入任何 AI 服务 */
export const aiProvider: AiCollisionProvider | null = null;
