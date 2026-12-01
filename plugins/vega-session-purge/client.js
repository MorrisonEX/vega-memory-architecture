// vega-session-purge: CLIENT 半边（v0.2.0，整合自 @hualiong/dsh-session-delete 的
// 槽位注入范式，MIT, (c) hualiong——文案与删除语义为薇珈自有：移入回收站，可还原）。
//
// 侧边栏会话行 "..." 菜单 →「删除会话」→ 确认弹窗（shell.overlay）→ POST host 路由
// /__vega/session/purge → 成功后应用官方 sessions.handleSessionRemoved 使侧栏就地更新；
// 删的是当前会话时按官方归档同款收尾（clearMain 回空会话页）。
window.__ModuleLoader__.load({
  id: '@local/vega-session-purge',
  factory: (require) => {
    const React = require('react')
    const { useCallback, useState } = React
    const { createSnapshotStore } = require('@deepseek-ai/dsh-client-store')
    const {
      Button,
      IconTrashOutlineRegular,
      MenuItemButton,
      Modal,
    } = require('@deepseek-ai/dsh-client-ui-primitives')

    const ITEM_SLOT = 'sidebar.workspaces.session.menu.item'
    const ROW_ID = 'vega-session-purge'
    const OVERLAY_SLOT = 'shell.overlay'
    const DIALOG_ID = 'vega-session-purge-dialog'
    const NS = 'vega-session-purge'

    // --- locale ------------------------------------------------------------------

    const zhDict = {
      'menu.delete': '删除会话',
      'dialog.title': '删除会话',
      'dialog.cancel': '取消',
      'dialog.confirm': '移入回收站',
      'dialog.deleting': '正在移入回收站…',
      'dialog.untitled': '未命名会话',
      'dialog.session': '会话：',
      'dialog.sessionId': '序列号：',
      'dialog.deleteDesc': '该会话（含其全部子代理会话）的日志与缓存将移入回收站 ~/.dsh/vega-session-trash/，之后可从回收站还原；清空回收站才是彻底删除。',
      'dialog.runningWarn': '⚠ 会话正在运行',
      'dialog.runningDesc': '该会话（或其子代理）仍有工作在跑，会被拒绝删除——请先停掉它的工作。',
      'dialog.failed': '删除失败',
    }

    const enDict = {
      'menu.delete': 'Delete session',
      'dialog.title': 'Delete session',
      'dialog.cancel': 'Cancel',
      'dialog.confirm': 'Move to trash',
      'dialog.deleting': 'Moving to trash…',
      'dialog.untitled': 'Untitled session',
      'dialog.session': 'Session: ',
      'dialog.sessionId': 'Session ID: ',
      'dialog.deleteDesc': 'The session log and cache (including all of its subagent sessions) will be moved to the trash dir ~/.dsh/vega-session-trash/ and can be restored from there; emptying the trash is the real deletion.',
      'dialog.runningWarn': '⚠ Session is running',
      'dialog.runningDesc': 'This session (or one of its subagents) still has work running and will be refused — stop its work first.',
      'dialog.failed': 'Delete failed',
    }

    const metaStyle = {
      color: 'var(--dsw-alias-label-secondary, #8a8a8e)',
      fontSize: 13,
      lineHeight: '20px',
      margin: '0 0 10px',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    }

    const warnStyle = {
      color: 'var(--dsw-alias-state-warn-primary, #f5a524)',
      fontSize: 13,
      lineHeight: '20px',
      margin: '0 0 10px',
    }

    const errStyle = {
      color: 'var(--dsw-alias-state-error-primary, #e5484d)',
      fontSize: 12,
      lineHeight: '16px',
      marginTop: 8,
    }

    const statusStyle = {
      color: 'var(--dsw-alias-label-secondary, #8a8a8e)',
      fontSize: 12,
      lineHeight: '16px',
      marginTop: 8,
    }

    // --- host 调用 ----------------------------------------------------------------

    function purgeViaHost(sessionId) {
      return fetch('/__vega/session/purge', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      }).then(async (res) => {
        let data = {}
        try { data = await res.json() } catch { /* 空 body 按 {} 读 */ }
        if (!res.ok || !data.ok) throw new Error(data.error || `delete failed (HTTP ${res.status})`)
        return Array.isArray(data.removed) ? data.removed : [sessionId]
      })
    }

    function apply(ctx) {
      const sessions = ctx.get('sessions')
      const uiWorkspace = ctx.get('uiWorkspace')
      const t = ctx.locale.bind(NS)

      // 唯一的删除请求席位：菜单项写入，弹窗观察并清空。进行中/报错状态随请求消亡。
      const deleteRequest = createSnapshotStore(null)
      const requestDelete = (sessionId) => deleteRequest.set({ sessionId })
      const settleDelete = () => deleteRequest.set(null)

      const deleteSession = async (sessionId) => {
        // 「当前会话」= 主视图持有，与 SessionTree / uiWorkspace 同一信号；趁行还在先读
        const wasCurrent = (sessions.list.getSnapshot().byId[sessionId]?.retainedBy.mainView ?? 0) > 0
        const removed = await purgeViaHost(sessionId)
        for (const id of removed) sessions.handleSessionRemoved(id)
        // 官方归档就是这个收尾：释放 mainView 引用与持久化选中，Conversation 回落到无会话
        if (wasCurrent) uiWorkspace.clearMain()
      }

      ctx.effect(() => ctx.locale.register(NS, { zh: zhDict, en: enDict }))

      const menuInjected = () => ({ requestDelete })
      const dialogInjected = () => ({
        hooks: { deleteRequest },
        sessions,
        deleteSession,
        settleDelete,
      })

      ctx.slots.inject(ITEM_SLOT, () => ctx.slots.register({
        name: ITEM_SLOT,
        id: ROW_ID,
        order: 900,
        locale: NS,
        inject: menuInjected,
      }, DeleteSessionMenuItem))
      ctx.slots.inject(OVERLAY_SLOT, () => ctx.slots.register({
        name: OVERLAY_SLOT,
        id: DIALOG_ID,
        order: 100,
        locale: NS,
        inject: dialogInjected,
      }, DeleteSessionDialog))
    }

    // --- 菜单项 --------------------------------------------------------------------

    function DeleteSessionMenuItem({ sessionId, useMenuOpenState, requestDelete, t }) {
      const [, setMenuOpen] = useMenuOpenState()
      return React.createElement(MenuItemButton, {
        danger: true,
        icon: React.createElement(IconTrashOutlineRegular, { size: 14 }),
        onSelect: () => {
          setMenuOpen(false)
          requestDelete(sessionId)
        },
      }, t('menu.delete'))
    }

    // --- 确认弹窗 -------------------------------------------------------------------

    function DeleteSessionDialog({ useDeleteRequest, sessions, deleteSession, settleDelete, t }) {
      const request = useDeleteRequest((pending) => pending)
      if (request === null) return null
      return React.createElement(DeleteConfirmForm, {
        key: request.sessionId,
        request,
        sessions,
        deleteSession,
        onSettle: settleDelete,
        t,
      })
    }

    function DeleteConfirmForm({ request, sessions, deleteSession, onSettle, t }) {
      const summary = sessions.list.getSnapshot().byId[request.sessionId]
      const name = summary?.title || summary?.displayTitle || t('dialog.untitled')
      const running = summary?.running === true
      const [deleting, setDeleting] = useState(false)
      const [error, setError] = useState(null)

      const close = useCallback(() => {
        if (deleting) return
        onSettle()
      }, [deleting, onSettle])

      const confirm = useCallback(() => {
        setDeleting(true)
        setError(null)
        deleteSession(request.sessionId).then(() => {
          setDeleting(false)
          onSettle()
        }).catch((reason) => {
          setDeleting(false)
          setError(reason instanceof Error ? reason.message : String(reason))
        })
      }, [deleteSession, onSettle, request.sessionId])

      const description = running ? t('dialog.runningDesc') : t('dialog.deleteDesc')

      return React.createElement(Modal, {
        open: true,
        onClose: close,
        title: t('dialog.title'),
        closeLabel: t('dialog.cancel'),
        description,
        footer: [
          React.createElement(Button, {
            key: 'cancel',
            variant: 'outline',
            disabled: deleting,
            onClick: close,
          }, t('dialog.cancel')),
          React.createElement(Button, {
            key: 'confirm',
            variant: 'primary',
            disabled: deleting,
            onClick: confirm,
          }, deleting ? t('dialog.deleting') : t('dialog.confirm')),
        ],
      }, [
        React.createElement('div', { key: 'meta', style: metaStyle },
          t('dialog.session'), name,
          React.createElement(React.Fragment, null,
            React.createElement('br'),
            t('dialog.sessionId'), request.sessionId)),
        running ? React.createElement('div', { key: 'warn', style: warnStyle }, t('dialog.runningWarn')) : null,
        deleting ? React.createElement('div', { key: 'busy', style: statusStyle }, t('dialog.deleting')) : null,
        error ? React.createElement('div', { key: 'err', role: 'alert', style: errStyle }, `${t('dialog.failed')}: ${error}`) : null,
      ])
    }

    return { apply, inject: ['slots', 'sessions', 'locale', 'uiWorkspace'] }
  },
})
