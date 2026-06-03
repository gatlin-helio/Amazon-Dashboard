# Amazon-Dashboard · 演示

Amazon 卖家工作台演示页面 — 用来展示 Helio 上的"AI 同事"协作模式（数据分析师 + Amazon ops），不是真实店铺接入。

## 这是什么

一个静态 HTML 页面，模拟一家在 4 个市场（US / UK / DE / JP）卖货的 Amazon 卖家在 Helio 里看到的工作台。配套两个 AI 同事在右边侧栏给出主动观察。

**不是**：Amazon SP-API 客户端，不是真实数据可视化，也不连接任何真实卖家账号。所有数字都是种子化生成的虚构数据。

## 运行

`index.html` 直接在浏览器打开就行，没有构建步骤。

```
open index.html
```

或起个本地静态服务：

```
python3 -m http.server 8080
# → http://localhost:8080
```

## 文件结构

```
index.html           ← 页面骨架 + 4 个 panel + AI 侧栏
css/style.css        ← 样式
data/mock.js         ← 单一 mock 数据源（30 天 × 4 市场 × 8 SKU = 960 行）
js/derive.js         ← 派生函数（市场过滤、广告聚合、毛利、对账、listings）
js/app.js            ← 渲染逻辑 + AI 侧栏批注规则
```

### Demo 数据约定

- 所有 SKU id 都是 `DEMO-SKU-001` ~ `DEMO-SKU-008`，名字虚构。
- 页面顶部黄色 banner、右上角 `DEMO` 标签、底部 footer 三处都明确标注是演示数据。
- `data/mock.js` 用 mulberry32 PRNG + 固定种子（`20260603`），所以刷新后数据稳定。
- 数据里植入了 3 个"漂移故事"：
  - DEMO-SKU-007 在 DE 市场近 7 天 ACoS 抬升 → 触发 AmazonOps AI 警报
  - DEMO-SKU-002 在 US 市场近 5 天退款率上升 → 触发 AmazonOps AI 警报
  - DEMO-SKU-005 在 JP 市场近 6 天销量减半 → 触发 DataAnalyst AI 警告

### Panel ↔ 派生函数对照

| Panel             | 渲染入口（js/app.js）   | 派生函数（js/derive.js）          |
|-------------------|--------------------------|-----------------------------------|
| 市场切换          | `bindMarketSwitcher()`  | `filterByMarket(rows, market)`    |
| Listings 销量榜   | `renderListings()`       | `listingsRollup(rows)`            |
| 广告 panel        | `renderAds()`            | `aggregateAds(rows)`              |
| SKU 毛利          | `renderMargin()`         | `grossMargin(rows)`               |
| 月度对账          | `renderRecon()`          | `monthlyReconciliation(rows)`     |
| AI 侧栏批注       | `renderAiSidebar()`      | 复用上述全部派生函数              |

所有 panel 都从同一份 `window.MOCK.rows` 派生，保证广告 / 毛利 / 对账几个 panel 的口径互相对得上。

### 单一口径自检

```
node -e "global.window={}; require('./data/mock.js'); require('./js/derive.js');
const D=window.DERIVE,M=window.MOCK;
const june=M.rows.filter(r=>r.date.startsWith('2026-06'));
const sumMargin=D.grossMargin(june).reduce((a,b)=>a+b.revenue,0);
const recon=D.monthlyReconciliation(june);
console.log('margin-panel revenue =', sumMargin.toFixed(2));
console.log('recon-panel revenue  =', recon.revenue.toFixed(2));
console.log('match:', Math.abs(sumMargin-recon.revenue)<0.01);"
```

输出应为 `match: true`。

## 路线图

- v0：当前版本，静态 demo + AI 侧栏批注
- v1：可点 SKU 行下钻、Tooltip、可调时间窗口
- v2：和 LinkedIn 推文文案配合的截图 / 录屏素材

## 协作

仓库目前在 `gatlin-helio/Amazon-Dashboard`，YoriHan 已邀请为 admin。如需迁到 `YoriHan/Amazon-Dashboard` 命名空间，告诉我，我去做 transfer。

---

**演示用途 · 不连接任何真实 Amazon 卖家账号 · 全部数字为虚构种子生成。**
