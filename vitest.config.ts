import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // 线程池比 forks 更省资源，也避开某些沙箱环境里子进程管道被禁用的问题
    pool: 'threads',
    include: ['src/**/*.test.ts'],
  },
});
