/**
 * vega-recall — 薇珈回忆库检索入口 · HOST 半边（v0.1.0，2026-11-18）
 *
 * 唯一职责：注册 vega_recall 工具——spawn Python 检索引擎
 * memory/元层/scripts/recall_search.py（argv[1] = JSON 参数，stdout = JSON 结果）。
 * 补齐回忆的第三种用法：抽取（boot 开篇轮盘赌）/ 联想（对话直觉）之外的**主动检索**。
 *
 * 检索管线（数据层实现，借鉴可解释混合检索：多通道打分 + 归因解释）：
 *   ① 文件名关键词（3.0/词，6 关键词文件名 = 特征向量）
 *   ② 头部感情标签（2.0/标签，双向子串）
 *   ③ 正文 grep（0.5/次，单篇单词封顶 6 次防长文刷分）
 *   相关性门槛：三通道零命中 = 不相关（抽取加成只是 tiebreaker——冒烟实逮过加成产命中的 bug）
 *   时间面：since/until 按 YYYY-MM 文件夹前缀过滤
 *
 * 纪律：纯只读（数据层零写入）；query 与 tags 至少一个（检索不是浏览）；
 * 20s 超时；spawn 失败 → {error} 不装死。
 *
 * 版本史：
 *   0.2.0  打包通用版（2026-12-01）：路径常量 → config.memoryRoot/pythonPath
 *          （env VEGA_MEMORY_ROOT/VEGA_PYTHON 兜底）；工具描述去人格名（薇珈/雪亲王 →
 *          系统名/用户）；未配置 → 结构化 error 返回
 *   0.1.0  首版（雪亲王三问裁毕：命名不动检索补偿 / tool-only 不做 GUI /
 *          向量化触发线 60 篇或 3 次落空——触发线入回忆系统原文待对照确认）
 * 回滚：plugin_manager remove_bundle（无状态、无写入，删了即净）
 */
import { execFile } from 'node:child_process'
import { join, resolve } from 'node:path'

export const name = 'vega-recall'
export const inject = ['tools']        // 漏声明会激活失败：cannot get property "tools" without inject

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
  CFG.script = CFG.memoryRoot ? join(CFG.memoryRoot, '元层', 'scripts', 'recall_search.py') : null
}
const TIMEOUT_MS = 20_000
const MAX_BUFFER = 4 << 20

export function apply(ctx, config) {
  configure(config) // 0.2.0：配置先行
  ctx.tools.register({
    name: 'vega_recall',
    description:
      '检索 Vega 记忆系统的情景回忆库（认知层/回忆/，只读）。三段命中：文件名关键词（6 关键词文件名即特征向量）→ '
      + '头部感情标签（双向子串匹配）→ 正文 grep；加权和排序，每条结果带逐通道命中归因（可解释）。'
      + '参数：query = 关键词串；tags = 感情标签数组（如 ["踏实","惭愧"]）；since / until = 时间过滤'
      + '（YYYY-MM 或 YYYY-MM-DD，按回忆年月文件夹）；top_k 默认 5、上限 20。query 与 tags 至少提供一个。'
      + '返回 top-k 摘要清单（标题/标签/分数/归因/抽取次数）；需要全文时另用 read 工具读返回的 path。'
      + '适用：用户问"以前聊过/经历过 X 吗"、闭环提炼前查同主题旧回忆、反刍前扫模式。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', description: '关键词串（中文可直接整串，也按标点切片段多路召回）' },
        tags: { type: 'array', items: { type: 'string' }, description: '感情标签过滤/加权（双向子串命中头部标签）' },
        since: { type: 'string', description: '起始年月 YYYY-MM（含），按回忆文件夹过滤' },
        until: { type: 'string', description: '截止年月 YYYY-MM（含）' },
        top_k: { type: 'number', description: '返回条数，默认 5，上限 20' },
      },
      required: [],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          query: { type: 'string' },
          tags: { type: 'array' },
          scanned: { type: 'number' },
          total: { type: 'number' },
          results: { type: 'array' },
          error: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 1) }],
    },
    async execute(args) {
      if (!CFG.script) {
        return {
          error:
            'vega-recall 未配置 memoryRoot：在 profile cordis.patch.yml 的 config 填 memoryRoot（或设环境变量 VEGA_MEMORY_ROOT）',
        }
      }
      const payload = JSON.stringify(args && typeof args === 'object' ? args : {})
      return await new Promise((resolve) => {
        execFile(
          CFG.pythonPath, [CFG.script, payload],
          { timeout: TIMEOUT_MS, maxBuffer: MAX_BUFFER, windowsHide: true },
          (err, stdout, stderr) => {
            if (err) {
              resolve({ error: `recall_search.py 执行失败：${String(stderr || err.message || err).slice(0, 300)}` })
              return
            }
            try {
              resolve(JSON.parse(String(stdout || '')))
            } catch {
              resolve({ error: `recall_search.py 输出非 JSON：${String(stdout || '').slice(0, 200)}` })
            }
          },
        )
      })
    },
  })
}
