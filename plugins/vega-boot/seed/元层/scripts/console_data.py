#!/usr/bin/env python3
"""
薇珈控制台数据聚合器 v0.1 —— vega-console 插件的数据层（2026-11-18 立项，雪亲王「开工」）

定位：只读聚合器。把 memory_linter.py 的 13 项检查与 boot.py 的自我现身函数当库调用，
拼成一份 JSON 打到 stdout，供 vega-console bundle 的 host 路由（/__vega/console-data）
spawn 后转发给设置页面板 / composer dock 弹层。

纪律（设计红线，改代码前先读）：
  1. **纯只读**——不写任何文件、不改任何状态。禁止调用 boot.recall_pick()（它有
     访问日志 +1 的副作用，会污染回忆抽取概率）；今日底色改从 access_log.json 反查。
  2. **判据零复制**——六态判卡、判活、体检全部复用 linter/boot 的函数本体，
     本文件只做"逐卡粒度重放"与"字符串容忍解析"，不另立判据（单一权威源原则）。
  3. **降级不装死**——每个板块独立 try/except，采集失败输出 {"error": 原因}；
     整体永远输出合法 JSON。exit code 恒 0（数据层失败由面板展示，不由进程码表达）。
  4. 展示串是权威：进度条类数字从 boot/linter 的返回串里容忍解析，解析不出来
     就置 null 只展示原串——绝不为了好看的 UI 重算一套判据。

调用：python console_data.py   （由 bundle host spawn；手动跑同样可以）
"""
import json
import re
import sys
import time
from datetime import datetime
from pathlib import Path

sys.dont_write_bytecode = True          # 必须在 import 本地模块之前（loader 写 .pyc 更早）

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import memory_linter as linter          # noqa: E402  同目录逻辑件，当库用
import boot as bootmod                  # noqa: E402  只 import 一次（stdout 包装冲突教训）

__version__ = "0.1"

# 不再自包 stdout——boot.py 模块级已带 UTF-8 包装（import 即生效）。再包一层 = 双包，
# 被丢弃的包装器 GC 时关掉共享底层 buffer → "I/O operation on closed file"
#（2026-11-18 冒烟实跑当场逮到；与 11-17 心情底色沙盒同款坑，这次发生在生产代码）。


def safe(name, fn):
    """板块级降级：任何异常 → {"error": ...}，绝不拖垮整份 JSON。"""
    try:
        return fn()
    except Exception as e:
        return {"error": f"{name} 采集失败：{type(e).__name__}: {e}"}


# ============================================================
# 板块采集
# ============================================================

def collect_versions():
    return {
        "console_data": __version__,
        "boot": getattr(bootmod, "__version__", "?"),
        "linter": getattr(linter, "__version__", "?"),
    }


def collect_deploy():
    return {
        "plugins": bootmod.check_plugin_deploy(),
        "boot_md": bootmod.check_boot_md(),
    }


def collect_checks():
    """体检 13 项详单：逐项 (passed, rule, detail) + 🟡 待判提示。判据本体 = linter.CHECKS。"""
    linter.NOTES.clear()
    results = []
    for cid, name, fn in linter.CHECKS:
        try:
            passed, rule, detail = fn()
        except Exception as e:
            passed, rule, detail = False, "检查项自身异常", f"{type(e).__name__}: {e}"
        results.append({
            "id": cid, "name": name, "passed": bool(passed),
            "rule": rule if not passed else None,
            "detail": detail,
            "file": linter.FILE_MAP.get(cid, ""),
        })
    return {
        "items": results,
        "notes": list(linter.NOTES),
        "passed": sum(1 for r in results if r["passed"]),
        "total": len(results),
    }


def _attention_block():
    content = linter.read_file(linter.FILES["sessions"])
    m = re.search(r"## 📌 注意力(.*?)(?=\n## \d{4}-\d{2}-\d{2}|\Z)", content, re.DOTALL)
    return content, (m.group(1) if m else "")


def collect_attention():
    """注意力块结构化：更新时间 / 🔵 进行中 / ⏸️ 暂停 / 📋 待办。"""
    _content, block = _attention_block()
    updated = None
    m = re.search(r"\*更新时间[：:]\s*([^*\n]+)\*", block)
    if m:
        updated = m.group(1).strip()

    def entries(emoji):
        out = []
        for line in block.splitlines():
            line = line.strip()
            if not line.startswith(emoji):
                continue
            m2 = re.match(rf"^{emoji}\s*(.+?)\s*→\s*(cards/\S+\.md)\s*→\s*(.+)$", line)
            if m2:
                out.append({"topic": m2.group(1), "card": m2.group(2), "state": m2.group(3)})
            else:
                out.append({"topic": line[len(emoji):].strip(), "card": None, "state": None})
        return out

    todos = []
    tm = re.search(r"### 📋 待办\n(.*?)(?=\n###|\n## |\Z)", block, re.DOTALL)
    if tm:
        for line in tm.group(1).splitlines():
            m2 = re.match(r"^- \[([ x])\]\s*(.+)$", line.strip())
            if m2:
                todos.append({"done": m2.group(1) == "x", "text": m2.group(2)})
    return {
        "updated": updated,
        "active": entries("🔵"),
        "paused": entries("⏸️"),
        "todos": todos,
    }


