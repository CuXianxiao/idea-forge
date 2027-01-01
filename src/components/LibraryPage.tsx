import { useMemo, useState } from 'react';
import { DIMENSIONS } from '../lib/dimensions';
import type { DimensionKey, Idea } from '../lib/types';
import { IconClose, IconSearch, IconShuffle, Logo } from './Icons';
import { IdeaCard } from './IdeaCard';

type FilterKey = 'all' | 'favorite' | 'fusion' | DimensionKey;

const QUICK_FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'favorite', label: '★ 收藏' },
  { key: 'fusion', label: '✦ 碰撞合成' },
  ...DIMENSIONS.map((dim) => ({ key: dim.key as FilterKey, label: dim.label })),
];

interface LibraryPageProps {
  ideas: Idea[];
  onOpenIdea: (id: string) => void;
  onGoWrite: () => void;
}

export function LibraryPage({ ideas, onOpenIdea, onGoWrite }: LibraryPageProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return ideas.filter((idea) => {
      if (filter === 'favorite' && !idea.favorite) return false;
      if (filter === 'fusion' && idea.source !== 'fusion') return false;
      if (
        filter !== 'all' &&
        filter !== 'favorite' &&
        filter !== 'fusion' &&
        idea.dimension !== filter
      ) {
        return false;
      }
      if (!keyword) return true;
      const haystack = [idea.title, idea.body, ...idea.tags].join(' ').toLowerCase();
      return haystack.includes(keyword);
    });
  }, [ideas, filter, query]);

  const openRandom = () => {
    if (ideas.length === 0) return;
    const pick = ideas[Math.floor(Math.random() * ideas.length)];
    onOpenIdea(pick.id);
  };

  return (
    <section className="page library-page" aria-label="想法库">
      <div className="page-head">
        <div>
          <h1>想法库</h1>
          <p>{ideas.length > 0 ? `一共 ${ideas.length} 条想法` : '还空着，等你点火'}</p>
        </div>
        {ideas.length > 0 && (
          <button type="button" className="btn ghost small" onClick={openRandom}>
            <IconShuffle width={15} height={15} /> 翻一条旧的
          </button>
        )}
      </div>

      {ideas.length === 0 ? (
        <div className="empty-state">
          <div className="empty-logo">
            <Logo size={64} />
          </div>
          <h2>炉子里还没有想法</h2>
          <p>先记下第一条，后面才有东西可以撞。</p>
          <button type="button" className="btn primary" onClick={onGoWrite}>
            去记第一条
          </button>
        </div>
      ) : (
        <>
          <div className="search-box">
            <IconSearch width={18} height={18} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索想法、标签…"
              aria-label="搜索想法"
            />
            {query && (
              <button
                type="button"
                className="icon-btn"
                aria-label="清除搜索"
                onClick={() => setQuery('')}
              >
                <IconClose width={16} height={16} />
              </button>
            )}
          </div>

          <div className="chip-row filter-row" role="tablist" aria-label="筛选想法">
            {QUICK_FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={filter === item.key}
                className={`chip ${filter === item.key ? 'active' : ''}`}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state small">
              <h2>没找到符合条件的想法</h2>
              <p>换个关键词，或者清除筛选看看全部。</p>
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
              >
                清除筛选
              </button>
            </div>
          ) : (
            <div className="idea-list">
              {filtered.map((idea) => (
                <IdeaCard key={idea.id} idea={idea} onOpen={onOpenIdea} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
