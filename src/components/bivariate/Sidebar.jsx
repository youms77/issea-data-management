import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { fmtInt } from '../../lib/format.js'

const SECTION_IDS = ['pair', 'analysis', 'matrix', 'export']
const SECTION_NUMS = { pair: '01', analysis: '02', matrix: '03', export: '04' }

export default function Sidebar({ hasAnalysis = false }) {
  const { t } = useTranslation('bivariate')
  const { loaded, sessionId, filename, summary } = useData()
  const [active, setActive] = useState('pair')

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(e.target.id)
        })
      },
      { rootMargin: '-20% 0px -70% 0px' }
    )
    SECTION_IDS.forEach((id) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [loaded, hasAnalysis])

  return (
    <aside className="hidden lg:block sticky top-20 self-start w-64 shrink-0 pt-8">
      <div className="eyebrow mb-5">{t('sidebar.summary')}</div>

      <nav className="flex flex-col">
        {SECTION_IDS.map((id) => {
          const isActive = active === id
          // 'pair' et 'matrix' sont accessibles dès qu'une session existe.
          // 'analysis' / 'export' nécessitent une analyse terminée.
          const needsAnalysis = id === 'analysis' || id === 'export'
          const gated = !loaded || (needsAnalysis && !hasAnalysis)
          return (
            <a
              key={id}
              href={`#${id}`}
              onClick={(e) => {
                if (gated) e.preventDefault()
              }}
              className={`group relative py-2.5 pr-2 border-l pl-4 -ml-px transition-all duration-token
                ${isActive ? 'border-accent' : 'border-border'}
                ${gated ? 'opacity-30 cursor-not-allowed' : 'hover:border-border-strong'}`}
            >
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-[10px] text-subtle">{SECTION_NUMS[id]}</span>
                <span
                  className={`text-[13px] transition-colors duration-token ${
                    isActive ? 'text-fg font-medium' : 'text-muted group-hover:text-fg'
                  }`}
                >
                  {t(`sidebar.sections.${id}.label`)}
                </span>
              </div>
              <div className="eyebrow mt-0.5 pl-[22px]">{t(`sidebar.sections.${id}.tip`)}</div>
            </a>
          )
        })}
      </nav>

      {sessionId ? (
        <div className="mt-10 p-4 border border-border bg-surface-2 rounded-token-md">
          <div className="eyebrow mb-2">{t('sidebar.activeSession')}</div>
          <div className="text-[13px] text-fg font-medium truncate">{filename}</div>
          {summary && (
            <div className="mt-3 flex items-center gap-3 font-mono text-[10px] text-muted">
              <span>{fmtInt(summary.n_rows)} {t('sidebar.rows')}</span>
              <span>·</span>
              <span>{summary.n_cols} {t('sidebar.cols')}</span>
            </div>
          )}
          <div className="mt-3 flex items-center gap-1.5 font-mono text-[10px] text-subtle">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="truncate">{sessionId.slice(0, 8)}…</span>
          </div>
        </div>
      ) : (
        <div className="mt-10 p-4 border border-dashed border-border rounded-token-md">
          <div className="eyebrow mb-1">{t('sidebar.noSession')}</div>
          <div className="text-[12px] text-muted leading-relaxed">
            {t('sidebar.noSessionBody')}
          </div>
        </div>
      )}
    </aside>
  )
}
