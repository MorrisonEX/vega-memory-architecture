/**
 * vega-handover — ⏸️ 议题接管专用工具（选项卡适配宪法规则，而非反过来）
 *
 * 背景（2026-11-16）：DSH 通用选择工具 ask_user_question 让模型手工拆 ⏸️ 条目为
 * 子项展示，选完后无人执行 ARCH §5.6 的搬运簿记——展示粒度与簿记粒度脱钩。
 * 雪亲王定调：不改 ARCH，平台侧适配。本插件注册 vega_takeover 工具：
 *   列条目（takeover.py --list）→ ctx.userQuestions 弹**条目粒度**多选卡 →
 *   按点选自动执行整套簿记（takeover.py --apply：模块搬入新卡 / 老卡移除、
 *   清空即删 / 注意力 ⏸️→🔵）。簿记从"模型记得做"降级为"脚本自动做"。
 *
 * 范式继承（cardwatch/vega-boot 血泪）：
 *   - 薄壳重 Python：簿记逻辑与判据全在 memory/元层/scripts/takeover.py
 *     （沙盒可测，DSH 升级半径外），插件只搬运 JSON
 *   - 不 import 任何 @deepseek-ai 包（本地链接 bundle 解析不到 asar，0.1.0 实证）
 *     → 工具定义手搓字面量（形状源码核实：dsh-tools/src/schema.ts defineTool
 *     仅做 schema 编译 + 验证包装，register 收普通对象）
 *   - execFile + 显式 UTF-8 env：中文路径 GBK 防线
 *   - 失败姿态：任何异常 → 结构化 error 结果返回模型，不抛裸异常
 *
 * 版本史：
 *   0.2.0  打包通用版（2026-12-01）：路径常量 → config.memoryRoot/pythonPath
 *          （env VEGA_MEMORY_ROOT/VEGA_PYTHON 兜底）；未配置 → 结构化 error 返回
 *   0.1.0  首版（2026-11-16，接管错配事件当天立项当天落地）
 * 回滚：plugin_manager remove_bundle 一键卸载；takeover.py 可独立手动使用。
 */
import { execFile } from 'node:child_process'
import { join, resolve } from 'node:path'

export const name = 'vega-handover'
export const inject = ['tools', 'userQuestions']

// ── 配置解析（0.2.0 打包通用版：patch 行 config → apply 第二参；空串/缺失 → env 兜底）──
const CFG = { memoryRoot: null, pythonPath: 'python', script: null }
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
  CFG.script = CFG.memoryRoot ? join(CFG.memoryRoot, '元层', 'scripts', 'takeover.py') : null
}
const TIMEOUT_MS = 30000

function runTakeover(args) {
  return new Promise((resolve) => {
    if (!CFG.script) {
      resolve({
        error:
          'vega-handover 未配置 memoryRoot：在 profile cordis.patch.yml 的 config 填 memoryRoot（或设环境变量 VEGA_MEMORY_ROOT）',
      })
      return
    }
    try {
      execFile(
        CFG.pythonPath,
        [CFG.script, ...args],
        {
          timeout: TIMEOUT_MS,
          maxBuffer: 4 * 1024 * 1024,
          windowsHide: true,
          env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
        },
        (err, stdout) => {
          const raw = (stdout || '').trim()
          if (!raw) {
            resolve({ error: `takeover.py 无输出（exit=${err ? String(err.message || err) : '0'}）` })
            return
          }
          try {
            resolve(JSON.parse(raw))
          } catch {
            resolve({ error: `takeover.py 输出非 JSON：${raw.slice(0, 200)}` })
          }
        },
      )
    } catch (e) {
      resolve({ error: `takeover.py 启动失败：${String((e && e.message) || e)}` })
    }
  })
}

export function apply(ctx, config) {
  configure(config) // 0.2.0：配置先行
  ctx.tools.register({
    name: 'vega_takeover',
    description:
      '接管记忆系统 SESSIONS 注意力中的 ⏸️ 暂停议题：列出待接管条目，弹出条目粒度的多选卡供用户点选，'
      + '然后自动执行整套接管簿记（v0.2 全量排空：老卡全部模块迁入本会话卡——选中=接管、未选=⏸️ 寄居；老卡排空即释放；注意力选中 ⏸️→🔵、未选改指新卡）。'
      + '开机报告列出 ⏸️ 待接管条目时，接管必须通过本工具完成；不要用 ask_user_question 手工拆条代替，'
      + '也不要手工编辑注意力做接管簿记。list_only=true 时只列条目、不弹卡、不簿记（用于探测与预览）。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        session_id: {
          type: 'string',
          description: '本会话标识（8 位，= 本会话卡文件名 cards/YYYYMMDD-xxxxxxxx.md 中的 xxxxxxxx，开机报告建卡行可见）。list_only 时也必须传。',
        },
        list_only: {
          type: 'boolean',
          description: 'true = 只返回待接管条目列表，不弹选择卡、不执行簿记。默认 false。',
        },
      },
      required: ['session_id'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          stage: { type: 'string', description: 'list | cancelled | applied | error' },
          message: { type: 'string' },
          entries: { type: 'array' },
          applied_result: { type: 'object' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      if (!/^[0-9a-zA-Z]{8}$/.test(String(args.session_id || ''))) {
        return { stage: 'error', message: `session_id 应为 8 位会话标识，收到：${JSON.stringify(args.session_id)}`, entries: [] }
      }
      const list = await runTakeover(['--list'])
      if (list.error) return { stage: 'error', message: list.error, entries: [] }
      const entries = list.entries || []
      if (args.list_only) return { stage: 'list', entries }
      if (!entries.length) return { stage: 'list', entries, message: '注意力中没有待接管的 ⏸️ 条目' }

      let answer
      try {
        answer = await ctx.userQuestions.ask({
          questions: [{
            id: 'takeover',
            question: '接管哪些暂停议题？（条目粒度；点选后簿记自动执行）',
            header: '接管选择',
            multiSelect: true,
            options: entries.map(e => ({
              label: `${e.id}. ${e.title}`,
              description: `${e.card}｜${e.note || '无备注'}`,
            })),
          }],
          ...(exec.agent !== undefined ? { agent: exec.agent } : {}),
          signal: exec.signal,
        })
      } catch (e) {
        return { stage: 'error', message: `选择卡调用失败（子代理不能弹卡？）：${String((e && e.message) || e)}`, entries }
      }

      const a = answer && answer.answers && answer.answers[0]
      const selected = (a && a.selected) || []
      const ids = entries.filter(e => selected.some(l => String(l).startsWith(`${e.id}. `))).map(e => e.id)
      if (!ids.length) {
        return { stage: 'cancelled', message: '未点选任何条目，簿记未执行', entries, ...(a && a.custom ? { custom: a.custom } : {}) }
      }
      const applied = await runTakeover(['--apply', '--ids', ids.join(','), '--session', String(args.session_id)])
      if (applied.error) return { stage: 'error', message: applied.error, entries }
      return { stage: 'applied', entries, applied_result: applied }
    },
  })
}
