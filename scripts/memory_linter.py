#!/usr/bin/env python3
"""
薇珈记忆系统 Linter v2.0
只读检查，不修改任何文件。
检查项来源：ARCHITECTURE.md + 整合协议.md

用法：python memory/元层/scripts/memory_linter.py（由 boot.py 自动调用，也可单独跑）
"""

import os
import re
import sys
from datetime import datetime, timedelta
from pathlib import Path

# ============================================================
# 路径配置
# ============================================================
BASE_DIR = Path(__file__).resolve().parent.parent.parent  # memory/ (relative to scripts/)

FILES = {
    "sessions": BASE_DIR / "会话层" / "SESSIONS.md",
    "fact": BASE_DIR / "运行层" / "FACT.md",
    "soul": BASE_DIR / "人格层" / "SOUL.md",
    "soul_supplement": BASE_DIR / "人格层" / "SOUL_补充条款.md",
    "user": BASE_DIR / "认知层" / "USER.md",
    "boundary": BASE_DIR / "人格层" / "BOUNDARY.md",
    "arch": BASE_DIR / "元层" / "ARCHITECTURE.md",
}

DB_DIR = BASE_DIR / "认知层" / "数据库"
EXPECTED_DB_SUBDIRS = {"知识库", "经验库", "模板库"}

# 阈值配置（修改时须同步 ARCHITECTURE.md / 整合协议.md）
THRESHOLDS = {
    "sessions_max_content_lines": 15,
    "sessions_expire_days": 7,
    "fact_condense_max": 5,
    "fact_event_expire_days": 30,
    "soul_max_lines": 100,
    "user_max_lines": 70,
    "boundary_max_lines": 80,
    "supplement_review_days": 14,
    "supplement_warn_days": 3,
}

# ============================================================
# 工具函数
# ============================================================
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
    """每个日期段落内容行数 ≤ 15（不含标题行和空行）"""
    content = read_file(FILES["sessions"])
    sections = re.split(r"(?=^## \d{4}-\d{2}-\d{2}\s*$)", content, flags=re.MULTILINE)
    violations = []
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
        if count > THRESHOLDS["sessions_max_content_lines"]:
            violations.append(f"{date}: {count}行")
    if violations:
        return False, "每个日期段落内容行数 ≤ 15（不含标题行和空行）", "; ".join(violations)
    return True, None, "所有日期段落内容行数合规"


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
    """人格层文件体积阈值"""
    checks = [
        ("SOUL.md", FILES["soul"], THRESHOLDS["soul_max_lines"]),
        ("USER.md", FILES["user"], THRESHOLDS["user_max_lines"]),
        ("BOUNDARY.md", FILES["boundary"], THRESHOLDS["boundary_max_lines"]),
    ]
    warnings = []
    for name, path, limit in checks:
        count = count_lines(path)
        if count >= limit:
            warnings.append(f"{name}: {count}行（阈值{limit}）")
    if warnings:
        return False, "人格层文件达到体积阈值须执行重写式凝练", "; ".join(warnings)
    info = ", ".join(f"{n}: {count_lines(p)}行/{l}" for n, p, l in checks)
    return True, None, info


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


def check_p0_12_fact_events():
    """事实/事件类条目无超过 30 天未升级的"""
    content = read_file(FILES["fact"])
    lines = content.split("\n")

    # 找核心规则区域（跳过，这些是长期的）
    in_core = False
    in_lessons = False
    events = []

    for line in lines:
        stripped = line.strip()
        if stripped == "## 核心规则":
            in_core = True
            in_lessons = False
            continue
        if stripped in ("## 教训与经验", "### [通用]", "### [专用]"):
            in_core = False
            in_lessons = True
            continue
        if stripped.startswith("## ") and stripped not in ("## 教训与经验",):
            in_core = False
            in_lessons = False
            continue

        # 只在教训区域之外的 #### 条目算事实/事件
        if not in_core and not in_lessons and stripped.startswith("#### "):
            title = stripped[5:]
            date_match = re.search(r"(\d{4}-\d{2}-\d{2})", title)
            if date_match:
                events.append((date_match.group(1), title[:40]))

    if not events:
        return True, None, "无事实/事件类条目"

    cutoff = datetime.now() - timedelta(days=THRESHOLDS["fact_event_expire_days"])
    expired = []
    for date_str, title in events:
        try:
            dt = datetime.strptime(date_str, "%Y-%m-%d")
            if dt.date() < cutoff.date():
                days_old = (datetime.now() - dt).days
                expired.append(f"{title}（{days_old}天）")
        except ValueError:
            pass

    if expired:
        return False, "事实/事件类条目超 30 天须升级或清理", "; ".join(expired)
    return True, None, f"{len(events)} 条事实/事件，均在 30 天内"


# ============================================================
# 主程序
# ============================================================
CHECKS = [
    ("P0-1", "注意力块格式正确", check_p0_1_archive_point),
    ("P0-2", "注意力条目指向的卡片存在", check_p0_2_attention_cards),
    ("P0-3", "日期段落内容行数 ≤ 15", check_p0_3_line_count),
    ("P0-4", "无重复日期标题", check_p0_4_duplicate_dates),
    ("P0-5", "无过期条目残留（>7天）", check_p0_5_expired),
    ("P0-6", "待办条目格式（带日期）", check_p0_6_todo_format),
    ("P0-7", "FACT 整合记录 ≤ 5", check_p0_7_fact_integrate),
    ("P0-8", "教训条目带置信度标签", check_p0_8_fact_labels),
    ("P0-9", "人格层文件体积阈值", check_p0_9_file_sizes),
    ("P0-10", "数据库目录结构正确", check_p0_10_db_structure),
    ("P0-11", "补充条款观察期状态", check_p0_11_supplement),
    ("P0-12", "事实/事件无超期（>30天）", check_p0_12_fact_events),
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
    "P0-9": "SOUL.md / USER.md / BOUNDARY.md",
    "P0-10": "认知层/数据库/",
    "P0-11": "SOUL_补充条款.md",
    "P0-12": "FACT.md",
}


def main():
    # Windows 终端 GBK 编码不支持 emoji，强制 UTF-8 输出
    if sys.platform == "win32":
        import io
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

    results = []
    for cid, name, func in CHECKS:
        passed, rule, detail = func()
        results.append((cid, name, passed, rule, detail))

    # 输出报告
    print("🔍 薇珈记忆系统 Linter v2.0")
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
    print(f"📊 结果：{passed_count}/{len(results)} 通过")
    if violations:
        print(f"⚠️  {len(violations)} 项违规，请处理后重新检查")
    else:
        print("✨ 全部通过，系统健康")

    return 1 if violations else 0


if __name__ == "__main__":
    sys.exit(main())
