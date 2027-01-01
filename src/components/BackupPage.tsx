import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { buildBackup, parseBackup, type MergeResult } from '../lib/backup';
import { formatFullTime } from '../lib/format';
import type { Idea } from '../lib/types';
import { IconBackup, IconDownload, IconUpload } from './Icons';

const LAST_BACKUP_KEY = 'idea-forge-last-backup';

interface BackupPageProps {
  ideas: Idea[];
  onImport: (incoming: Idea[]) => Promise<MergeResult>;
  toast: (message: string) => void;
  canInstall: boolean;
  onInstall: () => void;
}

function stamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

export function BackupPage({ ideas, onImport, toast, canInstall, onInstall }: BackupPageProps) {
  const [lastBackup, setLastBackup] = useState<number | null>(null);
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LAST_BACKUP_KEY);
      const value = raw ? Number(raw) : NaN;
      if (Number.isFinite(value) && value > 0) setLastBackup(value);
    } catch {
      // 忽略：读不到就当没备份过
    }
  }, []);

  const handleExport = () => {
    if (ideas.length === 0) {
      toast('还没有想法可以导出');
      return;
    }
    const blob = new Blob([buildBackup(ideas)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `灵感熔炉备份-${stamp(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    const now = Date.now();
    try {
      localStorage.setItem(LAST_BACKUP_KEY, String(now));
    } catch {
      // 忽略
    }
    setLastBackup(now);
    toast(`已导出 ${ideas.length} 条想法`);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImportError('');
    try {
      const text = await file.text();
      const incoming = parseBackup(text);
      if (incoming.length === 0) {
        setImportError('这个文件里没有可导入的想法。');
        return;
      }
      const result = await onImport(incoming);
      toast(`导入完成：新增 ${result.added} 条，更新 ${result.updated} 条`);
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : '导入失败，请确认文件是灵感熔炉导出的备份。',
      );
    }
  };

  const fusionCount = ideas.filter((idea) => idea.source === 'fusion').length;
  const favoriteCount = ideas.filter((idea) => idea.favorite).length;

  return (
    <section className="page backup-page" aria-label="备份与设置">
      <div className="page-head">
        <div>
          <h1>备份与设置</h1>
          <p>想法只存在这台手机上，记得偶尔存个底。</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat">
          <strong>{ideas.length}</strong>
          <span>条想法</span>
        </div>
        <div className="stat">
          <strong>{fusionCount}</strong>
          <span>条碰撞合成</span>
        </div>
        <div className="stat">
          <strong>{favoriteCount}</strong>
          <span>条收藏</span>
        </div>
      </div>

      <div className="card">
        <h2>
          <IconBackup width={18} height={18} /> 备份与恢复
        </h2>
        <p className="card-text">
          导出成一个 JSON 文件。换手机或清理浏览器前先存一份，以后导入回来。
          导入时按时间合并，不会覆盖较新的内容。
        </p>
        <div className="btn-row">
          <button type="button" className="btn primary" onClick={handleExport}>
            <IconDownload width={16} height={16} /> 导出备份
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => fileRef.current?.click()}
          >
            <IconUpload width={16} height={16} /> 导入备份
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          onChange={handleFileChange}
          aria-label="选择备份文件"
          tabIndex={-1}
        />
        {lastBackup !== null && (
          <p className="card-note">上次导出：{formatFullTime(lastBackup)}</p>
        )}
        {importError && (
          <p className="form-error" role="alert">
            {importError}
          </p>
        )}
      </div>

      <div className="card">
        <h2>装到手机主屏幕</h2>
        {canInstall ? (
          <>
            <p className="card-text">
              点下面的按钮，桌面上就会出现「灵感熔炉」，用起来像一个小应用。
            </p>
            <button type="button" className="btn primary" onClick={onInstall}>
              <IconDownload width={16} height={16} /> 安装到主屏幕
            </button>
          </>
        ) : (
          <ol className="steps">
            <li>用手机 Chrome 打开这个页面。</li>
            <li>点右上角的 ⋮ 菜单。</li>
            <li>选「安装应用」或「添加到主屏幕」。</li>
            <li>回到桌面，点「灵感熔炉」的图标就行。</li>
          </ol>
        )}
        <p className="card-note">装好后可以完全离线使用，断网也能记。</p>
      </div>

      <div className="card">
        <h2>关于你的数据</h2>
        <p className="card-text">
          所有想法都只保存在这台手机的浏览器里：不上传、不注册、不联网（这一版没有任何网络请求）。
        </p>
        <p className="card-text">
          注意：清理浏览器数据或换手机时，数据不会自己跟过去——请先用上面的「导出备份」存一份。
        </p>
      </div>

      <p className="about-line">灵感熔炉 v0.1.0 · 游戏点子速记与碰撞</p>
    </section>
  );
}
