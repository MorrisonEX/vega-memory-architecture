#!/usr/bin/env python3
"""
薇珈记忆系统 Linter（版本号权威源 = 下方 __version__，docstring 不写死免得漂）
只读检查，不修改任何文件。
检查项来源：ARCHITECTURE.md + 整合协议.md

用法：python memory/元层/scripts/memory_linter.py（由 boot.py 自动调用，也可单独跑）
"""

import os
import re
import sys
from datetime import datetime, timedelta
from pathlib import Path

__version__ = "2.4"   # 单一权威源，打印处引用它（2026-11-13 治 v2.0 双处硬编码漂移，同 boot.py 手法）
                      # 2.2（2026-11-16）：P0-13 判活从 CS agents.db（已冻结退役）切换为 DSH 会话痕迹三值判活
                      # 2.3（2026-11-16）：判活链补「归档=死」权威信号（workspace.json archivedSessionIds；
                      #                    DSH 无删除只有归档，无痕迹=死平时打不着）

# ============================================================
# 路径配置
# ============================================================
BASE_DIR = Path(__file__).resolve().parent.parent.parent  # 自推导：元层/scripts/ → memory/（2026-11-16 治写死老家路径——搬家后"全绿"实扫老房子；新老副本各扫各家，观察期两边通用）

FILES = {
    "sessions": BASE_DIR / "会话层" / "SESSIONS.md",
    "fact": BASE_DIR / "运行层" / "FACT.md",
    "soul": BASE_DIR / "人格层" / "SOUL.md",
    "soul_supplement": BASE_DIR / "人格层" / "SOUL_补充条款.md",
    "user": BASE_DIR / "认知层" / "USER.md",
    "boundary": BASE_DIR / "人格层" / "BOUNDARY.md",
    "env": BASE_DIR / "运行层" / "ENV.md",
    "arch": BASE_DIR / "元层" / "ARCHITECTURE.md",
}

DB_DIR = BASE_DIR / "认知层" / "数据库"
EXPECTED_DB_SUBDIRS = {"知识库", "经验库", "模板库"}

# 阈值配置（修改时须同步 ARCHITECTURE.md / 整合协议.md）
THRESHOLDS = {
    "sessions_max_content_lines": 15,
    "sessions_max_seg_chars": 2000,     # 2026-11-13 新增：段落字符上限（行数管不住单行膨胀）
    "sessions_max_line_chars": 600,     # 2026-11-13 新增：单行字符上限（定位到具体哪一行膨胀）
                                        # ⚠️ 600 是**刻意偏紧**的（雪亲王 11-13 拍板「倒逼压缩能力」）：
                                        # 对当日压缩后的健康形态（最长行 514）只余 17% 弹性，属故意施压。
                                        # 阈值在这里不是留余量，是逼出压缩动作 ⇒ 别"好心"放宽到 800。
    "sessions_expire_days": 7,
    "fact_condense_max": 5,
    "fact_max_chars": 12000,            # 2026-11-13 新增
    "env_max_chars": 10000,             # 2026-11-13 新增；2026-11-30 放宽 8000→10000（体量增长预算修正，雪亲王「确认」；改数不改纪律——权威源+指针写法不变，ENV 登记攒批改）
    "soul_max_lines": 100,
    "soul_max_chars": 2500,             # 2026-11-13 新增
    "user_max_lines": 70,
    "user_max_chars": 2000,             # 2026-11-13 新增
    "boundary_max_lines": 80,
    "boundary_max_chars": 2000,         # 2026-11-13 新增
    "supplement_review_days": 14,
    "supplement_warn_days": 3,
}
# 已退场：fact_event_expire_days（2026-11-13）——配套 P0-12 退场，原因见该函数位置的退场说明

# DSH 会话痕迹：判"归属会话是否仍活着"（ARCH §5.7 判据的依据）。只读，失败降级不报红。
# 2026-11-16 切换：正典迁 DSH，CS agents.db 冻结退役——DSH 会话在 CS DB 永远查不到，
# 旧判据沿用会把所有 DSH 活卡误判死（切换日当天两张删卡许可实为错尺所发，结论碰巧对）。
# 痕迹 = projcache 状态 json（record.rows.turnBoundary.val.openTurnStartSeq）+ sessions/<工作区slug>/session-<uuid>/。
# 实证（11-16）：会话死后文件不删（残留是常态，同 CS transcript 教训）⇒ 存在 ≠ 活。三值判活：
#   turn 进行中（openTurnStartSeq 非 null）= 确定活；无任何痕迹 = 死；
#   turn 已关 = 无法区分"闲置窗口"与"已死"⇒ 按痕迹 mtime 分新鲜/陈旧，新鲜(<STALE_HOURS)视为活，
#   陈旧如实报「未判活」（保守视为活，永不发删许可证）。
# 跨工作区 slug 扫描：vega-boot 固定指向正典 memory，试验缸会话也会生成正典卡（11-16 实证 2ce7b1ea）。
# 死亡信号（2026-11-16 雪亲王口径 + 运行时实测）：DSH GUI 无「删除会话」只有「归档」（完全删除需另装插件）
# ⇒ 痕迹常驻是常态，"无痕迹=死"平时打不着。归档权威名单 = workspace.json global.archivedSessionIds
# （完整 session-<uuid> 串；实测含全部 5 个试验缸会话，活会话不在内）⇒ 归档 = 死。
# 判活四段链：turn 进行中 = 活（最强）> 归档 = 死 > 无痕迹 = 死 > turn 已关按 mtime 新鲜(<STALE_HOURS)=活 / 陈旧=未判活。
# 注意：归档可被解开（unarchive），解档续用会话时其骨架卡若已被清，boot 不会重建（无 session/created 事件）——
# 代价 = 该会话无卡运行，下次开机可手动补建；内容卡永不自动删，不受此影响。
DSH_HOME = Path.home() / ".dsh"
DSH_PROJCACHE = DSH_HOME / "storages" / "session_projcache" / "sessions"
DSH_SESSIONS = DSH_HOME / "sessions"
DSH_WORKSPACE_JSON = DSH_HOME / "storages" / "workspace.json"
STALE_HOURS = 2