def _topic_modules(body):
    """卡片议题模块清单：## 标题 + 状态 emoji（▶️/⏸️/✅）。"""
    topics = []
    for line in body.splitlines():
        if line.startswith("## ") and not line.startswith("### "):
            heading = line[3:].strip()
            status = None
            for emo in ("✅", "⏸️", "▶️"):
                if emo in heading:
                    status = emo
                    break
            name = re.sub(r"[▶️⏸️✅]", "", heading).strip()
            topics.append({"heading": heading, "name": name, "status": status})
    return topics


def collect_cards():
    """逐卡状态查看器：六态分类逐卡重放（判据函数全部来自 linter，本处不另立判据）。
    分类顺序与 check_p0_13_orphan_cards 一致；差异仅两处，均为查看器语义：
      - 不做"本会话卡豁免"（面板要看见所有卡，含当前会话的）
      - indexed（已被注意力索引）单列一态——linter 里它是豁免条件，这里它是展示状态"""
    cards_dir = linter.BASE_DIR / "会话层" / "cards"
    _content, attention = _attention_block()
    now = time.time()
    out = []
    if not cards_dir.exists():
        return {"cards": [], "note": "无 cards/ 目录"}
    for card in sorted(cards_dir.glob("*.md"), key=lambda p: p.stat().st_mtime, reverse=True):
        asid8 = card.stem.split("-", 1)[1] if "-" in card.stem else ""
        body = linter.read_file(card)
        st = card.stat()
        age_min = round((now - st.st_mtime) / 60)
        indexed = card.name in attention
        has_content = linter.card_has_content(body)
        closed = linter.card_is_closed(body)
        session_state = linter.dsh_session_state(asid8) if asid8 else "unknown"
        session_live = session_state != "dead"          # unknown → 保守视为活（同 linter）
        if indexed:
            state = "indexed"
        elif has_content:
            state = "lost" if not session_live else "pending"
        elif closed:
            state = "closed-shell"
        elif age_min <= linter.FRESH_CARD_MINUTES:
            state = "fresh"
        elif session_live:
            state = "live-skeleton"
        else:
            state = "orphan"
        refine_done = None
        rm = re.search(r"^### 提炼记录[ \t]*\n(.*?)(?=^###|\Z)", body, re.MULTILINE | re.DOTALL)
        if rm:
            refine_done = ("✅" in rm.group(1)) or ("已提炼" in rm.group(1))
        out.append({
            "name": card.name,
            "asid8": asid8 or None,
            "state": state,
            "session_state": session_state,   # alive / dead / unknown（判活四段链结论）
            "indexed": indexed,
            "has_content": has_content,
            "closed_shell": closed,
            "age_minutes": age_min,
            "lines": body.count("\n") + 1,
            "chars": len(body),
            "topics": _topic_modules(body),
            "refine_done": refine_done,
        })
    return {"cards": out}


def collect_metabolism():
    """代谢仪表：整合间隔 + 回忆存量/锚点/增量。展示串 = boot 函数原文（权威），
    数字从串里容忍解析（仅供进度条），解析失败置 null 不重算。"""
    integrate_str = bootmod.check_integrate_interval()
    recall_str = bootmod.check_recall_inventory()
    recall_parsed = None
    m = re.search(r"(\d+)\s*篇\s*·\s*锚点\s*(\d+)\s*·\s*增量\s*(\d+)/(\d+)", recall_str)
    if m:
        recall_parsed = {
            "stock": int(m.group(1)), "anchor": int(m.group(2)),
            "delta": int(m.group(3)), "threshold": int(m.group(4)),
        }
    integrate_days = None
    m2 = re.search(r"距上次整合\s*(\d+)\s*天", integrate_str)
    if m2:
        integrate_days = int(m2.group(1))
    return {
        "integrate": {"text": integrate_str, "days": integrate_days,
                      "hard_limit": getattr(bootmod, "INTEGRATE_DUE_DAYS", None)},
        "recall": {"text": recall_str, "parsed": recall_parsed},
    }


