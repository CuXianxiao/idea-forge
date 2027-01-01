import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildPairPrompts,
  buildScamper,
  drawZwicky,
  findCommon,
  ideaLabel,
  ideaText,
} from '../lib/collision';
import { copyText } from '../lib/clipboard';
import { METHODS } from '../lib/methods';
import { newSeed } from '../lib/rng';
import type { CollisionMethod, DimensionKey, Idea } from '../lib/types';
import {
  IconCheck,
  IconCopy,
  IconDice,
  IconLock,
  IconQuestion,
  IconShuffle,
  IconSpark,
  IconTarget,
  IconUnlock,
} from './Icons';

export interface FusionInput {
  body: string;
  parents: string[];
  method: CollisionMethod;
  seed: string;
}

interface CollidePageProps {
  ideas: Idea[];
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  onSaveFusion: (input: FusionInput) => Promise<void>;
  onOpenIdea: (id: string) => void;
  onGoWrite: () => void;
  toast: (message: string) => void;
  /** 当前是否显示在屏幕上；切回本页时清空上一次的结果 */
  active: boolean;
}

function methodIcon(key: CollisionMethod) {
  switch (key) {
    case 'common':
      return <IconTarget width={22} height={22} />;
    case 'pair':
      return <IconSpark width={22} height={22} />;
    case 'zwicky':
      return <IconDice width={22} height={22} />;
    case 'scamper':
      return <IconQuestion width={22} height={22} />;
  }
}

