/**
 * vega-session-purge — DSH 会话完全删除（回收站可还原）· HOST 半边
 *
 * 统一删除入口（v0.2.0 起，雪亲王 2026-11-17 拍板整合 @hualiong/dsh-session-delete）：
 *   - 对话侧：vega_session_purge 工具（list / delete / resync）——严格纪律：
 *     只删 archived / orphan，忙碌拒绝，在册未归档拒绝（提示先归档）
 *   - GUI 侧：侧边栏会话菜单「删除会话」→ 确认弹窗 → HTTP 路由 /__vega/session/purge
 *     ——人在环上逐个确认 + 回收站兜底，故允许删「在册未归档」；忙碌仍拒绝
 *   两条入口共用同一删除核心 purgeCore（一套语义：移入回收站，绝不 rm）
 *
 * 数据模型（2026-11-16 实测 v44.7.0）：
 *   会话本体   ~/.dsh/sessions/<workspace-slug>/<session-id>/session.v4.jsonl.zstd
 *   列表与归档 ~/.dsh/storages/workspace.json（tables.workspaces.*.sessionIds + global.archivedSessionIds/pinnedSessionIds）
 *   投影缓存   ~/.dsh/storages/session_projcache/sessions/<session-id>.json（派生缓存）
 *
 * 删除核心（每个受害者，子代理在前、父会话在后）：
 *   0. 护栏：忙碌（官方 workspace/session-activity 瀑布缝）→ 拒绝；agent 侧另有
 *      DSH_SESSION_ID 自删拒绝 + archived/orphan 白名单
 *   1. flush + detachEntered 让 store 持有的会话先退出——防「复活」：不 detach 的话
 *      周期 flush 会把日志重新写回磁盘（吸收自 hualiong retireLiveSession）
 *   2. 数据目录移入回收站 ~/.dsh/vega-session-trash/<时间戳>-<id>/（同盘 rename，
 *      失败降级 copy+rm；transcript 是记忆回滚三恢复源之一，必须留后悔药）
 *   3. projcache：优先经 storageDomain('session_projcache') 删行（内存/磁盘一致，
 *      周期 flush 不会重新发布旧行——吸收自 hualiong stripProjCache），文件再移回收站
 *   4. 官方 registry API 摘名单：detachSession → unarchiveSession → unpinSession
 *      （双拼写变体幂等调用；零 workspace.json 文件手术）
 *   5. manifest.json 还原说明书（根会话的 manifest 记级联清单）
 *   6. 广播官方 api-session/removed（Client 侧边栏立即移除行）
 *   级联：子代理后代经 sessionQuery.listSessions 的 parentSession 链解析
 *   （只认 origin=subagent；吸收自 hualiong descendantSessionIds）
 *
 * 范式继承：不 import @deepseek-ai 包（本地 bundle 解析不到 asar）；工具定义手搓
 * 字面量；可选服务（webServer/storageDomain/sessionQuery）一律 ctx.get / ctx.inject
 * 防御式读取。链路设计参考 @hualiong/dsh-session-delete（MIT, (c) hualiong）：
 * HTTP 路由安全门（同源 + JSON content-type + 1MB body 上限）、级联、防复活、
 * id 双拼写归一；删除语义为薇珈自有（回收站可还原，非直删）。
 *
 * 版本史：
 *   0.3.0  restore：回收站还原（vega_session_purge action=list_trash/restore）——
 *          按 manifest 把 data-<slug>/ 与 projcache 搬回原位、原归档的重挂归档名单；
 *          护栏：活跃会话拒、目标路径已存在拒（不覆盖）、manifest 缺报错。
 *          restoreCore 路径可注入（沙盒碰假目录不碰真回收站）。tool-only，无 GUI 按钮
 *   0.2.0  整合 hualiong：GUI 侧栏菜单+确认弹窗（client.js）、HTTP 路由、级联删
 *          子代理后代、flush+detach 防复活、storageDomain 一致性删 projcache、
 *          id 双拼写归一；hualiong 插件随之卸载（雪亲王「能整合的就整合，要优雅」）
 *   0.1.3  resync 清单源改回收站 manifest（权威）——store 不持有冷会话，留作兜底
 *   0.1.2  修「侧边栏残留」：删除后广播官方 api-session/removed
 *   0.1.1  判活改官方 session-activity 瀑布缝（store 持有判活会误判归档会话）
 *   0.1.0  首版（2026-11-16，雪亲王「先帮我整个可以完全删除归档会话的插件」）
 * 回滚：plugin_manager remove_bundle；已删会话可从 vega-session-trash 手动还原。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, cpSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

export const name = 'vega-session-purge'
export const inject = ['tools', 'workspaceRegistry', 'sessions']

const DSH_HOME = process.env.DSH_HOME || join(homedir(), '.dsh')
const SESSIONS_ROOT = join(DSH_HOME, 'sessions')
const WORKSPACE_JSON = join(DSH_HOME, 'storages', 'workspace.json')
const PROJCACHE_DIR = join(DSH_HOME, 'storages', 'session_projcache', 'sessions')
const TRASH_ROOT = join(DSH_HOME, 'vega-session-trash')

// 会话 id 是不透明字符串，但删除路径要把它拼进文件系统路径——只放行安全单段。
const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/
const UUID_RE = /^(session-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** id 在各存储里有两种拼写（裸 uuid / session- 前缀），返回全部唯一拼写。 */
function idVariants(id) {
  const variants = new Set([id])
  if (id.startsWith('session-')) variants.add(id.slice('session-'.length))
  else if (UUID_RE.test(id)) variants.add(`session-${id}`)
  return [...variants]
}

