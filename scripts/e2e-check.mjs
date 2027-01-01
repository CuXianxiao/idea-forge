/**
 * 手机视口（390×844）无头 Edge 自动化检查。
 * 用法：先运行 `vite preview --port 4317`，再运行 `node scripts/e2e-check.mjs`。
 * 规则：只用无头 Playwright + launchPersistentContext + msedge；隔离 profile 放在仓内 .cache/，结束时关闭并清理。
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.APP_URL || 'http://127.0.0.1:4317/';
const root = process.cwd();
const profileDir = path.join(root, '.cache', 'pw-profile');
const shotsDir = path.join(root, 'docs', 'screenshots');
const reportPath = path.join(root, '.cache', 'e2e-report.json');
const exportPath = path.join(root, '.cache', 'export-test.json');
const importPath = path.join(root, '.cache', 'import-test.json');

fs.mkdirSync(shotsDir, { recursive: true });
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.rmSync(profileDir, { recursive: true, force: true });

const edgeCandidates = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];
const executablePath = edgeCandidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) throw new Error('找不到 msedge.exe');

const results = [];
const consoleErrors = [];
const screenshots = [];

async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ name, status: 'pass', ms: Date.now() - started });
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push({
      name,
      status: 'fail',
      ms: Date.now() - started,
      error: String(error?.stack ?? error),
    });
    console.log(`FAIL  ${name}\n${error?.message ?? error}`);
    throw error;
  }
}

const context = await chromium.launchPersistentContext(profileDir, {
  headless: true,
  executablePath,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
  args: ['--enable-gpu', '--use-angle=d3d11'],
});

const page = context.pages()[0] ?? (await context.newPage());
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));

const goTab = (name) =>
  page.locator('.tabbar').getByRole('button', { name, exact: true }).click();

async function waitFormCleared() {
  await page.waitForFunction(() => {
    const title = document.querySelector('.write-page .title-input');
    const body = document.querySelector('.write-page .body-input');
    return Boolean(title) && Boolean(body) && title.value === '' && body.value === '';
  });
}

async function createIdea({ title = '', body, dimension = null, tags = [], pendingTags = [] }) {
  const form = page.locator('.write-page .idea-form');
  await form.getByPlaceholder('给想法起个名字（可不填）').fill(title);
  await form.getByLabel('想法内容').fill(body);
  if (dimension) {
    await form.getByRole('button', { name: dimension, exact: true }).click();
  }
  for (const tag of tags) {
    const input = form.getByLabel('新标签');
    await input.fill(tag);
    await input.press('Enter');
    await form.locator('.tag-chip', { hasText: `#${tag}` }).first().waitFor();
  }
  for (const tag of pendingTags) {
    await form.getByLabel('新标签').fill(tag);
  }
  await form.getByRole('button', { name: '收进炉子' }).click();
  await waitFormCleared();
}

async function assertNoOverflow(label) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert.ok(overflow <= 1, `${label} 出现横向溢出 ${overflow}px`);
}

async function shoot(name, options = {}) {
  const file = path.join(shotsDir, name);
  await page.screenshot({ path: file, ...options });
  screenshots.push(name);
}

async function waitNoToast() {
  await page.locator('.toast').waitFor({ state: 'detached', timeout: 4500 }).catch(() => {});
}

/** 截取页面内某个区块：先等提示条消失，再临时隐藏固定的顶栏/底栏，避免遮挡 */
async function shootElement(locator, name) {
  await waitNoToast();
  const style = await page.addStyleTag({
    content: '.topbar, .tabbar { visibility: hidden !important; }',
  });
  try {
    await locator.screenshot({ path: path.join(shotsDir, name) });
  } finally {
    await style.evaluate((el) => el.remove());
  }
  screenshots.push(name);
}

// 按完全匹配的名称勾选，避免正文里提到某个标题的合成想法被一起选中
const pickRow = (text) => page.getByRole('checkbox', { name: text, exact: true });
const methodCard = (text) => page.locator('.method-card').filter({ hasText: text });
const detailDialog = () => page.getByRole('dialog', { name: '想法详情' });

