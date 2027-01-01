import type { Idea } from './types';

const DB_NAME = 'idea-forge';
const DB_VERSION = 1;
const STORE = 'ideas';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('这台设备的浏览器不支持本地存储（IndexedDB）。'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('打开本地数据库失败。'));
  });
}

export async function loadAllIdeas(): Promise<Idea[]> {
  const db = await openDb();
  try {
    return await new Promise<Idea[]>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result as Idea[]);
      req.onerror = () => reject(req.error ?? new Error('读取本地想法失败。'));
    });
  } finally {
    db.close();
  }
}

export async function saveIdea(idea: Idea): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(idea);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('保存失败。'));
      tx.onabort = () => reject(tx.error ?? new Error('保存被中止。'));
    });
  } finally {
    db.close();
  }
}

export async function saveManyIdeas(ideas: Idea[]): Promise<void> {
  if (ideas.length === 0) return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const idea of ideas) store.put(idea);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('写入失败。'));
      tx.onabort = () => reject(tx.error ?? new Error('写入被中止。'));
    });
  } finally {
    db.close();
  }
}

export async function removeIdea(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('删除失败。'));
      tx.onabort = () => reject(tx.error ?? new Error('删除被中止。'));
    });
  } finally {
    db.close();
  }
}

/** 请求浏览器不要把本站数据当缓存随意清掉（支持的话） */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // 忽略：持久化只是锦上添花
  }
  return false;
}