def collect_supplements():
    """观察期条款倒计时（解析方式与 linter P0-11 同源：只认 ### 标题行日期，凝练记录段后不计）。"""
    content = linter.read_file(linter.FILES["soul_supplement"])
    review_days = linter.THRESHOLDS["supplement_review_days"]
    warn_days = linter.THRESHOLDS["supplement_warn_days"]
    today = datetime.now()
    out = []
    in_log = False
    for line in content.splitlines():
        stripped = line.strip()
        if "凝练记录" in stripped and stripped.startswith("#"):
            in_log = True
            continue
        if in_log:
            continue
        if stripped.startswith("###"):
            dm = re.search(r"(\d{4}-\d{2}-\d{2})", stripped)
            if not dm:
                continue
            try:
                dt = datetime.strptime(dm.group(1), "%Y-%m-%d")
            except ValueError:
                continue
            elapsed = (today - dt).days
            remaining = review_days - elapsed
            status = "due" if remaining <= 0 else ("warn" if remaining <= warn_days else "observing")
            out.append({
                "title": stripped.lstrip("#").strip(),
                "start": dm.group(1), "elapsed": elapsed,
                "remaining": remaining, "status": status,
            })
    return {"entries": out, "review_days": review_days}


def collect_file_sizes():
    """五个受阈值管文件的实测 vs 阈值（余量一眼可见；阈值权威源 = linter.THRESHOLDS）。"""
    specs = [
        ("SOUL.md", linter.FILES["soul"], linter.THRESHOLDS["soul_max_lines"], linter.THRESHOLDS["soul_max_chars"]),
        ("USER.md", linter.FILES["user"], linter.THRESHOLDS["user_max_lines"], linter.THRESHOLDS["user_max_chars"]),
        ("BOUNDARY.md", linter.FILES["boundary"], linter.THRESHOLDS["boundary_max_lines"], linter.THRESHOLDS["boundary_max_chars"]),
        ("ENV.md", linter.FILES["env"], None, linter.THRESHOLDS["env_max_chars"]),
        ("FACT.md", linter.FILES["fact"], None, linter.THRESHOLDS["fact_max_chars"]),
    ]
    out = []
    for name, path, line_limit, char_limit in specs:
        text = linter.read_file(path)
        n_lines = text.count("\n") + (0 if text.endswith("\n") else 1)
        n_chars = len(text)
        out.append({
            "name": name, "lines": n_lines, "chars": n_chars,
            "line_limit": line_limit, "char_limit": char_limit,
            "char_headroom": (char_limit - n_chars) if char_limit else None,
        })
    return {"files": out}


def collect_sessions_segments():
    """SESSIONS 各日期段落密度（P0-3 的逐段明细版）。"""
    content = linter.read_file(linter.FILES["sessions"])
    sections = re.split(r"(?=^## \d{4}-\d{2}-\d{2}\s*$)", content, flags=re.MULTILINE)
    out = []
    for section in sections:
        hm = re.match(r"^## (\d{4}-\d{2}-\d{2})", section)
        if not hm:
            continue
        content_part = re.split(r"^---\s*$", section, flags=re.MULTILINE)[0]
        lines = [l for l in content_part.split("\n")[1:]
                 if l.strip() and not l.strip().startswith("---")]
        out.append({
            "date": hm.group(1),
            "lines": len(lines),
            "chars": sum(len(l) for l in lines),
            "max_line": max((len(l) for l in lines), default=0),
            "limits": {
                "lines": linter.THRESHOLDS["sessions_max_content_lines"],
                "seg_chars": linter.THRESHOLDS["sessions_max_seg_chars"],
                "line_chars": linter.THRESHOLDS["sessions_max_line_chars"],
            },
        })
    return {"segments": out}


def collect_tint():
    """今日底色：不调 recall_pick（有访问日志 +1 副作用），改从 access_log.json 反查
    今天最后一次开机抽中的回忆（boot.py 每次抽取都会追加访问时间戳——只读它的账本）。"""
    today = datetime.now().date().isoformat()
    log_path = bootmod.ACCESS_LOG
    if not log_path.exists():
        return {"date": today, "recall": None, "tags": [], "note": "无访问日志"}
    log = json.loads(log_path.read_text(encoding="utf-8"))
    accesses = log.get("accesses", {}) if isinstance(log, dict) else {}
    best_rel, best_ts = None, ""
    for rel, stamps in accesses.items():
        for ts in stamps or []:
            if str(ts).startswith(today) and str(ts) > best_ts:
                best_rel, best_ts = rel, str(ts)
    if not best_rel:
        return {"date": today, "recall": None, "tags": [], "note": "今天还没有开机抽取记录"}
    path = bootmod.RECALL_DIR / best_rel
    return {
        "date": today,
        "recall": path.stem,
        "tags": bootmod._emotion_tags(path) if path.exists() else [],
        "drawn_at": best_ts,
    }


# ============================================================
# 主程序
# ============================================================

def build_payload():
    return {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "versions": safe("versions", collect_versions),
        "deploy": safe("deploy", collect_deploy),
        "checks": safe("checks", collect_checks),
        "attention": safe("attention", collect_attention),
        "cards": safe("cards", collect_cards),
        "metabolism": safe("metabolism", collect_metabolism),
        "supplements": safe("supplements", collect_supplements),
        "file_sizes": safe("file_sizes", collect_file_sizes),
        "sessions_segments": safe("sessions_segments", collect_sessions_segments),
        "tint": safe("tint", collect_tint),
    }


def main():
    print(json.dumps(build_payload(), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