/** 归一到裸形式——两个独立存储只在这个形式上联得起来。 */
function normId(id) {
  return typeof id === 'string' && id.startsWith('session-') ? id.slice(8) : id
}

/** 扫 sessions/<slug>/<id> 目录，返回 [{id, slug, dir, bytes, mtime}]。 */
function scanSessionDirs() {
  const out = []
  if (!existsSync(SESSIONS_ROOT)) return out
  for (const slug of readdirSync(SESSIONS_ROOT)) {
    const slugDir = join(SESSIONS_ROOT, slug)
    let entries
    try { entries = readdirSync(slugDir) } catch { continue }
    for (const id of entries) {
      const dir = join(slugDir, id)
      let st
      try { st = statSync(dir) } catch { continue }
      if (!st.isDirectory()) continue
      let bytes = 0
      let mtime = st.mtimeMs
      try {
        for (const f of readdirSync(dir)) {
          const fst = statSync(join(dir, f))
          if (fst.isFile()) { bytes += fst.size; if (fst.mtimeMs > mtime) mtime = fst.mtimeMs }
        }
      } catch { /* 目录读不全也照样列出 */ }
      out.push({ id, slug, dir, bytes, mtime: new Date(mtime).toISOString() })
    }
  }
  return out
}

function readWorkspaceJson() {
  try {
    return JSON.parse(readFileSync(WORKSPACE_JSON, 'utf8'))
  } catch {
    return null
  }
}

function tableIds(wsj) {
  const ids = new Set()
  const tables = (wsj && wsj.tables && wsj.tables.workspaces) || {}
  for (const ws of Object.values(tables)) {
    for (const id of ws.sessionIds || []) ids.add(normId(id))
  }
  return ids
}

/**
 * 回收站还原核心（v0.3.0）。单受害者目录粒度：读 manifest → 搬回 data-<slug>/ 与
 * projcache → 原归档的重挂归档名单 → 清 manifest 与空目录。
 * 路径与判定全部可注入（opts.sessionsRoot / projcacheDir / isLive / rearchive），
 * 默认落到真实路径——沙盒因此能碰假目录而不碰真回收站。
 * 护栏顺序：manifest 缺 → error；活跃 → refused；目标已存在 → refused（不覆盖）。
 */
