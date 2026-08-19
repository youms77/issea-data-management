import { useEffect, useState } from 'react'
import { useData } from '../../context/DataContext.jsx'

const SECTIONS = [
  { id: 'select',    num: '01', label: 'Variables',   tip: 'Choix · Type' },
  { id: 'analysis',  num: '02', label: 'Analyse',     tip: 'Stats · Graphiques' },
  { id: 'compare',   num: '03', label: 'Comparaison', tip: 'Synthèse croisée' },
  { id: 'export',    num: '04', label: 'Export',      tip: 'XLSX' },
]

export default function Sidebar({ hasAnalysis = false }) {
  const { loaded, sessionId, filename, summary } = useData()
  const [active, setActive] = useState('select')

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(e.target.id)
        })
      },
      { rootMargin: '-20% 0px -70% 0px' }
    )
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [loaded, hasAnalysis])

  return (
    <aside className="hidden lg:block sticky top-20 self-start w-64 shrink-0">
      <div className="eyebrow mb-5">Sommaire</div>

      <nav className="flex flex-col">
        {SECTIONS.map((s) => {
          const isActive = active === s.id
          // 'select' est toujours accessible — même sans données, on affiche un état vide utile.
          // 'analysis' / 'compare' / 'export' nécessitent des données chargées ET une analyse lancée.
          const gated = s.id !== 'select' && (!loaded || !hasAnalysis)
          return (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={(e) => {
                if (gated) e.preventDefault()
              }}
              className={`group relative py-2.5 pr-2 border-l pl-4 -ml-px transition-all duration-token
                ${isActive ? 'border-[var(--accent)]' : 'border-border'}
                ${gated ? 'opacity-30 cursor-not-allowed' : 'hover:border-border-strong'}`}
            >
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-[10px] text-subtle">{s.num}</span>
                <span
                  className={`text-[13px] transition-colors duration-token ${
                    isActive ? 'text-fg font-medium' : 'text-muted group-hover:text-fg'
                  }`}
                >
                  {s.label}
                </span>
              </div>
              <div className="eyebrow mt-0.5 pl-[22px]">{s.tip}</div>
            </a>
          )
        })}
      </nav>

      {sessionId ? (
        <div className="mt-10 p-4 rounded-token-md border border-border bg-surface-2">
          <div className="eyebrow mb-2">Session active</div>
          <div className="text-[13px] font-mono text-fg truncate">{filename}</div>
          {summary && (
            <div className="mt-3 flex items-center gap-3 font-mono text-[10px] text-muted">
              <span>{summary.n_rows?.toLocaleString('fr-FR')} lignes</span>
              <span>·</span>
              <span>{summary.n_cols} col.</span>
            </div>
          )}
          <div className="mt-3 flex items-center gap-1.5 font-mono text-[10px] text-subtle">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
            <span className="truncate">{sessionId.slice(0, 8)}…</span>
          </div>
        </div>
      ) : (
        <div className="mt-10 p-4 rounded-token-md border border-dashed border-border">
          <div className="eyebrow mb-1">Aucune session</div>
          <div className="text-[12px] text-muted">
            Chargez d'abord un dataset dans le module Traitement.
          </div>
        </div>
      )}
    </aside>
  )
}
