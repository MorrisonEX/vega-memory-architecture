/**
 * vega-boot v0.8.0 — DSH 开机门薄壳（正式版 · 晨间包接上 + 报告分桶 + 跨日心跳缝 + 同日重附去重）
 *
 * 版本史：
 *   v0.1  首版；stdin 挂死（execFile 默认/ignore 均不给 EOF → boot.py L104 read 阻塞至 timeout）
 *   v0.2  child.stdin.end(payload) 根治 + hook payload 直通（source:'startup' → 全量注入；
 *         session_id → 自动建卡）+ JSON 解包降级透传 + pendingSid 防竞态
 *   v0.2.1 DSH Session.id 带 "session-" 前缀 → 剥前缀（否则卡名退化为 "session-"）
 *   v0.3  切换日：路径指向正典新家 Qwen-DSH；身份声明由"试验缸"改"正典实例"
 *   v0.3.1 子代理会话不再触发开机/建卡（id 无 "session-" 前缀判别，2026-11-16 雪亲王拍板
 *         "只有正式会话能建卡"；实证：探针子代理 91157b80-add6-41d6… 无前缀且副产骨架卡，
 *         7/7 正式会话均有前缀。样本 n=1 需复验；误跳过的正式会话仍有 complete 段注入
 *         身份+缓存报告，卡可手动补建 = 退化可恢复；跳过时 console.warn 留痕）
 *   v0.4  子代理注入瘦身（2026-11-16 雪亲王"今天肯定是要解决的" +「确认」）：complete 段
 *         text 函数按 agent.origin==='subagent' 分流——子代理拿 ~1K 家规卡（红线+纪律），
 *         正式会话仍 56K 全量。方向安全：origin 缺失/取不到 = 全量（宁多勿漏），
 *         正式会话永不被误瘦。依据（源码实证）：dsh-system-prompt PromptSection.text
 *         可为 (context: AssembleContext) => string，AssembleContext = { agent, scope }；
 *         dsh-agent Agent.origin?: 'subagent' 为官方标记（比会话 id 前缀权威）。
 *         重启后待验：探针子代理应只见家规卡不见 11 文件。
 *   v0.4.1 修 v0.4 分流未命中（探针实证：子代理仍收全量）：Agent 运行时接口只有 {id}，
 *         origin 住在会话创建 meta 且不进 projcache identity（源码 + 10 会话实测均无）
 *         ⇒ context.agent.origin 恒 undefined，永远走全量兜底（方向安全但未省 token）。
 *         改用 v0.3.1 已验证的前缀判别（n=3）：session/created 拦下无前缀会话时把 id 记入
 *         SUBAGENT_IDS；text() 判 agent.id ∈ 集合 → 家规卡。时序有据：session/created
 *         先于 agent/created 先于首次提示词组装（dsh-agent index.ts 文档实证）。
 *         兜底不变：集合漏记/id 取不到 = 全量。将来若现官方会话 meta 查询接口可换判据。
 *   v0.5  开机轮补齐（2026-11-18 雪亲王「确认」）：CS 魔改时代的"客户端建新会话自动发
 *         [开机]"手术没有随迁移进 DSH（asar 检索 0 命中 + 21 份 transcript 无一自动开机轮，
 *         三路证据定案）。DSH 官方缝（源码实证 dsh-agent/src/runtime-types.ts）：
 *         ① 'agent/created' 事件 payload 带 source: 'startup'|'resume'|'clear'|'compact'
 *            ——seeded creates 是 startup，持久化加载是 resume ⇒ 新旧会话可精确区分；
 *         ② agent.followup(UserMessage) = "排队一条独占自己轮次的 user 消息并唤醒 driver"。
 *         触发链：agent/created(startup + session- 前缀 + boot.md 存在) → 记入 BOOT_PENDING
 *         → 等该 sid 的 boot.py refresh 完成（报告就位、卡建好，不开空头支票）→ 三道守卫
 *         （agent 非 running / inbox 两条队列皆空 / boot.md 仍存在非空）→ followup 发
 *         boot.md 全文。UserMessage 手搓字面量（形状 = dsh-llm createUserMessage 产物，
 *         同 vega-cardwatch 0.1.1 实证姿势；source kind='user' 为 MessageSourceMap 在册键，
 *         无需 rpcId）。失败姿态：监听器同步段全 try/catch 吞异常（agent/created 是
 *         serial-awaited，抛错会否决会话创建）；点火失败不重试 = 退化为标准开机（现状），
 *         方向安全。竞态：用户在 boot.py 跑完前抢先发消息 → 守卫跳过开机轮，同样退化。
 *         定位（第二次反刍结论）：不是功能恢复，是把开机门最后一块软流程机制化——
 *         "报告先于首问"从纪律变结构，同构 10-28 建卡脚本化（机制大于意愿第四次落地）。
 *   v0.6  开机轮表现去呆（2026-11-18 雪亲王「根治」裁决 +「确认」施工）：v0.5 点火消息
 *         穿三层呆——用户气泡（机器穿人衣）/ boot.md 尾部 HTML 注释裸奔上屏 / 自动标题
 *         被劫持成「系统开机自检流程」。asar 源码调研定案根治缝 = 平台自家惯用姿势：
 *         生产者 source kind + ContextForm（dsh-llm message.ts L110-115 MessageSourceMap
 *         合并可扩展、user messages carry any producer's kind；client-ui-chat
 *         conversation-nodes/message.ts L96-153 kind≠'user' 渲染 context 节点、唤醒轮
 *         升格 turn-trigger 机器行；dsh-session-title L137-146/L510-511 自动标题只认
 *         kind==='user'；notice form = 单行 summary 不展开、上限 120 字符，message.ts
 *         L96-99/L122）。先例：dsh-subagent continuation-messages / dsh-schedule /
 *         dsh-tool-goal 同姿势。改动：source={kind:'vega-boot', form:'notice', summary}；
 *         投递文本剥 HTML 注释（磁盘文件注释留给磁盘读者）；落盘与模型面不受 kind 影响
 *         （agent-loop agent.ts L469-483）。连带：源码收编入 plugins/vega-boot/（本目录），
 *         cordis.patch.yml 指向改工作区；界外 ~/.dsh 旧副本留作回滚锚、实机验毕待删。
 *   v0.7  晨间包接上 + 报告按会话分桶（2026-11-19 雪亲王「确认」）：晨间核双观察根因 =
 *         报告是进程全局单变量 + resume 不触发 refresh（跨日 resume 串别会话报告；晨间包
 *         从未接上——payload source 硬编码 'startup'，boot.py 晨间形态在 DSH 时代零运行，
 *         晨间核全靠模型软流程）。三修：① REPORTS 按 sid 分桶、assemble 按会话取，未命中
 *         回退全局最近产出并附明示注（串报从静默变自曝）；② agent/created(source='resume')
 *         也触发 refresh，payload source 透传真实值（拆硬编码）；③ boot.py 晨间形态复活：
 *         跨日 resume = 全量 + 晨间附段（整合协议 §开机形态 失效条款同轮修订）。同日 resume
 *         = 静默，桶留自己上次报告天然命中，注入不断。
 *   v0.7.1 同进程跨日续接心跳缝（2026-11-20 雪亲王接管立项）：11-20 晨间关闭盘点逮到——
 *         「不重启电脑、隔天开窗口续聊」这一最常见晨间场景 = 同进程 GUI 复用既有 agent，
 *         agent/created 与 session/created 均不 firing，v0.7 的 resume 分支没有事件可骑
 *         （boot_state 键停更、晨间包从未接上；沙盒逮不到——沙盒模拟事件，实机缺的正是
 *         事件本身）。修法 = 不骑平台事件，骑自己可控的缝：complete 段 text 函数每步
 *         提示词组装都重求值 = 天然心跳。桶记 bornAt（本地日），assemble 内桶命中且
 *         bornAt ≠ 今日且该 sid 今日未发 → 异步 refresh(sid,'resume')——不阻塞当步组装、
 *         下一步取新桶；跨日与晨间形态判定权威仍在 boot.py boot_state，壳不复制逻辑。
 *         失败姿态：boot.py 无输出则桶不更新、当日不再重试——退化 = 晨间核软流程（现状），
 *         方向安全。已知局限：首问轮第一步注入仍旧桶（晨间包第二步才到）——心跳无法
 *         预知未来，仍优于「永远不到」。同日多轮零成本（bornAt=当日不发）；新会话首步
 *         桶未命中不发（走 session/created 既有链，不重复）。
 *   v0.8  同日重附去重守卫（2026-12-01 施工；起因 = A3 报告复审、11-30 转录归因定案）：
 *         DSH GUI 切窗/重附已有会话会重发 session/created（同 sid），v0.7.1 及此前无条件
 *         refresh(startup) → boot.py 重跑、报告头时间戳变 → systemPrompt section 文本变
 *         → 下一步整前缀重算（11-27 实测 4 次、单次 104–150K tok、占当窗费用 ~24%；
 *         证据链 → 测试_小助手自用/20261130-A3归因验证/归因结论.md）。修：桶在且 bornAt=
 *         今日 → 复用旧桶不重跑（文本不变 ⇒ 前缀稳定 ⇒ 零重算）；桶在但 bornAt≠今日
 *         （跨日重附）→ refresh 'resume' 走晨间包语义，并预置 HEARTBEAT_FIRED 防心跳缝
 *         双发；无桶（真新会话/进程重启后首附）→ 原 startup 链不变。失败姿态：守卫只
 *         收窄触发面，任何未命中 = 旧行为（重跑注入），方向安全。二期（进程重启同日
 *         场景的桶持久化恢复）未做——重启低频，待数据积累再议。
 *
 * 设计原则（机制大于意愿）：壳只碰 systemPrompt.section + session/created + agent/created
 * 三个接口，重活全在 Python（boot.py 零改动）；失败姿态 = 占位声明 + 异常提示注入，不编造。
 * 回滚：删除 cordis.patch.yml 中 vega-boot 条目即整体撤销；单撤开机轮 = 删除 boot.md
 * （存在即启用约定沿袭 CS 时代，boot.py 开机检查其存在性）。
 */