CURRENT_ASID8 = None      # 由 --current-asid 传入；本会话卡豁免（ARCH §5.7「免删 · 本会话卡」）
NOTES = []                # 🟡 待判提示：不算违规，但必须在开机报告现身（否则降级 = 静默盲区）


def _user_title():
    """v2.4 打包通用版：🟡 提示文案里的用户称呼（vega.config.json，无默认值）。
    读取失败 → 中性词「用户」，体检不因配置缺失中断。"""
    try:
        from vega_config import load_names
        return load_names(BASE_DIR)[1]
    except Exception:
        return "用户"

# ============================================================
# 工具函数
# ============================================================
def _archived_asid8s():
    """workspace.json global.archivedSessionIds → asid 前 8 位集合。读取失败 → 空集（降级为不用归档信号，不炸整体）。"""
    try:
        import json
        d = json.loads(DSH_WORKSPACE_JSON.read_text(encoding="utf-8"))
        ids = d.get("global", {}).get("archivedSessionIds") or []
        return {str(s).replace("session-", "")[:8] for s in ids}
    except Exception:
        return set()


def dsh_session_state(asid8):
    """按 asid 前 8 位三值判活：'alive' / 'dead'（归档或无任何痕迹）/ 'unknown'（有痕迹但 turn 已关且陈旧）。
    读取异常一律 'unknown'（保守视为活，宁漏报不误报）。四段判活链见上方 DSH_HOME 注释块。"""
    if not asid8:
        return "unknown"
    import json
    import time as _time
    try:
        traces = []
        if DSH_PROJCACHE.is_dir():
            traces += list(DSH_PROJCACHE.glob(f"session-{asid8}*"))
        if DSH_SESSIONS.is_dir():
            for slug in DSH_SESSIONS.iterdir():
                if slug.is_dir():
                    traces += list(slug.glob(f"session-{asid8}*"))
        if not traces:
            return "dead"
        for p in traces:                                  # ① turn 进行中 = 确定活（最强信号，压过归档）
            if p.is_file() and p.suffix == ".json":
                try:
                    d = json.loads(p.read_text(encoding="utf-8"))
                    tb = (d.get("record", {}).get("rows", {})
                          .get("turnBoundary", {}).get("val") or {})
                    if tb.get("openTurnStartSeq") is not None:
                        return "alive"
                except Exception:
                    pass
        if asid8 in _archived_asid8s():                   # ② 归档 = 已结束（权威死亡信号）
            return "dead"
        newest = 0.0                                      # turn 已关 → 按痕迹新鲜度分流
        for p in traces:
            paths = []
            if p.is_dir():
                for root, _, files in os.walk(p):
                    paths += [os.path.join(root, fn) for fn in files]
            else:
                paths = [p]
            for fp in paths:
                try:
                    newest = max(newest, os.path.getmtime(fp))
                except OSError:
                    pass
        if newest and (_time.time() - newest) < STALE_HOURS * 3600:
            return "alive"
        return "unknown"
    except Exception:
        return "unknown"



def read_file(path: Path) -> str:
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def count_lines(path: Path) -> int:
    with open(path, "r", encoding="utf-8") as f:
        return sum(1 for _ in f)


# ============================================================
# 检查项
# ============================================================

def check_p0_1_archive_point():
    """注意力块存在且时间戳格式正确（SESSIONS 关闭时才写，不要求日期=今天）"""
    content = read_file(FILES["sessions"])
    match = re.search(r"## 📌 注意力\s*\n\*更新时间[：:]\s*(\d{4}-\d{2}-\d{2})", content)
    if not match:
        return False, "注意力块存在且含时间戳：*更新时间：YYYY-MM-DD ...*", "未找到注意力块或格式不匹配"
    return True, None, f"注意力时间戳={match.group(1)}"


def check_p0_2_attention_cards():
    """注意力中 ⏸️/🔵 条目指向的 cards/ 文件是否存在"""
    content = read_file(FILES["sessions"])
    m = re.search(r"## 📌 注意力(.*?)(?=\n## \d{4}-\d{2}-\d{2}|\Z)", content, re.DOTALL)
    if not m:
        return True, None, "无注意力区域"
    refs = re.findall(r"cards/([^\s→]+\.md)", m.group(1))
    cards_dir = BASE_DIR / "会话层" / "cards"
    missing = [r for r in refs if not (cards_dir / r).exists()]
    if missing:
        return False, "注意力 ⏸️/🔵 条目指向的 cards/ 文件必须存在", f"缺失：{', '.join(missing)}"
    return True, None, (f"{len(refs)} 个卡片引用全部有效" if refs else "无卡片引用")


