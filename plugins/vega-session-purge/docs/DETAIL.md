# vega-session-purge

**版本 0.3.0 · 2026-11-18 · 薇珈记忆系统配套插件（之四：vega-boot 开机 / vega-cardwatch 卡片校验 / vega-handover 议题接管 / vega-session-purge 会话清理）**

> **v0.3.0 新增**：回收站还原闭环——`action=list_trash`（盘点）+ `action=restore`（按 manifest 搬回 data-<slug>/ 与 projcache、原归档的重挂归档名单、级联整树一并还原）。护栏：活跃拒 / 目标已存在拒（不覆盖）/ manifest 缺报错；restoreCore 路径全可注入，沙盒 6/6（测试_小助手自用/20261118-purge-v030-restore沙盒/）。tool-only。插件化三候选（console/recall/restore）至此全收。

## 解决什么问题

DSH GUI 对会话只有「归档」没有「删除」（11-16 实证：Host API 只有
archiveSession/unarchiveSession）。归档会话与子代理残留目录永久占用
`~/.dsh/sessions/`，侧边栏归档区只增不减。

v0.2.0 起为**统一删除入口**：整合社区插件 @hualiong/dsh-session-delete（MIT，
雪亲王 11-17「能整合的就整合，不要堆屎山」拍板；该插件已卸载）。

## 两个入口，一个删除核心

| 入口 | 形态 | 白名单 |
|---|---|---|
| 对话侧 | `vega_session_purge` 工具（list / delete / resync） | 严格：只删 archived / orphan；在册未归档拒绝（提示先归档） |
| GUI 侧 | 侧边栏会话菜单「删除会话」→ 确认弹窗 → HTTP 路由 `/__vega/session/purge` | 放宽一档：在册未归档也可删（人在环上逐个确认 + 回收站兜底） |

两侧共同护栏：**忙碌会话一律拒绝**（官方 `workspace/session-activity` 瀑布缝，
archiveSession 同源）；agent 侧另有 DSH_SESSION_ID 自删拒绝。

## 删除核心（purgeCore，每受害者：子代理在前、父会话在后）

1. **flush + detachEntered** 让 store 持有的会话先退出——防「复活」（周期 flush
   把日志重新写回磁盘）。吸收自 hualiong retireLiveSession
2. 数据目录 + projcache 文件**移入回收站** `~/.dsh/vega-session-trash/<时间戳>-<id>/`
   （同盘 rename，失败降级 copy+rm；附 manifest.json 还原说明书；绝不 rm——
   transcript 是记忆回滚三恢复源之一）
3. projcache 优先经 **storageDomain('session_projcache') 删行**（内存/磁盘一致），
   文件再移回收站。吸收自 hualiong stripProjCache
4. 官方 registry API 摘名单：detachSession（仅在名单的 workspace 上调）→
   unarchiveSession → unpinSession，**id 双拼写变体**（裸 uuid / session- 前缀）
   幂等各调一遍。零 workspace.json 文件手术
5. 广播官方 `api-session/removed`（双拼写都发；Client 侧边栏立即移除行）

**级联**：删父会话自动带走全部子代理后代（sessionQuery.listSessions 的
parentSession 链，只认 origin=subagent，双侧归一拼写联接；吸收自 hualiong
descendantSessionIds）。整树先过忙碌护栏，任一后代忙 → 整树拒删。

**resync**：对"数据已删但侧边栏快照残留"的会话补发广播。清单权威源 = 回收站
manifest ∪ store 中磁盘无本体者（兜底）。

## HTTP 路由安全门（范式来自 hualiong，MIT）

路由在 Remote 授权层之外，自我设门：仅 POST；`application/json` content-type
逼跨站调用者走 CORS 预检（本路由从不应答）；Origin 与 Host 不匹配直接 403；
body 上限 1MB。

## 实现范式

- 本地 bundle **不 import @deepseek-ai 包**（junction 链接解析不到 asar）；工具
  定义手搓字面量；可选服务（webServer / storageDomain / sessionQuery）一律
  ctx.get / ctx.inject 防御式读取
- client 半边经 `window.__ModuleLoader__` 注入（package.json `dsh.client` +
  `./client` export，platform web），槽位：`sidebar.workspaces.session.menu.item`
  + `shell.overlay`；文案走 ctx.locale（zh/en 内联词典）
- 沙盒回归：`测试_小助手自用/20261117-purge-v020沙盒/test_purge_v020.mjs`
  （假 DSH_HOME 树 + 假 ctx，8 场景 32 断言，每组事前声明预期）

## 安全立场

- 删除是真不可逆类别 ⇒ **只移入回收站，不 rm**；回收站手动清空才是终点
- GUI 弹窗文案明确「移入回收站（可还原）」，不冒充永久删除
- 工具描述要求模型删除前逐条向用户确认；单次删除上限 50
- 绝不删忙碌会话（GUI/对话两侧同口径）；不替用户停任务

## 回滚

`plugin_manager remove_bundle @local/vega-session-purge` 卸载插件；
已删会话按回收站内 manifest.json 的 restore_hint 手动还原。

## 致谢

链路设计与客户端槽位范式参考 @hualiong/dsh-session-delete v0.4.3
（MIT, (c) hualiong，https://github.com/hualiong/dsh-session-delete）。
删除语义（回收站可还原、忙碌拒删、记忆系统纪律）为薇珈自有设计。
