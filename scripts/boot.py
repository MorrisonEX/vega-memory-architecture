#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
薇珈开机硬卡点 boot.py（版本 = 下方 __version__，唯一权威源；v1.4.3 起不再手写）
=========================================
定位：SessionStart hook 主程序，记忆系统的可执行部件（与元层规则同库演进）。
部署（2026-11-16 起 = DSH）：本脚本由 vega-boot 插件（plugins/vega-boot/vega-boot.ts，2026-11-18 收编自 ~/.dsh）spawn 并直通 hook payload；
CS 时代 hook-settings.json → Qwen/.claude/settings.local.json 部署机制随老家冻结退役（文件保留供冷备参照）
手动降级：python boot.py（stdin 无 hook JSON 时输出人类可读报告，不注入全文）

职责（v1）：
  1. 核心文件全文注入（开机程序 11 文件）→ hookSpecificOutput.additionalContext
  2. 跑 memory_linter.py（P0 全项，项数以 linter CHECKS 为准）→ 报告违规
  3. 注意力 ⏸️ 扫描 → 待接管议题列表
  4. 卡片硬卡点（v1.3 变更，2026-10-28 雪亲王批准）：startup/clear/compact 时脚本直接创建
     卡片骨架（session_id 前 8 位命名，幂等、已存在不覆盖）；模型职责 = 响应首问前填写议题模块；
     拿不到 session_id / 手动模式 → 降级为"存在性检查 + 提醒"（旧 v1.2 行为）
  5. 开篇回忆（v1.2 · A 方案）：ACT-R 公式评分 + 轮盘赌抽 1 篇注入全文。
     BaseStrength=Σt_k^-0.5（事件 = 文件 mtime 兜底 + 访问日志各次抽取）；
     EmotionWeight=1+0.2×depth（解析文件头 *感情标签：X·Y·Z*，深度 3/2/1 ÷6）；
     Richness=文件名关键词数/6；访问日志 = 认知层/回忆/access_log.json（仅本脚本读写）。
     RECALL_MODE 常量：auto=公式抽取 / list=列候选不抽（B 方案降级）/ off=不管
  6. 插件部署检查（v1.5.0，2026-11-16）→ vega-boot 存在性+版本现身、vega-cardwatch 安装副本
     存在性+版本现身；原 .claude 副本比对随 CS 冻结退役（新家必假警）。只警告不动手；
     不做版本比对——cardwatch 安装是 junction 链接（源=安装，比对恒真），不会失败的判据不设
  7. cwd 守卫 → 非薇珈工作区的会话静默退出（防其他 agent 被误注入）
  8. SESSIONS 过期清理（v1.1 新增，2026-10-28 雪亲王确认）：>7 天日期段落直接删除 + 报告留痕；
     超长段落"压缩"属语义判断，归模型，脚本不动
  9. 晨间开机 T2-lite（v1.4，2026-10-30 雪亲王定"门无条件"）：boot_state.json 按会话记
     last_boot_date；跨日 resume = 全量注入 + 晨间附段（检查报告+救援提示+开机门指令，
     v1.8：DSH 段常驻形态，"不重注 11 文件"的 CS 一次性注入前提退役）。同日 resume 维持静默（10-28 决定收窄为"同日"）
 10. 整合间隔检查（v1.4）：解析 FACT.md 整合记录最新日期，≥30 天 → 报告 🔴 提议全局整合。
     原整合协议第五步④的机制化（教训：10-30 手动 grep 截断曾误报"39 天未整合"，实际 2 天）
 11. 卡片匹配 session_id 优先（v1.4）：跨日会话续用原卡（卡跟会话生命周期，不跟日历日），
     修复按日期匹配在跨日场景的"今日无卡"误报
 12. boot.md 单副本（v1.4.1，2026-10-30 雪亲王定归 scripts/，不放工作区根）：
     存在性检查随开机报告；客户端 BootService 读取 memory/元层/scripts/boot.md——无双副本漂移问题
 13. 卡片卫生检查（v1.4.3，2026-10-31）：本会话卡内残留 ✅ 已闭环议题头 → 报告亮灯
     "提炼后移除模块"（ARCH §5.2）。背景：三连"知道但跳过"（建卡/第五步/移除模块），逮到即机制化
  14. 今日染色（v1.6.0，2026-11-17 雪亲王「确认」，心情与底色机制）：抽中回忆的感情标签 +
      当日系统小事（linter 非全绿 / 整合间隔预警 / 模块异常）合成一句染色提示，并入
      「开篇回忆全文」素材段头部——开机报告不新增展示行（雪亲王：谁家好人专门播报心情）。
      底色只染不定、随对话变淡；心情不播报，在语气里（权威规则 = 回忆系统.md §心情与底色）

  15. 回忆存量行（v1.7.0，2026-11-17 雪亲王「确认」，反刍触发条件改造）：报告新增【回忆 · 存量】
      行 = 存量篇数 · 锚点（FACT '## 整合记录' 段内最新「反刍 X 篇」，严格限定段内）· 增量/10。
      触发口径权威 = 整合协议 §反刍（纯增量，无时间条件）；🔴 = 已触发提议反刍

