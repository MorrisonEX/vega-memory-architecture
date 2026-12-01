#!/usr/bin/env python3
"""
薇珈回忆检索引擎 v0.1 —— vega-recall 插件的数据层（2026-11-18 立项，雪亲王三问裁毕开建）

定位：给回忆库（认知层/回忆/）装"查"的入口——补齐抽取（boot 开篇轮盘赌）与联想
（对话直觉）之外的第三种用法：主动检索。vega-recall bundle 的 host 工具 spawn 本脚本，
argv[1] = JSON 参数，stdout = JSON 结果。

检索管线（三段命中 + 归因解释，借鉴可解释混合检索管线：多通道打分 + explanation
generation，Zenodo IJERT V15IS05；typed memory 独立可检索，QUMem 2608.16168；
时间作为一等过滤维度，graph memory survey 2609.08599）：
  ① 文件名关键词命中（权重 3.0/词）——6 关键词文件名本质是特征向量，命中即强信号
  ② 头部感情标签命中（权重 2.0/标签，双向子串：查询⊂标签 或 标签⊂查询）
  ③ 正文命中（权重 0.5/次，单篇单词封顶 6 次——防长文靠字数刷分）
  附加：开篇抽取次数作为小幅加成（0.3/次封顶 3 次）+ 归因理由逐条列出（可解释性）。
  时间过滤：since/until 按 YYYY-MM 文件夹前缀比较（回忆的年月文件夹即时间元数据）。

纪律（与 console_data.py 同款）：
  1. 纯只读——不写任何文件；访问日志只读不写（写是 boot 开篇抽取的事）
  2. 判据零复制——感情标签解析、访问日志读取复用 boot.py 函数本体
  3. 降级不装死——回忆目录不存在 → {"error": ...}；无命中 → results=[] 且无 error
     （"没查到"和"查不了"必须可区分——假阴性对照的检索版）
  4. 排序可解释：每条结果带 reasons 列表，分数 = 各通道加权和，不做黑箱归一

调用：python recall_search.py '{"query":"建卡","tags":["踏实"],"top_k":5}'
"""
import json
import re
import sys
from datetime import datetime
from pathlib import Path

sys.dont_write_bytecode = True          # 必须在 import 本地模块之前

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import boot as bootmod                  # noqa: E402  只 import 一次

__version__ = "0.1"

W_FILENAME = 3.0
W_TAG = 2.0
W_BODY = 0.5
BODY_COUNT_CAP = 6                      # 单篇单词正文命中封顶，防长文刷分
W_DRAWN = 0.3
DRAWN_CAP = 3


def tokenize(query):
    """查询分词：空白/标点切开，长度 ≥2 的片段保留；整串也作为一个 token
    （中文无空格，整串子串匹配是主通道；切片段提供多词查询的召回）。"""
    q = (query or "").strip()
    if not q:
        return []
    parts = [p for p in re.split(r"[\s,，、。/·;；!！?？]+", q) if len(p) >= 2]
    if len(q) >= 2 and q not in parts:
        parts.append(q)
    return parts


def _parse_iso(ts):
    try:
        return datetime.fromisoformat(ts)
    except Exception:
        return None


def search(args):
    query = args.get("query") or ""
    tags = [str(t).strip() for t in (args.get("tags") or []) if str(t).strip()]
    since = str(args.get("since") or "")[:7]      # YYYY-MM 前缀
    until = str(args.get("until") or "")[:7]
    try:
        top_k = max(1, min(20, int(args.get("top_k") or 5)))
    except (TypeError, ValueError):
        top_k = 5

    recall_dir = bootmod.RECALL_DIR
    if not recall_dir.exists():
        return {"error": f"回忆目录不存在：{recall_dir}"}

    if not query.strip() and not tags:
        return {"error": "query 与 tags 至少提供一个（检索不是浏览，防误触全量倾倒）"}
    toks = tokenize(query)
    log = bootmod._load_access_log()
    accesses = log.get("accesses", {}) if isinstance(log, dict) else {}

    results = []
    scanned = 0
    for p in sorted(p for p in recall_dir.rglob("*.md") if p.is_file()):
        scanned += 1
        rel = p.relative_to(recall_dir).as_posix()
        folder = rel.split("/")[0] if "/" in rel else ""
        if since and folder < since:
            continue
        if until and folder > until:
            continue
        try:
            body = p.read_text(encoding="utf-8")
        except Exception:
            continue
        stem = p.stem
        head_tags = bootmod._emotion_tags(p)

        score = 0.0
        reasons = []
        for t in toks:
            if t in stem:
                score += W_FILENAME
                reasons.append(f"文件名命中:{t}")
            n = body.count(t)
            if n:
                capped = min(n, BODY_COUNT_CAP)
                score += W_BODY * capped
                # 归因显示原始次数 + 计分次数（封顶时两者不同，解释性优先于简洁）
                reasons.append(f"正文命中:{t}×{n}" + (f"(计{capped})" if n > BODY_COUNT_CAP else ""))
        for tg in tags:
            hit = next((x for x in head_tags if tg in x or x in tg), None)
            if hit:
                score += W_TAG
                reasons.append(f"标签命中:{tg}→{hit}")
        if score <= 0:
            continue                      # 相关性门槛：三通道零命中 = 不相关，
                                          # 抽取加成只是 tiebreaker 不是命中信号
                                          #（2026-11-18 冒烟逮到：zzz 查询靠加成返 15 条）
        drawn = len(accesses.get(rel, []) or [])
        if drawn:
            score += W_DRAWN * min(drawn, DRAWN_CAP)
            reasons.append(f"开篇抽过{drawn}次")
        results.append({
            "path": rel,
            "title": stem,
            "folder": folder,
            "tags": head_tags,
            "score": round(score, 2),
            "reasons": reasons,
            "drawn": drawn,
        })

    results.sort(key=lambda r: (-r["score"], r["path"]))
    return {
        "query": query,
        "tags": tags,
        "since": since or None,
        "until": until or None,
        "scanned": scanned,
        "total": len(results),
        "results": results[:top_k],
    }


def main():
    raw = sys.argv[1] if len(sys.argv) > 1 else "{}"
    try:
        args = json.loads(raw) if raw.strip() else {}
    except Exception as e:
        print(json.dumps({"error": f"参数不是合法 JSON：{e}"}, ensure_ascii=False))
        return 0
    if not isinstance(args, dict):
        print(json.dumps({"error": "参数必须是 JSON 对象"}, ensure_ascii=False))
        return 0
    print(json.dumps(search(args), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
