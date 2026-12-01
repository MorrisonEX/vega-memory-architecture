#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
takeover.py — ⏸️ 议题接管簿记执行器（vega-handover 插件的逻辑层）
=================================================
定位：ARCH §5.6 接管流程的机械部件——模型只发起、人只点选，簿记全套由本脚本执行。
背景（2026-11-16）：DSH 选择列表让模型手工拆 ⏸️ 条目为子项展示，选完后无人执行
搬运动作，展示粒度与簿记粒度脱钩（ENV 双登记过时残留为实例）。雪亲王定调：
平台侧适配，ARCH 宪法不动。

v0.2.0（2026-11-18 雪亲王「确认」）：接管语义改**全量排空**（ARCH §5.6 同步修订）。
实证：本居所并行窗口从未存在（每次换会话均先关后开），老卡永不会被 resume ⇒
「老卡保留剩余」= 剩余议题挂尸卡。新语义：选中条目 = 接管（🔵/▶️），未选条目 =
⏸️ 寄居，**老卡全部模块迁新卡、排空即释放**；注意力条目从此只指活卡。
安全阀：老卡内任一选中条目匹配不到模块 → 该卡整卡不动、条目报 manual_required
（不知道他选的那个是哪个模块时，宁可停下也不把选中议题误寄居为 ⏸️）。

用法：
  python takeover.py --list                                列出注意力 ⏸️ 条目 → JSON
  python takeover.py --apply --ids 1,2 --session <sid8>    执行接管簿记 → JSON
  --root <dir>   指定 memory 根目录（沙盒测试用；默认自推导 = 本文件上两级）

簿记动作（--apply，对每张被选中条目指向的老卡）：
  1. 老卡全部议题模块搬入目标会话卡：
     选中条目对应模块 → 头状态 ⏸️→▶️ + 关键节点首行接管留痕；
     其余模块 → 头状态统一 ⏸️ + 模块头下寄居留痕行（内容原样）
  2. 老卡移除全部模块 → 删除老卡文件（排空即释放）
  3. SESSIONS 注意力：选中条目 ⏸️ 行删除 → 🔵 区追加"已接管（会话 sid8）"行；
     未选条目行原地改指针到新卡、注记"未接管（寄居）"；
     无注意力出身的被迁模块 → ⏸️ 区补登一行（寄居·排空补登）
  4. 注意力时间戳行更新

安全边界：
  - 选中条目匹配不到模块或有歧义 → 该老卡整卡不动、条目报 manual_required，不猜
  - 目标会话卡不存在 → 整体报错退出（boot.py 保证建卡；缺 = 会话标识传错）
  - 不做备份：memory 在 git 仓库内 + transcript 全量留痕（整合协议 §回滚方案判据）
  - 只写三个对象：老卡、目标卡、SESSIONS.md；其余一律只读

