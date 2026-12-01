/**
 * vega-console — 薇珈记忆系统只读控制台 · HOST 半边（v0.1.0，2026-11-18）
 *
 * 唯一职责：GET /__vega/console-data —— spawn Python 数据聚合器
 * memory/元层/scripts/console_data.py（它把 memory_linter.py 的 13 项检查与
 * boot.py 的自我现身函数当库调用），stdout 即 JSON，校验后原样转发。
 *
 * 纪律：
 *   - 纯只读：仅 GET；无 POST/PUT/DELETE；Python 侧同样零写入
 *   - 不注册任何 agent 工具——不进工具列表，不触发全会话缓存前缀重写
 *    （11-17 usage 实证「插件装卸=token 成本事件」仅当 tools 变化）
 *   - 同源校验（范式继承 vega-session-purge / @hualiong MIT）；无 body 面，
 *     跨站 <img>/<script> GET 拿到的也只是本机记忆系统状态，仍按最小面拒绝
 *   - 降级不装死：spawn 失败/超时/非 JSON → 5xx + {error}，面板显示原因
 *
 * 版本史：
 *   0.4.0  打包通用版（2026-12-01）：路径常量 → config.memoryRoot/pythonPath
 *          （env VEGA_MEMORY_ROOT/VEGA_PYTHON 兜底）；未配置 → 端点 500 + 原因，面板可见
 *   0.1.0  首版（雪亲王拍板 console > recall > restore 优先级；系统健康按
 *          「每个会话/卡片的状态查看器」思路做详版；composer dock 置顶按钮）
 * 回滚：plugin_manager remove_bundle @local/vega-console（无状态、无写入，删了即净）
 */
import { execFile } from 'node:child_process'
import { join, resolve } from 'node:path'

export const name = 'vega-console'

// ── 配置解析（0.4.0 打包通用版：patch 行 config → apply 第二参；空串/缺失 → env 兜底）──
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
  CFG.script = CFG.memoryRoot ? join(CFG.memoryRoot, '元层', 'scripts', 'console_data.py') : null
}
const TIMEOUT_MS = 30_000
const MAX_BUFFER = 8 << 20

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  })
  res.end(body)
}

function sendRawJson(res, status, text) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
  })
  res.end(text)
}

function isSameOrigin(req) {
  const origin = req.headers.origin
  if (origin === undefined) return true
  try {
    const url = new URL(origin)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return true
    return url.host === req.headers.host
  } catch {
    return true
  }
}

export function apply(ctx, config) {
  configure(config) // 0.4.0：配置先行
  ctx.inject(['webServer'], (sub) => {
    sub.webServer.register({
      kind: 'exact',
      path: '/__vega/console-data',
      handler: (req, res) => {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'method not allowed' })
          return
        }
        if (!isSameOrigin(req)) {
          sendJson(res, 403, { error: 'forbidden' })
          return
        }
        if (!CFG.script) {
          sendJson(res, 500, {
            error:
              'vega-console 未配置 memoryRoot：在 profile cordis.patch.yml 的 config 填 memoryRoot（或设环境变量 VEGA_MEMORY_ROOT）',
          })
          return
        }
        execFile(
          CFG.pythonPath, [CFG.script],
          { timeout: TIMEOUT_MS, maxBuffer: MAX_BUFFER, windowsHide: true },
          (err, stdout, stderr) => {
            if (err) {
              const detail = String(stderr || err.message || err).slice(0, 500)
              sendJson(res, 500, { error: `console_data.py 执行失败：${detail}` })
              return
            }
            const text = String(stdout || '')
            try {
              JSON.parse(text)
            } catch {
              sendJson(res, 502, { error: `console_data.py 输出不是合法 JSON：${text.slice(0, 300)}` })
              return
            }
            sendRawJson(res, 200, text)
          },
        )
      },
    })
  })
}