async function restoreCore(trashDir, opts = {}) {
  const sessionsRoot = opts.sessionsRoot || SESSIONS_ROOT
  const projcacheDir = opts.projcacheDir || PROJCACHE_DIR
  const isLive = opts.isLive || (async () => false)
  const rearchive = opts.rearchive || (async () => false)
  const manifestPath = join(trashDir, 'manifest.json')
  if (!existsSync(manifestPath)) {
    return { status: 'error', reason: `manifest 缺失：${trashDir}` }
  }
  let manifest
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch (e) {
    return { status: 'error', reason: `manifest 解析失败：${String(e && e.message || e).slice(0, 200)}` }
  }
  const sid = normId(manifest.sessionId || '')
  if (!sid) return { status: 'error', reason: 'manifest 无 sessionId' }
  if (await isLive(sid)) {
    return { status: 'refused', reason: `会话 ${sid} 活跃——先停掉它的工作再还原` }
  }
  const moved = []
  for (const entry of readdirSync(trashDir)) {
    if (entry === 'manifest.json') continue
    if (entry.startsWith('data-')) {
      const slug = entry.slice('data-'.length)
      const dst = join(sessionsRoot, slug, sid)
      if (existsSync(dst)) {
        return { status: 'refused', reason: `目标已存在（不覆盖）：${dst}；已搬回的部分：${moved.join(', ') || '无'}` }
      }
    } else if (entry.startsWith('projcache')) {
      const variant = entry === 'projcache.json' ? sid : entry.slice('projcache-'.length, -'.json'.length)
      const dst = join(projcacheDir, `${variant}.json`)
      if (existsSync(dst)) {
        return { status: 'refused', reason: `目标已存在（不覆盖）：${dst}；已搬回的部分：${moved.join(', ') || '无'}` }
      }
    }
  }
  // 冲突检查全过才动手搬
  for (const entry of readdirSync(trashDir)) {
    if (entry === 'manifest.json') continue
    if (entry.startsWith('data-')) {
      const slug = entry.slice('data-'.length)
      const dst = join(sessionsRoot, slug, sid)
      mkdirSync(join(sessionsRoot, slug), { recursive: true })
      renameSync(join(trashDir, entry), dst)
      moved.push(dst)
    } else if (entry.startsWith('projcache')) {
      const variant = entry === 'projcache.json' ? sid : entry.slice('projcache-'.length, -'.json'.length)
      const dst = join(projcacheDir, `${variant}.json`)
      mkdirSync(projcacheDir, { recursive: true })
      renameSync(join(trashDir, entry), dst)
      moved.push(dst)
    }
  }
  let rearchived = false
  if (manifest.kind === 'archived') rearchived = await rearchive(sid)
  try { rmSync(manifestPath) } catch { /* 留着也不影响还原结果 */ }
  try {
    if (readdirSync(trashDir).length === 0) rmSync(trashDir, { recursive: true, force: true })
  } catch { /* 空目录清理失败无害 */ }
  return { status: 'restored', sessionId: manifest.sessionId, kind: manifest.kind, moved, rearchived }
}

/** 回收站盘点：全部 manifest 的结构化清单（还原的入口索引）。 */
function listTrash(trashRoot = TRASH_ROOT) {
  const out = []
  if (!existsSync(trashRoot)) return out
  for (const entry of readdirSync(trashRoot)) {
    const dir = join(trashRoot, entry)
    const mp = join(dir, 'manifest.json')
    if (!existsSync(mp)) continue
    try {
      const m = JSON.parse(readFileSync(mp, 'utf8'))
      out.push({
        trash: entry,
        sessionId: m.sessionId ?? null,
        root: m.root || m.sessionId || null,
        kind: m.kind ?? null,
        source: m.source ?? null,        // 老 manifest 无此字段——undefined 过不了 DSH 无损 JSON 校验
        deletedAt: m.deletedAt ?? null,
        cascade: Array.isArray(m.cascade) ? m.cascade.length : 0,
      })
    } catch { /* 残缺 manifest 跳过 */ }
  }
  return out.sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
}

/** 按根会话 id 找全其级联的回收站目录（root 或 cascade 含该 id）。 */
function findTrashDirs(rootId, trashRoot = TRASH_ROOT) {
  const n = normId(rootId)
  return listTrash(trashRoot)
    .filter((e) => normId(e.root) === n || normId(e.sessionId) === n)
    .map((e) => join(trashRoot, e.trash))
}

export { restoreCore, listTrash, findTrashDirs }

/** 官方删除事件（session-controller 对 session/disposed 的同款转发）：侧边栏行立即消失。 */
function broadcastRemoval(c, id) {
  for (const variant of idVariants(id)) {
    try { c.emit('api-session/removed', variant) } catch { /* 无转发面：下次全量刷新收敛 */ }
  }
}