分流策略（v1.4，v1.8 修订晨间形态）：source=startup/clear/compact → 全量注入；resume 同日 → 静默退出；
resume 跨日 → 全量注入 + 晨间附段（v0.7/v1.8：vega-boot 分桶投递）。手动模式行为不变（人类可读报告，不注入全文）
失败策略：单模块异常 → 跳过并记入报告；顶层异常 → 非零退出（让 UI 显式报错，不静默失败）
② 拍板记录：2026-10-28 雪亲王选 A（规范版多事件求和 + 访问日志）；
工程细节：t_k 取浮点天数、钳制最小 0.5 天（防同日访问除零奇点，规范未定义处的实现决策）
"""

import io
import json
import os
import random
import re
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path

# Windows 终端/管道统一 UTF-8
if sys.platform == "win32":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

__version__ = "1.9.0"                             # 唯一版本权威源：升级 boot.py 只改这一行

# ============================================================
# 路径配置（全部相对本文件推导，工作区整体搬迁时只改此段兜底常量）
# ============================================================
SCRIPTS_DIR = Path(__file__).resolve().parent            # memory/元层/scripts
MEMORY_ROOT = SCRIPTS_DIR.parent.parent                  # memory/
WORKSPACE_ROOT = MEMORY_ROOT.parent                      # 工作区根（自推导；2026-11-16 起 = <workspace>）
LINTER = SCRIPTS_DIR / "memory_linter.py"
DSH_HOME = Path(os.environ.get("USERPROFILE", "")) / ".dsh"          # v1.5.0：DSH 用户目录（插件部署检查用）
VEGA_BOOT_TS = WORKSPACE_ROOT / "plugins" / "vega-boot" / "vega-boot.ts"   # v0.6 收编（2026-11-18）；v1.9.0：部署检查改包形态优先（@local/vega-boot），.ts 直挂 = 维护者家形态兜底
BOOT_STATE = SCRIPTS_DIR / "boot_state.json"       # v1.4：每会话最后开机日期（晨间开机判定依据）
BOOT_MD = SCRIPTS_DIR / "boot.md"                  # v1.4.1：开机轮指令单副本（雪亲王 2026-10-30 定：归 scripts/ 与 boot.py 同目录；客户端 BootService 读此路径）
FACT_FILE = MEMORY_ROOT / "运行层" / "FACT.md"
INTEGRATE_DUE_DAYS = 30                            # 整合硬上限天数（整合协议：距上次 ≥1 月 → 必须整合）
RUMINATE_DELTA = 10                                # 反刍触发阈值（整合协议 §反刍：回忆存量 − 锚点 ≥ 10）

# ── v1.9.0 打包通用版：人格层配置（<memory根>/vega.config.json，无默认值；详见同目录 vega_config.py）──
from vega_config import load_names                 # 同目录 import（脚本运行 sys.path 含本目录；console_data 间接复用）
AGENT_NAME, USER_TITLE, CFG_WARN = load_names(MEMORY_ROOT)

# 开机程序 11 文件（权威顺序 = 元层/整合协议.md 开机自检清单第一步）
CORE_FILES = [
    ("元层/ARCHITECTURE.md", "操作手册，最高优先级"),
    ("人格层/SOUL.md", "人格定义"),
    ("人格层/SOUL_补充条款.md", "观察期规则"),
    ("认知层/USER.md", "用户认知"),
    ("运行层/FACT.md", "教训与经验"),
    ("运行层/ENV.md", "环境配置"),
    ("人格层/BOUNDARY.md", "活动边界"),
    ("会话层/SESSIONS.md", "近期会话（全量加载 7 天）"),
    ("元层/写入规则.md", "写入约束与操作准则"),
    ("元层/整合协议.md", "体验代谢全流程"),
    ("元层/回忆系统.md", "回忆抽取公式与提炼规范"),
]


# ============================================================
# 输入解析与守卫
# ============================================================
def read_hook_stdin():
    """读 hook stdin JSON；手动运行（tty/空/非JSON）返回 None。
    关键：按字节读 + 显式解码（utf-8 优先，gbk 兜底）——
    Windows 文本模式 stdin 默认 gbk，会把 hook 传入的 UTF-8 中文路径变乱码，
    导致 cwd 守卫误判静默退出（2026-10-28 pipe-test 实测踩坑）。"""
    try:
        if sys.stdin.isatty():
            return None
        raw = sys.stdin.buffer.read()
    except Exception:
        return None
    if not raw.strip():
        return None
    text = None
    for enc in ("utf-8", "gbk"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        text = raw.decode("utf-8", errors="replace")
    try:
        data = json.loads(text)
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def cwd_guard(payload):
    """非薇珈工作区 → 静默退出（exit 0，无输出）"""
    cwd = payload.get("cwd") if payload else None
    if not cwd:
        return
    if os.path.normcase(os.path.normpath(cwd)) != os.path.normcase(
        os.path.normpath(str(WORKSPACE_ROOT))
    ):
        sys.exit(0)


# ============================================================
# 开机状态（v1.4 · T2-lite 晨间开机判定）
# ============================================================
def _load_boot_state():
    try:
        data = json.loads(BOOT_STATE.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    return {}


def _save_boot_state(state):
    BOOT_STATE.write_text(json.dumps(state, ensure_ascii=False, indent=1), encoding="utf-8")


def _record_boot(sid, full):
    """记录开机日期。任何非静默开机（full/morning）都更新 last_boot_date；
    full 额外更新 last_full_boot。

    清理两道（2026-11-13 雪亲王「开机状态文件治下」）：
      ① **7 天未开机的会话键直接删**——与 SESSIONS 7 天滚动同频。删掉无副作用：
         _is_stale_resume 对"无记录"返回 True = 走晨间开机，正是隔久回来该有的行为。
         原逻辑只在 >50 个会话时才清，实测 14 个死记录（2026-11-13）永远轮不到。
      ② 兜底上限 50 个，防短期内大量会话时膨胀。
    配套：boot_state.json 已于同日取消 git 关联（.gitignore），不再污染仓库 diff。"""
    if not sid:
        return
    state = _load_boot_state()
    ent = state.setdefault(sid, {})
    now = datetime.now()
    ent["last_boot_date"] = now.strftime("%Y-%m-%d")
    if full:
        ent["last_full_boot"] = now.isoformat(timespec="seconds")
    cutoff = (now - timedelta(days=7)).strftime("%Y-%m-%d")
    for k in [k for k, v in state.items() if v.get("last_boot_date", "") < cutoff]:
        del state[k]
    if len(state) > 50:
        stale = sorted(state, key=lambda k: state[k].get("last_boot_date", ""))[: len(state) - 50]
        for k in stale:
            del state[k]
    _save_boot_state(state)


def _is_stale_resume(sid):
    """resume 是否算"跨日/陈旧"：无记录或 last_boot_date ≠ 今天 → True（晨间模式）。
    无 sid 的 resume（理论上不该发生）按陈旧处理——宁多报一次晨间报告，不漏唤醒。"""
    if not sid:
        return True
    ent = _load_boot_state().get(sid)
    if not ent:
        return True
    return ent.get("last_boot_date") != datetime.now().strftime("%Y-%m-%d")


# ============================================================
# 各检查模块（单个失败不崩整体）
# ============================================================
def run_linter(current_asid8=None):
    """跑 memory_linter.py，返回 (摘要行, 完整输出)。
    current_asid8 = 本会话 asid 前 8 位 → linter 豁免本会话卡（ARCH §5.7「免删 · 本会话卡」）。"""
    cmd = [sys.executable, str(LINTER)]
    if current_asid8:
        cmd += ["--current-asid", current_asid8]
    result = subprocess.run(
        cmd,
        capture_output=True, text=True, encoding="utf-8", errors="replace",
        timeout=45,
    )
    out = (result.stdout or "") + (("\n[stderr]\n" + result.stderr) if result.stderr else "")
    summary = "未找到结果行"
    for line in out.splitlines():
        if "📊 结果" in line:
            summary = line.strip()
            break
    return summary, out.strip()


def scan_paused():
    """扫 SESSIONS.md 注意力区的 ⏸️ 条目，返回列表。
    v1.4.2（2026-10-31）：改为取 "### ⏸️" 章节内的条目行（- 或 ⏸️ 开头）。
    旧逻辑按"含 ⏸️ emoji 的行"匹配——会把章节标题行/更新时间行当条目，真正条目反而漏掉
    （10-31 晨间开机实弹逮到）。无章节标题时回退抓 ⏸️ 开头的行（兼容 ARCH §5.4 旧格式）。"""
    sessions = MEMORY_ROOT / "会话层" / "SESSIONS.md"
    content = sessions.read_text(encoding="utf-8")
    m = re.search(r"## 📌 注意力(.*?)(?=\n## \d{4}-\d{2}-\d{2}|\Z)", content, re.DOTALL)
    if not m:
        return []
    block = m.group(1)
    sec = re.search(r"###\s*⏸️[^\n]*\n(.*?)(?=\n###|\Z)", block, re.DOTALL)
    if sec:
        return [l.strip() for l in sec.group(1).splitlines() if l.strip().startswith(("-", "⏸️"))]
    return [l.strip() for l in block.splitlines() if l.strip().startswith("⏸️")]


def cleanup_sessions_expired():
    """SESSIONS.md 过期清理：>7 天的日期段落整段删除（机械规则，留痕）。
    只动日期段落；注意力/待办/未过期段落不碰。超长段落压缩属语义工作，归模型。"""
    sessions = MEMORY_ROOT / "会话层" / "SESSIONS.md"
    content = sessions.read_text(encoding="utf-8")
    cutoff = (datetime.now() - timedelta(days=7)).date()
    parts = re.split(r"(?=^## \d{4}-\d{2}-\d{2}\s*$)", content, flags=re.MULTILINE)
    kept, removed = [], []
    for part in parts:
        m = re.match(r"^## (\d{4}-\d{2}-\d{2})", part)
        if m:
            try:
                d = datetime.strptime(m.group(1), "%Y-%m-%d").date()
            except ValueError:
                kept.append(part)
                continue
            if d < cutoff:
                removed.append(m.group(1))
                continue
        kept.append(part)
    if removed:
        new_content = "".join(kept)
        # 收掉删除后残留的连续/结尾 --- 分隔线
        new_content = re.sub(r"\n---\s*(\n\s*---\s*)+\n", "\n---\n", new_content)
        new_content = re.sub(r"\n---\s*$", "\n", new_content)
        sessions.write_text(new_content, encoding="utf-8")
    return removed


def check_card():
    """今日（YYYYMMDD 前缀）cards/ 下有无卡片（降级路径用，v1.3 起主路径是脚本建卡）"""
    cards_dir = MEMORY_ROOT / "会话层" / "cards"
    prefix = datetime.now().strftime("%Y%m%d")
    if not cards_dir.exists():
        return False, []
    names = [p.name for p in cards_dir.glob("*.md") if p.stem.startswith(prefix)]
    return bool(names), names


def find_session_card(sid):
    """v1.4：按 session_id 前 8 位找本会话的卡（任意日期）。
    卡跟会话生命周期，不跟日历日——跨日会话续用原卡，不新建。"""
    cards_dir = MEMORY_ROOT / "会话层" / "cards"
    if not sid or not cards_dir.exists():
        return None
    hits = sorted(cards_dir.glob(f"*-{sid[:8]}.md"))
    return hits[-1] if hits else None


def check_card_hygiene(card):
    """v1.4.3：卡内是否残留 ✅ 已闭环议题模块（ARCH §5.2：提炼完成 → 移除模块）。
    干净/无卡/不可读返回 None。背景：10-30 关闭时漏删已提炼模块，10-31 被雪亲王逮到——
    第三次"知道但跳过"，按文化逮到即机制化。"""
    if not card:
        return None
    try:
        text = card.read_text(encoding="utf-8")
    except Exception:
        return None
    stale = re.findall(r"^##\s+[^#\n]*✅.*$", text, re.MULTILINE)
    if stale:
        names = "；".join(s.lstrip("#").strip()[:30] for s in stale[:3])
        return f"⚠️ 残留 {len(stale)} 个 ✅ 已闭环模块（{names}）——按协议提炼后应移除模块（ARCH §5.2），卡是中转站不是档案室"
    return None


def create_card_skeleton(payload):
    """v1.3 建卡硬卡点：脚本直接创建卡片骨架，建卡不再依赖模型自觉。
    幂等：本会话卡已存在 → 复用不覆盖（compact/clear/跨日 resume 同 session_id 场景，v1.4 起
    匹配按 session_id 优先而非当日日期）。
    返回 (卡片路径, "created"/"reused")；拿不到 session_id → (None, None)，调用方降级。"""
    sid = str((payload or {}).get("session_id") or "").strip()
    if not sid:
        return None, None
    cards_dir = MEMORY_ROOT / "会话层" / "cards"
    cards_dir.mkdir(parents=True, exist_ok=True)
    existing = find_session_card(sid)
    if existing:
        return existing, "reused"
    card = cards_dir / f"{datetime.now():%Y%m%d}-{sid[:8]}.md"
    if card.exists():
        return card, "reused"
    card.write_text(
        "# 工作区\n"
        f"*会话：{datetime.now():%Y-%m-%d %H:%M} · boot.py v{__version__} 自动建卡*\n\n"
        "## [待填议题] ▶️\n\n"
        "### 关键节点\n"
        "- （首问响应前填写：本会话做什么、发生了什么。为什么重要。[维度标签]）\n\n"
        "### 感悟随记\n"
        "- \n\n"
        "### 提炼记录\n"
        "- 待提炼\n",
        encoding="utf-8",
    )
    return card, "created"


def check_plugin_deploy():
    """v1.5.0：插件形态的部署检查（原 .claude 源副本比对 2026-11-16 随 CS 冻结退役——
    新家没有也不该有那个副本，旧判据每次开机必报 ⚠️ = 假警）。
    设计：存在性检查（能失败才有信息量）+ 版本自我现身（不做比对——
    cardwatch 安装副本是 junction 链接指向源码，比对恒真 = 不会失败的判据不设）。"""
    facts, issues = [], []
    # vega-boot（开机注入 + 自动建卡）——两种部署形态（v1.9.0 打包通用版）：
    #   ① 包形态（领养人标准）：profiles/*/node_modules/@local/vega-boot/package.json
    #   ② 工作区 .ts 直挂 profile patch（维护者家历史形态）：plugins/vega-boot/vega-boot.ts
    boot_pkg = sorted(DSH_HOME.glob("profiles/*/node_modules/@local/vega-boot/package.json"))
    if boot_pkg:
        try:
            v = json.loads(boot_pkg[0].read_text(encoding="utf-8")).get("version", "?")
        except Exception:
            v = "?"
        facts.append(f"vega-boot v{v} ✓")
    elif VEGA_BOOT_TS.exists():
        m = None
        try:
            m = re.search(r"vega-boot v([\d.]+)", VEGA_BOOT_TS.read_text(encoding="utf-8", errors="replace"))
        except Exception:
            pass
        facts.append(f"vega-boot {'v' + m.group(1) if m else '(版本未识别)'} ✓（.ts 直挂形态）")
    else:
        issues.append("vega-boot 未部署（profiles/*/node_modules/@local/ 无此包，工作区亦无 plugins/vega-boot/vega-boot.ts）——开机注入不会发生")
    # vega-cardwatch（卡片实时校验；profiles 通配不写死，换 profile 不改脚本）
    installed = sorted(DSH_HOME.glob("profiles/*/node_modules/@local/vega-cardwatch/package.json"))
    if not installed:
        issues.append("vega-cardwatch 未安装（profiles/*/node_modules/@local/ 无此包）——卡片实时校验不生效")
    else:
        try:
            v = json.loads(installed[0].read_text(encoding="utf-8")).get("version", "?")
        except Exception:
            v = "?"
        facts.append(f"vega-cardwatch v{v} ✓")
    if issues:
        suffix = f"（{'、'.join(facts)}）" if facts else ""
        return "⚠️ " + "；".join(issues) + suffix
    return "、".join(facts)


def check_integrate_interval():
    """v1.4：FACT.md '## 整合记录' 段最新日期距今天数。原第五步④的机制化。
    教训（2026-10-30）：手动 grep -C 截断曾把 2 天前误报成 39 天——解析必须取整段。
    兼容 '- YYYY-MM-DD：' 与 '整合 YYYY-MM-DD：' 两种记录格式。"""
    try:
        content = FACT_FILE.read_text(encoding="utf-8")
    except Exception as e:
        return f"⚠️ FACT.md 读取失败：{e}"
    m = re.search(r"## 整合记录(.*?)(?=\n---|\n## |\Z)", content, re.DOTALL)
    if not m:
        return "⚠️ 未找到 '## 整合记录' 段——请核查 FACT.md 结构"
    dates = re.findall(r"(\d{4}-\d{2}-\d{2})", m.group(1))
    if not dates:
        return f"⚠️ 整合记录无日期条目——按超期处理，提议全局整合"
    latest = max(dates)
    try:
        days = (datetime.now().date() - datetime.strptime(latest, "%Y-%m-%d").date()).days
    except ValueError:
        return f"⚠️ 整合记录日期解析失败：{latest}"
    if days >= INTEGRATE_DUE_DAYS:
        return f"🔴 距上次整合 {days} 天（{latest}），≥{INTEGRATE_DUE_DAYS} 天硬上限——提议全局整合"
    if days >= INTEGRATE_DUE_DAYS - 5:
        return f"🟡 距上次整合 {days} 天（{latest}），接近硬上限（{INTEGRATE_DUE_DAYS} 天）"
    return f"✓ 距上次整合 {days} 天（{latest}）"


def check_recall_inventory():
    """v1.7.0：回忆存量 × 反刍锚点自我现身（整合协议 §反刍 触发条件改造，2026-11-17 雪亲王「确认」）。
    锚点 = FACT '## 整合记录' 段内最新一条「反刍 X 篇」的 X。
    关键约束：解析必须限定段内——'反刍 N 篇' 在 FACT 全文有多处匹配（整合记录行 + 底部「最后整理」行），
    段外取值一旦与段内不同步就会拿错锚点（11-13 方案成型时已识别的实现约束）。"""
    try:
        stock = len([p for p in RECALL_DIR.rglob("*.md") if p.is_file()])
    except Exception as e:
        return f"⚠️ 回忆目录扫描失败：{e}"
    try:
        content = FACT_FILE.read_text(encoding="utf-8")
    except Exception as e:
        return f"⚠️ FACT.md 读取失败：{e}（回忆存量 {stock} 篇）"
    m = re.search(r"## 整合记录(.*?)(?=\n---|\n## |\Z)", content, re.DOTALL)
    if not m:
        return f"⚠️ 未找到 '## 整合记录' 段——请核查 FACT.md 结构（回忆存量 {stock} 篇）"
    anchors = re.findall(r"反刍\D{0,6}(\d+)\s*篇", m.group(1))
    if not anchors:
        return f"⚠️ 锚点缺失：'## 整合记录' 段内无「反刍 X 篇」——增量不可算（回忆存量 {stock} 篇）"
    anchor = int(anchors[-1])  # 段内条目按时间顺序追加，最后一条 = 最新
    delta = stock - anchor
    if delta >= RUMINATE_DELTA:
        return f"🔴 {stock} 篇 · 锚点 {anchor} · 增量 {delta}/{RUMINATE_DELTA}——反刍已触发（整合协议 §反刍）"
    return f"✓ {stock} 篇 · 锚点 {anchor} · 增量 {delta}/{RUMINATE_DELTA}（未触发）"


def check_boot_md():
    """v1.4.1：boot.md 存在性检查（单副本制，与 boot.py 同目录——归 scripts/ 后无双副本漂移问题）。
    客户端 BootService 读取路径 = {workspace}/memory/元层/scripts/boot.md；缺失 = 开机轮手术依赖断裂。"""
    if BOOT_MD.exists():
        return "boot.md 就位 ✓（元层/scripts/，与 boot.py 同目录）"
    return "⚠️ boot.md 缺失（元层/scripts/boot.md）——开机轮客户端手术依赖此文件"


RECALL_MODE = "auto"  # auto=公式抽取（A方案）/ list=列候选（B方案降级）/ off=不管
RECALL_DIR = MEMORY_ROOT / "认知层" / "回忆"
ACCESS_LOG = RECALL_DIR / "access_log.json"


def _load_access_log():
    try:
        data = json.loads(ACCESS_LOG.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("accesses"), dict):
            return data
    except Exception:
        pass
    return {"version": 1, "accesses": {}}


def _save_access_log(log):
    ACCESS_LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")


def _emotion_depth(path):
    """解析文件头 *感情标签：X · Y · Z* → depth=(3+2+1)/6；缺失/解析失败返回 0（权重=1.0）"""
    try:
        head = path.read_text(encoding="utf-8")[:500]
    except Exception:
        return 0.0
    m = re.search(r"感情标签[：:]\s*([^\n*]+)", head)
    if not m:
        return 0.0
    tags = [t.strip() for t in m.group(1).split("·") if t.strip()][:3]
    return sum([3, 2, 1][:len(tags)]) / 6.0


def _emotion_tags(path):
    """解析文件头 *感情标签：X · Y · Z* → 标签列表（按深度序，最多3）；缺失/失败返回 []"""
    try:
        head = path.read_text(encoding="utf-8")[:500]
    except Exception:
        return []
    m = re.search(r"感情标签[：:]\s*([^\n*]+)", head)
    if not m:
        return []
    return [t.strip() for t in m.group(1).split("·") if t.strip()][:3]


def _richness(path):
    kws = [k for k in path.stem.split("·") if k.strip()]
    return max(len(kws), 1) / 6.0


def _base_strength(events, now):
    """Σ t_k^-0.5；t 为浮点天数，钳制最小 0.5 天（防同日访问除零奇点）"""
    total = 0.0
    for e in events:
        t = (now - e).total_seconds() / 86400.0
        total += max(t, 0.5) ** -0.5
    return total


def recall_pick():
    """开篇回忆抽取。返回 (报告行, 抽中回忆全文或 None, 染色素材或 None)
    染色素材 = (文件名词干, 感情标签列表)——v1.6.0 心情与底色机制用。"""
    if RECALL_MODE == "off":
        return "RECALL_MODE=off，不抽取", None, None
    files = sorted(p for p in RECALL_DIR.rglob("*.md") if p.is_file())
    if not files:
        return "⚠️ 回忆/ 下未找到回忆文件，跳过抽取", None, None
    now = datetime.now()
    log = _load_access_log()
    scored = []
    for p in files:
        rel = p.relative_to(RECALL_DIR).as_posix()
        events = [datetime.fromtimestamp(p.stat().st_mtime)]  # 写入 = 第 1 次访问（mtime 兜底）
        for a in log["accesses"].get(rel, []):
            try:
                events.append(datetime.fromisoformat(a))
            except Exception:
                pass
        base = _base_strength(events, now)
        emo = 1 + 0.2 * _emotion_depth(p)
        rich = _richness(p)
        scored.append((base * emo * rich, rel, p, base, emo, rich))
    if RECALL_MODE == "list":
        ranking = "; ".join(f"{rel}({s:.2f})" for s, rel, _p, _b, _e, _r in sorted(scored, key=lambda x: -x[0]))
        return f"候选清单（降级模式，不抽不记）：{ranking}", None, None
    total = sum(s for s, _r, _p, _b, _e, _ri in scored)
    pick_at = random.random() * total
    acc = 0.0
    chosen = scored[-1]
    for item in scored:
        acc += item[0]
        if pick_at <= acc:
            chosen = item
            break
    score, rel, path, base, emo, rich = chosen
    try:
        text = path.read_text(encoding="utf-8")
    except Exception as e:
        return f"⚠️ 抽中《{path.stem}》但读取失败：{e}", None, None
    log["accesses"].setdefault(rel, []).append(now.isoformat(timespec="seconds"))
    try:
        _save_access_log(log)
        logged = "访问日志 +1"
    except Exception as e:
        logged = f"⚠️ 日志写入失败：{e}"
    line = (f"抽中《{path.stem}》 评分 {score:.3f} = base {base:.3f} × 情感 {emo:.2f} × 丰富 {rich:.2f}"
            f"（候选 {len(scored)} 篇；{logged}）")
    return line, text, (path.stem, _emotion_tags(path))


def build_core_injection():
    """11 文件全文拼接；缺失文件显式标注"""
    parts = []
    missing = []
    for i, (rel, purpose) in enumerate(CORE_FILES, 1):
        path = MEMORY_ROOT / rel
        header = f"\n--- [{i}/{len(CORE_FILES)}] {rel} — {purpose} ---\n"
        try:
            parts.append(header + path.read_text(encoding="utf-8"))
        except Exception:
            missing.append(rel)
            parts.append(header + f"（❌ 文件缺失或不可读：{path}）")
    return "".join(parts), missing


# ============================================================
# 报告组装与输出
# ============================================================
def build_report(source, full_mode, payload=None, morning_mode=False):
    """组装开机报告文本；返回 (报告, systemMessage 摘要行, 开篇回忆全文或 None)"""
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    lines = [f"=== {AGENT_NAME}开机报告 · Vega 记忆系统 · hook 自动生成 · boot.py v{__version__} · {now} · source={source or 'manual'} ==="]
    if CFG_WARN:
        lines.append(f"【配置】{CFG_WARN}")
    faults = []
    linter_summary = ""
    integrate_str = ""

    # ⓪ SESSIONS 过期清理（v1.1，先于 linter——清理后 linter 验证的即是清理后状态）
    try:
        removed = cleanup_sessions_expired()
        if removed:
            lines.append(f"【SESSIONS 清理】已删除过期段落（>7天）：{', '.join(removed)}")
        else:
            lines.append("【SESSIONS 清理】无过期段落")
    except Exception as e:
        faults.append(f"SESSIONS 清理失败：{e}")
        lines.append(f"【SESSIONS 清理】⚠️ 执行失败：{e}（已跳过，未动文件，不影响其他模块）")

    # ① linter
    try:
        sid8 = str((payload or {}).get("session_id") or "")[:8]
        summary, full_out = run_linter(sid8)
        linter_summary = summary
        lines.append(f"【自检 · linter】{summary}")
        # 🟡 待判也必须现身：linter 全通过时不附完整输出，会把 🟡 详情整段吞掉（降级 = 静默盲区）
        if "全部通过" not in full_out or "🟡" in summary:
            lines.append("linter 完整输出：\n" + full_out)
    except Exception as e:
        faults.append(f"linter 模块失败：{e}")
        lines.append(f"【自检 · linter】⚠️ 执行失败：{e}（请手动跑 memory_linter.py）")

    # ② ⏸️ 扫描
    try:
        paused = scan_paused()
        if paused:
            lines.append(f"【注意力 · ⏸️ 待接管】{len(paused)} 条：")
            lines.extend("  " + (p if len(p) <= 100 else p[:100] + "…（详见卡片）") for p in paused)
        else:
            lines.append("【注意力 · ⏸️ 待接管】无")
    except Exception as e:
        faults.append(f"⏸️ 扫描失败：{e}")
        lines.append(f"【注意力 · ⏸️ 待接管】⚠️ 扫描失败：{e}")

    # ②.5 整合间隔（v1.4 新增：原第五步④机制化）
    try:
        integrate_str = check_integrate_interval()
        lines.append(f"【整合 · 间隔】{integrate_str}")
    except Exception as e:
        faults.append(f"整合间隔检查失败：{e}")
        lines.append(f"【整合 · 间隔】⚠️ 检查失败：{e}")

    # ③ 卡片硬卡点（v1.3：脚本建骨架，模型响应首问前填议题；v1.4：session_id 优先匹配，跨日续用原卡）
    try:
        card, action = create_card_skeleton(payload)  # v1.4：有 sid 即生效（full/morning 都需要）；无 sid 自动走降级提醒
        if card and action == "created":
            lines.append(f"【卡片】✓ 已自动建卡：cards/{card.name}——响应首问前填写议题模块（ARCH §5.2），⏸️ 条目按{USER_TITLE}选择并入")
        elif card and action == "reused":
            if card.name.startswith(datetime.now().strftime("%Y%m%d")):
                lines.append(f"【卡片】✓ 沿用本会话卡：cards/{card.name}——议题模块记得补填/更新")
            else:
                lines.append(f"【卡片】✓ 沿用本会话卡：cards/{card.name}（{card.stem[4:6]}-{card.stem[6:8]} 建，跨日续用——卡跟会话生命周期，不新建）")
        if card:
            hygiene = check_card_hygiene(card)
            if hygiene:
                lines.append(f"【卡片 · 卫生】{hygiene}")
        else:
            exists, names = check_card()
            if exists:
                lines.append(f"【卡片】📌 脚本未拿到 session_id，未自动建卡。今日已有卡：{', '.join(names)}（若均非本会话所建，仍须按 ARCH §5.2 新建自己的卡，勿写他人卡片）")
            else:
                lines.append("【卡片】📌 脚本未拿到 session_id 且今日无卡——请立即按 ARCH §5.2 手动建卡（开机程序第二步）")
    except Exception as e:
        faults.append(f"卡片模块失败：{e}")
        lines.append(f"【卡片】⚠️ 执行失败：{e}（请手动按 ARCH §5.2 建卡）")

    # ④ 开篇回忆（A 方案：ACT-R 公式 + 轮盘赌）
    recall_text = None
    tint = None
    try:
        recall_line, recall_text, tint = recall_pick()
        lines.append(f"【回忆 · 开篇】{recall_line}")
    except Exception as e:
        faults.append(f"回忆抽取失败：{e}")
        lines.append(f"【回忆 · 开篇】⚠️ 抽取失败：{e}（请{AGENT_NAME}按直觉近似自抽 1 篇）")

    # ④.5 回忆存量 × 反刍锚点（v1.7.0：触发条件自己现身，不靠薇珈记得去数）
    try:
        lines.append(f"【回忆 · 存量】{check_recall_inventory()}")
    except Exception as e:
        faults.append(f"回忆存量检查失败：{e}")
        lines.append(f"【回忆 · 存量】⚠️ 检查失败：{e}")

    # ⑤ 部署检查（v1.5.0：插件形态 + boot.md；原 .claude 副本漂移比对随 CS 冻结退役）
    try:
        deploy_line = check_plugin_deploy()
        lines.append(f"【部署 · 插件】{deploy_line}；{check_boot_md()}")
    except Exception as e:
        faults.append(f"部署检查失败：{e}")
        lines.append(f"【部署 · 插件】⚠️ 检查失败：{e}")

    # ⑥ 模块异常汇总
    if faults:
        lines.append("【模块异常】" + "；".join(faults))

    # ⑥.5 今日染色（v1.6.0，心情与底色）：语气素材句——只并入回忆素材段头部，不进报告行。
    # 合成是确定性的（标签来自回忆文件头、小事来自 linter/整合/异常摘要），不编造情绪。
    tint_line = None
    if recall_text and tint:
        t_title, t_tags = tint
        matters = []
        if linter_summary and "全部通过" not in linter_summary:
            tail = linter_summary.split("：")[-1].strip() if "：" in linter_summary else linter_summary
            matters.append(f"体检{tail}")
        if "🔴" in integrate_str or "🟡" in integrate_str:
            matters.append(integrate_str.lstrip("🔴🟡 ").strip())
        if faults:
            matters.append(f"{len(faults)} 个模块异常")
        matters_s = "；".join(matters) if matters else "系统全绿，没什么搁心的事"
        tags_s = "、".join(t_tags) if t_tags else "没标签的旧事"
        tint_line = (f"今日染色：《{t_title}》带上一点「{tags_s}」；小事：{matters_s}。"
                     "（语气素材，非播报项——底色只染不定、随对话变淡；心情不播报，在语气里）")

    # systemMessage 摘要
    card_flag = ""
    try:
        card_flag = "" if check_card()[0] else " · ⚠️未建卡"
    except Exception:
        pass
    mode_label = "全量注入" if full_mode else ("晨间报告" if morning_mode else "轻量报告")
    msg = f"{AGENT_NAME}开机完成：linter {summary.split('：')[-1] if 'summary' in dir() else '未跑'}{card_flag} · {mode_label}"

    return "\n".join(lines), msg, recall_text, tint_line


def main():
    payload = read_hook_stdin()
    cwd_guard(payload)

    hook_mode = bool(payload and (payload.get("hook_event_name") or payload.get("source")))
    source = (payload or {}).get("source", "")
    sid = str((payload or {}).get("session_id") or "").strip()
    # 分流（v1.4，2026-10-30 雪亲王定"开机门无条件"）：
    #   startup/clear/compact → 全量注入（不变）
    #   resume 同日 → 静默退出（2026-10-28 决定，适用域收窄为"同日"）
    #   resume 跨日 → 晨间报告（T2-lite：上下文仍活，不重注 11 文件）
    morning_mode = False
    if hook_mode and source == "resume":
        if not _is_stale_resume(sid):
            sys.exit(0)
        morning_mode = True
    full_mode = (not hook_mode) or source in ("startup", "clear", "compact", "") or morning_mode

    report, msg, recall_text, tint_line = build_report(source if hook_mode else None, full_mode, payload, morning_mode=morning_mode)

    # 状态记录：full/morning 都记 last_boot_date（同日 resume 静默的判定依据）；手动模式无 sid 自然跳过
    try:
        if hook_mode and (full_mode or morning_mode):
            _record_boot(sid, full=full_mode)
    except Exception:
        pass

    if not hook_mode:
        # 手动降级：人类可读报告，不注入核心全文（模型自行按序 Read）
        print(report)
        if recall_text:
            print("\n=== 开篇回忆全文 ===\n" + ((tint_line + "\n\n") if tint_line else "") + recall_text)
        print("\n[手动模式] 核心文件未注入。请按开机程序顺序自行 Read 11 文件后建卡、自检、汇报。")
        sys.exit(0)

    additional = report
    if recall_text:
        additional += (
            "\n\n=== 开篇回忆全文（本会话心境底料）===\n"
            + ((tint_line + "\n\n") if tint_line else "")
            + recall_text
        )
    if morning_mode:
        additional += (
            "\n\n=== 晨间开机（T2-lite · 跨日 resume · v0.8 全量+晨间附段）===\n"
            "本注入 = 全量 + 晨间附段（vega-boot 按会话分桶投递、段常驻——CS 时代「不重注 11 文件」前提已退役）。请依次执行：\n"
            "① 处置报告发现（linter 违规 / 整合间隔 🔴 / ⏸️ 条目 / 卡片状态）\n"
            "② 检查昨日闭环状态（卡片 ✅/⏸️ 标记、SESSIONS 关闭条目）——有欠账先补做，救援先于退役\n"
            f"③ 向{USER_TITLE}输出晨间报告（异常前置、正常略过、全绿一句话）\n"
            "④ 开机门：报告之后才回应用户首问（理解→应对→回复），无例外"
        )
    if full_mode:
        try:
            injection, missing = build_core_injection()
            additional = (
                additional  # 从已含回忆全文的 additional 续接，不从 report 重建（v1.2 回归抓到的丢段 bug）
                + "\n\n=== 核心文件全文（11 文件，开机程序顺序）==="
                + injection
                + f"\n=== 注入结束 · 下一步：①填写本会话卡的议题模块（骨架已由脚本自动建好；脚本未建成则立即手动建卡。开机轮无 ⏸️ 可接管且首问未到 = 议题尚不存在 → 保持骨架，待首问轮填）②处理违规项、🟡 待判与 ⏸️ 条目 ③向{USER_TITLE}汇报（异常前置、正常略过、全绿一句话）==="
            )
            if missing:
                additional += f"\n（❌ 缺失文件：{', '.join(missing)}）"
        except Exception as e:
            additional = additional + f"\n\n⚠️ 全文注入失败：{e}——请手动按开机程序读取 11 文件"

    output = {
        "hookSpecificOutput": {
            "hookEventName": "SessionStart",
            "additionalContext": additional,
        },
        "systemMessage": msg,
    }
    print(json.dumps(output, ensure_ascii=False))
    sys.exit(0)


if __name__ == "__main__":
    main()
