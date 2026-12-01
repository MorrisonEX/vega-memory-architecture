/**
 * vega-cardwatch — 卡片格式实时校验（CherryStudio PostToolUse hook 的 DSH 等价物）
 *
 * 机制：监听 tools/post-execute（观察型瀑布事件，范式 = 官方 dsh-repeat-tool-reminder：
 * 恒 next() 放行、观察不否决）。命中 write/edit 且 file_path 落在 /cards/*.md →
 * spawn memory_linter.py --hook-posttooluse（stdin 传 CS 时代 payload 契约，
 * 判据与开机 P0-14 共用 card_format_violations()，单一权威源）→ 违规文本经
 * PostToolDecision.additionalContexts 回灌模型上下文，当场修正而不是等下次开机。
 *
 * 回灌消息 = 手搓 UserMessage 字面量（源码核实 dsh-llm/src/message.ts：
 * createUserMessage 产物 = { id: uuid, role:'user', content, source } 深冻结；
 * MessageSourceMap 为 merge-extensible，自定义 kind 是官方姿势，消费方 fall through；
 * form:'notice' 须带 summary ≤120 字符）。不 import 任何 @deepseek-ai 包——
 * 本地链接的 bundle 解析不到 asar 内包（0.1.0 实装失败实证 ERR_MODULE_NOT_FOUND）。
 *
 * 吸收的野路子优点（vega-boot v0.2 血泪 + CS hook 时代沉淀）：
 *   - 薄壳重 Python：判据全在 linter，插件只搬运（三层解耦，DSH 升级半径外）
 *   - child.stdin.end(payload)：stdin 挂死的解药是肌肉记忆——必须显式关 EOF
 *   - PYTHONIOENCODING/PYTHONUTF8：payload 含中文路径的 GBK 防线
 *   - 失败姿态：永不阻塞工具调用；任何异常 → 放行 downstream
 *   - 降级不静默：校验链路首次失败回灌一次性提示（防"全绿=盲区"）
 *
 * 版本史：
 *   0.2.0  打包通用版（2026-12-01）：路径常量 → config.memoryRoot/pythonPath
 *          （env VEGA_MEMORY_ROOT/VEGA_PYTHON 兜底）；未配置 → 一次性停用提示，
 *          观察不否决姿态不变
 *   0.1.1  去掉 @deepseek-ai 运行时 import（链接目录解析不到 asar 包 → 激活失败），
 *          手搓 UserMessage 字面量；Config 随 schemastery import 一并移除，路径改顶部常量
 *   0.1.0  首版（2026-11-16，搬家后优化清单②）
 * 回滚：plugin_manager remove_bundle 一键卸载。
 */
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'

export const name = 'vega-cardwatch'

// ── 配置解析（0.2.0 打包通用版：patch 行 config → apply 第二参；空串/缺失 → env 兜底）──
// memoryRoot = memory 目录绝对路径（与 vega-boot 同一值）；pythonPath 缺省走 PATH。
const CFG = { memoryRoot: null, pythonPath: 'python', linter: null }
function configure(config) {
  const c = config && typeof config === 'object' ? config : {}
  const root =
    (typeof c.memoryRoot === 'string' && c.memoryRoot.trim()) ||
    (process.env.VEGA_MEMORY_ROOT || '').trim() ||
    null
  CFG.memoryRoot = root ? resolve(root) : null
  CFG.pythonPath =
    (typeof c.pythonPath === 'string' && c.pythonPath.trim()) ||
    (process.env.VEGA_PYTHON || '').trim() ||
    'python'
  CFG.linter = CFG.memoryRoot ? join(CFG.memoryRoot, '元层', 'scripts', 'memory_linter.py') : null
}
const TIMEOUT_MS = 15000

const CARD_TOOLS = new Set(['write', 'edit'])

/** 手搓 UserMessage（形状 = dsh-llm createUserMessage 产物，源码核实于 2026-11-16）。 */
function userNotice(text, summary) {
  return Object.freeze({
    id: randomUUID(),
    role: 'user',
    content: Object.freeze([Object.freeze({ type: 'text', text })]),
    source: Object.freeze({
      kind: 'vega-cardwatch',
      form: 'notice',
      summary: summary.slice(0, 119), // CONTEXT_SUMMARY_MAX_CHARS = 120
    }),
  })
}

/** 从工具执行对象提取"该查的卡片路径"；不命中返回 undefined（零噪音放行）。 */
function cardPathOf(exec) {
  if (!exec || !exec.agent) return undefined // 无模型的直调没有回灌对象
  if (!CARD_TOOLS.has(exec.name)) return undefined
  const args = exec.arguments
  const fp = args && typeof args.file_path === 'string' ? args.file_path : undefined
  if (!fp) return undefined
  const norm = fp.replace(/\\/g, '/')
  return norm.includes('/cards/') && norm.endsWith('.md') ? fp : undefined
}

/** 跑 linter hook 模式。resolve: string=违规文本 / null=合规 / undefined=链路失败。 */
function runLinterHook(filePath) {
  return new Promise((resolve) => {
    if (!CFG.linter) return resolve(undefined) // 未配置 = 链路失败姿态（一次性提示在调用方）
    let child
    try {
      child = execFile(
        CFG.pythonPath,
        [CFG.linter, '--hook-posttooluse'],
        {
          timeout: TIMEOUT_MS,
          maxBuffer: 1024 * 1024,
          windowsHide: true,
          env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
        },
        (err, stdout) => {
          if (err) return resolve(undefined)
          const raw = (stdout || '').trim()
          if (!raw) return resolve(null) // 合规 = 静默零输出
          try {
            const obj = JSON.parse(raw)
            const ac = obj && obj.hookSpecificOutput && obj.hookSpecificOutput.additionalContext
            resolve(typeof ac === 'string' && ac.trim() ? ac : null)
          } catch {
            resolve(undefined) // 输出不是预期 JSON = 链路失败，不是"合规"
          }
        },
      )
    } catch {
      return resolve(undefined)
    }
    if (child.stdin) {
      child.stdin.on('error', () => {}) // EPIPE = linter 提前退出，回调兜底
      child.stdin.end(
        JSON.stringify({
          hook_event_name: 'PostToolUse',
          tool_name: 'Edit',
          tool_input: { file_path: filePath },
        }),
      )
    } else {
      resolve(undefined)
    }
  })
}

export function apply(ctx, config) {
  configure(config) // 0.2.0：配置先行（patch 行 config → CFG）
  let failureNotified = false
  ctx.on('tools/post-execute', async (exec, _result, next) => {
    const downstream = await next() // 恒先放行：观察不否决，下游永远能拦/能改
    try {
      const fp = cardPathOf(exec)
      if (!fp) return downstream
      const outcome = await runLinterHook(fp)
      let text = null
      if (typeof outcome === 'string') {
        text = outcome
      } else if (outcome === undefined && !failureNotified) {
        failureNotified = true // 降级不静默：一次性提示，不刷屏
        text = CFG.memoryRoot
          ? '⚠️ vega-cardwatch：卡片实时校验链路失败（linter 未能运行或输出异常），本次卡片写入未经格式检查。' +
            '可手动运行 memory_linter.py 核对。'
          : '⚠️ vega-cardwatch：未配置 memoryRoot（profile cordis.patch.yml 的 config 或环境变量 VEGA_MEMORY_ROOT），卡片实时校验停用。'
      }
      if (!text) return downstream
      return {
        ...downstream,
        additionalContexts: [userNotice(text, '卡片格式校验'), ...(downstream.additionalContexts || [])],
      }
    } catch {
      return downstream // 插件自身任何异常都不影响工具调用
    }
  })
}
