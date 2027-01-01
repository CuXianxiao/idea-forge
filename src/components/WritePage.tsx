import { useMemo, useState } from 'react';
import { topTags } from '../lib/tags';
import type { Idea } from '../lib/types';
import { IdeaCard } from './IdeaCard';
import { IdeaForm, type IdeaDraft } from './IdeaForm';

interface WritePageProps {
  ideas: Idea[];
  onSave: (draft: IdeaDraft) => Promise<void>;
  onOpenIdea: (id: string) => void;
  onGoLibrary: () => void;
}

export function WritePage({ ideas, onSave, onOpenIdea, onGoLibrary }: WritePageProps) {
  const [formKey, setFormKey] = useState(0);
  const suggestions = useMemo(() => topTags(ideas, 6), [ideas]);
  const recent = ideas.slice(0, 3);

  const handleSubmit = async (draft: IdeaDraft) => {
    await onSave(draft);
    // 只有保存成功才会走到这里：清空表单，准备记下一条
    setFormKey((key) => key + 1);
  };

  return (
    <section className="page write-page" aria-label="记录想法">
      <div className="hero">
        <h1>刚才想到了什么？</h1>
        <p>一句话也行——先记下来，剩下的交给以后的你。</p>
      </div>

      <IdeaForm
        key={formKey}
        submitLabel="收进炉子"
        onSubmit={handleSubmit}
        tagSuggestions={suggestions}
      />

      {recent.length > 0 ? (
        <>
          <div className="section-head">
            <h2>最近收下的</h2>
            <button type="button" className="link-btn" onClick={onGoLibrary}>
              全部想法 →
            </button>
          </div>
          <div className="idea-list">
            {recent.map((idea) => (
              <IdeaCard key={idea.id} idea={idea} onOpen={onOpenIdea} />
            ))}
          </div>
          {ideas.length === 1 && (
            <p className="hint-line">再记一条，就可以去「碰撞」里试试把它们凑到一起了。</p>
          )}
        </>
      ) : (
        <div className="tips-card">
          <h3>三个小步骤</h3>
          <ol>
            <li>
              <b>随手记</b>：一个玩法、一个画面、一句吐槽都行。
            </li>
            <li>
              <b>贴个标签</b>：比如“玩法机制”“题材世界”，撞起来更有料。
            </li>
            <li>
              <b>攒够两条</b>：去「碰撞」让旧想法互相碰一碰。
            </li>
          </ol>
        </div>
      )}
    </section>
  );
}
