/**
 * vega-boot v0.9.0 — Vega 记忆系统开机门薄壳（打包通用版 · 配置化 + 身份文件化 + 首次运行播种）
 *
 * 版本史：
 *   v0.1  首版；stdin 挂死（execFile 默认/ignore 均不给 EOF → boot.py L104 read 阻塞至 timeout）
 *   v0.2  child.stdin.end(payload) 根治 + hook payload 直通（source:'startup' → 全量注入；
 *         session_id → 自动建卡）+ JSON 解包降级透传 + pendingSid 防竞态
 *   v0.2.1 DSH Session.id 带 "session-" 前缀 → 剥前缀（否则卡名退化为 "session-"）
 *   v0.3  切换日：路径指向正典新家；身份声明由"试验缸"改"正典实例"
 *   v0.3.1 子代理会话不再触发开机/建卡（id 无 "session-" 前缀判别，2026-11-16 雪亲王拍板
 *         "只有正式会话能建卡"；误跳过的正式会话仍有 complete 段注入身份+缓存报告，
 *         卡可手动补建 = 退化可恢复；跳过时 console.warn 留痕）
 *   v0.4  子代理注入瘦身（2026-11-16 雪亲王「确认」）：complete 段 text 函数分流——
 *         子代理拿 ~1K 家规卡（红线+纪律），正式会话全量。方向安全：判据缺失 = 全量（宁多勿漏）
 *   v0.4.1 修 v0.4 分流未命中（探针实证）：Agent 运行时接口只有 {id}，origin 取不到
 *         ⇒ 改用会话 id 前缀判别：session/created 拦下无前缀会话时记入 SUBAGENT_IDS；
 *         text() 判 agent.id ∈ 集合 → 家规卡。兜底不变：集合漏记/id 取不到 = 全量
 *   v0.5  开机轮补齐（2026-11-18 雪亲王「确认」）：DSH 官方缝 = agent/created payload 带
 *         source:'startup'|'resume' + agent.followup(UserMessage)。触发链：agent/created
 *         (startup + session- 前缀 + boot.md 存在) → 记入 BOOT_PENDING → 等 boot.py refresh
 *         完成 → 三道守卫（非 running / inbox 空 / boot.md 非空）→ followup 发 boot.md 全文。
 *         失败姿态：监听器同步段全 try/catch；点火失败不重试 = 退化标准开机，方向安全
 *   v0.6  开机轮表现去呆（2026-11-18 雪亲王「根治」裁决）：source kind='vega-boot' +
 *         form:'notice'（平台惯用姿势）——GUI 渲染成 turn-trigger 机器行而非用户气泡；
 *         自动标题忽略它；投递文本剥 HTML 注释。连带：源码收编入插件目录
 *   v0.7  晨间包接上 + 报告按会话分桶（2026-11-19 雪亲王「确认」）：① REPORTS 按 sid
 *         分桶、未命中回退全局最近产出并附明示注（串报从静默变自曝）；② resume 也触发
 *         refresh、source 透传真实值；③ 跨日 resume = 全量 + 晨间附段
 *   v0.7.1 同进程跨日续接心跳缝（2026-11-20 雪亲王接管立项）：complete 段 text 函数每步
 *         重求值 = 天然心跳。桶记 bornAt；跨日且当日未发 → 异步 refresh(sid,'resume')。
 *         失败姿态：boot.py 无输出则桶不更新、当日不再重试 = 退化晨间核软流程
 *   v0.8  同日重附去重守卫（2026-12-01）：DSH GUI 切窗/重附重发 session/created（同 sid），
 *         无条件重跑 = 整前缀重算（实测单次 104–150K tok）。桶在且 bornAt=今日 → 复用不重跑；
 *         跨日 → 'resume' 晨间语义 + 预置 HEARTBEAT_FIRED 防双发；无桶 → 原 startup 链
 *   v0.9  打包通用版（2026-12-01，开源仓库形态；家实例仍用 .ts 直挂 profile patch）：
 *         ① TS → 纯 JS（去 type-only import 与类型标注，运行时逻辑零变化）；
 *         ② 路径常量 → 配置化：apply(ctx, config) 读 patch 行 config.memoryRoot/pythonPath，
 *            兜底 env VEGA_MEMORY_ROOT/VEGA_PYTHON，python 再兜底 PATH；不 import 任何
 *            @deepseek-ai 包（链接目录解析不到 asar 包，cardwatch 0.1.1 实证），故不用
 *            schemastery Config 校验，配置为自由对象；
 *         ③ 身份声明与子代理家规从源码常量 → <memoryRoot>/元层/注入身份.md、注入家规.md
 *            文件读取（种子模板给空壳指引，领养人写自己的；治"身份藏在插件源码"隐性依赖）；
 *         ④ 首次运行播种：memoryRoot 为空/不存在 → 自动铺包内 seed/ 模板树；非空但无
 *            boot.py → 拒动并红字（不覆盖既有内容）；
 *         ⑤ 未配置姿态：注入 setup 指引 + DSH 操作说明（系统提示词不断供、不编造）。
 *
 * 设计原则（机制大于意愿）：壳只碰 systemPrompt.section + session/created + agent/created
 * 三个接口，重活全在 Python（boot.py）；失败姿态 = 占位声明 + 异常提示注入，不编造。
 * 回滚：删除 cordis.patch.yml 中 vega-boot 条目即整体撤销；单撤开机轮 = 删除 boot.md
 * （存在即启用约定）。
 */
