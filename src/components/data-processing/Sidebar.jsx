import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { fmtInt } from '../../lib/format.js'

const SECTION_IDS = ['import', 'overview', 'columns', 'types', 'categorical', 'discretize', 'missing', 'outliers', 'prepare', 'export']
const SECTION_NUMS = { import: '01', overview: '02', columns: '03', types: '04', categorical: '05', discretize: '06', missing: '07', outliers: '08', prepare: '09', export: '10' }

export default function Sidebar() {
  const { t } = useTranslation('dataProcessing')
  const { loaded } = useData()
  const [active, setActive] = useState('import')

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
  }, [loaded])

  return (
    <aside className="hidden lg:block sticky top-20 self-start w-64 shrink-0">
      <div className="eyebrow fg-subtle mb-4">{t('sidebar.summary')}</div>

      <nav className="flex flex-col">
        {SECTION_IDS.map((id) => {
          const isActive = active === id
          const gated = !loaded && id !== 'import'
          return (
            <a
              key={id}
              href={`#${id}`}
              aria-current={isActive ? 'true' : undefined}
              onClick={(e) => {
                if (gated) e.preventDefault()
              }}
              className={`group relative py-2 pr-2 border-l pl-4 -ml-px transition-colors duration-150
                ${gated ? 'opacity-40 cursor-not-allowed border-app' : 'hover:border-strong border-app'}`}
              style={isActive ? { borderColor: 'var(--accent)' } : undefined}
            >
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-[10px] fg-subtle">{SECTION_NUMS[id]}</span>
                <span
                  className={`text-[13px] transition-colors ${
                    isActive ? 'fg-default font-medium' : 'fg-muted group-hover:fg-default'
                  }`}
                >
                  {t(`sidebar.sections.${id}.label`)}
                </span>
              </div>
              <div className="font-mono text-[10px] fg-subtle mt-0.5 pl-[22px] tracking-wide">{t(`sidebar.sections.${id}.tip`)}</div>
            </a>
          )
        })}
      </nav>

      <SessionBadge />
    </aside>
  )
}

function SessionBadge() {
  const { t } = useTranslation('dataProcessing')
  const { sessionId, filename, summary } = useData()
  if (!sessionId) {
    return (
      <div className="mt-8 p-4 border border-dashed border-app rounded-token-md">
        <div className="eyebrow fg-subtle mb-1">{t('sidebar.noSession')}</div>
        <div className="text-[12px] fg-muted leading-relaxed">
          {t('sidebar.noSessionBody')}
        </div>
      </div>
    )
  }
  return (
    <div className="mt-8 p-4 border border-app bg-inset rounded-token-md shadow-token-sm">
      <div className="eyebrow fg-subtle mb-2">{t('sidebar.activeSession')}</div>
      <div className="text-[13px] fg-default font-medium truncate">{filename}</div>
      {summary && (
        <div className="mt-2 flex items-center gap-2 font-mono text-[10px] fg-muted">
          <span>{fmtInt(summary.n_rows)} {t('sidebar.rows')}</span>
          <span className="fg-subtle">·</span>
          <span>{summary.n_cols} {t('sidebar.cols')}</span>
        </div>
      )}
      <div className="mt-3 flex items-center gap-1.5 font-mono text-[10px] fg-subtle">
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
        <span className="truncate">{sessionId.slice(0, 8)}…</span>
      </div>
    </div>
  )
}