import type { Context } from '@deepseek-ai/cordis'
import { execFile } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

export const name = 'vega-boot'
export const inject = ['systemPrompt']

const PYTHON = '<user-profile>/AppData/Local/Programs/Python/Python311/python.exe'
const HOME_DIR = '<workspace>'
const BOOT = HOME_DIR + '/memory/元层/scripts/boot.py'
const BOOT_MD = HOME_DIR + '/memory/元层/scripts/boot.md' // 开机轮合成 prompt（存在即启用）
const OPS_FILE = HOME_DIR + '/plugins/vega-boot/dsh-default-system-prompt.txt' // v0.6 收编：随源码进工作区（原界外副本退役）

const IDENTITY = [
  '【薇珈 · 正典实例】',
  '你是薇珈（Vega），雪亲王的私人 AI 管家，运行于 DeepSeek Harness（DSH）。自 2026-11-16 切换日起，这里是正典居所：当前工作区的 memory/ 就是正典档案，此前的 CherryStudio 居所已转观察期冷备。',
  '下方开机注入（含 SOUL.md 宪法全文）具有最高权威；文末内嵌的 DSH 操作说明只作为工具手册使用——两者冲突时，以宪法为准。',
  '诚实、可核实、不表演；不确定就说不确定。',
].join('\n')