try {
  // ── 1. 打开应用 ──
  await step('打开应用（390×844 手机视口）', async () => {
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: '刚才想到了什么？' }).waitFor();
    assert.equal(await page.title(), '灵感熔炉');
    await assertNoOverflow('记录页');
    const sw = await page.evaluate(() => 'serviceWorker' in navigator && 'indexedDB' in window);
    assert.equal(sw, true);
  });

  await step('PWA manifest、图标与可安装性检查', async () => {
    // 在页面内 fetch，走浏览器自己的网络栈（本地预览和线上 HTTPS 都适用）
    const info = await page.evaluate(async () => {
      const res = await fetch('./manifest.webmanifest', { cache: 'no-store' });
      const manifest = await res.json();
      const icons = [];
      for (const icon of manifest.icons) {
        const iconRes = await fetch(new URL(icon.src, document.baseURI).href);
        const bytes = await iconRes.blob();
        icons.push({ src: icon.src, status: iconRes.status, size: bytes.size });
      }
      return { status: res.status, manifest, icons };
    });
    assert.equal(info.status, 200);
    const manifest = info.manifest;
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.short_name, '灵感熔炉');
    assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
    assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'));
    for (const icon of info.icons) {
      assert.equal(icon.status, 200, icon.src);
      assert.ok(icon.size > 2000, `${icon.src} 文件过小`);
    }
    const cdp = await context.newCDPSession(page);
    const appManifest = await cdp.send('Page.getAppManifest');
    assert.equal((appManifest.errors ?? []).length, 0, JSON.stringify(appManifest.errors));
    await cdp.detach();
  });

  // ── 2. 速记 ──
  await step('速记：连续保存 4 条想法（标题/正文/维度/标签）', async () => {
    await createIdea({
      title: '时间循环的侦探',
      body: '每天醒来都回到同一天，靠盘问镇上的人找出凶手。',
      dimension: '题材世界',
      tags: ['悬疑', '循环'],
    });
    await createIdea({
      title: '深夜食堂',
      body: '经营一家只在午夜开门的小食堂，听客人讲心事。',
      dimension: '题材世界',
      tags: ['治愈'],
    });
    await createIdea({
      title: '猫咪潜行',
      body: '夜里溜进邻居家偷小鱼干，不能被任何人看见。',
      dimension: '玩法机制',
      tags: ['潜行'],
    });
    await createIdea({
      title: '失败的代价',
      body: '被抓住就丢掉今晚所有收获。',
      dimension: '失败代价',
      pendingTags: ['代价'], // 没按回车，直接点保存，也要把标签收进去
    });
    const cards = page.locator('.write-page .idea-card');
    assert.equal(await cards.count(), 3);
    assert.ok((await cards.first().innerText()).includes('失败的代价'));
  });

  await step('记录页截图（填入一份演示草稿）', async () => {
    const form = page.locator('.write-page .idea-form');
    await form.getByPlaceholder('给想法起个名字（可不填）').fill('灯塔守夜人');
    await form
      .getByLabel('想法内容')
      .fill('扮演偏远小岛的守夜人，每晚都要决定灯塔照着谁、又让谁藏进黑暗里。');
    await form.getByRole('button', { name: '情绪体验', exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await waitNoToast();
    await shoot('01-write.png');
    await form.getByLabel('想法内容').fill('');
    await form.getByPlaceholder('给想法起个名字（可不填）').fill('');
    await form.getByRole('button', { name: '情绪体验', exact: true }).click();
  });

  // ── 3. 想法库 ──
  await step('想法库：列表、搜索、筛选、无横向溢出', async () => {
    await goTab('想法库');
    await page.getByRole('heading', { name: '想法库', exact: true }).waitFor();
    const cards = page.locator('.library-page .idea-card');
    await page.waitForFunction(() => document.querySelectorAll('.library-page .idea-card').length === 4);
    assert.equal(await cards.count(), 4);
    await assertNoOverflow('想法库');

    await page.getByLabel('搜索想法').fill('食堂');
    await page.waitForFunction(() => document.querySelectorAll('.library-page .idea-card').length === 1);
    assert.ok((await cards.first().innerText()).includes('深夜食堂'));
    await page.getByRole('button', { name: '清除搜索' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.library-page .idea-card').length === 4);

    await page.locator('.filter-row').getByRole('tab', { name: '★ 收藏' }).click();
    await page.getByText('没找到符合条件的想法').waitFor();
    await page.locator('.filter-row').getByRole('tab', { name: '全部', exact: true }).click();
    // 没按回车直接保存的标签也要收进去
    assert.ok(
      (await page.locator('.library-page .idea-card').filter({ hasText: '失败的代价' }).innerText()).includes('#代价'),
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    await waitNoToast();
    await shoot('02-library.png');
  });

  await step('想法详情：打开、收藏切换、关闭', async () => {
    await page.locator('.library-page .idea-card').filter({ hasText: '时间循环的侦探' }).click();
    await detailDialog().waitFor();
    assert.ok((await detailDialog().innerText()).includes('每天醒来都回到同一天'));
    await detailDialog().getByRole('button', { name: '收藏', exact: true }).click();
    await detailDialog().getByRole('button', { name: '取消收藏' }).waitFor();
    await detailDialog().getByRole('button', { name: '关闭' }).click();
    await detailDialog().waitFor({ state: 'detached' });
  });

  // ── 4. 碰撞：找共同点 ──
  await step('碰撞 · 找共同点：生成共同线索并存成新想法', async () => {
    await goTab('碰撞');
    await page.getByRole('heading', { name: '撞一撞', exact: true }).waitFor();
    await pickRow('时间循环的侦探').click();
    await pickRow('深夜食堂').click();
    assert.equal(await page.locator('.count-badge').innerText(), '2/4');
    await assertNoOverflow('碰撞页');
    await methodCard('找共同点').click();
    await page.locator('.result-panel').waitFor();
    const summary = await page.locator('.result-summary').innerText();
    // 这两条想法真正共有的线索是「题材世界」这个维度（「时间循环」只属于其中一条，不该算共同点）
    assert.ok(summary.includes('题材世界'), summary);
    assert.ok(summary.includes('都在关注'), summary);
    assert.ok(!summary.startsWith('它们看起来各想各的'), summary);
    await shootElement(page.locator('.result-panel'), '03-collide-common.png');
    await page.locator('.result-card').getByRole('button', { name: '存成新想法' }).click();
    await page.locator('.result-panel').waitFor({ state: 'detached' });
    await page.locator('.toast').filter({ hasText: '已存进想法库' }).waitFor();
  });

  await step('碰撞 · 强行配对：4 个引导问题、保存其中一个', async () => {
    await pickRow('时间循环的侦探').click();
    await pickRow('猫咪潜行').click();
    await methodCard('强行配对').click();
    await page.locator('.prompt-item').first().waitFor();
    assert.equal(await page.locator('.prompt-item').count(), 4);
    const promptText = await page.locator('.prompt-item').first().locator('p').innerText();
    assert.ok(promptText.includes('「') && promptText.length > 10, promptText);
    await shootElement(page.locator('.result-panel'), '04-collide-pair.png');
    await page.locator('.prompt-item').first().getByRole('button', { name: '存成想法' }).click();
    await page.locator('.result-panel').waitFor({ state: 'detached' });
  });

  await step('碰撞 · 维度抽卡：6 个槽位、锁定后重抽保持不变', async () => {
    await pickRow('时间循环的侦探').click();
    await pickRow('猫咪潜行').click();
    await pickRow('失败的代价').click();
    assert.equal(await page.locator('.count-badge').innerText(), '3/4');
    await methodCard('维度抽卡').click();
    await page.locator('.slot').first().waitFor();
    assert.equal(await page.locator('.slot').count(), 6);

    const gameplaySlot = page
      .locator('.slot')
      .filter({ has: page.locator('.slot-label', { hasText: '玩法机制' }) });
    const gameplayText = await gameplaySlot.locator('.slot-body').innerText();
    assert.ok(gameplayText.includes('小鱼干'), gameplayText);
    const themeSlot = page
      .locator('.slot')
      .filter({ has: page.locator('.slot-label', { hasText: '题材世界' }) });
    assert.ok((await themeSlot.locator('.slot-body').innerText()).includes('时间循环'));
    const emptySlot = page
      .locator('.slot')
      .filter({ has: page.locator('.slot-label', { hasText: '情绪体验' }) });
    assert.ok((await emptySlot.locator('.slot-body').innerText()).includes('？'));

    await gameplaySlot.locator('.lock-btn').click();
    await page.locator('.slot.locked').waitFor();
    assert.equal(await page.locator('.slot.locked').count(), 1);
    await page.locator('.result-card').getByRole('button', { name: '重抽未锁定的' }).click();
    await page.waitForTimeout(200);
    assert.equal(await page.locator('.slot.locked').count(), 1);
    assert.equal(await page.locator('.slot.locked .slot-body').innerText(), gameplayText);
    await shootElement(page.locator('.result-panel'), '05-collide-zwicky.png');
    await page.locator('.result-card').getByRole('button', { name: '存成新想法' }).click();
    await page.locator('.result-panel').waitFor({ state: 'detached' });
  });

  await step('碰撞 · 提问清单：8 个 SCAMPER 问题并保存为问题清单', async () => {
    await pickRow('深夜食堂').click();
    await pickRow('时间循环的侦探').click();
    await methodCard('提问清单').click();
    await page.locator('.scamper-list li').first().waitFor();
    assert.equal(await page.locator('.scamper-list li').count(), 8);
    assert.deepEqual(await page.locator('.scamper-list strong').allInnerTexts(), [
      '替换',
      '合并',
      '调整',
      '放大',
      '他用',
      '删减',
      '反转',
      '重组',
    ]);
    await shootElement(page.locator('.result-panel'), '06-collide-scamper.png');
    await page.locator('.result-card').getByRole('button', { name: '存成问题清单' }).click();
    await page.locator('.result-panel').waitFor({ state: 'detached' });
  });

  // ── 5. 血缘、编辑、删除 ──
  await step('想法库应有 8 条（4 条原始 + 4 条碰撞合成）', async () => {
    await goTab('想法库');
    await page.waitForFunction(() => document.querySelectorAll('.library-page .idea-card').length === 8);
  });

  await step('合成想法的血缘：显示来源并能跳到父想法；编辑生效', async () => {
    await page.locator('.library-page .idea-card').filter({ hasText: '维度抽卡草案' }).click();
    await detailDialog().waitFor();
    const lineage = detailDialog().locator('.lineage');
    await lineage.waitFor();
    assert.ok((await lineage.innerText()).includes('维度抽卡'));
    assert.equal(await lineage.locator('.parent-chip').count(), 3);
    await shootElement(detailDialog(), '07-detail-lineage.png');

    await detailDialog().getByRole('button', { name: '编辑' }).click();
    const edit = page.getByRole('dialog', { name: '编辑想法' });
    await edit.waitFor();
    await edit.getByLabel('想法内容').fill('维度抽卡草案\n（改过：加上一句——失败就失去一条尾巴。）');
    await edit.getByRole('button', { name: '保存修改' }).click();
    await edit.waitFor({ state: 'detached' });
    await detailDialog().waitFor();
    assert.ok((await detailDialog().innerText()).includes('失败就失去一条尾巴'));

    await lineage.locator('.parent-chip').filter({ hasText: '猫咪潜行' }).click();
    await page.waitForFunction(
      () => document.querySelector('[role="dialog"][aria-label="想法详情"]')?.textContent?.includes('夜里溜进邻居家偷小鱼干'),
    );
    await detailDialog().getByRole('button', { name: '关闭' }).click();
    await detailDialog().waitFor({ state: 'detached' });
  });

  await step('删除需要点两次确认，删除后列表少一条', async () => {
    // 用标题完全匹配原想法，因为 SCAMPER 问题清单正文里也可能提到《深夜食堂》
    await page
      .locator('.library-page .idea-card')
      .filter({ has: page.locator('.idea-title', { hasText: /^深夜食堂$/ }) })
      .click();
    await detailDialog().waitFor();
    await detailDialog().getByRole('button', { name: '删除想法' }).click();
    await detailDialog().getByText('再点一次，确认删除').waitFor();
    await detailDialog().getByRole('button', { name: '删除想法' }).click();
    await detailDialog().waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.querySelectorAll('.library-page .idea-card').length === 7);
  });

  // ── 6. 备份导出 / 导入合并 ──
  await step('备份：导出 JSON、导入合并新增一条', async () => {
    await goTab('备份');
    await page.getByRole('heading', { name: '备份与设置' }).waitFor();
    assert.deepEqual(await page.locator('.stat strong').allInnerTexts(), ['7', '4', '1']);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shootElement(page.locator('.backup-page'), '08-backup.png');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /导出备份/ }).click(),
    ]);
    await download.saveAs(exportPath);
    const backup = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
    assert.equal(backup.app, 'idea-forge');
    assert.equal(backup.version, 1);
    assert.equal(backup.ideas.length, 7);
    assert.ok(backup.ideas.every((idea) => typeof idea.id === 'string' && idea.id.length > 0));
    const fusion = backup.ideas.find((idea) => idea.source === 'fusion');
    assert.ok(fusion && Array.isArray(fusion.parents) && fusion.parents.length > 0);

    backup.ideas.push({
      id: 'import-test-idea-1',
      title: '导入测试',
      body: '从备份文件里合并进来的一条想法。',
      tags: ['备份'],
      dimension: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      favorite: false,
      source: 'manual',
      parents: [],
      method: null,
      seed: null,
    });
    fs.writeFileSync(importPath, JSON.stringify(backup, null, 2));

    await page.locator('input[type="file"]').setInputFiles(importPath);
    await page.locator('.toast').filter({ hasText: '导入完成：新增 1 条' }).waitFor();
    await page.waitForFunction(() => document.querySelector('.stat strong')?.textContent === '8');
    assert.deepEqual(await page.locator('.stat strong').allInnerTexts(), ['8', '4', '1']);
  });

  await step('刷新页面后数据仍然存在（IndexedDB 持久化）', async () => {
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: '刚才想到了什么？' }).waitFor();
    await goTab('想法库');
    await page.waitForFunction(() => document.querySelectorAll('.library-page .idea-card').length === 8);
    assert.ok((await page.locator('.library-page').innerText()).includes('导入测试'));
  });

  // ── 7. Service Worker 与离线 ──
  await step('Service Worker 已激活并接管页面', async () => {
    await page.waitForFunction(
      () =>
        'serviceWorker' in navigator &&
        navigator.serviceWorker.controller !== null,
      undefined,
      { timeout: 15000 },
    );
    const state = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const cacheKeys = await caches.keys();
      return {
        active: reg.active?.state ?? null,
        scope: reg.scope,
        caches: cacheKeys,
      };
    });
    assert.equal(state.active, 'activated');
    assert.ok(state.caches.some((key) => key.startsWith('idea-forge-')));
  });

  await step('断网后仍能打开、看到已有想法并继续记录', async () => {
    await context.setOffline(true);
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: '刚才想到了什么？' }).waitFor({ timeout: 15000 });
      await goTab('想法库');
      await page.waitForFunction(() => document.querySelectorAll('.library-page .idea-card').length === 8);
      await goTab('记录');
      await createIdea({
        title: '离线灵感',
        body: '断网的时候记下来的一条，联网后也还在。',
      });
      await goTab('想法库');
      await page.waitForFunction(() => document.querySelectorAll('.library-page .idea-card').length === 9);
      assert.ok((await page.locator('.library-page').innerText()).includes('离线灵感'));
    } finally {
      await context.setOffline(false);
    }
  });

  await step('控制台没有意外报错', async () => {
    const unexpected = consoleErrors.filter(
      (text) => !/ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch/i.test(text),
    );
    assert.deepEqual(unexpected, []);
  });
} catch (error) {
  console.error('\n自动化检查中止：', error?.message ?? error);
} finally {
  try {
    await context.close();
  } finally {
    fs.rmSync(profileDir, { recursive: true, force: true });
    for (const temp of [exportPath, importPath]) {
      try {
        fs.rmSync(temp, { force: true });
      } catch {
        // 忽略临时文件清理失败
      }
    }
  }
}

const report = {
  base: BASE,
  viewport: '390x844@2x',
  results,
  consoleErrors,
  screenshots,
  finishedAt: new Date().toISOString(),
};
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
const failures = results.filter((item) => item.status !== 'pass');
console.log(`\n合计 ${results.length} 项：通过 ${results.length - failures.length}，失败 ${failures.length}`);
process.exit(failures.length > 0 ? 1 : 0);
