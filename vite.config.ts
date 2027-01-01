import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function walk(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out;
}

/**
 * 构建结束后，把 dist 里的所有文件写进 dist/sw.js 的预缓存清单，
 * 这样首次安装离线壳时就能一次性缓存全部资源。
 */
function swPrecache(): Plugin {
  return {
    name: 'idea-forge-sw-precache',
    apply: 'build',
    closeBundle() {
      const dist = path.resolve(import.meta.dirname, 'dist');
      const swPath = path.join(dist, 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const files = walk(dist)
        .filter((file) => file !== 'sw.js' && !file.endsWith('.map'))
        .sort()
        .map((file) => `./${file}`);
      const hash = crypto.createHash('sha256').update(files.join('|')).digest('hex').slice(0, 12);
      let sw = fs.readFileSync(swPath, 'utf8');
      sw = sw.replace('/*__PRECACHE__*/[]', JSON.stringify(files));
      sw = sw.replace('__VERSION__', hash);
      fs.writeFileSync(swPath, sw);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), swPrecache()],
  build: {
    target: 'es2020',
  },
});