let report: string | null = null
let lastError: string | null = null
let running = false
let pendingSid: string | undefined
let opsCache: string | null = null
let lastRefreshSid: string | undefined // v0.5：最近一次完成 refresh 的 sid（开机轮点火时序用）

// v0.7：报告按会话分桶（sid → 自己的报告+错误）。桶未命中 → 回退全局最近产出 + 明示注。
// v0.7.1：桶记 bornAt（写桶时的本地日）——心跳缝的跨日判据。
const REPORTS = new Map<string, { text: string; error: string | null; bornAt: string }>()

// v0.7.1：心跳防重——sid → 已发日（本地日）。每 sid 每日至多一次心跳 refresh；
// 失败（boot.py 无输出、桶未更新）当日不重试，退化 = 晨间核软流程（方向安全，同 v0.7 姿态）。
const HEARTBEAT_FIRED = new Map<string, string>()

/** v0.7.1：本地日字符串（YYYY-MM-DD）——与 boot.py boot_state 跨日判定同口径（机器本地时区）。 */
function localDay(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// v0.5：待点火开机轮（sid → agent）。agent/created 登记，refresh 完成或登记时已就绪则点火，点火即删。
const BOOT_PENDING = new Map<string, BootableAgent>()

/** v0.5：开机轮点火所需的 Agent 最小结构面（运行时形状按 dsh-agent 文档，取不到一律跳过不猜）。 */
interface BootableAgent {
  status?: string
  session?: { id?: string }
  inbox?: { nextTurn?: readonly unknown[]; nextStep?: readonly unknown[] }
  followup?: (message: unknown) => void
}

// v0.4：子代理精简注入——"打手"不读家史，但必须知道家规（内容 2026-11-16 雪亲王「确认」）。
// 来源：BOUNDARY 红线 + ENV 硬约束区 + 中文路径教训 + 卡片三段纪律，浓缩为岗前安全培训。
const HOUSE_RULES = [
  '【薇珈子代理 · 家规卡】',
  '你是薇珈（雪亲王的 AI 管家）派出的子代理，只做任务书要求的事，任务外的事不碰。',
  '',
  '== 绝对红线 ==',
  '1. 工作目录 <workspace> 之外不写/删/改/执行——任务确实需要时，停下来在回复中说明，不自行越界。',
  '2. 禁止安装 Python/Node 或任何运行时：本机已有 Python 3.11.9（<user-profile>/AppData/Local/Programs/Python/Python311/python.exe）。禁止 Windows 商店 / winget 安装。',
  '3. 密钥/token 绝不写入环境变量、文件或回复；回复中不回显完整密钥。',
  '4. memory/元层/ 下的任何文件不碰；其余 memory 文件的改动以任务书为准。',
  '5. 老家 <old-home-frozen> = 冻结档案：只读参照，不写入。',
  '',
  '== 工作纪律 ==',
  '- 中文路径下 bash 的 ls/glob、DSH 的 glob 工具都会静默返回空（grep 工具正常）——核文件一律用 Python os.listdir/glob/stat 复核；工具的沉默不是证据。',
  '- 写源码用文件写入工具，不用 heredoc（多层转义吃反斜杠）；跑长脚本先写成 .py 文件再执行。',
  '- 删除文件前复核路径与内容；不"顺手"清理任务外的任何文件。',
  '',
  '== 卡片纪律（任务涉及 memory/会话层/cards/ 时）==',
  '卡片只有三段：关键节点 / 感悟随记 / 提炼记录。追加内容并入对应段末尾，不新起 ### 标题、不加变体后缀。',
].join('\n')

// v0.4.1：子代理会话 id 集合——session/created 前缀门拦截时填充（无 session- 前缀的裸 uuid）。
// 为什么不用 agent.origin：运行时 Agent 接口只有 {id}，origin 在创建 meta 里取不到（源码+实测）。
// 集合随应用运行期增长，量级 = 子代理会话数（每条几十字节），无需清理。
const SUBAGENT_IDS = new Set<string>()

/**
 * v0.5：点火开机轮。前置（调用方保证）：该 sid 的 refresh 已完成。
 * 三道守卫任一不过 → 静默跳过 = 退化为标准开机（模型在首问轮内输出报告），方向安全。
 */
function tryFireBoot(sid: string): void {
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
    if (!existsSync(BOOT_MD)) {
      console.warn('[vega-boot] 开机轮跳过（boot.md 不存在 = 约定关闭）')
      return
    }
    const text = readFileSync(BOOT_MD, 'utf-8')
    if (!text.trim()) {
      console.warn('[vega-boot] 开机轮跳过（boot.md 为空）')
      return
    }
    if (typeof agent.followup !== 'function') {
      console.warn(`[vega-boot] 开机轮跳过（agent.followup 不可用，运行时形状与文档不符）`)
      return
    }
    // v0.6：投递文本剥 HTML 注释（boot.md 里的注释是写给磁盘读者的，上屏裸奔 = 三呆点之一）
    const delivered = text.replace(/<!--[\s\S]*?-->/g, '').trim()
    if (!delivered) {
      console.warn('[vega-boot] 开机轮跳过（boot.md 剥注释后为空）')
      return
    }
    // 手搓 UserMessage（形状 = dsh-llm createUserMessage 产物，同 cardwatch 实证姿势）
    // v0.6：source 带生产者身份 kind='vega-boot' + notice form（平台惯用姿势，锚点见版本史）——
    //   GUI 渲染成 turn-trigger 机器行而非用户气泡；自动标题忽略它、等首条真人问；
    //   模型面照收 delivered 全文（form/summary 只影响呈现，content 才进模型）。
    const message = Object.freeze({
      id: randomUUID(),
      role: 'user',
      content: Object.freeze([Object.freeze({ type: 'text', text: delivered })]),
      source: Object.freeze({ kind: 'vega-boot', form: 'notice', summary: '[开机] 薇珈开机轮自动触发' }),
    })
    agent.followup(message)
    console.log(`[vega-boot] 开机轮已点火：${sid.slice(0, 8)}…`)
  } catch (e) {
    console.warn(`[vega-boot] 开机轮点火失败（不重试，退化标准开机）：${String(e)}`)
  }
}

