"""vega.config.json 读取器（v0.9 打包通用版，2026-12-01）。

人格层配置单一来源：<memory根>/vega.config.json
    { "agent_name": "你的 AI 叫什么", "user_title": "你的 AI 怎么称呼你" }

无默认值（"纯填空骨架"裁决，雪亲王 2026-12-01）：装的人不填，系统就不替他起名字。
缺失时返回占位符 + 警告文本，由调用方把警告拼进开机报告/输出——失败要大声，不静默。

被 boot.py / memory_linter.py / takeover.py 以同目录 import 使用（脚本运行时
sys.path 含脚本目录；console_data.py 经 boot/linter 间接复用，零新增依赖）。
"""
import json
from pathlib import Path

PLACEHOLDER_AGENT = "【未命名】"
PLACEHOLDER_USER = "【称呼未配置】"


def load_names(memory_root):
    """返回 (agent_name, user_title, warn)。warn=None 表示配置齐全。"""
    agent = user = ""
    path = Path(memory_root) / "vega.config.json"
    try:
        cfg = json.loads(path.read_text(encoding="utf-8"))
        agent = str(cfg.get("agent_name") or "").strip()
        user = str(cfg.get("user_title") or "").strip()
    except FileNotFoundError:
        pass
    except Exception as e:
        return (
            PLACEHOLDER_AGENT,
            PLACEHOLDER_USER,
            f"⚠️ vega.config.json 读取失败（{e}）——人格名/称呼以占位符代替，请修复该文件。",
        )
    missing = [k for k, v in (("agent_name", agent), ("user_title", user)) if not v]
    warn = None
    if missing:
        warn = (
            "⚠️ vega.config.json 未填写 " + " 与 ".join(missing)
            + "——无默认值，需要你亲自填（给你的 AI 一个名字、一个对你的称呼）。"
            + "在此之前以占位符代替。"
        )
    return (agent or PLACEHOLDER_AGENT, user or PLACEHOLDER_USER, warn)
