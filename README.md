# 灵感熔炉 · Idea Forge

> 随时记下闪现的游戏想法，再用“碰撞”让旧点子互相擦出火花。

手机上的游戏点子速记与联想法 PWA：点开就写、完全离线可用、数据只保存在你自己的手机上，不用注册账号。

**在线使用（装到主屏幕）**：<https://cuxianxiao.github.io/idea-forge/>

Android Chrome 打开上面的地址 → 右上角 ⋮ →「安装应用」/「添加到主屏幕」。之后从桌面图标打开，断网也能记。

| 记录 | 想法库 |
| --- | --- |
| ![记录页](docs/screenshots/01-write.png) | ![想法库](docs/screenshots/02-library.png) |

| 维度抽卡 | 合成想法的血缘 |
| --- | --- |
| ![维度抽卡](docs/screenshots/05-collide-zwicky.png) | ![详情与血缘](docs/screenshots/07-detail-lineage.png) |

## 它能做什么

- **速记**：打开就是输入框，一句话也能存；可选标题、标签、所属维度（玩法机制 / 题材世界 / 情绪体验 / 美术风格 / 失败代价 / 目标奖励）。语音直接用手机输入法自带的听写。
- **想法库**：时间线展示、全文搜索、按收藏 / 碰撞合成 / 维度筛选；「翻一条旧的」随机抽一条旧灵感回味。
- **碰撞**（核心）：选 2～4 条想法，四种玩法任选：
  1. **找共同点**：找出重复出现的关键词、共享标签、共同关注的维度。
  2. **强行配对**：把不相关的点子硬凑到一起，给出 4 个引导问题；有时会拉第三条进来做“三者碰撞”。
  3. **维度抽卡**：从不同想法里各抽一个维度拼成新草案；满意的维度可以「锁定」，重抽其余的；空着的维度会给出引导问题。同一个随机种子结果可复现。
  4. **提问清单（SCAMPER）**：围绕随机挑中的一条想法，问 8 个“替换 / 合并 / 调整 / 放大 / 他用 / 删减 / 反转 / 重组”的怪问题。
- **血缘**：任何碰撞结果都能一键存成新的「合成想法」，自动记下来自哪几条原始想法；详情里可查看来源并点击跳回父想法。合成想法还能继续参与下一轮碰撞。
- **编辑 / 删除 / 收藏**；删除需要二次确认，防止误删。
- **备份**：导出全部想法为 JSON；导入时按 id 与更新时间合并，不覆盖较新的内容。
- **离线 PWA**：Service Worker 预缓存应用外壳；断网后仍能打开页面、查看已有想法并继续记录。
- **数据只在本机**：想法存在手机浏览器的 IndexedDB 里，不上传、不注册、不做任何网络请求（第一版）。

## 用之前要知道的限制

- 数据只在这台手机的浏览器里，**不会自动同步到别的设备**。换手机、清除浏览器数据前，请先在「备份」页导出 JSON。
- 第一版没有接入 AI（`src/lib/ai-provider.ts` 预留了接口，后续可作为第五种碰撞方式加入）。
- 想要「装到主屏幕」需要一个 HTTPS 地址；本地局域网 HTTP 地址只能预览，不能安装和离线。
- 找共同点里的中文关键词用字符片段 + 停用词过滤实现，不依赖分词库，偶尔会出现不太通顺的候选词，仅作启发。

## 本地开发

需要 Node 20+ 和 pnpm（开发时用的是 Node 24 / pnpm 11）。

```bash
pnpm install
pnpm dev        # 本地开发（默认 http://127.0.0.1:5173）
pnpm build      # 类型检查 + 生产构建，产物在 dist/
pnpm preview    # 预览构建产物
pnpm test       # 单元测试（Vitest）
```

端到端检查（需要先 `pnpm preview` 起在 4317 端口，并且本机装有 Microsoft Edge）：

```bash
pnpm e2e
```

它用无头 Edge 的手机视口（390×844）跑完整流程：速记 → 搜索筛选 → 收藏 → 四种碰撞 → 锁定重抽 → 血缘 → 编辑删除 → 导出导入 → 刷新持久化 → 断网离线，并把页面截图写到 `docs/screenshots/`。

## 项目结构

```
idea-forge/
├─ src/
│  ├─ App.tsx                 主界面：四个页面、弹层、提示条
│  ├─ main.tsx                入口 + Service Worker 注册
│  ├─ styles.css              全部样式（移动端优先、深色暖调）
│  ├─ components/             WritePage / LibraryPage / CollidePage / BackupPage / 详情与编辑弹层 / 图标
│  └─ lib/
│     ├─ collision.ts         四种碰撞算法（纯函数）
│     ├─ collision.test.ts    它们对应的单元测试
│     ├─ dimensions.ts        六个维度及提示语
│     ├─ backup.ts            备份导出、解析、合并
│     ├─ storage.ts           IndexedDB 封装
│     ├─ ai-provider.ts       预留的 AI 串联接口
│     └─ rng.ts / format.ts / tags.ts / methods.ts / clipboard.ts
├─ public/                    manifest、Service Worker、图标
├─ scripts/
│  ├─ gen_icons.py            用 Pillow 生成图标
│  └─ e2e-check.mjs           手机视口端到端检查
├─ docs/screenshots/          自动化检查时截下的页面图
├─ PLAN.md                    最初的调研与规划
└─ vite.config.ts             Vite 配置 + 构建时写入 Service Worker 预缓存清单
```

## 备份文件长什么样

```json
{
  "app": "idea-forge",
  "version": 1,
  "exportedAt": 1798788420000,
  "ideas": [
    {
      "id": "uuid",
      "title": "标题可空",
      "body": "正文",
      "tags": ["悬疑"],
      "dimension": "theme",
      "createdAt": 1798788420000,
      "updatedAt": 1798788420000,
      "favorite": false,
      "source": "manual",
      "parents": [],
      "method": null,
      "seed": null
    }
  ]
}
```

`source` 为 `fusion` 时表示由碰撞生成：`parents` 是父想法 id 列表，`method` 是 `common` / `pair` / `zwicky` / `scamper`，`seed` 是当时的随机种子。

## 技术栈

React 19 · TypeScript 7 · Vite 8 · Vitest 5 · Playwright（无头 Edge）· 原生 IndexedDB / Service Worker，无后端。

## AI 接口预留

`src/lib/ai-provider.ts` 定义了 `AiCollisionProvider` 接口（输入选中的想法与碰撞方式，返回一段可直接存成新想法的文本）。当前导出 `aiProvider = null`，所以界面不显示任何 AI 入口；以后实现该接口即可接成大模型，本地四种算法不受影响。