def check_p0_3_line_count():
    """每个日期段落：内容行数 ≤15 且 段字符 ≤2000 且 单行 ≤600

    2026-11-13 补字符维度。原判据只查行数，而行数无法代理体积——实测三段行数
    4/4/6（全远低于 15 行上限），字符却 2708/3883/1385，差 2.8 倍；最长单行
    816/1947/415。只查行数等于给单行膨胀发合格证（FACT「判据必须能区分假设」
    第二问的活标本：对象根本没超标时判据照样通过，而且一直在通过）。
    单行维度是必需的：段字符只报"这段太大"，单行才定位得到**哪一行**膨胀。
    """
    content = read_file(FILES["sessions"])
    sections = re.split(r"(?=^## \d{4}-\d{2}-\d{2}\s*$)", content, flags=re.MULTILINE)
    violations = []
    notes = []
    for section in sections:
        header_match = re.match(r"^## (\d{4}-\d{2}-\d{2})", section)
        if not header_match:
            continue
        date = header_match.group(1)
        content_part = re.split(r"^---\s*$", section, flags=re.MULTILINE)[0]
        lines = content_part.split("\n")
        content_lines = [
            l for l in lines[1:]  # 跳过标题行
            if l.strip() and not l.strip().startswith("---")
        ]
        count = len(content_lines)
        seg_chars = sum(len(l) for l in content_lines)
        over_lines = [len(l) for l in content_lines
                      if len(l) > THRESHOLDS["sessions_max_line_chars"]]
        # 行数超限 = 🔴 违规（硬结构约束，机械可判）
        if count > THRESHOLDS["sessions_max_content_lines"]:
            violations.append(f"{date}: {count}行")
        # 字符超限 = 🟡 待压缩信号，**不判违规**。理由：超标含义是"混入了操作细节，
        # 需压缩或移出"（SESSIONS 头部规则原话），压缩属语义动作、该在议题闭环时做；
        # 开机轮不动别的会话写的段落（ARCH §5.5）。判 🔴 会逼出"为消警而仓促压缩"。
        if seg_chars > THRESHOLDS["sessions_max_seg_chars"]:
            notes.append(f"{date}: {seg_chars}字符/段（阈值{THRESHOLDS['sessions_max_seg_chars']}）")
        if over_lines:
            notes.append(f"{date}: 单行最长{max(over_lines)}字符、{len(over_lines)}行超"
                         f"{THRESHOLDS['sessions_max_line_chars']}")
    for n in notes:
        NOTES.append(f"P0-3 🟡 SESSIONS 段落体积超限 → 待压缩（不算违规，压缩属语义动作）：{n}")
    if violations:
        return False, "每个日期段落内容行数 ≤ 15（不含标题行和空行）", "; ".join(violations)
    if notes:
        return True, None, f"行数合规；{len(notes)} 处字符超限（详见 🟡 提示）"
    return True, None, "所有日期段落行数与字符量合规"


def check_p0_4_duplicate_dates():
    """SESSIONS 日期标题无重复"""
    content = read_file(FILES["sessions"])
    dates = re.findall(r"^## (\d{4}-\d{2}-\d{2})\s*$", content, re.MULTILINE)
    seen = set()
    duplicates = []
    for d in dates:
        if d in seen:
            duplicates.append(d)
        seen.add(d)
    if duplicates:
        return False, "SESSIONS 日期标题不得重复", f"重复日期：{', '.join(set(duplicates))}"
    return True, None, "无重复日期标题"


def check_p0_5_expired():
    """有无超过 7 天的过期条目残留"""
    content = read_file(FILES["sessions"])
    dates = re.findall(r"^## (\d{4}-\d{2}-\d{2})\s*$", content, re.MULTILINE)
    cutoff = datetime.now() - timedelta(days=THRESHOLDS["sessions_expire_days"])
    expired = []
    for d in dates:
        try:
            dt = datetime.strptime(d, "%Y-%m-%d")
            if dt.date() < cutoff.date():
                days_old = (datetime.now() - dt).days
                expired.append(f"{d}（{days_old}天前）")
        except ValueError:
            pass
    if expired:
        return False, "SESSIONS 只保留最近 7 天的条目", "过期条目：" + ", ".join(expired)
    return True, None, "无过期条目"


def check_p0_6_todo_format():
    """注意力待办条目格式：须带日期（YYYY-MM-DD 提出）"""
    content = read_file(FILES["sessions"])
    # 找到注意力区域
    archive_match = re.search(
        r"## 📌 注意力.*?(?=\n## \d{4}-\d{2}-\d{2}|\Z)",
        content, re.DOTALL
    )
    if not archive_match:
        return True, None, "无注意力区域"

    archive = archive_match.group(0)
    # 找待办块
    todo_match = re.search(r"### 📋 待办\n(.*?)(?=\n###|\n## |\Z)", archive, re.DOTALL)
    if not todo_match:
        return True, None, "无待办块"

    todo_block = todo_match.group(1)
    todos = re.findall(r"^- \[[ x]\] (.+)$", todo_block, re.MULTILINE)
    if not todos:
        return True, None, "待办块为空"

    violations = []
    for todo in todos:
        if not re.search(r"[（(]\d{4}-\d{2}-\d{2}", todo):
            violations.append(todo[:40])

    if violations:
        return (False, "待办条目须带日期：- [ ] ...（YYYY-MM-DD 提出）",
                f"缺少日期：{'; '.join(violations)}")
    return True, None, f"{len(todos)} 条待办，格式正确"