export function CollidePage({
  ideas,
  selectedIds,
  setSelectedIds,
  onSaveFusion,
  onOpenIdea,
  onGoWrite,
  toast,
  active,
}: CollidePageProps) {
  const [method, setMethod] = useState<CollisionMethod | null>(null);
  const [seed, setSeed] = useState(() => newSeed());
  const [locked, setLocked] = useState<Partial<Record<DimensionKey, string>>>({});
  const [saving, setSaving] = useState(false);
  const resultRef = useRef<HTMLElement | null>(null);

  const selectionKey = selectedIds.join('|');

  // 换了选中的想法、或重新进入本页时，清掉上一次的碰撞结果
  useEffect(() => {
    setMethod(null);
    setLocked({});
  }, [selectionKey, active]);

  const selected = useMemo(
    () =>
      selectedIds
        .map((id) => ideas.find((idea) => idea.id === id))
        .filter((idea): idea is Idea => Boolean(idea)),
    [ideas, selectedIds],
  );

  const common = useMemo(() => (method === 'common' ? findCommon(selected) : null), [method, selected]);
  const pair = useMemo(
    () => (method === 'pair' ? buildPairPrompts(selected, seed) : null),
    [method, selected, seed],
  );
  const zwicky = useMemo(
    () => (method === 'zwicky' ? drawZwicky(selected, seed, locked) : null),
    [method, selected, seed, locked],
  );
  const scamper = useMemo(
    () => (method === 'scamper' ? buildScamper(selected, seed) : null),
    [method, selected, seed],
  );

  // 选了碰撞方式后，把结果区滚进视野
  useEffect(() => {
    if (!method || !active) return;
    const frame = window.requestAnimationFrame(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [method, active]);

  const togglePick = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else if (selectedIds.length >= 4) {
      toast('最多选 4 条，已经够热闹了');
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const pickRandom = () => {
    if (ideas.length < 2) {
      toast('至少要有两条想法才能碰撞');
      return;
    }
    const pool = [...ideas];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setSelectedIds(pool.slice(0, 2).map((idea) => idea.id));
  };

  const chooseMethod = (key: CollisionMethod) => {
    setMethod(key);
    setLocked({});
    setSeed(newSeed());
  };

  const reroll = () => setSeed(newSeed());

  const handleCopy = async (text: string) => {
    const ok = await copyText(text);
    toast(ok ? '已复制到剪贴板' : '复制失败，可以长按文字手动复制');
  };

  const saveResult = async (body: string, parents: string[]) => {
    if (!method || saving) return;
    setSaving(true);
    try {
      await onSaveFusion({ body, parents, method, seed });
      setMethod(null);
      setLocked({});
      setSelectedIds([]);
    } catch {
      // 失败提示由上层负责；保留结果，方便重试
    } finally {
      setSaving(false);
    }
  };

  const toggleLock = (dimension: DimensionKey) => {
    const slot = zwicky?.slots.find((item) => item.dimension === dimension);
    if (!slot?.idea) return;
    const ideaId = slot.idea.id;
    setLocked((prev) => {
      const next = { ...prev };
      if (next[dimension]) delete next[dimension];
      else next[dimension] = ideaId;
      return next;
    });
  };

  if (ideas.length < 2) {
    return (
      <section className="page collide-page" aria-label="碰撞">
        <div className="page-head">
          <div>
            <h1>撞一撞</h1>
            <p>选 2～4 条想法，让它们出点火花。</p>
          </div>
        </div>
        <div className="empty-state">
          <div className="empty-logo">
            <IconSpark width={48} height={48} />
          </div>
          <h2>还差 {2 - ideas.length} 条想法</h2>
          <p>先记下至少两条不同的想法，再回来让它们碰一碰。</p>
          <button type="button" className="btn primary" onClick={onGoWrite}>
            去记录想法
          </button>
        </div>
      </section>
    );
  }

  const activeDef = METHODS.find((item) => item.key === method) ?? null;

  return (
    <section className="page collide-page" aria-label="碰撞">
      <div className="page-head">
        <div>
          <h1>撞一撞</h1>
          <p>选 2～4 条想法，让它们出点火花。</p>
        </div>
      </div>

      <div className="section-head">
        <h2>
          第一步 · 选想法 <span className="count-badge">{selectedIds.length}/4</span>
        </h2>
        <div className="head-actions">
          <button type="button" className="btn ghost small" onClick={pickRandom}>
            <IconShuffle width={14} height={14} /> 随机 2 条
          </button>
          {selectedIds.length > 0 && (
            <button type="button" className="btn ghost small" onClick={() => setSelectedIds([])}>
              清空
            </button>
          )}
        </div>
      </div>

      <div className="pick-list">
        {ideas.map((idea) => {
          const activePick = selectedIds.includes(idea.id);
          return (
            <button
              key={idea.id}
              type="button"
              role="checkbox"
              aria-checked={activePick}
              className={`pick-row ${activePick ? 'active' : ''}`}
              onClick={() => togglePick(idea.id)}
            >
              <span className="pick-check">{activePick && <IconCheck width={14} height={14} />}</span>
              <span className="pick-text">{ideaLabel(idea, 34)}</span>
            </button>
          );
        })}
      </div>

      <div className="section-head">
        <h2>第二步 · 挑一种碰撞方式</h2>
      </div>
      <div className="method-grid">
        {METHODS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`method-card ${method === item.key ? 'active' : ''}`}
            aria-pressed={method === item.key}
            disabled={selectedIds.length < 2}
            onClick={() => chooseMethod(item.key)}
          >
            <span className={`method-icon ${item.key}`}>{methodIcon(item.key)}</span>
            <span className="method-name">{item.name}</span>
            <span className="method-desc">{item.desc}</span>
          </button>
        ))}
      </div>
      {selectedIds.length < 2 && (
        <p className="hint-line">
          先选够 2 条想法，才能挑碰撞方式{selectedIds.length === 1 ? '（还差 1 条）' : ''}。
        </p>
      )}

      {activeDef && (
        <section className="result-panel" ref={resultRef} aria-live="polite">
          <div className="result-head">
            <h2>
              <span className={`method-dot ${activeDef.key}`} />
              {activeDef.name}
            </h2>
            {method !== 'common' && (
              <button type="button" className="btn ghost small" onClick={reroll}>
                <IconShuffle width={14} height={14} /> 换一批
              </button>
            )}
          </div>

          {common && (
            <div className="result-card">
              <p className="result-summary">{common.summary}</p>
              {common.hasCommon && (
                <div className="common-groups">
                  {common.keywords.length > 0 && (
                    <div className="common-group">
                      <span className="group-label">重复出现的词</span>
                      <div className="chips">
                        {common.keywords.map((keyword) => (
                          <span key={keyword.word} className="chip shared">
                            {keyword.word}
                            <em>{keyword.count} 条</em>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {common.tags.length > 0 && (
                    <div className="common-group">
                      <span className="group-label">共享标签</span>
                      <div className="chips">
                        {common.tags.map((tag) => (
                          <span key={tag.key} className="chip shared">
                            #{tag.key}
                            <em>{tag.count} 条</em>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {common.dimensions.length > 0 && (
                    <div className="common-group">
                      <span className="group-label">都在关注的方面</span>
                      <div className="chips">
                        {common.dimensions.map((dim) => (
                          <span key={dim.key} className="chip shared">
                            {dim.key}
                            <em>{dim.count} 条</em>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
              <div className="result-actions">
                <button
                  type="button"
                  className="btn primary"
                  disabled={saving}
                  onClick={() => saveResult(common.draftText, selectedIds)}
                >
                  存成新想法
                </button>
              </div>
            </div>
          )}

          {pair && (
            <div className="result-card">
              <div className="pool-row">
                {pair.pool.map((idea, index) => (
                  <Fragment key={idea.id}>
                    {index > 0 && <span className="times">×</span>}
                    <button
                      type="button"
                      className="pool-chip"
                      onClick={() => onOpenIdea(idea.id)}
                    >
                      {ideaLabel(idea, 16)}
                    </button>
                  </Fragment>
                ))}
              </div>
              <p className="result-hint">
                不用每个都答——挑一个最让你心动的，顺着往下想。
              </p>
              <ol className="prompt-list">
                {pair.prompts.map((prompt) => (
                  <li key={prompt.id} className="prompt-item">
                    <p>{prompt.text}</p>
                    <div className="prompt-actions">
                      <button
                        type="button"
                        className="btn ghost small"
                        onClick={() => handleCopy(prompt.text)}
                      >
                        <IconCopy width={13} height={13} /> 复制
                      </button>
                      <button
                        type="button"
                        className="btn flame-ghost small"
                        disabled={saving}
                        onClick={() =>
                          saveResult(
                            prompt.text,
                            pair.pool.map((idea) => idea.id),
                          )
                        }
                      >
                        存成想法
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {zwicky && (
            <div className="result-card">
              <p className="result-hint">
                每个方面从选中的想法里抽了一张。满意的先「锁定」，再重抽其余的；空着的可以自己补上。
              </p>
              <div className="slot-list">
                {zwicky.slots.map((slot) => (
                  <div key={slot.dimension} className={`slot ${slot.locked ? 'locked' : ''}`}>
                    <div className="slot-head">
                      <span className="slot-label">{slot.label}</span>
                      <button
                        type="button"
                        className={`lock-btn ${slot.locked ? 'on' : ''}`}
                        disabled={!slot.idea}
                        aria-pressed={slot.locked}
                        onClick={() => toggleLock(slot.dimension)}
                      >
                        {slot.locked ? (
                          <IconLock width={13} height={13} />
                        ) : (
                          <IconUnlock width={13} height={13} />
                        )}
                        {slot.locked ? '已锁定' : '锁定'}
                      </button>
                    </div>
                    {slot.idea ? (
                      <>
                        <p className="slot-body">{ideaText(slot.idea)}</p>
                        <span className="slot-from">来自《{ideaLabel(slot.idea, 18)}》</span>
                      </>
                    ) : (
                      <p className="slot-body empty">？还没想好——{slot.prompt}</p>
                    )}
                  </div>
                ))}
              </div>
              <div className="result-actions">
                <button type="button" className="btn ghost" onClick={reroll}>
                  <IconShuffle width={14} height={14} /> 重抽未锁定的
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={saving}
                  onClick={() => saveResult(zwicky.draftText, selectedIds)}
                >
                  存成新想法
                </button>
              </div>
            </div>
          )}

          {scamper && (
            <div className="result-card">
              <div className="pool-row">
                <span className="result-hint">围绕</span>
                <button
                  type="button"
                  className="pool-chip"
                  onClick={() => onOpenIdea(scamper.target.id)}
                >
                  《{ideaLabel(scamper.target, 18)}》
                </button>
                <span className="result-hint">问 8 个怪问题</span>
              </div>
              <ol className="scamper-list">
                {scamper.questions.map((question, index) => (
                  <li key={question.key}>
                    <span className="q-index">{index + 1}</span>
                    <div>
                      <strong>{question.name}</strong>
                      <p>{question.question}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="result-actions">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => handleCopy(scamper.draftText)}
                >
                  <IconCopy width={14} height={14} /> 复制全部
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={saving}
                  onClick={() => saveResult(scamper.draftText, [scamper.target.id])}
                >
                  存成问题清单
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