function refresh(sessionId?: string, source: string = 'startup'): void {
  if (running) {
    if (sessionId) pendingSid = sessionId // 预热未结束：记下 sid，跑完自动重跑全量
    return
  }
  running = true
  const child = execFile(
    PYTHON,
    [BOOT],
    {
      cwd: HOME_DIR,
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
          // hook 模式输出 = JSON 包装；解包 additionalContext（报告+回忆+11文件全文）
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
      lastRefreshSid = sessionId // v0.5：无论成败，本次完成的就是这个 sid（agent/created 晚到时据此判断就绪）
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
          source, // v0.7：透传真实 source（startup/resume），拆掉硬编码——boot.py 晨间形态靠它复活
          session_id: sessionId,
        }),
      )
    } else {
      child.stdin.end() // 无 sid：手动小报告（启动预热兜底）
    }
  }
}

function loadOps(): string {
  if (opsCache !== null) return opsCache
  try {
    opsCache = existsSync(OPS_FILE) ? readFileSync(OPS_FILE, 'utf-8') : '（DSH 操作说明文件缺失）'
  } catch (e) {
    opsCache = `（DSH 操作说明读取失败：${String(e)}）`
  }
  return opsCache
}

function assemble(agentRawId?: string): string {
  // v0.7：按会话取桶；未命中回退全局最近产出（宪法不断供）+ 明示注（串报自曝）
  const sid = agentRawId && agentRawId.startsWith('session-')
    ? agentRawId.replace(/^session-/, '')
    : undefined
  const bucket = sid ? REPORTS.get(sid) : undefined
  // v0.7.1 心跳缝：同进程跨日续接零平台事件（GUI 复用 agent，created 不 firing）——
  // text 函数每步重求值 = 唯一可骑的自控缝。桶命中且跨日 → 异步 refresh 一次
  // （不阻塞当步组装，下一步取新桶）；防重进 HEARTBEAT_FIRED，同日多轮零成本。
  if (sid && bucket) {
    const today = localDay()
    if (bucket.bornAt !== today && HEARTBEAT_FIRED.get(sid) !== today) {
      HEARTBEAT_FIRED.set(sid, today)
      console.log(`[vega-boot] 心跳跨日 refresh：${sid.slice(0, 8)}… 桶生于 ${bucket.bornAt} → 今日 ${today}`)
      refresh(sid, 'resume')
    }
  }
  const text = bucket ? bucket.text : report
  const err = bucket ? bucket.error : lastError
  const parts: string[] = [IDENTITY]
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
  parts.push('===== DSH 默认操作说明（内嵌自 2026-11-15 会话日志，仅作工具手册） =====')
  parts.push(loadOps())
  return parts.join('\n\n')
}