def check_p0_7_fact_integrate():
    """FACT 整合记录 ≤ 5 条"""
    content = read_file(FILES["fact"])
    match = re.search(r"## 整合记录\n(.*?)(?=\n## |\n---|\Z)", content, re.DOTALL)
    if not match:
        return True, None, "整合记录区域不存在或为空"
    block = match.group(1)
    entries = re.findall(r"^-\s+\d{4}-\d{2}-\d{2}[：:]", block, re.MULTILINE)
    count = len(entries)
    if count > THRESHOLDS["fact_condense_max"]:
        return False, "FACT 整合记录保留最近 5 条", f"当前 {count} 条"
    return True, None, f"整合记录 {count} 条"


def check_p0_8_fact_labels():
    """[通用]和[专用]下的教训条目是否都带置信度标签"""
    content = read_file(FILES["fact"])
    lines = content.split("\n")
    in_target_section = False
    violations = []
    for line in lines:
        stripped = line.strip()
        if stripped in ("[通用]", "[专用]"):
            in_target_section = True
            continue
        if stripped.startswith("### ") and not stripped.startswith("### ["):
            in_target_section = False
        if in_target_section and stripped.startswith("#### "):
            title = stripped[5:]
            if not re.search(r"\[(high|medium|low)\]", title, re.IGNORECASE):
                violations.append(title[:40])
    if violations:
        return False, "教训条目标题须含 [high/medium/low]", f"缺少标签：{'; '.join(violations)}"
    return True, None, "所有教训条目均有置信度标签"


def check_p0_9_file_sizes():
    """文件体积阈值：行数 + 字符双维度（2026-11-13 扩；原仅人格层三件的行数）

    为什么加字符维度：行数与体积脱钩——ENV 57 行却 6497 字符（114 字/行），
    SOUL 70 行仅 1554 字符（22 字/行），同一行数阈值在长句密写体上偏松 5 倍。
    11-13 整合实测更直白：FACT 行数 −13 但字符 +304，两个维度反向。
    覆盖面同时扩到 ENV / FACT（此前无任何体积阈值，ENV scripts 条已单行 1025 字符）。
    """
    checks = [
        ("SOUL.md", FILES["soul"], THRESHOLDS["soul_max_lines"], THRESHOLDS["soul_max_chars"]),
        ("USER.md", FILES["user"], THRESHOLDS["user_max_lines"], THRESHOLDS["user_max_chars"]),
        ("BOUNDARY.md", FILES["boundary"], THRESHOLDS["boundary_max_lines"], THRESHOLDS["boundary_max_chars"]),
        ("ENV.md", FILES["env"], None, THRESHOLDS["env_max_chars"]),
        ("FACT.md", FILES["fact"], None, THRESHOLDS["fact_max_chars"]),
    ]
    warnings = []
    info_parts = []
    for name, path, line_limit, char_limit in checks:
        n_lines = count_lines(path)
        n_chars = len(read_file(path))
        if line_limit and n_lines >= line_limit:
            warnings.append(f"{name}: {n_lines}行（阈值{line_limit}）")
        if n_chars >= char_limit:
            warnings.append(f"{name}: {n_chars}字符（阈值{char_limit}）")
        info_parts.append(f"{name}: {n_lines}行/{n_chars}字")
    if warnings:
        return False, "文件达到体积阈值须执行重写式凝练", "; ".join(warnings)
    return True, None, ", ".join(info_parts)


def check_p0_10_db_structure():
    """数据库顶级目录 = 预期集合"""
    if not DB_DIR.exists():
        return False, "数据库目录应存在", f"{DB_DIR} 不存在"
    actual = {d.name for d in DB_DIR.iterdir() if d.is_dir()}
    missing = EXPECTED_DB_SUBDIRS - actual
    extra = actual - EXPECTED_DB_SUBDIRS
    issues = []
    if missing:
        issues.append(f"缺失: {', '.join(missing)}")
    if extra:
        issues.append(f"多余: {', '.join(extra)}")
    if issues:
        return False, f"数据库顶级目录应为 {EXPECTED_DB_SUBDIRS}", "; ".join(issues)
    return True, None, f"目录结构正确: {sorted(actual)}"


