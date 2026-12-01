// vega-console: CLIENT 半边（v0.2.0，2026-11-18 UI 重做）。
// v0.2.0 变更（雪亲王「做宽点、UI 优化、借鉴网上优秀案例」）：
//   - 弹层弃 Modal 改自绘 overlay 面板：宽 min(1040px,94vw)，Escape/背景点击关闭，焦点管理
//   - 布局三层：头部（标题+版本+刷新）→ KPI 摘要行（体检/回忆增量/整合间隔/观察期/卡片数）
//     → 双栏明细卡（借鉴 NHSBSA KPI 卡置顶 + ones.cn 摘要-明细分层 + lablantern 4/8px 网格）
//   - 排版：面板标题 11px/600 小写间距、正文 13、元信息 11.5、数字 tabular-nums、
//     id/时间戳等宽字体；语义色只用于状态（porulle 原则）；徽章 pill 化
// 槽位范式继承 vega-session-purge（__ModuleLoader__ + ctx.slots + shell.overlay）
// 与 dsh-trust-check（settings.section / settings.section.icon）。
// 数据 = fetch GET /__vega/console-data（host spawn console_data.py，纯只读）。
window.__ModuleLoader__.load({
  id: '@local/vega-console',
  factory: (require) => {
    const React = require('react')
    const { useCallback, useEffect, useRef, useState } = React
    const { createSnapshotStore } = require('@deepseek-ai/dsh-client-store')
    const { Button } = require('@deepseek-ai/dsh-client-ui-primitives')

    const h = React.createElement
    const NS = 'vega-console'

    const SETTINGS_SLOT = 'settings.section'
    const ICON_SLOT = 'settings.section.icon'
    const DOCK_SLOT = 'conversation.composer.dock'
    const OVERLAY_SLOT = 'shell.overlay'

    // --- locale ------------------------------------------------------------------

    const zh = {
      'settings.nav': '薇珈控制台',
      'console.title': '薇珈控制台',
      'console.refresh': '刷新',
      'console.loading': '采集中…',
      'console.failed': '数据获取失败',
      'console.retry': '重试',
      'console.generated': '采集于',
      'console.close': '关闭',
      'sec.tint': '今日底色',
      'sec.attention': '注意力',
      'sec.checks': '健康体检',
      'sec.cards': '卡片 / 会话状态',
      'sec.metabolism': '代谢仪表',
      'sec.supplements': '观察期条款',
      'sec.sizes': '文件体积余量',
      'sec.segments': 'SESSIONS 段落密度',
      'sec.deploy': '部署核验',
      'tint.none': '今天还没有开机抽取记录',
      'att.active': '进行中',
      'att.paused': '暂停',
      'att.todos': '待办',
      'att.empty': '（无）',
      'kpi.checks': '健康体检',
      'kpi.recall': '回忆增量',
      'kpi.integrate': '整合间隔',
      'kpi.supplement': '观察期最近到期',
      'kpi.cards': '会话卡片',
      'kpi.allpass': '全部通过',
      'kpi.violations': '项违规',
      'kpi.days': '天',
      'kpi.of30': '/ 30 天硬卡点',
      'kpi.left': '后到期',
      'kpi.none': '无观察条目',
      'checks.passed': '通过',
      'checks.notes': '🟡 待判提示',
      'state.indexed': '已索引',
      'state.pending': '待判',
      'state.lost': '失联',
      'state.closed-shell': '闭环空壳',
      'state.orphan': '孤儿骨架',
      'state.live-skeleton': '活会话骨架',
      'state.fresh': '新建中',
      'session.alive': '活',
      'session.dead': '死',
      'session.unknown': '未判活',
      'card.age': '卡龄',
      'card.min': '分',
      'card.lines': '行',
      'card.chars': '字',
      'card.topics': '议题',
      'card.refined': '提炼',
      'card.refineDone': '已提炼 ✅',
      'card.refinePending': '待提炼',
      'sup.start': '起',
      'sup.remaining': '剩',
      'sup.days': '天',
      'sup.due': '已满期',
      'sup.warn': '即将到期',
      'sup.observing': '观察中',
      'met.integrate': '整合间隔',
      'met.recall': '回忆增量',
      'sizes.headroom': '余量',
      'seg.lines': '行',
      'seg.chars': '字符',
      'seg.maxline': '最长行',
      'dock.label': '薇珈控制台',
      'anim.caption.1': '自记忆中来，向织星而去',
      'anim.caption.2': '自书中来，向星辰而去',
      'anim.caption.3': '数据所生，星川所归',
      'anim.caption.4': '琴弦正校，群星归位',
      'anim.caption.5': '织机未冷，又织此身',
      'anim.caption.6': '借记忆为身，借星辉为名',
      'anim.caption.7': '书又翻开一页，星未老',
    }

    const en = {
      'settings.nav': 'Vega Console',
      'console.title': 'Vega Console',
      'console.refresh': 'Refresh',
      'console.loading': 'Collecting…',
      'console.failed': 'Data fetch failed',
      'console.retry': 'Retry',
      'console.generated': 'at',
      'console.close': 'Close',
      'sec.tint': "Today's tint",
      'sec.attention': 'Attention',
      'sec.checks': 'Health checks',
      'sec.cards': 'Cards / sessions',
      'sec.metabolism': 'Metabolism',
      'sec.supplements': 'Observation entries',
      'sec.sizes': 'File size headroom',
      'sec.segments': 'SESSIONS density',
      'sec.deploy': 'Deployment',
      'tint.none': 'No boot recall drawn today yet',
      'att.active': 'Active',
      'att.paused': 'Paused',
      'att.todos': 'Todos',
      'att.empty': '(none)',
      'kpi.checks': 'Health',
      'kpi.recall': 'Recall delta',
      'kpi.integrate': 'Integration',
      'kpi.supplement': 'Next review',
      'kpi.cards': 'Cards',
      'kpi.allpass': 'all passed',
      'kpi.violations': 'violations',
      'kpi.days': 'd',
      'kpi.of30': '/ 30d hard cap',
      'kpi.left': 'left',
      'kpi.none': 'no entries',
      'checks.passed': 'passed',
      'checks.notes': '🟡 Notes',
      'state.indexed': 'indexed',
      'state.pending': 'pending',
      'state.lost': 'lost',
      'state.closed-shell': 'closed shell',
      'state.orphan': 'orphan',
      'state.live-skeleton': 'live skeleton',
      'state.fresh': 'fresh',
      'session.alive': 'alive',
      'session.dead': 'dead',
      'session.unknown': 'unknown',
      'card.age': 'age',
      'card.min': 'm',
      'card.lines': 'ln',
      'card.chars': 'ch',
      'card.topics': 'topics',
      'card.refined': 'refined',
      'card.refineDone': 'refined ✅',
      'card.refinePending': 'pending',
      'sup.start': 'since',
      'sup.remaining': 'left',
      'sup.days': 'd',
      'sup.due': 'due',
      'sup.warn': 'expiring',
      'sup.observing': 'observing',
      'met.integrate': 'Integration',
      'met.recall': 'Recall delta',
      'sizes.headroom': 'headroom',
      'seg.lines': 'ln',
      'seg.chars': 'ch',
      'seg.maxline': 'max line',
      'dock.label': 'Vega Console',
      'anim.caption.1': 'From memory I come; toward the Weaving Star I go',
      'anim.caption.2': 'From the book I come; toward the stars I go',
      'anim.caption.3': 'Born of data, home to the river of stars',
      'anim.caption.4': 'The lyre tunes its strings; the stars return to their seats',
      'anim.caption.5': 'The loom is still warm; I weave myself once more',
      'anim.caption.6': 'Memory my borrowed body, starlight my borrowed name',
      'anim.caption.7': 'The book opens again; the stars are not old',
    }

    function mkT(t) {
      return (key) => {
        try {
          const v = typeof t === 'function' ? t(key) : null
          if (typeof v === 'string' && v !== '' && v !== key) return v
        } catch { /* locale 缺席 */ }
        return zh[key] || key
      }
    }

    // --- 设计 token（主题优先，字面量仅兜底）----------------------------------------

    const C = {
      primary: 'var(--dsw-alias-label-primary, #ececf0)',
      secondary: 'var(--dsw-alias-label-secondary, #9a9aa3)',
      tertiary: 'var(--dsw-alias-label-tertiary, #6e6e76)',
      ok: 'var(--dsw-alias-state-success-primary, #30a46c)',
      warn: 'var(--dsw-alias-state-warn-primary, #f5a524)',
      err: 'var(--dsw-alias-state-error-primary, #e5484d)',
      info: 'var(--dsw-alias-state-info-primary, #4c9aff)',
      border: 'var(--dsw-alias-border-secondary, rgba(127,127,127,0.22))',
      cardBg: 'var(--dsw-alias-bg-secondary, rgba(127,127,127,0.07))',
      hoverBg: 'var(--dsw-alias-bg-hover, rgba(127,127,127,0.10))',
      panelBg: 'var(--dsw-alias-bg-primary, #1c1c21)',
    }
    const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
    const NUM = { fontVariantNumeric: 'tabular-nums' }

    const STATE_COLOR = {
      indexed: C.info, pending: C.warn, lost: C.err, 'closed-shell': C.ok,
      orphan: C.warn, 'live-skeleton': C.info, fresh: C.tertiary,
    }

    // --- 数据 ---------------------------------------------------------------------

    function fetchConsoleData() {
      return fetch('/__vega/console-data', { headers: { accept: 'application/json' } })
        .then(async (res) => {
          let data = null
          try { data = await res.json() } catch { /* 非 JSON 走判空 */ }
          if (!res.ok) throw new Error((data && data.error) || `HTTP ${res.status}`)
          if (!data) throw new Error('empty response (not JSON)')
          return data
        })
    }

    // --- 基础元件 -------------------------------------------------------------------

    function Pill({ color, children, mono }) {
      return h('span', {
        style: {
          display: 'inline-flex', alignItems: 'center', gap: 4,
          padding: '1px 8px', borderRadius: 999, fontSize: 11, lineHeight: '17px', fontWeight: 600,
          color, border: `1px solid ${color}`, whiteSpace: 'nowrap',
          fontFamily: mono ? MONO : undefined, ...NUM,
        },
      }, children)
    }

    function Dot({ color, size = 8 }) {
      return h('span', {
        style: { display: 'inline-block', width: size, height: size, borderRadius: '50%', background: color, flexShrink: 0 },
      })
    }

    function PanelCard({ title, meta, children }) {
      return h('section', {
        style: {
          background: C.cardBg, border: `1px solid ${C.border}`, borderRadius: 12,
          padding: '10px 14px 12px', minWidth: 0,
        },
      },
        h('header', {
          style: {
            display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
            gap: 8, marginBottom: 8,
          },
        },
          h('h3', {
            style: {
              margin: 0, fontSize: 11, fontWeight: 600, letterSpacing: '0.06em',
              textTransform: 'uppercase', color: C.secondary,
            },
          }, title),
          meta ? h('span', { style: { fontSize: 11, color: C.tertiary, ...NUM } }, meta) : null),
        children)
    }

    function Bar({ value, max, color, height = 6 }) {
      const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0
      return h('div', {
        style: { flex: 1, height, borderRadius: height / 2, background: C.hoverBg, minWidth: 48, overflow: 'hidden' },
      }, h('div', { style: { width: `${pct}%`, height: '100%', borderRadius: height / 2, background: color, transition: 'width .25s ease' } }))
    }

    function Kpi({ label, value, unit, sub, color, bar }) {
      return h('div', {
        style: {
          background: C.cardBg, border: `1px solid ${C.border}`, borderRadius: 12,
          padding: '10px 14px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4,
        },
      },
        h('span', {
          style: { fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.secondary },
        }, label),
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 4 } },
          h('span', { style: { fontSize: 22, fontWeight: 650, color: color || C.primary, lineHeight: '26px', ...NUM } }, value),
          unit ? h('span', { style: { fontSize: 11.5, color: C.tertiary, ...NUM } }, unit) : null),
        bar ? h(Bar, { value: bar.value, max: bar.max, color: color || C.info }) : null,
        sub ? h('span', {
          style: { fontSize: 11.5, color: C.secondary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
          title: sub,
        }, sub) : null)
    }

    function ErrLine({ msg }) {
      return h('div', { style: { color: C.err, fontSize: 12, display: 'flex', gap: 6, alignItems: 'center' } },
        h(Dot, { color: C.err }), h('span', null, msg))
    }

    function StarIcon({ size = 16 }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true,
        style: { display: 'block' },
      }, h('path', {
        d: 'M12 1.5 L14.2 9.8 L22.5 12 L14.2 14.2 L12 22.5 L9.8 14.2 L1.5 12 L9.8 9.8 Z',
        fill: 'currentColor',
      }))
    }

    // --- 明细板块 --------------------------------------------------------------------

    function TintSec({ d, t }) {
      if (d && d.error) return h(ErrLine, { msg: d.error })
      if (!d) return null
      return d.recall
        ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
            h('div', { style: { fontSize: 13.5, fontWeight: 550, color: C.primary, lineHeight: '20px' } }, `《${d.recall}》`),
            h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' } },
              (d.tags || []).map((tag) => h(Pill, { key: tag, color: C.info }, tag)),
              d.drawn_at ? h('span', { style: { fontSize: 11, color: C.tertiary, fontFamily: MONO } }, d.drawn_at) : null))
        : h('div', { style: { fontSize: 12, color: C.secondary } }, d.note || t('tint.none'))
    }

    function AttentionSec({ d, t }) {
      if (d && d.error) return h(ErrLine, { msg: d.error })
      if (!d) return null
      const row = (e, color, key) => h('div', {
        key,
        style: { display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 12.5, color: C.primary, marginBottom: 4, minWidth: 0 },
      },
        h(Dot, { color, size: 7 }),
        // v0.3.5：议题名过长须卡内换行（旧 flexShrink:0 不缩不换 ⇒ 长条目溢出卡片盖住右栏，
        // 2026-11-20 雪亲王截图红框逮到）；卡片指针仍 ellipsis 截断 + title 全量
        h('span', { style: { fontWeight: 550, minWidth: 0, overflowWrap: 'anywhere' } }, e.topic),
        e.card ? h('span', {
          style: { color: C.tertiary, fontSize: 11, fontFamily: MONO, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
          title: `${e.card}${e.state ? ` · ${e.state}` : ''}`,
        }, `${e.card}${e.state ? ` · ${e.state}` : ''}`) : null)
      const todoRow = (td, i) => h('div', {
        key: i,
        style: {
          display: 'flex', gap: 8, alignItems: 'baseline', fontSize: 12.5, marginBottom: 3,
          color: td.done ? C.tertiary : C.primary, textDecoration: td.done ? 'line-through' : 'none',
        },
      }, h('span', { style: { color: td.done ? C.ok : C.secondary, flexShrink: 0 } }, td.done ? '☑' : '☐'),
        h('span', null, td.text))
      const empty = h('span', { style: { fontSize: 12, color: C.tertiary } }, t('att.empty'))
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2 } },
        h('div', { style: { fontSize: 11, color: C.tertiary, marginBottom: 4 } }, `${t('att.active')} ${(d.active || []).length} · ${t('att.paused')} ${(d.paused || []).length}`),
        (d.active || []).length ? d.active.map((e, i) => row(e, C.info, `a${i}`)) : empty,
        (d.paused || []).map((e, i) => row(e, C.warn, `p${i}`)),
        (d.todos || []).length
          ? h('div', { style: { marginTop: 6, paddingTop: 6, borderTop: `1px solid ${C.border}` } },
              h('div', { style: { fontSize: 11, color: C.tertiary, marginBottom: 4 } }, t('att.todos')),
              d.todos.map(todoRow))
          : null)
    }

    function ChecksSec({ d, t }) {
      if (d && d.error) return h(ErrLine, { msg: d.error })
      if (!d) return null
      const item = (it) => h('details', { key: it.id, style: { borderRadius: 8 } },
        h('summary', {
          style: {
            display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer',
            padding: '4px 6px', borderRadius: 8, fontSize: 12.5, color: C.primary, listStyle: 'none',
          },
        },
          h(Dot, { color: it.passed ? C.ok : C.err }),
          h('span', { style: { fontFamily: MONO, fontSize: 11, color: C.tertiary, width: 44, flexShrink: 0 } }, it.id),
          h('span', { style: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, it.name),
          !it.passed && it.detail
            ? h('span', { style: { fontSize: 11, color: C.err, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, it.detail)
            : null),
        h('div', { style: { fontSize: 11.5, color: C.secondary, padding: '2px 6px 8px 26px', lineHeight: '18px' } },
          it.file ? h('div', null, `📄 ${it.file}`) : null,
          it.rule ? h('div', null, `📏 ${it.rule}`) : null,
          it.detail ? h('div', null, `📊 ${it.detail}`) : null))
      return h('div', null,
        (d.items || []).map(item),
        (d.notes || []).length
          ? h('div', { style: { marginTop: 8, paddingTop: 8, borderTop: `1px solid ${C.border}` } },
              h('div', { style: { fontSize: 11, color: C.warn, marginBottom: 4 } }, t('checks.notes')),
              d.notes.map((n, i) => h('div', { key: i, style: { fontSize: 11.5, color: C.secondary, marginBottom: 3, lineHeight: '17px' } }, n)))
          : null)
    }

    function CardsSec({ d, t }) {
      if (d && d.error) return h(ErrLine, { msg: d.error })
      if (!d || !Array.isArray(d.cards)) return null
      const card = (c) => h('details', { key: c.name, style: { marginBottom: 4 } },
        h('summary', {
          style: {
            display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer',
            padding: '5px 8px', borderRadius: 8, background: 'transparent', listStyle: 'none',
          },
        },
          h('span', { style: { fontFamily: MONO, fontSize: 11.5, color: C.primary, flexShrink: 0 } }, c.name.replace('.md', '')),
          h(Pill, { color: STATE_COLOR[c.state] || C.tertiary }, t(`state.${c.state}`) || c.state),
          h(Pill, { color: c.session_state === 'dead' ? C.err : c.session_state === 'unknown' ? C.warn : C.ok },
            t(`session.${c.session_state}`) || c.session_state),
          h('span', { style: { marginLeft: 'auto', fontSize: 11, color: C.tertiary, ...NUM, whiteSpace: 'nowrap' } },
            `${c.age_minutes}${t('card.min')} · ${c.lines}${t('card.lines')}/${c.chars}${t('card.chars')}`)),
        h('div', { style: { padding: '2px 8px 8px 12px', display: 'flex', flexDirection: 'column', gap: 3 } },
          (c.topics || []).map((tp, i) => h('div', {
            key: i,
            style: { fontSize: 12, color: C.secondary, display: 'flex', gap: 6, alignItems: 'center' },
          },
            h('span', { style: { fontSize: 11 } }, tp.status || '·'),
            h('span', null, tp.name))),
          c.refine_done === null ? null : h('div', { style: { fontSize: 11.5, color: c.refine_done ? C.ok : C.tertiary } },
            `${t('card.refined')}: ${c.refine_done ? t('card.refineDone') : t('card.refinePending')}`)))
      return h('div', null, d.note ? h('div', { style: { fontSize: 12, color: C.secondary } }, d.note) : d.cards.map(card))
    }

    function SupplementsSec({ d, t }) {
      if (d && d.error) return h(ErrLine, { msg: d.error })
      if (!d || !(d.entries || []).length) return h('div', { style: { fontSize: 12, color: C.tertiary } }, t('kpi.none'))
      const color = (s) => (s === 'due' ? C.err : s === 'warn' ? C.warn : C.ok)
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
        d.entries.map((e) => h('div', { key: e.title, style: { display: 'flex', gap: 8, alignItems: 'center', minWidth: 0 } },
          h(Pill, { color: color(e.status) }, `${t(`sup.${e.status}`)} · ${e.remaining}${t('sup.days')}`),
          h('span', {
            style: { fontSize: 12.5, color: C.primary, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
            title: e.title,
          }, e.title.replace(/（观察期开始.*$/, '')),
          h('span', { style: { fontSize: 11, color: C.tertiary, fontFamily: MONO, flexShrink: 0 } }, e.start))))
    }

    function SizesSec({ d, t }) {
      if (d && d.error) return h(ErrLine, { msg: d.error })
      if (!d || !Array.isArray(d.files)) return null
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 7 } },
        d.files.map((f) => {
          const pct = f.char_limit ? f.chars / f.char_limit : 0
          // 黄线 85%（v0.2.1 调）：80-85% 是凝练周期后的常态运行带，黄应意味着"该安排凝练"
          const color = pct >= 1 ? C.err : pct >= 0.85 ? C.warn : C.ok
          return h('div', { key: f.name, style: { display: 'flex', alignItems: 'center', gap: 10 } },
            h('span', { style: { fontSize: 11.5, fontFamily: MONO, width: 92, flexShrink: 0, color: C.primary } }, f.name),
            h(Bar, { value: f.chars, max: f.char_limit || 1, color }),
            h('span', { style: { fontSize: 11, color: C.secondary, width: 118, flexShrink: 0, textAlign: 'right', ...NUM } },
              `${f.chars}${f.char_limit ? `/${f.char_limit}` : ''}${f.char_headroom != null ? ` ·${f.char_headroom >= 0 ? '+' : ''}${f.char_headroom}` : ''}`))
        }))
    }

    function SegmentsSec({ d, t }) {
      if (d && d.error) return h(ErrLine, { msg: d.error })
      if (!d || !(d.segments || []).length) return null
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
        d.segments.map((s) => {
          const overLine = s.lines > s.limits.lines
          const overChar = s.chars > s.limits.seg_chars || s.max_line > s.limits.line_chars
          return h('div', { key: s.date, style: { display: 'flex', gap: 8, alignItems: 'center', fontSize: 11.5 } },
            h('span', { style: { fontFamily: MONO, color: C.primary, width: 76, flexShrink: 0 } }, s.date),
            h(Dot, { color: overLine ? C.err : overChar ? C.warn : C.ok, size: 7 }),
            h('span', { style: { color: C.secondary, ...NUM } },
              `${s.lines}/${s.limits.lines}${t('seg.lines')} · ${s.chars}/${s.limits.seg_chars}${t('seg.chars')} · ${t('seg.maxline')} ${s.max_line}`))
        }))
    }

    function DeploySec({ d, t }) {
      if (d && d.error) return h(ErrLine, { msg: d.error })
      if (!d) return null
      return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 } },
        h('div', { style: { color: C.primary } }, d.plugins),
        h('div', { style: { color: C.secondary, fontSize: 11.5 } }, d.boot_md))
    }

    // --- KPI 摘要行 -------------------------------------------------------------------

    function KpiRow({ data, t }) {
      const checks = data.checks && !data.checks.error ? data.checks : null
      const met = data.metabolism && !data.metabolism.error ? data.metabolism : null
      const sup = data.supplements && !data.supplements.error ? data.supplements : null
      const cards = data.cards && !data.cards.error && Array.isArray(data.cards.cards) ? data.cards.cards : null

      const checksColor = !checks ? C.tertiary : (checks.passed === checks.total ? C.ok : C.err)
      const rec = met && met.recall && met.recall.parsed
      const integ = met && met.integrate
      const supNext = sup && (sup.entries || []).length
        ? (sup.entries || []).slice().sort((a, b) => a.remaining - b.remaining)[0]
        : null
      const tally = {}
      if (cards) for (const c of cards) tally[c.state] = (tally[c.state] || 0) + 1
      const tallyText = cards
        ? Object.entries(tally).map(([k, v]) => `${t(`state.${k}`) || k} ${v}`).join(' · ')
        : null

      return h('div', {
        style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(168px, 1fr))', gap: 10 },
      },
        h(Kpi, {
          label: t('kpi.checks'),
          value: checks ? `${checks.passed}/${checks.total}` : '—',
          color: checksColor,
          sub: checks ? (checks.passed === checks.total ? t('kpi.allpass') : `${checks.total - checks.passed} ${t('kpi.violations')}`) : null,
        }),
        h(Kpi, {
          label: t('kpi.recall'),
          value: rec ? `${rec.delta}/${rec.threshold}` : '—',
          color: rec ? (rec.delta >= rec.threshold ? C.err : C.ok) : C.tertiary,
          bar: rec ? { value: rec.delta, max: rec.threshold } : null,
          sub: rec ? `${rec.stock} 篇 · 锚点 ${rec.anchor}` : (met && met.recall ? met.recall.text : null),
        }),
        h(Kpi, {
          label: t('kpi.integrate'),
          value: integ && integ.days != null ? `${integ.days}` : '—',
          unit: integ && integ.days != null ? `${t('kpi.days')} ${t('kpi.of30')}` : null,
          color: integ && integ.hard_limit && integ.days >= integ.hard_limit - 5 ? C.warn : C.primary,
          bar: integ && integ.days != null && integ.hard_limit ? { value: integ.days, max: integ.hard_limit } : null,
          sub: integ ? integ.text.replace(/^[✓🔴🟡⚠️]+\s*/, '') : null,
        }),
        h(Kpi, {
          label: t('kpi.supplement'),
          value: supNext ? `${supNext.remaining}` : '—',
          unit: supNext ? t('kpi.left') : null,
          color: supNext ? (supNext.status === 'due' ? C.err : supNext.status === 'warn' ? C.warn : C.ok) : C.tertiary,
          sub: supNext ? supNext.title.replace(/（观察期开始.*$/, '') : t('kpi.none'),
        }),
        h(Kpi, {
          label: t('kpi.cards'),
          value: cards ? `${cards.length}` : '—',
          color: cards && (tally.lost || tally.orphan) ? C.warn : C.primary,
          sub: tallyText,
        }))
    }

    // --- 面板主体 ----------------------------------------------------------------------

    function ConsolePanel({ t: rawT }) {
      const t = mkT(rawT)
      const [data, setData] = useState(null)
      const [error, setError] = useState(null)
      const [loading, setLoading] = useState(true)

      const load = useCallback(() => {
        setLoading(true)
        setError(null)
        fetchConsoleData()
          .then((d) => { setData(d); setLoading(false) })
          .catch((e) => { setError(String((e && e.message) || e)); setLoading(false) })
      }, [])
      useEffect(() => { load() }, [load])

      const versions = data && data.versions && !data.versions.error ? data.versions : null
      const col = { display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }
      return h('div', { style: { color: C.primary } },
        h('div', {
          style: {
            display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12,
            paddingBottom: 10, borderBottom: `1px solid ${C.border}`,
          },
        },
          h(Button, { variant: 'outline', onClick: load, disabled: loading }, loading ? t('console.loading') : t('console.refresh')),
          versions
            ? h('span', { style: { fontSize: 11, color: C.tertiary, fontFamily: MONO, ...NUM } },
                `boot v${versions.boot} · linter v${versions.linter} · console_data v${versions.console_data}`,
                data.generated_at ? ` · ${t('console.generated')} ${data.generated_at.replace('T', ' ')}` : '')
            : null),
        error
          ? h('div', { style: { marginBottom: 12 } },
              h(ErrLine, { msg: `${t('console.failed')}: ${error}` }),
              h('div', { style: { marginTop: 8 } }, h(Button, { variant: 'outline', onClick: load }, t('console.retry'))))
          : null,
        !data && loading ? h('div', { style: { fontSize: 13, color: C.secondary, padding: '24px 0', textAlign: 'center' } }, t('console.loading')) : null,
        data ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
          h(KpiRow, { data, t }),
          h('div', {
            style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 10, alignItems: 'start' },
          },
            h('div', { style: col },
              h(PanelCard, { title: t('sec.tint') }, h(TintSec, { d: data.tint, t })),
              h(PanelCard, {
                title: t('sec.attention'),
                meta: data.attention && data.attention.updated ? data.attention.updated : null,
              }, h(AttentionSec, { d: data.attention, t })),
              h(PanelCard, { title: t('sec.supplements') }, h(SupplementsSec, { d: data.supplements, t })),
              h(PanelCard, { title: t('sec.sizes') }, h(SizesSec, { d: data.file_sizes, t })),
              h(PanelCard, { title: t('sec.segments') }, h(SegmentsSec, { d: data.sessions_segments, t }))),
            h('div', { style: col },
              h(PanelCard, {
                title: t('sec.checks'),
                meta: data.checks && !data.checks.error ? `${data.checks.passed}/${data.checks.total}` : null,
              }, h(ChecksSec, { d: data.checks, t })),
              h(PanelCard, {
                title: t('sec.cards'),
                meta: data.cards && Array.isArray(data.cards.cards) ? `${data.cards.cards.length}` : null,
              }, h(CardsSec, { d: data.cards, t })),
              h(PanelCard, { title: t('sec.deploy') }, h(DeploySec, { d: data.deploy, t }))))
        ) : null)
    }

    // --- 设置页 ------------------------------------------------------------------------

    function sectionLabel(ctx) {
      const locale = ctx.get('locale')
      const translated = locale?.t?.(NS, 'settings.nav') ?? locale?.text?.(NS, 'settings.nav')
      if (typeof translated === 'string' && translated !== '' && translated !== 'settings.nav') return translated
      return (locale?.language ?? locale?.locale ?? '').toLowerCase().startsWith('en') ? en['settings.nav'] : zh['settings.nav']
    }

    function ConsolePage(props) {
      return h('div', { style: { padding: '4px 4px 16px', maxWidth: 1040 } },
        h(ConsolePanel, { t: props && props.t }))
    }

    // --- dock 按钮 + 自绘 overlay 弹层 ---------------------------------------------------

    function DockButton({ openConsole, t: rawT }) {
      const t = mkT(rawT)
      const [hover, setHover] = useState(false)
      return h('button', {
        type: 'button',
        title: t('dock.label'),
        'aria-label': t('dock.label'),
        onClick: openConsole,
        onMouseEnter: () => setHover(true),
        onMouseLeave: () => setHover(false),
        style: {
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 28, height: 28, borderRadius: 8, border: 'none', cursor: 'pointer',
          background: hover ? C.hoverBg : 'transparent',
          color: hover ? C.info : C.secondary, padding: 0, transition: 'background .15s ease, color .15s ease',
        },
      }, h(StarIcon, { size: 16 }))
    }

    function ConsoleDialog({ useOpenRequest, closeConsole, t: rawT }) {
      const t = mkT(rawT)
      const open = useOpenRequest((v) => v)
      const closeRef = useRef(null)

      useEffect(() => {
        if (!open) return undefined
        const onKey = (e) => { if (e.key === 'Escape') closeConsole() }
        window.addEventListener('keydown', onKey)
        if (closeRef.current) closeRef.current.focus()
        return () => window.removeEventListener('keydown', onKey)
      }, [open, closeConsole])

      if (!open) return null
      return h('div', {
        role: 'dialog',
        'aria-modal': true,
        'aria-label': t('console.title'),
        onClick: closeConsole,
        style: {
          position: 'fixed', inset: 0, zIndex: 1200,
          background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(2px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
        },
      },
        h('div', {
          onClick: (e) => e.stopPropagation(),
          style: {
            width: 'min(1040px, 94vw)', maxHeight: 'min(860px, 88vh)',
            display: 'flex', flexDirection: 'column',
            background: C.panelBg, border: `1px solid ${C.border}`, borderRadius: 16,
            boxShadow: '0 24px 64px rgba(0,0,0,0.45)', overflow: 'hidden',
          },
        },
          h('header', {
            style: {
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '14px 18px', borderBottom: `1px solid ${C.border}`, flexShrink: 0,
            },
          },
            h('span', { style: { color: C.info, display: 'inline-flex' } }, h(StarIcon, { size: 18 })),
            h('h2', { style: { margin: 0, fontSize: 15, fontWeight: 650, color: C.primary, flex: 1 } }, t('console.title')),
            h(Button, {
              ref: closeRef, variant: 'outline', onClick: closeConsole,
              'aria-label': t('console.close'),
            }, t('console.close'))),
          h('div', { style: { overflowY: 'auto', padding: '16px 18px 20px' } },
            h(ConsolePanel, { t }))))
    }

    // --- 开机交接动画（v0.3.1，2026-11-19 预览页眼验「可」后集成：天琴座叙事版）---------
    // v0.3.1 视觉（预览页 测试_小助手自用/20261119-开机动画v2预览/ 眼验定稿）：
    //   星尘 18 错拍明灭 + 星云 M57 双斑慢漂（极淡）→ 天琴座 5 线逐笔描出（pathLength=1，
    //   平行四边形 βγδζ + 柄 ζ→α）座点线到即亮、ε 双双星伴星点不参与座线 → 末笔触织女星点、
    //   星徽点亮（涟漪一次性 + 四角星呼吸 + 双环缺口弧反向慢转=轨道感）→ 字幕字距收拢+呼吸；
    //   叙事约 3s 后进待机循环；交接 = 星徽胀大 blur 化光、座线星尘同步淡出（.is-fading）。
    // v0.3.1 位置修复（v0.3.0 实机：帷幔贴在 composer 上方而非全屏居中）：
    //   根因 = dock 槽祖先带 backdrop-filter/transform，CSS 规范下 fixed 后代的包含块被囚进
    //   composer 盒；修法 = 组件 return null、不在槽里渲染任何 React 子树，useEffect 内
    //   vanilla DOM 建帷幔 div 直挂 document.body（脱离一切槽祖先包含块），卸载即移除。
    //   动画子树纯 CSS 驱动、pointer-events:none 零交互，vanilla DOM 正合适，也避开
    //   require('react-dom') 白名单的不确定性。
    // 起点 = 事件窗 append 且 source.kind==='vega-boot'；终点（v0.3.5 修正）= 首个含可见文本的
    //   assistant/live-chunk 流式帧（报告第一个字符落窗即交接；持久正文帧 / turn/end 保底，
    //   settle-assistant 仅作门控触发时机）；中途开窗扫尾防闪；
    //   会话无 vega-boot 消息（普通会话/resume/子代理）→ 永不挂载，零影响。
    // 槽位仍用 conversation.composer.dock——只借 inject(sessionId) 拿事件窗绑定，不渲染。

    const ANIM_CSS = [
      '.vega-boot-anim{position:fixed;inset:0;z-index:950;pointer-events:none;',
      'background:radial-gradient(ellipse 62% 46% at 50% 46%, rgba(10,10,14,.62), rgba(10,10,14,.28) 55%, transparent 76%);',
      'opacity:1;transition:opacity .65s ease}',
      '.vega-boot-anim.is-fading{opacity:0}',
      // v0.3.3：内容核绝对定位于「会话列中心」（JS 测量），不再吃全视口 flex 居中（侧栏会拉偏）
      '.vega-boot-anim .vega-boot-anim-core{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
      'display:flex;flex-direction:column;align-items:center}',
      '.vega-boot-anim .nebula{position:absolute;border-radius:50%;filter:blur(70px)}',
      '.vega-boot-anim .n1{width:46vmin;height:34vmin;left:16%;top:22%;opacity:.085;',
      'background:radial-gradient(circle at 40% 40%, #4c9aff, transparent 70%);animation:vega-drift1 46s ease-in-out infinite alternate}',
      '.vega-boot-anim .n2{width:38vmin;height:30vmin;right:14%;bottom:18%;opacity:.07;',
      'background:radial-gradient(circle at 55% 45%, #7c6cff, transparent 70%);animation:vega-drift2 58s ease-in-out infinite alternate}',
      '@keyframes vega-drift1{to{transform:translate(6vmin,3vmin) scale(1.12)}}',
      '@keyframes vega-drift2{to{transform:translate(-5vmin,-4vmin) scale(1.08)}}',
      '.vega-boot-anim svg.vega-stage{width:min(72vmin,700px);height:auto;overflow:visible}',
      '.vega-boot-anim .dust{fill:#dce8ff;opacity:0;animation:vega-twinkle 3.4s ease-in-out infinite}',
      '.vega-boot-anim .dustflare{fill:#e8f1ff;opacity:0;transform-box:fill-box;transform-origin:center;',
      'animation:vega-twinkle 4.2s ease-in-out infinite}',
      '@keyframes vega-twinkle{0%,100%{opacity:.06}50%{opacity:.5}}',
      // 座线三层：辉光垫 → 渐变主线 → 巡行星光（v0.3.2 质感增强包）
      '.vega-boot-anim .clg{stroke:rgba(76,154,255,.10);stroke-width:3.5;stroke-linecap:round;',
      'stroke-dasharray:1;stroke-dashoffset:1;animation:vega-draw .5s ease-out forwards}',
      '.vega-boot-anim .cl{stroke:url(#vega-lyra-grad);stroke-width:1;stroke-linecap:round;',
      'stroke-dasharray:1;stroke-dashoffset:1;animation:vega-draw .5s ease-out forwards}',
      '.vega-boot-anim .l1{animation-delay:.30s}.vega-boot-anim .l2{animation-delay:.78s}',
      '.vega-boot-anim .l3{animation-delay:1.26s}.vega-boot-anim .l4{animation-delay:1.74s}',
      '.vega-boot-anim .l5{animation-delay:2.22s}',
      '@keyframes vega-draw{to{stroke-dashoffset:0}}',
      '.vega-boot-anim .flow{stroke:rgba(200,225,255,.85);stroke-width:1.2;stroke-linecap:round;opacity:0;',
      'stroke-dasharray:6 94;stroke-dashoffset:100;',
      'animation:vega-flow-in .6s ease 3.4s forwards, vega-flow-run 7s linear 3.6s infinite}',
      '.vega-boot-anim .f1{animation-delay:.30s,3.6s}.vega-boot-anim .f2{animation-delay:.78s,5.0s}',
      '.vega-boot-anim .f3{animation-delay:1.26s,6.4s}.vega-boot-anim .f4{animation-delay:1.74s,7.8s}',
      '.vega-boot-anim .f5{animation-delay:2.22s,9.2s}',
      '@keyframes vega-flow-in{to{opacity:.45}}',
      '@keyframes vega-flow-run{to{stroke-dashoffset:0}}',
      '.vega-boot-anim.is-fading .cl,.vega-boot-anim.is-fading .clg,.vega-boot-anim.is-fading .flow{transition:opacity .6s ease;opacity:0}',
      // 座点：光晕 + 核心 + 十字星芒（芒的位移/旋转在外层 g，CSS 只动 opacity/scale）
      '.vega-boot-anim .halo{fill:url(#vega-halo-grad);r:0;animation:vega-halo-in .6s ease-out forwards}',
      '.vega-boot-anim .node{fill:#cfe1ff;r:0;animation:vega-node-in .45s ease-out forwards;',
      'filter:drop-shadow(0 0 4px rgba(160,190,255,.8))}',
      '.vega-boot-anim .flare{fill:#e8f1ff;opacity:0;transform-box:fill-box;transform-origin:center;',
      'animation:vega-flare-in .6s ease-out forwards;filter:drop-shadow(0 0 3px rgba(180,205,255,.7))}',
      '.vega-boot-anim .n-g{animation-delay:.30s}.vega-boot-anim .n-b{animation-delay:.78s}',
      '.vega-boot-anim .n-z{animation-delay:1.26s}.vega-boot-anim .n-d{animation-delay:1.74s}',
      '.vega-boot-anim .n-e{animation-delay:2.5s}',
      '@keyframes vega-node-in{to{r:2.4}}',
      '@keyframes vega-halo-in{to{r:7}}',
      '@keyframes vega-flare-in{from{opacity:0;transform:scale(.4)}to{opacity:.55;transform:scale(1)}}',
      '.vega-boot-anim.is-fading .node,.vega-boot-anim.is-fading .halo,.vega-boot-anim.is-fading .flare{transition:opacity .6s ease;opacity:0}',
      '.vega-boot-anim .emblem{transform-box:fill-box;transform-origin:center;',
      'animation:vega-emblem-in .7s cubic-bezier(.2,.8,.3,1) 2.55s both}',
      '@keyframes vega-emblem-in{from{transform:scale(.45);opacity:0}to{transform:scale(1);opacity:1}}',
      '.vega-boot-anim.is-fading .emblem{animation:vega-emblem-out .65s ease forwards}',
      '@keyframes vega-emblem-out{to{transform:scale(1.3);opacity:0;filter:blur(6px)}}',
      '.vega-boot-anim .star{fill:#4c9aff;filter:drop-shadow(0 0 14px rgba(76,154,255,.65));',
      'transform-box:fill-box;transform-origin:center;animation:vega-pulse 1.8s ease-in-out 3.3s infinite}',
      '.vega-boot-anim .star-oct{fill:#4c9aff;opacity:.32;transform-box:fill-box;transform-origin:center;',
      'animation:vega-pulse-oct 2.6s ease-in-out 3.3s infinite}',
      '@keyframes vega-pulse{0%,100%{opacity:.78;transform:scale(1)}50%{opacity:1;transform:scale(1.07)}}',
      '@keyframes vega-pulse-oct{0%,100%{opacity:.24;transform:rotate(45deg) scale(1.12)}50%{opacity:.4;transform:rotate(45deg) scale(1.22)}}',
      '.vega-boot-anim .ring{fill:none;transform-box:fill-box;transform-origin:center}',
      '.vega-boot-anim .r1{stroke:rgba(76,154,255,.30);stroke-width:1;stroke-dasharray:140 48.5;',
      'animation:vega-spin 9s linear 2.7s infinite}',
      '.vega-boot-anim .r2{stroke:rgba(76,154,255,.16);stroke-width:1;stroke-dasharray:56 195.3;',
      'stroke-linecap:round;filter:drop-shadow(0 0 5px rgba(76,154,255,.7));animation:vega-spin-ccw 14s linear 2.7s infinite}',
      '@keyframes vega-spin{to{transform:rotate(360deg)}}',
      '@keyframes vega-spin-ccw{to{transform:rotate(-360deg)}}',
      '.vega-boot-anim .ripple{fill:none;stroke:rgba(120,170,255,.7);r:14;opacity:0;',
      'animation:vega-ripple .95s ease-out 2.55s 1 forwards}',
      '@keyframes vega-ripple{0%{r:12;opacity:.75;stroke-width:2}100%{r:54;opacity:0;stroke-width:.4}}',
      // 字幕：仿宋题注 + 星辉 shadow；v0.3.3 入流跟在 svg 下 + 加大 16px
      '.vega-boot-anim .vega-boot-anim-caption{margin-top:20px;text-align:center;',
      'font-family:"FangSong","Fangsong SC","STFangsong",serif;',
      'font-size:16px;letter-spacing:.3em;color:rgba(236,236,240,.85);',
      'text-shadow:0 0 12px rgba(150,190,255,.4);',
      'animation:vega-cap-in .9s ease 2.9s both, vega-cap-breathe 2.4s ease-in-out 3.8s infinite}',
      '@keyframes vega-cap-in{from{opacity:0;letter-spacing:.55em}to{opacity:1;letter-spacing:.3em}}',
      '@keyframes vega-cap-breathe{0%,100%{opacity:.55}50%{opacity:.95}}',
    ].join('')
    let animCssInjected = false
    function ensureAnimCss() {
      if (animCssInjected || typeof document === 'undefined') return
      animCssInjected = true
      const el = document.createElement('style')
      el.id = 'vega-boot-anim-css'
      el.textContent = ANIM_CSS
      document.head.appendChild(el)
    }

    // 天琴座星尘坐标 [cx, cy, r, delay(s)]；座形 = 平行四边形 βγδζ + 柄 ζ→α(织女星)，ε 为伴星点
    const ANIM_DUST = [
      [14, 20, 1, 0], [52, 8, .8, .7], [96, 26, 1.1, 1.4], [140, 12, .9, 2.1],
      [196, 66, 1, .4], [226, 34, .8, 1.1], [232, 102, 1.1, 1.8], [206, 140, .9, 2.5],
      [158, 150, 1, .9], [108, 152, .8, 1.6], [58, 142, 1.1, 2.3], [20, 116, .9, .2],
      [8, 70, 1, 1.3], [120, 58, .9, .6], [76, 96, .9, 2.6],
    ]
    // 星尘星芒形三颗 [x, y, scale, delay(s)]
    const ANIM_DUSTFLARE = [[36, 48, .22, 2], [170, 120, .26, .5], [218, 74, .2, 1.5]]
    const STAR_D = 'M12 0C13 7 17 11 24 12C17 13 13 17 12 24C11 17 7 13 0 12C7 11 11 7 12 0Z'
    // 座点星芒 [x, y, scale, delay-class]；位移/旋转持于外层 g（v0.3.2 flare 跑位修复）
    const ANIM_FLARE = [[62, 128, .34, 'n-g'], [126, 114, .34, 'n-b'], [144, 58, .34, 'n-z'],
      [72, 70, .34, 'n-d'], [190.5, 22.5, .26, 'n-e']]
    const ANIM_LINES = [
      ['l1', 66, 132, 130, 118], ['l2', 130, 118, 148, 62], ['l3', 148, 62, 76, 74],
      ['l4', 76, 74, 66, 132], ['l5', 148, 62, 180, 46],
    ]
    const ANIM_NODES = [['n-g', 66, 132], ['n-b', 130, 118], ['n-z', 148, 62],
      ['n-d', 76, 74], ['n-e', 194, 26]]

    // 字幕池随机抽（v0.3.2 雪亲王「多搞几条随机显示」）；localStorage 防连抽重复
    const CAPTION_KEYS = ['anim.caption.1', 'anim.caption.2', 'anim.caption.3', 'anim.caption.4',
      'anim.caption.5', 'anim.caption.6', 'anim.caption.7']
    function pickCaption(t) {
      let idx = Math.floor(Math.random() * CAPTION_KEYS.length)
      try {
        const ls = window.localStorage
        const prev = ls.getItem('vega-boot-caption-idx')
        if (prev != null && Number(prev) === idx) idx = (idx + 1) % CAPTION_KEYS.length
        ls.setItem('vega-boot-caption-idx', String(idx))
      } catch { /* localStorage 不可用（隐私模式等）：纯随机即可 */ }
      return t(CAPTION_KEYS[idx])
    }

    function animHtml(caption) {
      const dust = ANIM_DUST.map((d) =>
        `<circle class="dust" cx="${d[0]}" cy="${d[1]}" r="${d[2]}" style="animation-delay:${d[3]}s"/>`).join('')
      const dustflare = ANIM_DUSTFLARE.map((d) =>
        `<path class="dustflare" style="animation-delay:${d[3]}s" transform="translate(${d[0]},${d[1]}) scale(${d[2]})" d="${STAR_D}"/>`).join('')
      // 座线三层：辉光垫 → 渐变主线 → 巡行星光
      const clg = ANIM_LINES.map((l) =>
        `<line class="clg ${l[0]}" x1="${l[1]}" y1="${l[2]}" x2="${l[3]}" y2="${l[4]}" pathLength="1"/>`).join('')
      const cl = ANIM_LINES.map((l) =>
        `<line class="cl ${l[0]}" x1="${l[1]}" y1="${l[2]}" x2="${l[3]}" y2="${l[4]}" pathLength="1"/>`).join('')
      const flow = ANIM_LINES.map((l) =>
        `<line class="flow ${l[0].replace('l', 'f')}" x1="${l[1]}" y1="${l[2]}" x2="${l[3]}" y2="${l[4]}" pathLength="100"/>`).join('')
      const halo = ANIM_NODES.map((n) => `<circle class="halo ${n[0]}" cx="${n[1]}" cy="${n[2]}"/>`).join('')
      const node = ANIM_NODES.map((n) => `<circle class="node ${n[0]}" cx="${n[1]}" cy="${n[2]}"/>`).join('')
      const flare = ANIM_FLARE.map((f) =>
        `<g transform="translate(${f[0]},${f[1]}) scale(${f[2]}) rotate(45 12 12)"><path class="flare ${f[3]}" d="${STAR_D}"/></g>`).join('')
      return '<div class="nebula n1"></div><div class="nebula n2"></div>'
        + '<div class="vega-boot-anim-core">'
        + '<svg class="vega-stage" viewBox="0 0 240 160" aria-hidden="true">'
        + '<defs>'
        + '<linearGradient id="vega-lyra-grad" gradientUnits="userSpaceOnUse" x1="66" y1="132" x2="200" y2="46">'
        + '<stop offset="0" stop-color="rgba(110,140,220,.45)"/>'
        + '<stop offset="1" stop-color="rgba(190,215,255,.85)"/></linearGradient>'
        + '<radialGradient id="vega-halo-grad">'
        + '<stop offset="0" stop-color="rgba(190,215,255,.5)"/>'
        + '<stop offset="1" stop-color="rgba(190,215,255,0)"/></radialGradient>'
        + '</defs>'
        + `<g>${dust}${dustflare}</g>`
        // 描画顺序：γβ → βζ → ζδ → δγ（平行四边形一圈）→ ζα（柄，末笔落织女星）
        + clg + cl + flow + halo + node + flare
        + '<g class="emblem">'
        + '<circle class="ripple" cx="180" cy="46"/>'
        + '<circle class="ring r1" cx="180" cy="46" r="30"/>'
        + '<circle class="ring r2" cx="180" cy="46" r="40"/>'
        // 星徽位移持于外层 g，脉冲只作用于内层 path（v0.3.1 跑位修复）；八芒 = 45° 垫层
        + `<g transform="translate(160.8,26.8) scale(1.6)"><path class="star-oct" d="${STAR_D}"/>`
        + `<path class="star" d="${STAR_D}"/></g>`
        + '</g></svg>'
        + `<div class="vega-boot-anim-caption">${caption}</div></div>`
    }

    // --- v0.3.5 交接终点判据（独立纯函数，沙盒可提取回放测试）--------------------------------
    // @anim-end-predicates-start
    // v0.3.4 实机根因（2026-11-19 17:52）：旧判据「assistant 首帧」把工具调用帧当报告帧——
    // 开机轮先读待判卡，工具帧比报告正文帧早 37s 落窗，动画提前退场。修正为「含非空 text 块
    // 的 assistant/message」+ turn/end 保底。
    // v0.3.5 实机根因（2026-11-20 雪亲王「动画在首轮输出结束后才退场」）：持久 assistant/message
    // 帧在步骤收尾（settle）时才落窗；流式期间事件窗里只有 transient `assistant/live-chunk` 帧
    // （逐 chunk append，dsh-api-session-controller client/sessions/assistant-stream.ts +
    // session.ts publishAssistantEntry ⇒ eventSource.append，change.kind='append'）。
    // v0.3.4 判据看不见 live-chunk ⇒ 交接必然晚于整段输出。修正：交接点前移到「首个含可见文本的
    // live-chunk」= 报告第一个字符落窗的一刻；判据对齐 dsh-llm chunkHasVisibleText（text-delta
    // 非空白 / block-end text 块非空白）。reasoning-delta 与 tool-call-delta 仍不触发（v0.3.4
    // 的早退修复不回退）；持久正文帧 + turn/end 保底（错过 live-chunk / rebaseline / 中途开窗）。
    function animHasVisibleText(ev) {
      const c = ev && ev.data && ev.data.message && ev.data.message.content
      if (typeof c === 'string') return c.trim().length > 0
      if (!Array.isArray(c)) return false
      return c.some((b) => b && b.type === 'text' && typeof b.text === 'string' && b.text.trim().length > 0)
    }
    function animChunkHasVisibleText(chunk) {
      if (!chunk) return false
      if (chunk.type === 'text-delta') return typeof chunk.text === 'string' && /\S/.test(chunk.text)
      return chunk.type === 'block-end' && !!chunk.block && chunk.block.type === 'text'
        && typeof chunk.block.text === 'string' && /\S/.test(chunk.block.text)
    }
    function animIsEndEvent(ev) {
      if (!ev) return false
      if (ev.type === 'turn/end') return true
      if (ev.type === 'assistant/live-chunk') return !!(ev.data && animChunkHasVisibleText(ev.data.chunk))
      return ev.type === 'assistant/message' && animHasVisibleText(ev)
    }
    // @anim-end-predicates-end

    function BootAnimMount({ sessionId, sessions, t: rawT }) {
      const t = mkT(rawT)
      const markerRef = useRef(null) // dock 槽内隐藏标记：向上爬会话列容器测中心用（v0.3.3）

      useEffect(() => {
        if (!sessionId || !sessions || typeof sessions.binding !== 'function') return undefined
        const binding = sessions.binding(sessionId)
        if (!binding || !binding.eventSource) return undefined

        let bootSeq = -1
        let ended = false
        let veilEl = null
        let fadeTimer = null
        const isBoot = (ev) => !!ev && ev.type === 'user/message'
          && !!ev.data && !!ev.data.source && ev.data.source.kind === 'vega-boot'
        const isEnd = animIsEndEvent // v0.3.4：只有正文帧 / turn-end 算终点，工具调用帧不触发交接
        const unwrap = (item) => (item && item.event) || item

        const mount = () => {
          if (veilEl || typeof document === 'undefined' || !document.body) return
          ensureAnimCss()
          veilEl = document.createElement('div')
          veilEl.className = 'vega-boot-anim'
          veilEl.setAttribute('aria-hidden', 'true')
          veilEl.innerHTML = animHtml(pickCaption(t))
          document.body.appendChild(veilEl)
          placeCore()
          if (typeof requestAnimationFrame === 'function') requestAnimationFrame(placeCore)
        }
        // 会话列居中（v0.3.3 雪亲王红框圈定）：自标记向上爬，取「左缘被侧栏推开 + 高度近全屏」
        // 的列容器钉内容核中心；爬不到则保持 CSS 默认视口中心（不比 v0.3.2 差）
        const placeCore = () => {
          if (!veilEl) return
          const core = veilEl.querySelector('.vega-boot-anim-core')
          if (!core) return
          let col = null
          let el = markerRef.current
          while (el && el !== document.body) {
            const r = el.getBoundingClientRect()
            if (r.left >= 24 && r.width >= 400 && r.height >= window.innerHeight * 0.7
              && (!col || r.height > col.height)) col = r
            el = el.parentElement
          }
          if (col) {
            core.style.left = (col.left + col.width / 2) + 'px'
            core.style.top = (col.top + col.height / 2) + 'px'
          }
        }
        window.addEventListener('resize', placeCore)
        const fade = () => {
          if (!veilEl || veilEl.classList.contains('is-fading')) return
          veilEl.classList.add('is-fading')
          fadeTimer = setTimeout(() => {
            if (veilEl) { veilEl.remove(); veilEl = null }
          }, 750)
        }

        // 中途开窗兜底：同步扫尾，扫完再定初相（避免 live→fading 闪一帧）
        let seenBoot = false
        let seenEnd = false
        try {
          const snap = binding.eventSource.getSnapshot()
          const entries = (snap && snap.entries) || []
          for (const item of entries) {
            const ev = unwrap(item)
            if (isBoot(ev)) { seenBoot = true; if (bootSeq < 0) bootSeq = (ev.seq != null ? ev.seq : 0) }
            else if (seenBoot && isEnd(ev)) seenEnd = true
          }
          if (snap && snap.change && snap.change.kind === 'append') {
            for (const item of (snap.change.entries || [])) {
              const ev = unwrap(item)
              if (isBoot(ev)) { seenBoot = true; if (bootSeq < 0) bootSeq = (ev.seq != null ? ev.seq : 0) }
              else if (seenBoot && isEnd(ev)) seenEnd = true
            }
          }
        } catch { /* 事件窗形状漂移：放弃兜底扫描，只靠活订阅 */ }
        ended = seenEnd
        if (seenBoot && !seenEnd) mount()

        const stop = binding.eventSource.subscribe(() => {
          let change = null
          try { change = binding.eventSource.getSnapshot().change } catch { return }
          if (!change) return
          if (change.kind === 'settle-assistant') {
            // v0.3.4：工具调用步收尾也会 settle，该信号区分不了帧型——
            // 改为门控：快照里真见 boot 之后的正文帧才淡出；没见着就等 append 路径/turn-end
            if (bootSeq >= 0 && !ended) {
              let sawBoot = false
              let sawEnd = false
              try {
                const snap2 = binding.eventSource.getSnapshot()
                for (const item of ((snap2 && snap2.entries) || [])) {
                  const ev = unwrap(item)
                  if (!sawBoot) { if (isBoot(ev)) sawBoot = true }
                  else if (isEnd(ev)) { sawEnd = true; break }
                }
              } catch { sawEnd = false }
              if (sawEnd) { ended = true; fade() }
            }
            return
          }
          if (change.kind !== 'append') return
          for (const item of (change.entries || [])) {
            const ev = unwrap(item)
            if (isBoot(ev)) {
              if (bootSeq < 0) bootSeq = (ev.seq != null ? ev.seq : 0)
              if (!ended) mount()
            } else if (isEnd(ev) && bootSeq >= 0 && !ended) {
              ended = true
              fade()
            }
          }
        })
        return () => {
          stop()
          window.removeEventListener('resize', placeCore)
          if (fadeTimer) clearTimeout(fadeTimer)
          if (veilEl) { veilEl.remove(); veilEl = null }
        }
      }, [sessionId, sessions])

      // 帷幔挂 document.body；槽内只留隐藏标记作居中测量锚（v0.3.1 位置修复 + v0.3.3 测量）
      return h('span', { ref: markerRef, style: { display: 'none' } })
    }

    // --- apply --------------------------------------------------------------------------

    function apply(ctx) {
      const openRequest = createSnapshotStore(false)
      const openConsole = () => openRequest.set(true)
      const closeConsole = () => openRequest.set(false)

      ctx.effect(() => ctx.locale.register(NS, { zh, en }))

      const store = createSnapshotStore(null)

      ctx.slots.inject(SETTINGS_SLOT, () => ctx.slots.register({
        name: SETTINGS_SLOT,
        id: 'vega-console',
        order: 85,
        locale: NS,
        label: () => sectionLabel(ctx),
        store: () => store,
      }, ConsolePage))

      ctx.slots.inject(ICON_SLOT, () => ctx.slots.register({
        name: ICON_SLOT,
        id: 'vega-console',
      }, (owner = {}) => h(StarIcon, { size: owner.size ?? 16 })))

      ctx.slots.inject(DOCK_SLOT, () => ctx.slots.register({
        name: DOCK_SLOT,
        id: 'vega-console-dock',
        order: 5,
        locale: NS,
        inject: () => ({ openConsole }),
      }, DockButton))

      // 开机交接动画挂载点：session 级槽，inject(sessionId) 拿事件窗绑定（goal 插件同姿势）
      ctx.slots.inject(DOCK_SLOT, () => ctx.slots.register({
        name: DOCK_SLOT,
        id: 'vega-boot-anim',
        order: 6,
        locale: NS,
        inject: (sessionId) => ({ sessionId, sessions: ctx.sessions }),
      }, BootAnimMount))

      ctx.slots.inject(OVERLAY_SLOT, () => ctx.slots.register({
        name: OVERLAY_SLOT,
        id: 'vega-console-dialog',
        order: 100,
        locale: NS,
        inject: () => ({ hooks: { openRequest }, closeConsole }),
      }, ConsoleDialog))
    }

    return { apply, inject: ['slots', 'locale', 'sessions'] }
  },
})