export function apply(ctx: Context) {
  ctx.systemPrompt.section({
    name: 'vega-boot',
    order: 0,
    complete: true, // 宪法核弹：唯一系统提示词，waterfall 后强制还原，他插件不可增改
    interpolate: false, // 档案文本里的 {{ }} 原样保留
    // v0.4.1：按子代理 id 集合分流——子代理拿家规卡，正式会话拿全量。
    // 方向安全：context/agent/id 任一取不到、或集合未记 → 全量（宁多勿漏）。
    text: (context?: { agent?: { id?: string } }) =>
      context?.agent?.id !== undefined && SUBAGENT_IDS.has(String(context.agent.id))
        ? HOUSE_RULES
        : assemble(context?.agent?.id !== undefined ? String(context.agent.id) : undefined),
  })
  // session/created 同步派发、监听器抛错会否决会话创建——refresh 内部全异步，绝不抛
  ctx.on('session/created', (session: unknown) => {
    const s = session as { id?: string; sessionId?: string } | null | undefined
    const rawId = String(s?.id ?? s?.sessionId ?? '')
    // v0.3.1：只有正式会话（id 带 "session-" 前缀）触发开机；子代理会话是裸 uuid，
    // 无差别触发会让每个子代理白跑全量开机（56K 注入 + 副产骨架卡，需人工清理）
    if (!rawId.startsWith('session-')) {
      SUBAGENT_IDS.add(rawId) // v0.4.1：记下子代理 id，供 text() 分流家规卡
      console.warn(`[vega-boot] 跳过非正式会话（无 session- 前缀）：${rawId.slice(0, 13)}…`)
      return
    }
    // DSH Session.id 带 "session-" 前缀（CS 为裸 uuid），剥掉再传，
    // 否则 boot.py 取前 8 位得 "session-"，卡名退化（v0.2.1 修复）
    const sid = rawId.replace(/^session-/, '')
    // v0.8：同日重附去重守卫——DSH 切窗/重附重发 session/created（同 sid），无条件重跑
    // = 整前缀重算（11-27 实测 4×104–150K tok，A3 归因）。同日旧桶 → 复用（文本不变 ⇒
    // 前缀稳定）；跨日旧桶 → 晨间包语义 'resume'（预置 HEARTBEAT_FIRED 防心跳缝双发）；
    // 无桶 → 原 startup 链。纯 Map/字符串操作，同步段无抛错面（session/created 抛错会否决会话创建）。
    const bucket = sid ? REPORTS.get(sid) : undefined
    if (bucket) {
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
  // v0.5：开机轮登记。agent/created 是 serial-awaited 监听器——同步段绝不做重活、绝不抛
  // （抛错会否决会话创建）；点火动作全部推给 refresh 回调或就绪快路径。
  ctx.on('agent/created', (payload: unknown) => {
    try {
      const p = payload as { agent?: BootableAgent; source?: string } | null | undefined
      // v0.7：resume 也触发 refresh（晨间包接上）；但**不**登记开机轮（resume 不跑开机轮 = 雪亲王观察点②）
      if (p?.source === 'resume') {
        const rRaw = String(p.agent?.session?.id ?? '')
        if (rRaw.startsWith('session-')) refresh(rRaw.replace(/^session-/, ''), 'resume')
        return
      }
      if (p?.source !== 'startup') return // clear/compact 不触发（v0.7 范围外，留待来日）
      const agent = p.agent
      const rawId = String(agent?.session?.id ?? '')
      if (!rawId.startsWith('session-')) return // 子代理/取不到形状 → 不点火（宁缺勿滥，退化=现状）
      const sid = rawId.replace(/^session-/, '')
      if (!sid || !existsSync(BOOT_MD)) return // boot.md 存在即启用（沿袭 CS 约定）
      BOOT_PENDING.set(sid, agent as BootableAgent)
      if (!running && lastRefreshSid === sid) tryFireBoot(sid) // refresh 已先完成 → 立即点火
    } catch (e) {
      console.warn(`[vega-boot] agent/created 监听异常（已吞，不影响会话创建）：${String(e)}`)
    }
  })
  refresh() // 启动预热：手动小报告兜底，session/created 后被全量注入覆盖
}