def check_p0_11_supplement():
    """SOUL_补充条款观察期状态"""
    content = read_file(FILES["soul_supplement"])
    lines = content.split("\n")
    in_condense_log = False
    active_entries = []
    for line in lines:
        stripped = line.strip()
        if "凝练记录" in stripped and stripped.startswith("#"):
            in_condense_log = True
            continue
        if in_condense_log:
            continue
        # 只认 ### 条目标题行的日期，正文引用历史日期不计入
        # （2026-11-13 修：新条目「来源」段写 2026-11-13 被误计为第 3 条活跃条目——
        #   计数虚高；若引用超 14 天的老日期还会假阳性报 overdue）
        if stripped.startswith("###"):
            date_match = re.search(r"(\d{4}-\d{2}-\d{2})", stripped)
            if date_match:
                active_entries.append(date_match.group(1))
    if not active_entries:
        return True, None, "无活跃观察期条目"
    today_dt = datetime.now()
    warnings = []
    overdue = []
    for date_str in active_entries:
        try:
            dt = datetime.strptime(date_str, "%Y-%m-%d")
            days = (today_dt - dt).days
            if days >= THRESHOLDS["supplement_review_days"]:
                overdue.append(f"{date_str}（{days}天）")
            elif days >= THRESHOLDS["supplement_review_days"] - THRESHOLDS["supplement_warn_days"]:
                warnings.append(f"{date_str}（{days}天，即将到期）")
        except ValueError:
            pass
    issues = []
    if overdue:
        issues.append(f"观察期已满: {', '.join(overdue)}")
    if warnings:
        issues.append(f"即将到期: {', '.join(warnings)}")
    if issues:
        return False, "观察期 ≥14 天须审视；剩余 ≤3 天须预警", "; ".join(issues)
    return True, None, f"{len(active_entries)} 条活跃条目，观察期内"


# ------------------------------------------------------------------
# P0-12「事实/事件无超期（>30天）」已于 2026-11-13 退场（首次全局整合提案三）。
#
# 退场原因：判据恒空。它找"教训区域之外的 #### 条目"，而 FACT 现结构
#   （索引 / 核心规则 / 教训与经验[通用][专用] / 低误差案例 / 整合记录 / 清理规则）
#   没有任何位置能产生这种条目——实测恒返回「无事实/事件类条目」，
#   自 2026-08 起每次开机都在给一个不存在的对象打印 ✅ 合格证。
# 同步退场：ARCH §3 生命周期表「FACT - 事实/事件类 30 天」行（提案一 C2）、
#   FACT §清理规则 同条、THRESHOLDS["fact_event_expire_days"]。
# 编号处置：P0-12 永久退役、**不重编号**——FACT / ENV / 回忆多处引用 P0-13、P0-14，
#   重编号会让历史指称全部漂移。
# 防复发：若将来 FACT 恢复"事实/事件"段，规则条款与本检查项须**同时**恢复。
#   病根 = 规则演进时条款会死、检查项不会自己退场（11-09 反刍 D 模式第 3 例）。
# ------------------------------------------------------------------


def card_has_content(body: str) -> bool:
    """卡片是否有实质内容：取「### 关键节点」段落，任一非空行且非 boot.py 骨架占位文本 → True。

    为什么不用负向前瞻：旧判据 `^### 关键节点\\s*\\n-\\s*(?!（首问响应前填写)` 会被 `\\s*` 回溯绕过——
    贪婪吃掉 "- " 后的空格时前瞻失败，回溯到不吃空格，前瞻位置变成空格（不等于「（」）于是成功，
    骨架卡反被判为"有内容"。2026-11-09 三态沙盒组③ 逮到（该判据 11-09 上午上线，因 linter 先于
    boot.py 建卡执行、cards/ 当时为空，一直没被触发过）。"""
    m = re.search(r"^### 关键节点[ \t]*\n(.*?)(?=^###|\Z)", body, re.MULTILINE | re.DOTALL)
    if not m:
        return False
    for line in m.group(1).splitlines():
        text = line.strip().lstrip("-*+").strip()
        if text and not text.startswith("（首问响应前填写"):
            return True
    return False


# 卡龄小于此值视为「开机轮新建中」——CS 时代 session_messages 是消息级落库，开机轮进行中 asid 可能查不到
# （2026-11-06 实测约 90 秒竞态，2026-11-13 补）。DSH 时代痕迹自会话创建即落盘，竞态窗口基本消失，
# 守卫保留作开机顺序/时钟偏差的兜底，成本为零。
FRESH_CARD_MINUTES = 10


def card_is_closed(body: str) -> bool:
    """卡片是否「已闭环待释放」：关键节点已按 ARCH §5.2「提取完成 → 移除模块」清空，
    且「### 提炼记录」段留有 ✅ / 已提炼 标记。

    为什么要单独一态：这种卡在 card_has_content() 眼里与「刚建出来没填的骨架卡」**完全同形**
    （都返回 False）。2026-11-13 实证后果：ac05e457 窗口清理「骨架卡」时，把正在运行的
    ed4d6d1a 会话的骨架卡一并删了。语义也不同——闭环空壳 = 该**释放**（收尾动作，由归属会话
    或授权方执行）；孤儿骨架 = 是**垃圾**（可清）。混为一谈会让收尾动作和清垃圾共用一张许可证。"""
    if card_has_content(body):
        return False                                    # 还有原料 = 未闭环，走常规判活
    m = re.search(r"^### 提炼记录[ \t]*\n(.*?)(?=^###|\Z)", body, re.MULTILINE | re.DOTALL)
    if not m:
        return False
    seg = m.group(1)
    return ("✅" in seg) or ("已提炼" in seg)


