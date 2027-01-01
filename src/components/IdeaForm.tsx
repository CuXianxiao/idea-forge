import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { DIMENSION_MAP, DIMENSIONS } from '../lib/dimensions';
import type { DimensionKey } from '../lib/types';
import { IconClose } from './Icons';

export interface IdeaDraft {
  title: string;
  body: string;
  tags: string[];
  dimension: DimensionKey | null;
}

interface IdeaFormProps {
  initial?: Partial<IdeaDraft>;
  submitLabel: string;
  onSubmit: (draft: IdeaDraft) => void | Promise<void>;
  onCancel?: () => void;
  tagSuggestions?: string[];
  autoFocus?: boolean;
}

function parseTags(raw: string): string[] {
  return raw
    .split(/[,，、;；\s]+/)
    .map((tag) => tag.trim().replace(/^#+/, '').trim())
    .filter(Boolean);
}

function mergeTags(base: string[], extra: string[]): string[] {
  const seen = new Set(base.map((tag) => tag.toLowerCase()));
  const out = [...base];
  for (const tag of extra) {
    const key = tag.toLowerCase();
    if (!key || seen.has(key)) continue;
    if (out.length >= 10) break;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

export function IdeaForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  tagSuggestions = [],
  autoFocus = false,
}: IdeaFormProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [dimension, setDimension] = useState<DimensionKey | null>(initial?.dimension ?? null);
  const [tagInput, setTagInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const addTag = (raw?: string) => {
    const next = parseTags(raw ?? tagInput);
    setTagInput('');
    if (next.length === 0) return;
    setTags((prev) => mergeTags(prev, next));
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((item) => item.toLowerCase() !== tag.toLowerCase()));
  };

  const handleTagKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
      event.preventDefault();
      addTag();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (!title.trim() && !body.trim()) {
      setError('先写一句也行，哪怕只有半句。');
      return;
    }
    setError('');
    setBusy(true);
    const finalTags = mergeTags(mergeTags(tags, parseTags(tagInput)), []);
    try {
      await onSubmit({ title: title.trim(), body: body.trim(), tags: finalTags, dimension });
    } catch (error) {
      // 错误提示由上层负责；这里保留表单内容，方便重试
      console.error('保存想法失败', error);
    } finally {
      setBusy(false);
    }
  };

  const suggestionList = tagSuggestions
    .filter((suggestion) => !tags.some((tag) => tag.toLowerCase() === suggestion.toLowerCase()))
    .slice(0, 6);

  return (
    <form className="capture-card idea-form" onSubmit={handleSubmit} noValidate>
      <input
        className="title-input"
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
          if (error) setError('');
        }}
        placeholder="给想法起个名字（可不填）"
        aria-label="标题（可不填）"
        maxLength={80}
        autoFocus={autoFocus}
        enterKeyHint="next"
      />
      <textarea
        className="body-input"
        value={body}
        onChange={(event) => {
          setBody(event.target.value);
          if (error) setError('');
        }}
        placeholder="一句话就行：一个玩法、一个设定、一个画面……"
        aria-label="想法内容"
        rows={4}
        maxLength={4000}
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="field">
        <span className="field-label">
          它主要在说哪方面？<em>可不选</em>
        </span>
        <div className="chips" role="group" aria-label="想法所属维度">
          {DIMENSIONS.map((dim) => (
            <button
              key={dim.key}
              type="button"
              className={`chip dim-chip ${dimension === dim.key ? 'active' : ''}`}
              aria-pressed={dimension === dim.key}
              title={dim.hint}
              onClick={() => setDimension(dimension === dim.key ? null : dim.key)}
            >
              {dim.label}
            </button>
          ))}
        </div>
        {dimension && <p className="dim-hint">{DIMENSION_MAP[dimension].hint}</p>}
      </div>

      <div className="field">
        <span className="field-label">
          标签<em>可选，帮你以后串起来</em>
        </span>
        {tags.length > 0 && (
          <div className="chips">
            {tags.map((tag) => (
              <span key={tag} className="chip tag-chip">
                #{tag}
                <button
                  type="button"
                  className="chip-x"
                  aria-label={`移除标签 ${tag}`}
                  onClick={() => removeTag(tag)}
                >
                  <IconClose width={12} height={12} />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="tag-input-row">
          <input
            value={tagInput}
            onChange={(event) => setTagInput(event.target.value)}
            onKeyDown={handleTagKey}
            placeholder="输入标签，回车添加"
            aria-label="新标签"
            maxLength={20}
            enterKeyHint="done"
          />
          <button
            type="button"
            className="btn ghost small"
            onClick={() => addTag()}
            disabled={!tagInput.trim()}
          >
            加标签
          </button>
        </div>
        {suggestionList.length > 0 && (
          <div className="suggest-row">
            <span>常用：</span>
            {suggestionList.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="link-btn"
                onClick={() => addTag(suggestion)}
              >
                #{suggestion}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="form-actions">
        {onCancel && (
          <button type="button" className="btn ghost" onClick={onCancel}>
            取消
          </button>
        )}
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? '保存中…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
