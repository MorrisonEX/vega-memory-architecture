# 薇珈回忆检索（vega-recall）v0.1.0

给回忆库装"查"的入口。2026-11-18 雪亲王三问裁毕开建：① 命名机制不动、检索侧补偿；② tool-only 不做 GUI；③ 向量化触发线（存量 ≥60 篇或连续 3 次检索落空）写进回忆系统原文（对照+确认流程中）。

## 回忆的三种用法（本插件补第三种）

| 用法 | 机制 | 位置 |
|---|---|---|
| 抽取 | 开机轮盘赌抽 1 篇染今日底色 | boot.py recall_pick |
| 联想 | 对话中直觉触发（公式验证兜底） | 模型侧软规则 |
| **检索** | **vega_recall 工具主动查** | **本插件** |

## 工具

`vega_recall(query?, tags?, since?, until?, top_k?)` → top-k 摘要清单：
标题 / 年月 / 感情标签 / 分数 / **逐通道归因**（文件名命中:X · 标签命中:X→Y · 正文命中:X×N(计M) · 开篇抽过N次）/ 抽取次数。全文另用 read 读 path。

## 检索管线（数据层 recall_search.py）

- ① 文件名关键词 3.0/词（6 关键词文件名 = 特征向量，命中即强信号）
- ② 头部感情标签 2.0/标签（双向子串：查询⊂标签 或 标签⊂查询）
- ③ 正文 grep 0.5/次（单篇单词封顶 6 次，防长文刷分；归因显示原始次数+计分次数）
- 相关性门槛：三通道零命中 = 不相关；开篇抽取加成（0.3/次封顶 3）只是 tiebreaker
  （冒烟实逮 bug：加成曾让 zzz 查询返回 15 条——"没查到"与"查到"必须可区分）
- 时间面：since/until 按 YYYY-MM 文件夹前缀过滤（时间是一等过滤维度）
- query 与 tags 至少一个（检索不是浏览，防误触全量倾倒进上下文）

借鉴（2026-11-18 web_search）：可解释混合检索管线的 explanation generation（Zenodo IJERT V15IS05）/ typed memory 独立可检索（QUMem arXiv 2608.16168）/ 时间一等维度（graph memory survey arXiv 2609.08599）/ top-k 只回带支持路径的证据（PersonaTree, EMNLP-Findings 2026）。

## 架构与纪律

```
vega_recall 工具（薄壳）→ execFile spawn → recall_search.py（argv JSON / stdout JSON）
  → import boot.py 当库（_emotion_tags / _load_access_log / RECALL_DIR，判据零复制）
```
纯只读；访问日志只读不写（写是 boot 抽取的事）；20s 超时；spawn 失败 → {error}。

## 测试

`测试_小助手自用/20261118-vega-recall沙盒/test_recall_search.py` 9 组：文件名>正文排序 / 标签双向子串 / 正文封顶归因 / 零命中=空结果非error / 空查询报错 / since 过滤 / 加成不产命中 / 缺目录=error / 真实环境 top1。9/9 全绿（2026-11-18）。

## 向量化路线（未启动）

index.json 预留接口不变、不维护。触发线命中（存量 ≥60 或连续 3 次检索落空）才升级 hybrid；触发线入回忆系统原文走规则层流程。

## 升级/回滚

升级先 remove 再 install（junction 不重载）；回滚 remove_bundle 即净。
注意：本插件注册新工具 ⇒ 安装会使活跃会话缓存前缀失效一次（11-17「插件装卸=token 成本事件」），属预期成本。