def check_p0_13_orphan_cards():
    """反向：cards/ 下的卡是否被注意力索引（P0-2 只查正向，故失联卡全绿看不见）。

    **六态**（ARCH §5.7；2026-11-09 立三态，2026-11-13 补三态）。补的原因：原「骨架卡 → 🟡 可删」
    分支既不查会话活性（ARCH §5.7「可删」第③条从未被实现），也不区分「没填过」与「填完清空了」，
    却直接印「可按 ARCH §5.7 自行清理」——判据缺一条、提示语发许可证。实证后果：活会话
    ed4d6d1a 的骨架卡被另一窗口据此删除（该会话当时在 DB 里有 6 条消息，判活完全查得出）。

      有内容 + 归属会话已消失          → 🔴 失联卡（救援先于退役）
      有内容 + 归属会话仍活 / 未判活   → 🟡 待判（运行中常态：注意力只在闭环·关闭时才写）
      无内容 + 提炼记录有 ✅           → 🟡 闭环空壳（该「释放」，不是「垃圾可删」）
      无内容 + 卡龄 ≤ 10 分钟          → 🟡 开机轮新建中（消息级落库有竞态，不得判死）
      无内容 + 归属会话仍活 / 未判活   → 🟡 活会话骨架（**不可删**，第③条不满足）
      无内容 + 会话死 + 卡龄 > 10 分   → 🟡 孤儿骨架（三条全满足 → 唯一可「自行清理」的一类）

    本会话卡（--current-asid）与已被注意力索引的卡一律豁免；未判活（痕迹陈旧/读取失败）→ 保守视为活，
    不发许可证。判活数据源 2026-11-16 起 = DSH 会话痕迹（dsh_session_state，CS agents.db 已退役）。"""
    content = read_file(FILES["sessions"])
    m = re.search(r"## 📌 注意力(.*?)(?=\n## \d{4}-\d{2}-\d{2}|\Z)", content, re.DOTALL)
    attention = m.group(1) if m else ""
    cards_dir = BASE_DIR / "会话层" / "cards"
    if not cards_dir.exists():
        return True, None, "无 cards/ 目录"

    import time
    now = time.time()
    dead, alive, closed, fresh, live_skel, orphan = [], [], [], [], [], []
    for card in sorted(cards_dir.glob("*.md")):
        asid8 = card.stem.split("-", 1)[1] if "-" in card.stem else ""
        if card.name in attention or (CURRENT_ASID8 and asid8 == CURRENT_ASID8):
            continue                                    # 已被注意力索引 / 本会话卡（免删）
        body = read_file(card)
        state = dsh_session_state(asid8)                 # alive / dead / unknown（DSH 痕迹三值判活）
        session_live = state != "dead"                   # unknown → 保守视为活（宁漏报不误报）
        tag = "（未判活）" if state == "unknown" else ""
        if card_has_content(body):
            (alive if session_live else dead).append(card.name + (tag if session_live else ""))
        elif card_is_closed(body):
            closed.append(card.name)
        elif (now - card.stat().st_mtime) <= FRESH_CARD_MINUTES * 60:
            fresh.append(card.name)
        elif session_live:
            live_skel.append(card.name + tag)
        else:
            orphan.append(card.name)

    if dead:
        return False, "有内容卡 + 归属会话已消失 + 无注意力索引 = 失联卡（救援先于退役，见 ARCH §5.7）", \
               f"🔴 失联卡：{', '.join(dead)}"
    if alive:
        NOTES.append("P0-13 🟡 待判（有内容、归属会话仍活或未能判活、无索引 = 运行中常态，只报告不代决）："
                     + ", ".join(alive))
    if closed:
        NOTES.append("P0-13 🟡 闭环空壳卡（议题已 ✅、原料已按 ARCH §5.2 移除 ⇒ 属「该释放」而非「垃圾可删」；"
                     f"释放由归属会话或{_user_title()}授权方执行）：" + ", ".join(closed))
    if fresh:
        NOTES.append(f"P0-13 🟡 开机轮新建中（卡龄 ≤{FRESH_CARD_MINUTES} 分钟，asid 可能尚未落库 ⇒ **不得判死**）："
                     + ", ".join(fresh))
    if live_skel:
        NOTES.append("P0-13 🟡 活会话骨架卡（无内容但归属会话仍活 ⇒ ARCH §5.7「可删」第③条不满足，**不可删**）："
                     + ", ".join(live_skel))
    if orphan:
        NOTES.append("P0-13 🟡 孤儿骨架卡（无内容 + 归属会话已消失 + 无索引 + 卡龄 >%d 分钟 = 三条全满足 → "
                     "可按 ARCH §5.7 自行清理）：%s" % (FRESH_CARD_MINUTES, ", ".join(orphan)))
    if not (alive or closed or fresh or live_skel or orphan):
        return True, None, "所有卡片均有注意力索引"
    return True, None, (f"{len(orphan)} 孤儿骨架 / {len(live_skel)} 活会话骨架 / {len(fresh)} 新建中 / "
                        f"{len(closed)} 闭环空壳 / {len(alive)} 待判（详见 🟡 提示）")


# ---------- P0-14：卡片结构（合法段名权威源 = ARCH §5.2 模板代码块）----------
CARD_SECTIONS_FALLBACK = ("关键节点", "感悟随记", "提炼记录")


