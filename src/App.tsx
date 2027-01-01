import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackupPage } from './components/BackupPage';
import { CollidePage, type FusionInput } from './components/CollidePage';
import type { IdeaDraft } from './components/IdeaForm';
import { IconBackup, IconLibrary, IconPen, IconSpark, Logo } from './components/Icons';
import { IdeaDetailSheet, IdeaEditSheet } from './components/IdeaModals';
import { LibraryPage } from './components/LibraryPage';
import { WritePage } from './components/WritePage';
import { mergeIdeas, type MergeResult } from './lib/backup';
import { newId } from './lib/rng';
import {
  loadAllIdeas,
  removeIdea,
  requestPersistence,
  saveIdea,
  saveManyIdeas,
} from './lib/storage';
import type { Idea } from './lib/types';

type Tab = 'write' | 'library' | 'collide' | 'backup';

const TABS: { key: Tab; label: string; icon: ReactNode }[] = [
  { key: 'write', label: '记录', icon: <IconPen width={22} height={22} /> },
  { key: 'library', label: '想法库', icon: <IconLibrary width={22} height={22} /> },
  { key: 'collide', label: '碰撞', icon: <IconSpark width={22} height={22} /> },
  { key: 'backup', label: '备份', icon: <IconBackup width={22} height={22} /> },
];

const sortIdeas = (list: Idea[]): Idea[] => [...list].sort((a, b) => b.updatedAt - a.updatedAt);