输出契约：stdout 仅一行 JSON（调用方 = 插件薄壳，按 JSON 解析；人读加 --pretty）
"""

import argparse
import io
import json
import re
import sys
from datetime import datetime
from pathlib import Path

sys.dont_write_bytecode = True

if sys.platform == "win32":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

__version__ = "0.3.0"

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_ROOT = SCRIPT_DIR.parent.parent  # memory/

# ── v0.3.0 打包通用版：人格层配置（vega.config.json，无默认值）──
_ROOT_FOR_NAMES = DEFAULT_ROOT  # main() 里更新为实际 root（--root 沙盒可用）


def _user_title():
    """簿记留痕用的用户称呼；读取失败 → 中性词「用户」，不因此中断簿记。"""
    try:
        from vega_config import load_names
        return load_names(_ROOT_FOR_NAMES)[1]
    except Exception:
        return "用户"

PAUSED_HEADER_RE = re.compile(r"^###\s*⏸️")
ACTIVE_HEADER_RE = re.compile(r"^###\s*🔵")
SECTION_END_RE = re.compile(r"^(###|##\s|---)")
PAUSED_LINE_RE = re.compile(r"^-?\s*⏸️\s*(.+?)\s*→\s*(\S+\.md)\s*→\s*(.*?)\s*$")  # 行首短横可有可无（ARCH §5.4 标准格式无横，容错带横写法）
MODULE_HEADER_RE = re.compile(r"^##\s*\[(.+?)\]\s*(.*?)\s*$")
TIMESTAMP_LINE_RE = re.compile(r"^\*更新时间：.*\*$")


def read_text(path: Path) -> str:
    """统一读入：LF 规范化（写回同样用 LF，改动文件一次性收敛行尾）。"""
    return path.read_text(encoding="utf-8").replace("\r\n", "\n")


def write_text(path: Path, text: str) -> None:
    path.write_text(text, encoding="utf-8", newline="\n")


# ============================================================
# SESSIONS 注意力解析
# ============================================================
def find_section(lines, header_re):
    """返回 (start, end)：start = 节标题行号，end = 下一节起点（不含）。找不到返回 (None, None)。"""
    start = None
    for i, ln in enumerate(lines):
        if header_re.match(ln):
            start = i
            break
    if start is None:
        return None, None
    end = len(lines)
    for j in range(start + 1, len(lines)):
        if SECTION_END_RE.match(lines[j]):
            end = j
            break
    return start, end


def parse_paused(sessions_text):
    """解析 ⏸️ 暂停议题节的条目行。返回 [{id, title, card, note, line_no}]。"""
    lines = sessions_text.split("\n")
    start, end = find_section(lines, PAUSED_HEADER_RE)
    if start is None:
        return []
    entries = []
    for i in range(start + 1, end):
        m = PAUSED_LINE_RE.match(lines[i])
        if m:
            entries.append({
                "id": str(len(entries) + 1),
                "title": m.group(1).strip(),
                "card": m.group(2).strip(),
                "note": m.group(3).strip(),
                "line_no": i,
            })
    return entries


def base_title(title):
    """'记忆系统机制修缮 · 3 项' → '记忆系统机制修缮'（· 后缀是数量备注，不参与模块匹配）。"""
    return title.split("·")[0].strip()


# ============================================================
# 卡片模块解析与搬运
# ============================================================
def parse_modules(card_text):
    """按 '## [' 切模块。返回 (preamble, [(header_line, module_text)])，module_text 含头行。"""
    lines = card_text.split("\n")
    heads = [i for i, ln in enumerate(lines) if ln.startswith("## [")]
    if not heads:
        return card_text, []
    preamble = "\n".join(lines[: heads[0]]).rstrip("\n")
    modules = []
    for k, h in enumerate(heads):
        e = heads[k + 1] if k + 1 < len(heads) else len(lines)
        modules.append((lines[h], "\n".join(lines[h:e]).rstrip("\n")))
    return preamble, modules


def module_name(header):
    m = MODULE_HEADER_RE.match(header)
    return m.group(1).strip() if m else header.strip()


def match_module(entry_title, modules):
    """条目 → 模块匹配。返回 (index, reason)；匹配不到/歧义 → (None, reason)。"""
    bt = base_title(entry_title)
    hits = []
    for idx, (header, _body) in enumerate(modules):
        name = module_name(header)
        if name == bt or bt in name or name in bt:
            hits.append(idx)
    if len(hits) == 1:
        return hits[0], None
    if not hits and len(modules) == 1:
        return 0, None  # 卡只有一个模块且条目指向该卡 → 整卡接管语义
    if not hits:
        return None, f"manual_required：老卡内无标题匹配「{bt}」的模块（共 {len(modules)} 个模块）"
    return None, f"manual_required：「{bt}」匹配到 {len(hits)} 个模块，有歧义"


def transform_moved(module_text, from_card_name, now_hm):
    """接管变换：模块头 ⏸️→▶️；关键节点节首行插入接管留痕。"""
    lines = module_text.split("\n")
    lines[0] = lines[0].replace("⏸️", "▶️")
    trace = f"- {now_hm} 自 {from_card_name} 接管（vega_takeover 簿记，{_user_title()}点选授权）。[互动]"
    out = []
    inserted = False
    for i, ln in enumerate(lines):
        out.append(ln)
        if not inserted and ln.strip() == "### 关键节点":
            out.append(trace)
            inserted = True
    if not inserted:  # 无关键节点节（非常规模块）→ 留痕插到模块头之后
        out = [lines[0], trace] + lines[1:]
    return "\n".join(out)


def transform_rehomed(module_text, from_card_name, now_full):
    """寄居变换（v0.2 全量排空）：头状态统一 ⏸️；模块头下插寄居留痕行；内容原样。"""
    lines = module_text.split("\n")
    lines[0] = lines[0].replace("▶️", "⏸️").replace("✅", "⏸️")
    note = f"（{now_full} 自 {from_card_name} 寄居迁置：vega_takeover 全量排空簿记，本次未接管；议题内容原样迁。）"
    return "\n".join([lines[0], note] + lines[1:])


# ============================================================
# SESSIONS 注意力改写（v0.2：🔵/⏸️ 两节整体重建）
# ============================================================
def rewrite_sessions(sessions_text, applied, repoint, added, target_card_name, sid8, now_full):
    lines = sessions_text.split("\n")
    ps, pe = find_section(lines, PAUSED_HEADER_RE)
    ts, te = find_section(lines, ACTIVE_HEADER_RE)
    if ps is None or ts is None:
        # 异常结构：退化为最小改写（只删已接管行），不硬造节
        for entry in sorted(applied, key=lambda e: e["line_no"], reverse=True):
            if entry["line_no"] < len(lines) and PAUSED_LINE_RE.match(lines[entry["line_no"]]):
                del lines[entry["line_no"]]
        return "\n".join(lines)

    applied_lines = {e["line_no"] for e in applied}
    repoint_lines = {e["line_no"] for e in repoint}
    kept_paused = [
        lines[i] for i in range(ps + 1, pe)
        if lines[i].strip() and i not in applied_lines and i not in repoint_lines
    ]
    new_paused = kept_paused
    new_paused += [f"⏸️ {e['title']} → cards/{target_card_name} → 寄居（会话 {sid8}，未做工）" for e in repoint]
    new_paused += [f"⏸️ {e['title']} → cards/{target_card_name} → 寄居（会话 {sid8}，未做工·排空补登）" for e in added]
    if not new_paused:
        new_paused = ["（无）"]

    kept_active = [
        lines[i] for i in range(ts + 1, te)
        if lines[i].strip() and not lines[i].strip().startswith("（无")
    ]
    new_active = kept_active + [
        f"🔵 {e['title']} → cards/{target_card_name} → 已接管（会话 {sid8}）" for e in applied
    ]
    if not new_active:
        new_active = ["（无）"]

    out = lines[: ts + 1] + new_active + ["", lines[ps]] + new_paused + lines[pe:]
    for i, ln in enumerate(out):
        if TIMESTAMP_LINE_RE.match(ln.strip()):
            out[i] = (
                f"*更新时间：{now_full}（vega_takeover 全量排空簿记："
                f"接管 {len(applied)} 条、寄居 {len(repoint) + len(added)} 条）*"
            )
            break
    return "\n".join(out)


# ============================================================
# 主流程
# ============================================================
def cmd_list(root):
    sessions = root / "会话层" / "SESSIONS.md"
    if not sessions.exists():
        return {"error": f"SESSIONS.md 不存在：{sessions}"}
    entries = parse_paused(read_text(sessions))
    return {"entries": [{k: e[k] for k in ("id", "title", "card", "note")} for e in entries]}


def cmd_apply(root, ids, sid8):
    sessions_path = root / "会话层" / "SESSIONS.md"
    cards_dir = root / "会话层" / "cards"
    if not sessions_path.exists():
        return {"error": f"SESSIONS.md 不存在：{sessions_path}"}

    # 目标会话卡（按会话标识匹配，boot.py v1.4 同款语义）
    candidates = sorted(cards_dir.glob(f"*-{sid8}.md"))
    if not candidates:
        return {"error": f"目标会话卡不存在（cards/*-{sid8}.md）——会话标识可能传错，未做任何修改"}
    target = candidates[-1]

    sessions_text = read_text(sessions_path)
    entries = parse_paused(sessions_text)
    by_id = {e["id"]: e for e in entries}
    missing = [i for i in ids if i not in by_id]
    if missing:
        return {"error": f"条目 id 不存在或已失效：{missing}（现列表：{sorted(by_id)}），未做任何修改"}

    now = datetime.now()
    now_hm = now.strftime("%H:%M")
    now_full = now.strftime("%Y-%m-%d %H:%M")

    selected = [by_id[i] for i in ids]
    cards_order = []
    for e in selected:
        if e["card"] not in cards_order:
            cards_order.append(e["card"])

    applied, rehomed, skipped, deleted_cards, added = [], [], [], [], []
    repoint = []
    target_text = read_text(target).rstrip("\n")
    dirty = False

    for card_rel in cards_order:
        old_path = cards_dir / Path(card_rel).name
        sel_here = [e for e in selected if e["card"] == card_rel]
        if not old_path.exists():
            skipped += [{"id": e["id"], "title": e["title"], "reason": f"老卡不存在：{old_path.name}"} for e in sel_here]
            continue
        old_text = read_text(old_path)
        preamble, modules = parse_modules(old_text)
        if not modules:
            skipped += [{"id": e["id"], "title": e["title"], "reason": "老卡无议题模块（纯骨架？）——按 §5.7 清理判据处理，不走接管"} for e in sel_here]
            continue

        # 选中条目 → 模块匹配；任一匹配失败 = 整卡不动（安全阀：不能把选中议题误寄居）
        sel_map = {}
        card_blocked = None
        for e in sel_here:
            idx, reason = match_module(e["title"], modules)
            if idx is None or idx in sel_map:
                card_blocked = reason or f"manual_required：「{base_title(e['title'])}」匹配歧义"
                break
            sel_map[idx] = e
        if card_blocked:
            skipped += [{"id": e["id"], "title": e["title"], "reason": card_blocked} for e in sel_here]
            continue

        # 全量排空：全部模块迁新卡
        for idx, (header, body) in enumerate(modules):
            if idx in sel_map:
                target_text = target_text + "\n\n" + transform_moved(body, old_path.name, now_hm) + "\n"
                applied.append(sel_map[idx])
            else:
                target_text = target_text + "\n\n" + transform_rehomed(body, old_path.name, now_full) + "\n"
                name = module_name(header)
                owner = next(
                    (e for e in entries if e["card"] == card_rel and e not in sel_here
                     and match_module(e["title"], modules)[0] == idx),
                    None,
                )
                if owner:
                    repoint.append(owner)
                    rehomed.append({"title": owner["title"], "from_card": old_path.name})
                else:
                    added.append({"title": name})
                    rehomed.append({"title": name, "from_card": old_path.name, "orphan": True})
        old_path.unlink()
        deleted_cards.append(old_path.name)
        dirty = True

    if dirty:
        write_text(target, target_text)
        new_sessions = rewrite_sessions(sessions_text, applied, repoint, added, target.name, sid8, now_full)
        write_text(sessions_path, new_sessions)

    return {
        "target_card": target.name,
        "applied": [{"title": e["title"], "from_card": Path(e["card"]).name} for e in applied],
        "rehomed": rehomed,
        "skipped": skipped,
        "old_cards_deleted": deleted_cards,
    }


def main():
    ap = argparse.ArgumentParser(description="⏸️ 议题接管簿记执行器")
    ap.add_argument("--list", action="store_true", help="列出注意力 ⏸️ 条目")
    ap.add_argument("--apply", action="store_true", help="执行接管簿记")
    ap.add_argument("--ids", default="", help="逗号分隔的条目 id（--apply 必填）")
    ap.add_argument("--session", default="", help="目标会话标识（session_id 前 8 位，--apply 必填）")
    ap.add_argument("--root", default="", help="memory 根目录（默认自推导）")
    ap.add_argument("--pretty", action="store_true", help="JSON 缩进输出（人读）")
    ap.add_argument("--version", action="store_true")
    args = ap.parse_args()

    if args.version:
        print(__version__)
        return 0

    root = Path(args.root).resolve() if args.root else DEFAULT_ROOT
    global _ROOT_FOR_NAMES
    _ROOT_FOR_NAMES = root
    if not root.exists():
        print(json.dumps({"error": f"memory 根目录不存在：{root}"}, ensure_ascii=False))
        return 1

    if args.list:
        result = cmd_list(root)
    elif args.apply:
        ids = [s.strip() for s in args.ids.split(",") if s.strip()]
        sid8 = args.session.strip()
        if not ids or not sid8:
            result = {"error": "--apply 需要 --ids 与 --session"}
        elif not re.fullmatch(r"[0-9a-zA-Z]{8}", sid8):
            result = {"error": f"--session 应为 8 位会话标识，收到：{sid8!r}"}
        else:
            result = cmd_apply(root, ids, sid8)
    else:
        result = {"error": "需要 --list 或 --apply"}

    print(json.dumps(result, ensure_ascii=False, indent=2 if args.pretty else None))
    return 1 if "error" in result else 0


if __name__ == "__main__":
    sys.exit(main())