def legal_card_sections():
    """从 ARCH §5.2「卡片标准格式」的 ```markdown 代码块解析合法 ### 段名。
    返回 (段名元组, 来源说明)。解析失败 → 用内置兜底并让调用方 🟡 喊出来（不静默降级）。"""
    try:
        arch = read_file(FILES["arch"])
        m = re.search(r"\*\*卡片标准格式\*\*：\s*\n+```markdown\n(.*?)```", arch, re.DOTALL)
        if m:
            names = re.findall(r"^###\s+(.+?)\s*$", m.group(1), re.MULTILINE)
            if names:
                return tuple(n.strip() for n in names), "ARCH §5.2 模板"
    except Exception:
        pass
    return CARD_SECTIONS_FALLBACK, "内置兜底（ARCH §5.2 模板解析失败）"


def card_format_violations(text: str, legal) -> list:
    """检查单张卡片，返回违规描述列表。判据（ARCH §5.2）：
      ① 每个 `##` 议题段内，合法三段各最多出现一次（重复 = 违规）
      ② 不得出现合法三段之外的任何 `###` 标题（含「感悟随记（补）」这类变体后缀）
    只认**行首** `^###`——正文里引用「### 感悟随记（补）」这几个字不算标题（2026-11-09 真实素材）。
    不查"缺段"：某议题确无感悟可写是合理的，强制齐全会误伤（P0-13 的教训：判据一宽就冤枉好卡）。"""
    bad = []
    topic = "卡片头部"
    seen = {}
    for lineno, line in enumerate(text.splitlines(), 1):
        if line.startswith("## ") and not line.startswith("### "):
            topic = line[3:].strip()[:30]
            seen = {}                                   # 每个议题段各自计数
            continue
        m = re.match(r"^###\s+(.+?)\s*$", line)
        if not m:
            continue
        name = m.group(1).strip()
        if name in legal:
            if name in seen:
                bad.append(f"L{lineno}「{topic}」下 `### {name}` 重复（首见 L{seen[name]}）")
            else:
                seen[name] = lineno
            continue
        base = re.match(r"^([^\s（(]+)", name)
        base = base.group(1) if base else name
        if base in legal:
            bad.append(f"L{lineno}「{topic}」下 `### {name}` 是 `### {base}` 的变体——追加内容请并入原段末尾，不要新起标题")
        else:
            bad.append(f"L{lineno}「{topic}」下 `### {name}` 是非法段名（合法段：{'、'.join(legal)}）")
    return bad


def check_p0_14_card_structure():
    """卡片结构合规（ARCH §5.2）。
    动机：2026-11-09 一天内四次写出「### 感悟随记（补）」类多余标题，且每次都是在修完上一次之后紧接着犯——
    属 FACT「信息在 ≠ 信息被应用」，靠"下次注意"无效，按 B 模式的历史解法降级为脚本动作。"""
    cards_dir = BASE_DIR / "会话层" / "cards"
    if not cards_dir.exists():
        return True, None, "无 cards/ 目录"
    legal, source = legal_card_sections()
    if source != "ARCH §5.2 模板":
        NOTES.append(f"P0-14 🟡 合法段名未能从 ARCH §5.2 模板解析，已用内置兜底 {list(legal)}——请检查模板代码块是否变形")
    cards = sorted(cards_dir.glob("*.md"))
    bad_cards = []
    for card in cards:
        try:
            v = card_format_violations(read_file(card), legal)
        except Exception as e:
            v = [f"读取失败：{e}"]
        if v:
            bad_cards.append((card.name, v))
    if bad_cards:
        return False, "卡片须符合 ARCH §5.2 三段结构：段名唯一、不得自创段名或加变体后缀", \
               "；".join(f"{n} → {' / '.join(v)}" for n, v in bad_cards)
    return True, None, f"{len(cards)} 张卡结构合规（合法段名来源：{source}）"


def hook_posttooluse():
    """PostToolUse hook 入口（实时层）：Edit/Write 命中 会话层/cards/*.md 就地校验，
    违规 → 输出 hookSpecificOutput.additionalContext 回灌模型上下文，当场修正而不是等下次开机。
    判据与 P0-14 共用 card_format_violations()——同一份代码两个入口，避免两处实现漂移。
    安全：任何异常一律 exit 0，绝不阻塞工具调用。
    ⚠️ stdin 必须按字节读 + 显式 utf-8（payload 含中文路径；GBK 解码会 mojibake 致 json 失败，见 ENV）。"""
    import json
    try:
        raw = sys.stdin.buffer.read()
    except Exception:
        return 0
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
        payload = json.loads(text) if text.strip() else {}
    except Exception:
        return 0
    ti = payload.get("tool_input") if isinstance(payload, dict) else None
    fp = ""
    if isinstance(ti, dict):
        fp = str(ti.get("file_path") or ti.get("path") or ti.get("notebook_path") or "")
    norm = fp.replace("\\", "/")
    if "/cards/" not in norm or not norm.endswith(".md"):
        return 0                                        # 非卡片文件：静默，零噪音
    try:
        body = Path(fp).read_text(encoding="utf-8")
    except Exception:
        return 0
    legal, _ = legal_card_sections()
    v = card_format_violations(body, legal)
    if not v:
        return 0
    msg = ("⚠️ 卡片格式违规（P0-14 · ARCH §5.2）：" + os.path.basename(norm) + "\n"
           + "\n".join("  - " + x for x in v)
           + "\n请立刻修正：追加内容并入原段末尾，不要新起 ### 标题（卡片只有 关键节点/感悟随记/提炼记录 三段）。")
    try:
        sys.stdout.write(json.dumps({"hookSpecificOutput": {
            "hookEventName": "PostToolUse", "additionalContext": msg}}, ensure_ascii=False))
        sys.stdout.flush()
    except Exception:
        pass
    return 0