export function apply(ctx) {
  /** 官方活性缝（dsh-workspace archiveSession 同款）：非空 = 有活在跑。 */
  const activityOf = async (id) => {
    for (const variant of idVariants(id)) {
      try {
        const activity = await ctx.waterfall('workspace/session-activity', { sessionId: variant }, () => Promise.resolve([]))
        if (Array.isArray(activity) && activity.length > 0) return activity
      } catch { /* 无瀑布面：视为不忙，继续下一拼写 */ }
    }
    return []
  }
  const isSelf = (id) => {
    const envSid = process.env.DSH_SESSION_ID
    return Boolean(envSid && (envSid === id || normId(envSid) === normId(id)))
  }
  const isLive = async (id) => isSelf(id) || (await activityOf(id)).length > 0

  /** 分类：archived / orphan / protected（活跃或在册未归档）。归一拼写比较。 */
  async function classify() {
    const wsj = readWorkspaceJson()
    const archived = new Set(((wsj && wsj.global && wsj.global.archivedSessionIds) || []).map(normId))
    const pinned = new Set(((wsj && wsj.global && wsj.global.pinnedSessionIds) || []).map(normId))
    const inTable = tableIds(wsj)
    const dirs = scanSessionDirs()
    const seen = new Set()
    const rows = { archived: [], orphan: [], protected: [] }
    for (const d of dirs) {
      const n = normId(d.id)
      seen.add(n)
      const row = { id: d.id, slug: d.slug, bytes: d.bytes, mtime: d.mtime, pinned: pinned.has(n) }
      if (await isLive(d.id)) rows.protected.push({ ...row, reason: '活跃会话（有工作在跑）' })
      else if (archived.has(n)) rows.archived.push(row)
      else if (inTable.has(n)) rows.protected.push({ ...row, reason: '在册且未归档——先在 GUI 归档再删（或走 GUI 侧栏菜单删除）' })
      else rows.orphan.push({ ...row, reason: '不在任何名单（子代理残留/失所会话）' })
    }
    // 归档区里有名单但目录已不在磁盘的（半删除状态）也列出来，便于清名单
    for (const id of archived) {
      if (!seen.has(id)) rows.archived.push({ id, slug: null, bytes: 0, mtime: null, pinned: pinned.has(id), note: '数据目录已不在，仅剩名单项' })
    }
    return { ...rows, wsj_available: wsj !== null }
  }

  /**
   * 子代理后代闭包：经 sessionQuery 自身记录解析 parentSession 链（不扫盘、不解压日志）。
   * 只认 origin=subagent——parentSession 是与 fork 共用的血缘字段，别的关系不归删除管。
   * 双侧归一拼写再联（header id 与 parentSession 的拼写取决于会话怎么建的）。
   */
  async function descendantIds(sessionId) {
    const sq = ctx.get('sessionQuery')
    if (!sq || typeof sq.listSessions !== 'function') return []
    let records = []
    try { records = await sq.listSessions() } catch { return [] }
    const byParent = new Map()
    for (const r of records) {
      const parent = r && r.header && r.header.parentSession
      if (!parent || r.header.origin !== 'subagent') continue
      const key = normId(parent)
      const kids = byParent.get(key) ?? []
      kids.push(r.header.id)
      byParent.set(key, kids)
    }
    const root = normId(sessionId)
    const out = new Set()
    const queue = [sessionId]
    while (queue.length > 0) {
      const parent = queue.pop()
      for (const child of byParent.get(normId(parent)) ?? []) {
        if (normId(child) === root || out.has(child)) continue // 血缘存在环；根永不重入队
        out.add(child)
        queue.push(child)
      }
    }
    return [...out]
  }

  /**
   * store 持有的会话先退出：flush 让 dispose 无待写项，detachEntered 走 store 自己的
   * 拆卸路径。不做这步，周期 flush 会把日志重新写回磁盘（会话「复活」）。
   */
  async function retireLiveSession(id) {
    const sessions = ctx.get('sessions')
    if (!sessions || typeof sessions.get !== 'function' || !sessions.store) return false
    let detached = false
    for (const variant of idVariants(id)) {
      try {
        const session = sessions.get(variant)
        if (session && typeof sessions.flush === 'function') await sessions.flush(session)
      } catch { /* 删除继续，日志反正会被移走 */ }
      let entry
      try { entry = sessions.store.get(variant) } catch { entry = undefined }
      if (entry === undefined) continue
      try {
        if (typeof sessions.detachEntered === 'function') {
          sessions.detachEntered(entry)
          detached = true
        }
      } catch { /* 忽略 */ }
    }
    return detached
  }

  /** 经打开的 storageDomain 删投影缓存行——周期 flush 就不会再发布旧行。 */
  async function stripProjCacheDomain(id) {
    const sd = ctx.get('storageDomain')
    const proj = sd && typeof sd.get === 'function' ? sd.get('session_projcache') : null
    if (!proj || typeof proj.table !== 'function') return false
    let removed = false
    try {
      const sessions = proj.table('sessions')
      for (const variant of idVariants(id)) {
        if (await sessions.delete(variant)) removed = true
      }
    } catch { /* unit 未开或无表：没得清 */ }
    return removed
  }

  /** 官方 registry 摘名单（幂等；双拼写各调一遍）。 */
  async function stripRegistry(id) {
    const reg = ctx.get('workspaceRegistry')
    if (!reg) return false
    let removed = false
    try {
      for (const workspace of reg.list()) {
        const has = (workspace.sessionIds || []).some(sid => normId(sid) === normId(id))
        if (!has) continue
        for (const variant of idVariants(id)) {
          try { await workspace.detachSession(variant); removed = true } catch { /* 单条失败不堵其他 */ }
        }
      }
      for (const variant of idVariants(id)) {
        try {
          if ((reg.archivedSessionIds || []).includes(variant)) { await reg.unarchiveSession(variant); removed = true }
        } catch { /* 单条失败不堵其他 */ }
        try {
          if ((reg.pinnedSessionIds || []).includes(variant)) { await reg.unpinSession(variant); removed = true }
        } catch { /* 同上 */ }
      }
    } catch { /* registry 未开：没有持久记账可清 */ }
    return removed
  }

  /** 单个受害者 → 回收站。返回 {trashDir, moved} 或抛错。 */
  function moveOneToTrash(id, stamp, meta) {
    const trashDir = join(TRASH_ROOT, `${stamp}-${normId(id)}`)
    const moved = []
    mkdirSync(trashDir, { recursive: true })
    // 1) 数据目录（按归一拼写匹配全部 slug 下的目录）
    const n = normId(id)
    const dataDirs = scanSessionDirs().filter(d => normId(d.id) === n)
    for (const d of dataDirs) {
      const dst = join(trashDir, `data-${d.slug}`)
      try { renameSync(d.dir, dst) } catch { cpSync(d.dir, dst, { recursive: true }); rmSync(d.dir, { recursive: true, force: true }) }
      moved.push(d.dir)
    }
    // 2) projcache 文件（双拼写都找）
    for (const variant of idVariants(id)) {
      const pc = join(PROJCACHE_DIR, `${variant}.json`)
      if (existsSync(pc)) {
        try {
          renameSync(pc, join(trashDir, moved.some(m => m.endsWith('projcache.json')) ? `projcache-${variant}.json` : 'projcache.json'))
          moved.push(pc)
        } catch { /* 移不动留给 domain 删行兜底 */ }
      }
    }
    // 3) manifest：还原说明书
    writeFileSync(join(trashDir, 'manifest.json'), JSON.stringify({
      sessionId: id,
      deletedAt: new Date().toISOString(),
      ...meta,
      movedFrom: moved,
      restore_hint: 'data-<slug>/ 内容放回 ~/.dsh/sessions/<slug>/<id>/，projcache*.json 放回 storages/session_projcache/sessions/<id>.json；名单项需重新归档或在 GUI 重开会话',
    }, null, 2), 'utf8')
    return { trashDir, moved }
  }

  /**
   * 统一删除核心。source='agent'（工具，严格白名单）| 'gui'（侧栏菜单，人确认+回收站兜底）。
   * 返回 {status: 'deleted'|'refused'|'partial'|'error', ...}
   */
  async function purgeCore(rootId, source) {
    if (typeof rootId !== 'string' || !SAFE_ID_RE.test(rootId)) {
      return { id: rootId, status: 'refused', reason: `非法会话 id：${rootId}` }
    }
    // 级联清单：子代理后代在前、根会话在后
    const kids = await descendantIds(rootId)
    const victims = []
    const seenN = new Set()
    for (const id of [...kids, rootId]) {
      if (!SAFE_ID_RE.test(id)) return { id: rootId, status: 'refused', reason: `后代 id 非法，整树拒删：${id}` }
      if (seenN.has(normId(id))) continue
      seenN.add(normId(id))
      victims.push(id)
    }
    // 护栏（写盘前全部过完）
    if (source === 'agent') {
      for (const id of victims) {
        if (isSelf(id)) return { id: rootId, status: 'refused', reason: '拒绝删除调用方自己的会话' }
      }
    }
    for (const id of victims) {
      const act = await activityOf(id)
      if (act.length > 0) {
        const kinds = act.map(a => a && a.kind).filter(Boolean).join(', ')
        return { id: rootId, status: 'refused', reason: `会话 ${id} 忙碌（${kinds || 'active'}）——先停掉它的工作再删${id === rootId ? '' : '（它是待删会话的子代理）'}` }
      }
    }
    let kind = source === 'gui' ? 'gui' : undefined
    if (source === 'agent') {
      const cls = await classify()
      const n = normId(rootId)
      const inArchived = cls.archived.some(r => normId(r.id) === n)
      const inOrphan = cls.orphan.some(r => normId(r.id) === n)
      if (!inArchived && !inOrphan) {
        const prot = cls.protected.find(r => normId(r.id) === n)
        return { id: rootId, status: 'refused', reason: prot ? prot.reason : '未知会话（不在归档区、不在磁盘、不在名单）' }
      }
      kind = inArchived ? 'archived' : 'orphan'
    }
    // 执行
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const removed = []
    const trashDirs = []
    let detached = 0
    try {
      for (const id of victims) {
        await retireLiveSession(id)
        const projGone = await stripProjCacheDomain(id)
        const meta = {
          kind: id === rootId ? (kind || 'gui') : 'subagent-descendant',
          root: rootId,
          cascade: victims,
          source,
          projcache_domain_removed: projGone,
        }
        const { trashDir, moved } = moveOneToTrash(id, stamp, meta)
        const regGone = await stripRegistry(id)
        if (moved.length > 0 || projGone || regGone) {
          removed.push(id)
          trashDirs.push(trashDir)
          if (regGone) detached++
        } else {
          // 什么也没移走：不留空壳回收站目录
          try { rmSync(trashDir, { recursive: true, force: true }) } catch { /* 忽略 */ }
        }
      }
    } catch (e) {
      // 级联中途失败：已删的照实广播、照实报告，不假装没发生
      for (const id of removed) broadcastRemoval(ctx, id)
      return {
        id: rootId, status: removed.length > 0 ? 'partial' : 'error',
        reason: String((e && e.message) || e), removed, trash: trashDirs,
      }
    }
    if (removed.length === 0) {
      return { id: rootId, status: 'error', reason: `会话不存在或无数据可删：${rootId}` }
    }
    for (const id of removed) broadcastRemoval(ctx, id)
    return {
      id: rootId, status: 'deleted', kind: kind || 'gui',
      removed, cascade_count: removed.length, trash: trashDirs, workspaces_touched: detached,
    }
  }


  /** 回收站全部 manifest 里的 sessionId（= 历史删除的权威清单）。 */
  function trashedIds() {
    const ids = []
    try {
      if (!existsSync(TRASH_ROOT)) return ids
      for (const entry of readdirSync(TRASH_ROOT)) {
        try {
          const m = JSON.parse(readFileSync(join(TRASH_ROOT, entry, 'manifest.json'), 'utf8'))
          if (m && typeof m.sessionId === 'string') ids.push(m.sessionId)
        } catch { /* 残缺 manifest 跳过 */ }
      }
    } catch { /* 回收站不可读则空清单 */ }
    return ids
  }

  /**
   * resync：对"数据已删但 Client 侧边栏快照仍残留"的会话补发 api-session/removed。
   * 清单来源 = 回收站 manifest（权威）∪ store 中磁盘无本体者（兜底）。
   * 护栏：磁盘上又有本体的（已还原）与活跃会话跳过。
   */
  async function resync() {
    const onDisk = new Set(scanSessionDirs().map(d => normId(d.id)))
    const emitted = []
    const candidates = new Set(trashedIds())
    try {
      const sessions = ctx.get('sessions')
      const list = sessions && typeof sessions.list === 'function' ? sessions.list() : []
      for (const s of list) {
        if (s && s.id && !onDisk.has(normId(s.id))) candidates.add(s.id)
      }
    } catch { /* store 不可用则只用回收站清单 */ }
    for (const id of candidates) {
      if (onDisk.has(normId(id))) continue   // 已还原/仍存在 → 不发
      if (await isLive(id)) continue         // 活跃 → 不发
      broadcastRemoval(ctx, id)
      emitted.push(id)
    }
    return { emitted, candidate_count: candidates.size }
  }

  // --- HTTP 路由（GUI 半边专用）-------------------------------------------------
  // 路由在 Remote 授权层之外，自我设门：JSON content-type 逼跨站调用者走 CORS 预检
  //（本路由从不应答预检），Origin 不匹配直接拒。（范式来自 hualiong，MIT）

  const MAX_BODY_BYTES = 1 << 20

  function sendJson(res, status, obj) {
    const body = JSON.stringify(obj)
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(body),
    })
    res.end(body)
  }

  function isJsonRequest(req) {
    return String(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')
  }

  function isSameOrigin(req) {
    const origin = req.headers.origin
    if (origin === undefined) return true
    try {
      const url = new URL(origin)
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return true
      return url.host === req.headers.host
    } catch {
      return true // 不透明 origin（file://、webview）：content-type 规则仍然生效
    }
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      let data = ''
      let settled = false
      const fail = (error) => {
        if (settled) return
        settled = true
        reject(error)
      }
      req.on('data', (chunk) => {
        if (settled) return
        data += chunk
        if (data.length > MAX_BODY_BYTES) {
          fail(Object.assign(new Error('body too large'), { code: 'BODY_TOO_LARGE' }))
          req.destroy()
        }
      })
      req.on('end', () => { if (!settled) { settled = true; resolve(data) } })
      req.on('error', (error) => fail(error))
      req.on('aborted', () => fail(Object.assign(new Error('aborted'), { code: 'BODY_ABORTED' })))
      req.on('close', () => fail(Object.assign(new Error('request closed before body end'), { code: 'BODY_ABORTED' })))
    })
  }

  ctx.inject(['webServer'], (sub) => {
    sub.webServer.register({
      kind: 'exact',
      path: '/__vega/session/purge',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'method not allowed' })
          return
        }
        if (!isJsonRequest(req) || !isSameOrigin(req)) {
          sendJson(res, 403, { error: 'forbidden' })
          return
        }
        let args = {}
        try {
          const body = await readBody(req)
          if (body) args = JSON.parse(body)
        } catch (e) {
          if (e instanceof Error && e.code === 'BODY_TOO_LARGE') {
            sendJson(res, 413, { error: 'body too large' })
            return
          }
          sendJson(res, 400, { error: 'bad json body' })
          return
        }
        const sessionId = String(args.sessionId ?? '').trim()
        if (!sessionId) {
          sendJson(res, 400, { error: 'sessionId required' })
          return
        }
        const result = await purgeCore(sessionId, 'gui')
        if (result.status === 'deleted') {
          sendJson(res, 200, { ok: true, removed: result.removed, trash: result.trash })
        } else if (result.status === 'refused') {
          sendJson(res, 409, { error: result.reason })
        } else if (result.status === 'partial') {
          sendJson(res, 200, { ok: true, partial: true, removed: result.removed, error: result.reason })
        } else {
          sendJson(res, 500, { error: result.reason })
        }
      },
    })
  })

  // --- Agent 工具 ----------------------------------------------------------------

  ctx.tools.register({
    name: 'vega_session_purge',
    description:
      '列出并完全删除 DSH 会话（GUI 只能归档）。action=list：返回三类——archived（已归档，可删）、'
      + 'orphan（不在任何名单的残留目录，如子代理会话，可删）、protected（活跃或在册未归档，拒绝删除及原因）。'
      + 'action=delete + session_ids：删除指定会话 = 数据移入回收站 ~/.dsh/vega-session-trash/（可还原）'
      + '并经官方 API 从工作区列表与归档名单摘除，随后广播 api-session/removed 使侧边栏立即移除该行；'
      + '父会话会级联带走其全部子代理后代。'
      + 'action=resync：对历史上已删数据但侧边栏仍残留的会话补发移除广播（免重启清侧边栏）。'
      + 'action=list_trash：回收站盘点（trash 目录名/会话 id/类型/删除时间/级联数）。'
      + 'action=restore + session_ids：按回收站 manifest 把会话数据与 projcache 搬回原位'
      + '（原归档的重挂归档名单）；护栏：活跃会话拒、目标路径已存在拒（不覆盖）、manifest 缺报错；'
      + '级联删除的整树会一并还原。还原后侧边栏可能需刷新才显示。'
      + '注意：会话 transcript 是记忆操作的恢复源之一，删除前必须向用户逐条确认要删哪些；'
      + '回收站清空才是真删除。绝不用于活跃会话。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: { type: 'string', enum: ['list', 'delete', 'resync', 'list_trash', 'restore'], description: 'list = 只读盘点；delete = 删除 session_ids 指定的会话；resync = 补发侧边栏移除广播；list_trash = 回收站盘点；restore = 还原 session_ids 指定的会话（从回收站）' },
        session_ids: { type: 'array', items: { type: 'string' }, description: 'action=delete 必填：完整会话 id 列表（来自 list 结果）；action=restore 必填：要还原的会话 id（来自 list_trash 结果）' },
      },
      required: ['action'],
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          action: { type: 'string' },
          archived: { type: 'array' },
          orphan: { type: 'array' },
          protected: { type: 'array' },
          results: { type: 'array' },
          message: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args) {
      if (args.action === 'list') {
        const cls = await classify()
        return { action: 'list', ...cls }
      }
      if (args.action === 'delete') {
        const ids = Array.isArray(args.session_ids) ? args.session_ids.filter(x => typeof x === 'string' && x.length >= 8) : []
        if (!ids.length) return { action: 'delete', results: [], message: 'session_ids 为空或非法，未做任何操作' }
        if (ids.length > 50) return { action: 'delete', results: [], message: '单次最多 50 个，防止误操作扩大化' }
        const results = []
        for (const id of ids) results.push(await purgeCore(id, 'agent'))
        return { action: 'delete', results }
      }
      if (args.action === 'resync') {
        const r = await resync()
        return { action: 'resync', ...r }
      }
      if (args.action === 'list_trash') {
        return { action: 'list_trash', entries: listTrash() }
      }
      if (args.action === 'restore') {
        const ids = Array.isArray(args.session_ids) ? args.session_ids.filter(x => typeof x === 'string' && x.length >= 8) : []
        if (!ids.length) return { action: 'restore', results: [], message: 'session_ids 为空或非法，未做任何操作' }
        const results = []
        for (const id of ids) {
          const dirs = findTrashDirs(id)
          if (!dirs.length) {
            results.push({ id, status: 'error', reason: `回收站无该会话记录（先 list_trash 确认 trash 目录名与 id）` })
            continue
          }
          for (const d of dirs) {
            results.push(await restoreCore(d, {
              isLive,
              rearchive: async (sid) => {
                const reg = ctx.get('workspaceRegistry')
                if (!reg || typeof reg.list !== 'function') return false
                let done = false
                try {
                  for (const ws of reg.list()) {
                    if (ws && typeof ws.archiveSession === 'function') {
                      for (const variant of idVariants(sid)) {
                        try { await ws.archiveSession(variant); done = true; break } catch { /* 试下一拼写/工作区 */ }
                      }
                    }
                  }
                } catch { /* registry 不可用：数据已还原，名单挂不上如实报 */ }
                return done
              },
            }))
          }
        }
        return { action: 'restore', results }
      }
      return { action: String(args.action), message: '未知 action' }
    },
  })
}