export default function App() {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState<Tab>('write');
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const viewingIdea = viewingId ? ideas.find((idea) => idea.id === viewingId) ?? null : null;
  const editingIdea = editingId ? ideas.find((idea) => idea.id === editingId) ?? null : null;
  const modalOpen = Boolean(viewingIdea || editingIdea);

  const toast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  // 启动时读本地数据库
  useEffect(() => {
    let cancelled = false;
    loadAllIdeas()
      .then((list) => {
        if (!cancelled) setIdeas(sortIdeas(list));
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : '读取本地数据失败');
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    void requestPersistence();
    return () => {
      cancelled = true;
    };
  }, []);

  // 安卓 Chrome：抓住“安装到主屏幕”的时机
  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      toast('已安装到主屏幕');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [toast]);

  // 弹层打开时锁住背景滚动
  useEffect(() => {
    document.body.style.overflow = modalOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [modalOpen]);

  const switchTab = (next: Tab) => {
    setTab(next);
    window.scrollTo(0, 0);
  };

  const upsertIdea = useCallback(async (idea: Idea) => {
    await saveIdea(idea);
    setIdeas((prev) => sortIdeas([...prev.filter((item) => item.id !== idea.id), idea]));
  }, []);

  const handleCreate = useCallback(
    async (draft: IdeaDraft) => {
      const now = Date.now();
      const idea: Idea = {
        id: newId(),
        title: draft.title,
        body: draft.body,
        tags: draft.tags,
        dimension: draft.dimension,
        createdAt: now,
        updatedAt: now,
        favorite: false,
        source: 'manual',
        parents: [],
        method: null,
        seed: null,
      };
      try {
        await upsertIdea(idea);
        toast('收好了');
      } catch (error) {
        console.error(error);
        toast('保存失败，请再试一次');
        throw error;
      }
    },
    [toast, upsertIdea],
  );

  const handleToggleFavorite = useCallback(
    async (idea: Idea) => {
      const next: Idea = { ...idea, favorite: !idea.favorite, updatedAt: Date.now() };
      try {
        await upsertIdea(next);
      } catch (error) {
        console.error(error);
        toast('操作失败，请再试一次');
      }
    },
    [toast, upsertIdea],
  );

  const handleEditSave = useCallback(
    async (idea: Idea) => {
      try {
        await upsertIdea(idea);
        setEditingId(null);
        toast('改好了');
      } catch (error) {
        console.error(error);
        toast('保存失败，请再试一次');
      }
    },
    [toast, upsertIdea],
  );

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        await removeIdea(id);
        setIdeas((prev) => prev.filter((idea) => idea.id !== id));
        setSelectedIds((prev) => prev.filter((item) => item !== id));
        setViewingId((prev) => (prev === id ? null : prev));
        setEditingId((prev) => (prev === id ? null : prev));
        toast('删掉了');
      } catch (error) {
        console.error(error);
        toast('删除失败，请再试一次');
      }
    },
    [toast],
  );

  const handleSaveFusion = useCallback(
    async (input: FusionInput) => {
      const now = Date.now();
      const idea: Idea = {
        id: newId(),
        title: '',
        body: input.body,
        tags: [],
        dimension: null,
        createdAt: now,
        updatedAt: now,
        favorite: false,
        source: 'fusion',
        parents: input.parents,
        method: input.method,
        seed: input.seed,
      };
      try {
        await upsertIdea(idea);
        toast('已存进想法库');
      } catch (error) {
        console.error(error);
        toast('保存失败，请再试一次');
        throw error;
      }
    },
    [toast, upsertIdea],
  );

  const handleImport = useCallback(
    async (incoming: Idea[]): Promise<MergeResult> => {
      const merged = mergeIdeas(ideas, incoming);
      await saveManyIdeas(merged.ideas);
      setIdeas(merged.ideas);
      return merged;
    },
    [ideas],
  );

  const collideWith = useCallback((id: string) => {
    setViewingId(null);
    setEditingId(null);
    setSelectedIds([id]);
    setTab('collide');
    window.scrollTo(0, 0);
  }, []);

  const handleInstall = useCallback(async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') toast('正在安装…');
    } catch (error) {
      console.error(error);
    }
    setInstallPrompt(null);
  }, [installPrompt, toast]);

  if (!ready) {
    return (
      <div className="splash">
        <Logo size={64} />
        <h1>灵感熔炉</h1>
        <p>正在打开炉子…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="splash">
        <Logo size={64} />
        <h1>打不开炉子</h1>
        <p>{loadError}</p>
        <p>请确认浏览器没有开着无痕模式，然后重试。</p>
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>
          再试一次
        </button>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Logo size={26} />
          <span className="brand-name">灵感熔炉</span>
          <span className="brand-en">IDEA FORGE</span>
        </div>
        {installPrompt && (
          <button type="button" className="install-pill" onClick={handleInstall}>
            安装到主屏幕
          </button>
        )}
      </header>

      <main className="main">
        <div className="page-wrap" hidden={tab !== 'write'}>
          <WritePage
            ideas={ideas}
            onSave={handleCreate}
            onOpenIdea={setViewingId}
            onGoLibrary={() => switchTab('library')}
          />
        </div>
        <div className="page-wrap" hidden={tab !== 'library'}>
          <LibraryPage
            ideas={ideas}
            onOpenIdea={setViewingId}
            onGoWrite={() => switchTab('write')}
          />
        </div>
        <div className="page-wrap" hidden={tab !== 'collide'}>
          <CollidePage
            ideas={ideas}
            selectedIds={selectedIds}
            setSelectedIds={setSelectedIds}
            onSaveFusion={handleSaveFusion}
            onOpenIdea={setViewingId}
            onGoWrite={() => switchTab('write')}
            toast={toast}
            active={tab === 'collide'}
          />
        </div>
        <div className="page-wrap" hidden={tab !== 'backup'}>
          <BackupPage
            ideas={ideas}
            onImport={handleImport}
            toast={toast}
            canInstall={Boolean(installPrompt)}
            onInstall={handleInstall}
          />
        </div>
      </main>

      <nav className="tabbar" aria-label="主导航">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`tab ${tab === item.key ? 'active' : ''}`}
            aria-current={tab === item.key ? 'page' : undefined}
            onClick={() => switchTab(item.key)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {viewingIdea && !editingIdea && (
        <IdeaDetailSheet
          idea={viewingIdea}
          ideas={ideas}
          onClose={() => setViewingId(null)}
          onOpenIdea={(id) => setViewingId(id)}
          onToggleFavorite={handleToggleFavorite}
          onEdit={() => setEditingId(viewingIdea.id)}
          onDelete={handleDelete}
          onCollide={collideWith}
        />
      )}
      {editingIdea && (
        <IdeaEditSheet
          idea={editingIdea}
          ideaPool={ideas}
          onCancel={() => setEditingId(null)}
          onSave={handleEditSave}
        />
      )}

      {toastMsg && (
        <div className="toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
