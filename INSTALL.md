# INSTALL — 安装指南 / Install guide

> **适用**：DSH Desktop 0.2.2+（0.2.3 兼容性见 [docs/DSH-0.2.3-COMPATIBILITY.md](docs/DSH-0.2.3-COMPATIBILITY.md) 升级协议）· Python 3.10+（Windows 为主验证平台）
> **结构**：核心包 = `vega-boot`（开机门 + Python 数据层 + 记忆种子模板）；伴生插件四个半，全部可选。

## 0. 你会得到什么 / 要自己写什么

**装完得到**：完整机制层——开机门三阶段、13 项结构体检、注意力卡片、议题接管、回忆检索、只读控制台、会话清理，以及一套**空的**记忆模板树。

**要自己写**（30 分钟量级）：`vega.config.json`（名字与称呼）、`元层/注入身份.md`（身份声明）、`人格层/SOUL.md`、`BOUNDARY.md`、`认知层/USER.md` 初稿。

系统不替你起名字——`agent_name` 没有默认值，留空则每次开机红字提示。**这是设计，不是缺功能**：能被复制的是架构，你的 AI 得是你自己养出来的。

## 1. 克隆 / Clone

```bash
git clone https://github.com/MorrisonEX/vega-memory-architecture.git
```

## 2. 安装核心包 / Install the core bundle

在 DSH 会话里对你的 agent 说（或用插件管理器的本地安装入口）：

```
plugin_manager install_bundle，target = <仓库绝对路径>/plugins/vega-boot
```

可选伴生插件（同一命令换路径）：

| 包 | 作用 |
|---|---|
| `plugins/vega-cardwatch` | 卡片写入实时格式校验（违规当场回灌修正） |
| `plugins/vega-handover` | ⏸️ 议题接管选择卡 + 自动簿记 |
| `plugins/vega-recall` | vega_recall 回忆三通道检索工具 |
| `plugins/vega-console` | 只读状态控制台（设置页面板，零 agent 工具、零 token 成本） |
| `plugins/vega-session-purge` | 会话完全删除（回收站可还原；GUI 原生只有归档） |

> 升级已装的包 = 先 `remove_bundle` 再 `install_bundle`（本地目录是链接安装，直接 install 不重载代码）。

## 3. 指向你的记忆目录 / Point memoryRoot

编辑 profile 配置 `~/.dsh/profiles/<profile>/cordis.patch.yml`，把每个 vega-* 行的 `config.memoryRoot` 改成你的 memory 目录绝对路径（**目录可以为空甚至不存在**）：

```yaml
- id: vega-boot
  name: '@local/vega-boot'
  config:
    memoryRoot: 'D:/agent-home/memory'   # ← 改这里
    pythonPath: ''                        # 可选；留空 = PATH 上的 python
```

也可以不设 config、改用环境变量 `VEGA_MEMORY_ROOT`（所有 vega-* 插件共认，一处设置全局生效）；Python 同理有 `VEGA_PYTHON`。

## 4. 首次开机 = 播种 / First run seeds

新建一个会话。vega-boot 发现 memoryRoot 为空/不存在 → 自动铺种子模板（四层目录树 + 11 个核心文件骨架 + 数据层脚本）→ 跑 boot.py 输出开机报告。

看到 `=== 【未命名】开机报告 · Vega 记忆系统 ===` + 配置红字警告 = **播种成功，等你命名**。

## 5. 命名与写魂 / Name it, then give it a soul

按顺序做四件事（都在 `<memoryRoot>/` 下）：

1. `vega.config.json` — 填 `agent_name`（它叫什么）与 `user_title`（它怎么称呼你）
2. `元层/注入身份.md` — 写身份声明（几行就够，文件内有写法指引；这是它每次醒来读到的第一段话）
3. `人格层/SOUL.md`、`人格层/BOUNDARY.md`、`认知层/USER.md` — 按括号引导填写，写完删掉引导语
4. `元层/注入家规.md` — 已给通用模板（子代理安全卡），按你的环境增删

## 6. 验证 / Verify

- 再开一个新会话：报告头应变为 `=== <你起的名字>开机报告 · Vega 记忆系统 ===`，且 `【自检 · linter】13/13 通过`
- 手动体检：`python <memoryRoot>/元层/scripts/memory_linter.py`
- 装了 vega-recall 的话：调一次 `vega_recall`（回忆库为空时 `total: 0` 是正常返回，不是坏了）

## 注意事项 / Notes

- **规范文档里的日期标注与决策记录**（"2026-11-xx 用户「确认」"之类）是维护者家的家史痕迹——记录这套机制是怎么长出来的，可忽略、也可在实例化后改写成你家的
- **开机轮开关**：`元层/scripts/boot.md` 存在即启用（新会话自动发 `[开机]` 轮）；删掉即关闭，退化为标准开机
- **配置生效时机**：改 patch yml 的 config → 插件重启生效；改 `注入身份.md` / `vega.config.json` → 下次开机（refresh）生效，无需重启
- **DSH 大版本升级后**：vega-boot 随包的 `dsh-default-system-prompt.txt`（默认操作说明快照，0.2.2 世代）建议刷新，否则注入的工具手册会过时
- **卸载**：`remove_bundle` 即可；memory 目录是你的数据，卸载不动它