import { execFile } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, readdirSync, cpSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { join, dirname, resolve } from 'node:path'

export const name = 'vega-boot'
export const inject = ['systemPrompt']

// 包内资源（相对包目录自解析，零配置）
const PKG_DIR = fileURLToPath(new URL('.', import.meta.url))
const OPS_FILE = join(PKG_DIR, 'dsh-default-system-prompt.txt') // DSH 默认操作说明快照（complete 段需自行携带）
const SEED_DIR = join(PKG_DIR, 'seed') // memory 种子模板树（首次运行播种用）

// ── 配置解析（patch 行 config → apply 第二参；空串/缺失 = 未配置） ──────────────
const CFG = {
  memoryRoot: null, // memory 目录绝对路径（约定 <工作区>/memory，可任意指定）
  pythonPath: null, // Python 解释器；兜底序：config → env VEGA_PYTHON → PATH 上的 python
  bootPy: null,
  bootMd: null,
  identityFile: null,
  houseFile: null,
}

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
  if (CFG.memoryRoot) {
    CFG.bootPy = join(CFG.memoryRoot, '元层', 'scripts', 'boot.py')
    CFG.bootMd = join(CFG.memoryRoot, '元层', 'scripts', 'boot.md')
    CFG.identityFile = join(CFG.memoryRoot, '元层', '注入身份.md')
    CFG.houseFile = join(CFG.memoryRoot, '元层', '注入家规.md')
  }
}

// ── 运行态 ──────────────────────────────────────────────────────────────────
let report = null
let lastError = null
let running = false
let pendingSid
let opsCache = null
let lastRefreshSid // v0.5：最近一次完成 refresh 的 sid（开机轮点火时序用）

// v0.7：报告按会话分桶（sid → 自己的报告+错误）。桶未命中 → 回退全局最近产出 + 明示注。
// v0.7.1：桶记 bornAt（写桶时的本地日）——心跳缝的跨日判据。
const REPORTS = new Map()
// v0.7.1：心跳防重——sid → 已发日（本地日）。失败当日不重试（方向安全）。
const HEARTBEAT_FIRED = new Map()
// v0.5：待点火开机轮（sid → agent）。agent/created 登记，refresh 完成即点火，点火即删。
const BOOT_PENDING = new Map()
// v0.4.1：子代理会话 id 集合（session/created 前缀门拦截时填充）。
const SUBAGENT_IDS = new Set()

// 身份/家规文本：读自 memory 根（种子给模板，领养人写自己的）；每次 refresh 重读
let IDENTITY_TEXT = null
let HOUSE_TEXT = null

