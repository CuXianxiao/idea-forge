import { useEffect, useState } from 'react';
import { ideaLabel } from '../lib/collision';
import { DIMENSION_MAP } from '../lib/dimensions';
import { formatFullTime } from '../lib/format';
import { METHOD_NAMES } from '../lib/methods';
import { topTags } from '../lib/tags';
import type { Idea } from '../lib/types';
import {
  IconArrowLeft,
  IconClose,
  IconPen,
  IconSpark,
  IconStar,
  IconStarFilled,
  IconTrash,
} from './Icons';
import { IdeaForm, type IdeaDraft } from './IdeaForm';

interface DetailSheetProps {
  idea: Idea;
  ideas: Idea[];
  onClose: () => void;
  onOpenIdea: (id: string) => void;
  onToggleFavorite: (idea: Idea) => void;
  onEdit: () => void;
  onDelete: (id: string) => void;
  onCollide: (id: string) => void;
}

export function IdeaDetailSheet({
  idea,
  ideas,
  onClose,
  onOpenIdea,
  onToggleFavorite,
  onEdit,
  onDelete,
  onCollide,
}: DetailSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [idea.id]);

  // 第一次点删除后，超时自动取消确认状态
  useEffect(() => {
    if (!confirmDelete) return;
    const timer = window.setTimeout(() => setConfirmDelete(false), 3200);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    onDelete(idea.id);
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <article
        className="sheet detail-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="想法详情"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet-head">
          <button type="button" className="icon-btn" aria-label="关闭" onClick={onClose}>
            <IconArrowLeft width={20} height={20} />
          </button>
          <div className="sheet-actions">
            <button
              type="button"
              className={`icon-btn ${idea.favorite ? 'on' : ''}`}
              aria-label={idea.favorite ? '取消收藏' : '收藏'}
              aria-pressed={idea.favorite}
              onClick={() => onToggleFavorite(idea)}
            >
              {idea.favorite ? (
                <IconStarFilled width={20} height={20} />
              ) : (
                <IconStar width={20} height={20} />
              )}
            </button>
            <button type="button" className="icon-btn" aria-label="编辑" onClick={onEdit}>
              <IconPen width={20} height={20} />
            </button>
            <button
              type="button"
              className={`icon-btn danger ${confirmDelete ? 'confirming' : ''}`}
              aria-label="删除想法"
              onClick={handleDelete}
            >
              {confirmDelete ? (
                <span className="confirm-text">再点一次，确认删除</span>
              ) : (
                <IconTrash width={20} height={20} />
              )}
            </button>
          </div>
        </div>

        {idea.title.trim() && <h2 className="detail-title">{idea.title}</h2>}
        <p className="detail-body">{idea.body}</p>

        {(idea.dimension || idea.tags.length > 0) && (
          <div className="chips detail-chips">
            {idea.dimension && <span className="pill">{DIMENSION_MAP[idea.dimension].label}</span>}
            {idea.tags.map((tag) => (
              <span key={tag} className="pill tagname">
                #{tag}
              </span>
            ))}
          </div>
        )}

        <div className="detail-meta">
          <span>{formatFullTime(idea.createdAt)} 记下</span>
          {idea.updatedAt - idea.createdAt > 60_000 && (
            <span> · {formatFullTime(idea.updatedAt)} 改过</span>
          )}
        </div>

        {idea.source === 'fusion' && (
          <div className="lineage">
            <h3>这条是怎么来的</h3>
            <p className="lineage-method">
              {idea.method ? `「${METHOD_NAMES[idea.method]}」` : '碰撞'}撞出来的
              {idea.parents.length > 0 ? '，来自下面这些想法：' : '。'}
            </p>
            {idea.parents.length > 0 && (
              <div className="chips">
                {idea.parents.map((parentId) => {
                  const parent = ideas.find((item) => item.id === parentId);
                  return parent ? (
                    <button
                      key={parentId}
                      type="button"
                      className="chip parent-chip"
                      onClick={() => onOpenIdea(parentId)}
                    >
                      {ideaLabel(parent, 18)}
                    </button>
                  ) : (
                    <span key={parentId} className="chip parent-chip missing">
                      已删除的想法
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="detail-actions">
          <button type="button" className="btn primary big" onClick={() => onCollide(idea.id)}>
            <IconSpark width={18} height={18} /> 拿它去碰撞
          </button>
        </div>
      </article>
    </div>
  );
}

interface EditSheetProps {
  idea: Idea;
  ideaPool: Idea[];
  onCancel: () => void;
  onSave: (idea: Idea) => Promise<void>;
}

export function IdeaEditSheet({ idea, ideaPool, onCancel, onSave }: EditSheetProps) {
  const suggestions = topTags(ideaPool, 6);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const handleSubmit = async (draft: IdeaDraft) => {
    await onSave({
      ...idea,
      title: draft.title,
      body: draft.body,
      tags: draft.tags,
      dimension: draft.dimension,
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label="编辑想法"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet-head">
          <h2 className="sheet-title">编辑想法</h2>
          <button type="button" className="icon-btn" aria-label="关闭" onClick={onCancel}>
            <IconClose width={20} height={20} />
          </button>
        </div>
        <IdeaForm
          initial={{
            title: idea.title,
            body: idea.body,
            tags: idea.tags,
            dimension: idea.dimension,
          }}
          submitLabel="保存修改"
          onSubmit={handleSubmit}
          onCancel={onCancel}
          tagSuggestions={suggestions}
        />
      </div>
    </div>
  );
}