# ============================================================
# 主程序
# ============================================================
CHECKS = [
    ("P0-1", "注意力块格式正确", check_p0_1_archive_point),
    ("P0-2", "注意力条目指向的卡片存在", check_p0_2_attention_cards),
    ("P0-3", "日期段落 ≤15 行且 ≤2000 字符、单行 ≤600 字符", check_p0_3_line_count),
    ("P0-4", "无重复日期标题", check_p0_4_duplicate_dates),
    ("P0-5", "无过期条目残留（>7天）", check_p0_5_expired),
    ("P0-6", "待办条目格式（带日期）", check_p0_6_todo_format),
    ("P0-7", "FACT 整合记录 ≤ 5", check_p0_7_fact_integrate),
    ("P0-8", "教训条目带置信度标签", check_p0_8_fact_labels),
    ("P0-9", "文件体积阈值（行数 + 字符）", check_p0_9_file_sizes),
    ("P0-10", "数据库目录结构正确", check_p0_10_db_structure),
    ("P0-11", "补充条款观察期状态", check_p0_11_supplement),
    # P0-12 已退场（2026-11-13），编号永久退役不重编号 —— 见该函数位置的退场说明
    ("P0-13", "卡片无失联（有内容卡须被索引，或归属会话仍活）", check_p0_13_orphan_cards),
    ("P0-14", "卡片结构合规（三段唯一、无自创/变体标题）", check_p0_14_card_structure),
]

# 检查项 → 文件映射（用于违规报告）
FILE_MAP = {
    "P0-1": "SESSIONS.md",
    "P0-2": "SESSIONS.md（注意力）→ cards/",
    "P0-3": "SESSIONS.md",
    "P0-4": "SESSIONS.md",
    "P0-5": "SESSIONS.md",
    "P0-6": "SESSIONS.md（注意力）",
    "P0-7": "FACT.md",
    "P0-8": "FACT.md",
    "P0-9": "SOUL.md / USER.md / BOUNDARY.md / ENV.md / FACT.md",
    "P0-10": "认知层/数据库/",
    "P0-11": "SOUL_补充条款.md",
    "P0-13": "cards/ → SESSIONS.md（注意力）",
    "P0-14": "cards/ → ARCHITECTURE.md §5.2（合法段名权威源）",
}


def main():
    # Windows 终端 GBK 编码不支持 emoji，强制 UTF-8 输出
    if sys.platform == "win32":
        import io
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

    # PostToolUse hook 模式：实时校验单张卡片（判据与 P0-14 共用 card_format_violations）
    if "--hook-posttooluse" in sys.argv:
        return hook_posttooluse()

    # --current-asid <8位>：本会话卡豁免（boot.py 从 hook payload 的 session_id 传入）
    global CURRENT_ASID8
    if "--current-asid" in sys.argv:
        i = sys.argv.index("--current-asid")
        if i + 1 < len(sys.argv):
            CURRENT_ASID8 = sys.argv[i + 1][:8]

    results = []
    for cid, name, func in CHECKS:
        passed, rule, detail = func()
        results.append((cid, name, passed, rule, detail))

    # 输出报告
    print(f"🔍 薇珈记忆系统 Linter v{__version__}")
    print(f"📅 检查时间：{datetime.now().strftime('%Y-%m-%d %H:%M')}")
    print("=" * 56)

    violations = [r for r in results if not r[2]]

    for cid, name, passed, rule, detail in results:
        status = "✅" if passed else "❌"
        print(f"  {status} {cid} {name}")

    if violations:
        print()
        print("─" * 56)
        print("📋 违规详情：")
        print()
        for cid, name, passed, rule, detail in violations:
            target_file = FILE_MAP.get(cid, "未知")
            print(f"  [{cid}] {name}")
            print(f"    📄 文件：{target_file}")
            print(f"    📏 规则：{rule}")
            print(f"    📊 实测：{detail}")
            print()

    print("─" * 56)
    passed_count = len(results) - len(violations)
    print(f"📊 结果：{passed_count}/{len(results)} 通过"
          + (f" · 🟡 {len(NOTES)} 条待判" if NOTES else ""))
    if NOTES:
        # 🟡 不算违规，但必须打印在完整输出里，且摘要行带计数——
        # 否则 boot.py「全部通过则不附完整输出」会把提示整段吞掉，降级就成了静默盲区
        print("🟡 待判提示（不算违规，处置方判断）：")
        for n in NOTES:
            print(f"  {n}")
    if violations:
        print(f"⚠️  {len(violations)} 项违规，请处理后重新检查")
    else:
        print("✨ 全部通过，系统健康")

    return 1 if violations else 0


if __name__ == "__main__":
    sys.exit(main())