/** v0.7.1：本地日字符串（YYYY-MM-DD）——与 boot.py boot_state 跨日判定同口径。 */
function localDay(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 未配置/播种失败时注入的 setup 指引（诚实姿态：不编造开机状态，给可执行步骤）。 */
const SETUP_GUIDE = [
  '【Vega 记忆系统 · 未完成配置】',
  'vega-boot 尚未拿到 memoryRoot（记忆目录），无法注入记忆宪法与开机报告。配置步骤：',
  '1. 在 profile 的 cordis.patch.yml 中 vega-boot 行的 config 填 memoryRoot: "<你的 memory 目录绝对路径>"（或设环境变量 VEGA_MEMORY_ROOT）；',
  '2. 该目录为空或不存在时，vega-boot 会在下次开机自动铺种子模板（四层目录树 + 文件骨架 + 数据层脚本）；',
  '3. 在 <memoryRoot>/vega.config.json 填 agent_name（你的 AI 叫什么）与 user_title（它怎么称呼你）——无默认值，留空则开机报告红字提示；',
  '4. 在 <memoryRoot>/元层/注入身份.md 写身份声明（你的 AI 是谁、以什么姿态说话）；元层/注入家规.md 可定制子代理安全卡。',
  '详见仓库 INSTALL.md。配置完成前，本指引 + 下方 DSH 操作说明即系统提示词全部；依据它们回应用户，不得编造记忆系统状态。',
].join('\n')

/** 家规文件缺失时的最小内置兜底（子代理永不裸奔）。 */
const HOUSE_FALLBACK = [
  '【Vega 子代理 · 家规卡（内置最小版）】',
  '你是本系统派出的子代理，只做任务书要求的事，任务外的事不碰。',
  '1. 任务书指定的工作目录之外不写/删/改/执行；确有需要，停下来在回复中说明。',
  '2. 禁止安装任何运行时（Python/Node 等）；用宿主环境已有的。',
  '3. 密钥/token 绝不写入环境变量、文件或回复。',
  '4. memory/元层/ 下的任何文件不碰。',
  '（完整家规请在 <memoryRoot>/元层/注入家规.md 定制。）',
].join('\n')

function readSmall(p) {
  try {
    if (!p || !existsSync(p)) return null
    const t = readFileSync(p, 'utf-8').trim()
    return t || null
  } catch {
    return null
  }
}

/**
 * 播种日期戳：__SEED_DATE__ 占位符 → 实际铺设日（FACT/ENV/SESSIONS/两清单）。
 * 静态模板没法预知领养日，铺的时候盖真日期——首日的日期类判据（整合间隔等）才不会误报超期。
 */
function stampSeedDates() {
  const today = localDay()
  const targets = [
    join(CFG.memoryRoot, '运行层', 'FACT.md'),
    join(CFG.memoryRoot, '运行层', 'ENV.md'),
    join(CFG.memoryRoot, '会话层', 'SESSIONS.md'),
    join(CFG.memoryRoot, '认知层', '数据库', '知识库', '知识清单.md'),
    join(CFG.memoryRoot, '认知层', '数据库', '经验库', '经验清单.md'),
  ]
  for (const p of targets) {
    try {
      if (!existsSync(p)) continue
      const t = readFileSync(p, 'utf-8')
      if (t.includes('__SEED_DATE__')) writeFileSync(p, t.replaceAll('__SEED_DATE__', today), 'utf-8')
    } catch (e) {
      console.warn(`[vega-boot] 播种日期戳失败（${p}）：${String(e)}`)
    }
  }
}

/**
 * v0.9 首次运行播种。返回 null = 可继续；string = 错误说明（进注入提示，不静默）。
 * 只在 memoryRoot 不存在或为空目录时铺模板；非空但缺 boot.py = 指错地方，拒动。
 */
function ensureSeeded() {
  if (!CFG.memoryRoot) return 'memoryRoot 未配置（见注入的 setup 指引）'
  if (existsSync(CFG.bootPy)) return null
  if (!existsSync(SEED_DIR)) return '包内种子模板缺失（seed/ 不存在），无法自动铺memory目录——请报告仓库 issue'
  let isEmpty = false
  try {
    isEmpty = !existsSync(CFG.memoryRoot) || readdirSync(CFG.memoryRoot).length === 0
  } catch {
    isEmpty = false
  }
  if (!isEmpty) {
    return `memoryRoot（${CFG.memoryRoot}）下没有 元层/scripts/boot.py 且目录非空——不自动覆盖既有内容。请确认路径指向正确的 memory 目录，或将其清空后重试`
  }
  try {
    cpSync(SEED_DIR, CFG.memoryRoot, { recursive: true })
    stampSeedDates()
    console.log(`[vega-boot] 首次运行播种：种子模板已铺至 ${CFG.memoryRoot}`)
    return existsSync(CFG.bootPy) ? null : '播种完成但 boot.py 仍缺失——包内 seed/ 不完整，请报告仓库 issue'
  } catch (e) {
    return `播种失败：${String(e)}`
  }
}

/**
 * v0.5：点火开机轮。前置（调用方保证）：该 sid 的 refresh 已完成。
 * 三道守卫任一不过 → 静默跳过 = 退化为标准开机（模型在首问轮内输出报告），方向安全。
 */
function tryFireBoot(sid) {
  const agent = BOOT_PENDING.get(sid)
  if (!agent) return
  BOOT_PENDING.delete(sid) // 一次登记最多点火一次，守卫不过也不重试
  try {
    if (agent.status === 'running') {
      console.warn(`[vega-boot] 开机轮跳过（${sid.slice(0, 8)}…已在跑轮次，用户抢先）`)
      return
    }
    const inbox = agent.inbox
    if ((inbox?.nextTurn?.length ?? 0) > 0 || (inbox?.nextStep?.length ?? 0) > 0) {
      console.warn(`[vega-boot] 开机轮跳过（${sid.slice(0, 8)}…收件箱已有用户输入）`)
      return
    }
    if (!CFG.bootMd || !existsSync(CFG.bootMd)) {
      console.warn('[vega-boot] 开机轮跳过（boot.md 不存在 = 约定关闭）')
      return
    }
    const text = readFileSync(CFG.bootMd, 'utf-8')
    if (!text.trim()) {
      console.warn('[vega-boot] 开机轮跳过（boot.md 为空）')
      return
    }
    if (typeof agent.followup !== 'function') {
      console.warn(`[vega-boot] 开机轮跳过（agent.followup 不可用，运行时形状与文档不符）`)
      return
    }
    // v0.6：投递文本剥 HTML 注释（boot.md 里的注释是写给磁盘读者的，上屏裸奔 = 呆）
    const delivered = text.replace(/<!--[\s\S]*?-->/g, '').trim()
    if (!delivered) {
      console.warn('[vega-boot] 开机轮跳过（boot.md 剥注释后为空）')
      return
    }
    // 手搓 UserMessage（形状 = dsh-llm createUserMessage 产物；不 import @deepseek-ai 包，
    // 链接目录解析不到 asar 内包——cardwatch 0.1.1 实证）。
    // v0.6：source 带生产者身份 kind='vega-boot' + notice form——GUI 渲染成 turn-trigger
    // 机器行而非用户气泡；自动标题忽略它；模型面照收 delivered 全文。
    const message = Object.freeze({
      id: randomUUID(),
      role: 'user',
      content: Object.freeze([Object.freeze({ type: 'text', text: delivered })]),
      source: Object.freeze({ kind: 'vega-boot', form: 'notice', summary: '[开机] Vega 记忆系统开机轮自动触发' }),
    })
    agent.followup(message)
    console.log(`[vega-boot] 开机轮已点火：${sid.slice(0, 8)}…`)
  } catch (e) {
    console.warn(`[vega-boot] 开机轮点火失败（不重试，退化标准开机）：${String(e)}`)
  }
}

function refresh(sessionId, source = 'startup') {
  if (running) {
    if (sessionId) pendingSid = sessionId // 预热未结束：记下 sid，跑完自动重跑全量
    return
  }
  // v0.9：播种闸——未配置/播种失败不 spawn，错误进桶与全局，assemble 展示
  const seedErr = ensureSeeded()
  if (seedErr) {
    lastError = seedErr
    if (sessionId) REPORTS.set(sessionId, { text: null, error: seedErr, bornAt: localDay() })
    lastRefreshSid = sessionId
    if (pendingSid) {
      const sid = pendingSid
      pendingSid = undefined
      refresh(sid, source)
    }
    return
  }
  // 身份/家规随每次 refresh 重读（改文件即生效，无需重启）
  IDENTITY_TEXT = readSmall(CFG.identityFile)
  HOUSE_TEXT = readSmall(CFG.houseFile)
  running = true
  const child = execFile(
    CFG.pythonPath,
    [CFG.bootPy],
    {
      cwd: dirname(CFG.memoryRoot),
      timeout: 120_000,
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
      windowsHide: true,
    },
    (err, stdout, stderr) => {
      running = false
      const raw = stdout ?? ''
      const errText = err ? `exit warning: ${String(err.message ?? err)}` : null
      if (raw.trim().length > 0) {
        let text = raw
        try {
          // hook 模式输出 = JSON 包装；解包 additionalContext（报告+回忆+核心文件全文）
          const obj = JSON.parse(raw)
          const ac = obj?.hookSpecificOutput?.additionalContext
          if (typeof ac === 'string' && ac.trim()) text = ac
        } catch {
          // 非 JSON = 手动模式裸文本，原样用（降级路径）
        }
        report = text
        lastError = errText
        // v0.7：写入本会话桶（自己的报告自己用）
        if (sessionId) REPORTS.set(sessionId, { text, error: errText, bornAt: localDay() })
      } else {
        lastError = `boot.py 无输出; err=${err ? String(err.message ?? err) : '无'}; stderr=${String(stderr ?? '').slice(0, 400)}`
        // v0.7：无输出不写桶（保留旧桶/未命中态），避免空桶比回退更糟
      }
      lastRefreshSid = sessionId // v0.5：无论成败，本次完成的就是这个 sid
      if (pendingSid) {
        const sid = pendingSid
        pendingSid = undefined
        refresh(sid) // 重跑链未完成，开机轮等重跑回调再点火
      } else if (sessionId) {
        tryFireBoot(sessionId) // v0.5：报告就位 → 有待点火登记则发开机轮
      }
    },
  )
  // 关键链路：payload 写入后立即关闭 stdin → boot.py read() 得 EOF
  if (child.stdin) {
    child.stdin.on('error', () => {
      /* EPIPE = boot.py 提前退出，回调兜底展示错误 */
    })
    if (sessionId) {
      child.stdin.end(
        JSON.stringify({
          hook_event_name: 'SessionStart',
          source, // v0.7：透传真实 source（startup/resume）——boot.py 晨间形态靠它
          session_id: sessionId,
        }),
      )
    } else {
      child.stdin.end() // 无 sid：手动小报告（启动预热兜底）
    }
  }
}

function loadOps() {
  if (opsCache !== null) return opsCache
  try {
    opsCache = existsSync(OPS_FILE) ? readFileSync(OPS_FILE, 'utf-8') : '（DSH 操作说明文件缺失）'
  } catch (e) {
    opsCache = `（DSH 操作说明读取失败：${String(e)}）`
  }
  return opsCache
}

const OPS_HEADER = '===== DSH 默认操作说明（vega-boot 随包快照，仅作工具手册） ====='

function assemble(agentRawId) {
  // v0.9：未配置姿态——setup 指引 + 操作说明（系统提示词不断供、不编造）
  if (!CFG.memoryRoot) return [SETUP_GUIDE, OPS_HEADER, loadOps()].join('\n\n')
  // v0.7：按会话取桶；未命中回退全局最近产出（宪法不断供）+ 明示注（串报自曝）
  const sid =
    agentRawId && agentRawId.startsWith('session-') ? agentRawId.replace(/^session-/, '') : undefined
  const bucket = sid ? REPORTS.get(sid) : undefined
  // v0.7.1 心跳缝：同进程跨日续接零平台事件——text 函数每步重求值 = 唯一可骑的自控缝。
  // 桶命中且跨日 → 异步 refresh 一次（不阻塞当步组装，下一步取新桶）；防重进 HEARTBEAT_FIRED。
  if (sid && bucket && bucket.text) {
    const today = localDay()
    if (bucket.bornAt !== today && HEARTBEAT_FIRED.get(sid) !== today) {
      HEARTBEAT_FIRED.set(sid, today)
      console.log(`[vega-boot] 心跳跨日 refresh：${sid.slice(0, 8)}… 桶生于 ${bucket.bornAt} → 今日 ${today}`)
      refresh(sid, 'resume')
    }
  }
  const text = bucket ? bucket.text : report
  const err = bucket ? bucket.error : lastError
  const parts = []
  // v0.9：身份声明来自 memory 根文件；缺失 → 红字指引（不静默、不代写人格）
  parts.push(
    IDENTITY_TEXT ??
      '【身份声明缺失】请在 <memoryRoot>/元层/注入身份.md 写入你的 AI 的身份声明（它是谁、以什么姿态说话）。种子模板内有写法指引；本段缺失不影响开机报告，但你的 AI 将没有自我认知锚。',
  )
  parts.push(
    text ??
      '【开机报告生成中】本次组装发生在 boot.py 完成之前。报告将在下一次组装时自动补全；在此之前，依据下方宪法与操作说明回应用户，不得编造开机自检状态。',
  )
  if (!bucket && text && sid && lastRefreshSid && lastRefreshSid !== sid) {
    parts.push(
      `【注】本注入复用最近一次开机产出（会话 ${lastRefreshSid.slice(0, 8)}…）；本会话尚未跑自己的开机，` +
        '报告内容不得作为本会话实时自检引用。',
    )
  }
  if (err) parts.push(`【开机异常提示（不得隐瞒）】${err}`)
  parts.push(OPS_HEADER)
  parts.push(loadOps())
  return parts.join('\n\n')
}

export function apply(ctx, config) {
  configure(config) // v0.9：配置先行（patch 行 config → CFG；空 = 未配置姿态）
  ctx.systemPrompt.section({
    name: 'vega-boot',
    order: 0,
    complete: true, // 宪法核弹：唯一系统提示词，waterfall 后强制还原，他插件不可增改
    interpolate: false, // 档案文本里的 {{ }} 原样保留
    // v0.4.1：按子代理 id 集合分流——子代理拿家规卡，正式会话拿全量。
    // 方向安全：context/agent/id 任一取不到、或集合未记 → 全量（宁多勿漏）。
    text: (context) => {
      if (context?.agent?.id !== undefined && SUBAGENT_IDS.has(String(context.agent.id))) {
        return HOUSE_TEXT ?? HOUSE_FALLBACK // v0.9：家规文件化，缺失走内置最小兜底
      }
      return assemble(context?.agent?.id !== undefined ? String(context.agent.id) : undefined)
    },
  })
  // session/created 同步派发、监听器抛错会否决会话创建——refresh 内部全异步，绝不抛
  ctx.on('session/created', (session) => {
    const rawId = String(session?.id ?? session?.sessionId ?? '')
    // v0.3.1：只有正式会话（id 带 "session-" 前缀）触发开机；子代理会话是裸 uuid
    if (!rawId.startsWith('session-')) {
      SUBAGENT_IDS.add(rawId) // v0.4.1：记下子代理 id，供 text() 分流家规卡
      console.warn(`[vega-boot] 跳过非正式会话（无 session- 前缀）：${rawId.slice(0, 13)}…`)
      return
    }
    const sid = rawId.replace(/^session-/, '')
    // v0.8：同日重附去重守卫——切窗/重附重发 session/created（同 sid），无条件重跑
    // = 整前缀重算。同日旧桶 → 复用；跨日旧桶 → 'resume' 晨间语义（预置心跳防重）；无桶 → startup。
    const bucket = sid ? REPORTS.get(sid) : undefined
    if (bucket && bucket.text) {
      const today = localDay()
      if (bucket.bornAt === today) {
        console.log(`[vega-boot] 同日重附去重：${sid.slice(0, 8)}… 桶生于 ${bucket.bornAt}，复用旧报告不重跑`)
        return
      }
      HEARTBEAT_FIRED.set(sid, today)
      refresh(sid, 'resume')
      return
    }
    refresh(sid || undefined, 'startup')
  })
  // v0.5：开机轮登记。agent/created 是 serial-awaited 监听器——同步段绝不做重活、绝不抛。
  ctx.on('agent/created', (payload) => {
    try {
      const p = payload
      // v0.7：resume 也触发 refresh（晨间包接上）；但不登记开机轮（resume 不跑开机轮）
      if (p?.source === 'resume') {
        const rRaw = String(p.agent?.session?.id ?? '')
        if (rRaw.startsWith('session-')) refresh(rRaw.replace(/^session-/, ''), 'resume')
        return
      }
      if (p?.source !== 'startup') return // clear/compact 不触发（v0.7 范围外）
      const agent = p.agent
      const rawId = String(agent?.session?.id ?? '')
      if (!rawId.startsWith('session-')) return // 子代理/取不到形状 → 不点火（宁缺勿滥）
      const sid = rawId.replace(/^session-/, '')
      if (!sid || !CFG.bootMd || !existsSync(CFG.bootMd)) return // boot.md 存在即启用
      BOOT_PENDING.set(sid, agent)
      if (!running && lastRefreshSid === sid) tryFireBoot(sid) // refresh 已先完成 → 立即点火
    } catch (e) {
      console.warn(`[vega-boot] agent/created 监听异常（已吞，不影响会话创建）：${String(e)}`)
    }
  })
  refresh() // 启动预热：手动小报告兜底，session/created 后被全量注入覆盖
}
