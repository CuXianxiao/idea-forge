import { DIMENSION_MAP } from '../lib/dimensions';
import { formatTime } from '../lib/format';
import type { Idea } from '../lib/types';

interface IdeaCardProps {
  idea: Idea;
  onOpen: (id: string) => void;
}

export function IdeaCard({ idea, onOpen }: IdeaCardProps) {
  const hasTitle = idea.title.trim().length > 0;
  const hasBody = idea.body.trim().length > 0;
  return (
    <button type="button" className="idea-card" onClick={() => onOpen(idea.id)}>
      {hasTitle && <span className="idea-title">{idea.title}</span>}
      {hasBody && (
        <span className={`idea-body ${hasTitle ? 'preview' : 'headline'}`}>{idea.body}</span>
      )}
      <span className="idea-meta">
        {idea.source === 'fusion' && (
          <span className="pill fusion">
            ✦ 碰撞{idea.parents.length > 0 ? ` · ${idea.parents.length} 条撞出` : ''}
          </span>
        )}
        {idea.dimension && <span className="pill">{DIMENSION_MAP[idea.dimension].label}</span>}
        {idea.tags.slice(0, 3).map((tag) => (
          <span key={tag} className="pill tagname">
            #{tag}
          </span>
        ))}
        {idea.tags.length > 3 && <span className="pill tagname">+{idea.tags.length - 3}</span>}
        {idea.favorite && (
          <span className="pill fav" aria-label="已收藏">
            ★
          </span>
        )}
        <span className="idea-time">{formatTime(idea.updatedAt)}</span>
      </span>
    </button>
  );
}
