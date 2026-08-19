import { useEffect, useState } from 'react'
import { useData } from '../../context/DataContext.jsx'

const SECTIONS = [
  { id: 'pair',     num: '01', label: 'Couple',   tip: 'Choix · Type' },
  { id: 'analysis', num: '02', label: 'Analyse',  tip: 'Tests · Effet' },
  { id: 'matrix',   num: '03', label: 'Matrice',  tip: 'Corrélations' },
  { id: 'export',   num: '04', label: 'Export',   tip: 'XLSX' },
]

export default function Sidebar({ hasAnalysis = false }) {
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
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [loaded, hasAnalysis])

  return (
    <aside className="hidden lg:block sticky top-20 self-start w-64 shrink-0 pt-8">
      <div className="eyebrow mb-5">Sommaire</div>

      <nav className="flex flex-col">
        {SECTIONS.map((s) => {
          const isActive = active === s.id
          // 'pair' et 'matrix' sont accessibles dès qu'une session existe.
          // 'analysis' / 'export' nécessitent une analyse terminée.
          const needsAnalysis = s.id === 'analysis' || s.id === 'export'
          const gated = !loaded || (needsAnalysis && !hasAnalysis)
          return (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={(e) => {
                if (gated) e.preventDefault()
              }}
              className={`group relative py-2.5 pr-2 border-l pl-4 -ml-px transition-all duration-token
                ${isActive ? 'border-accent' : 'border-border'}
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
        <div className="mt-10 p-4 border border-border bg-surface-2 rounded-token-md">
          <div className="eyebrow mb-2">Session active</div>
          <div className="text-[13px] text-fg font-medium truncate">{filename}</div>
          {summary && (
            <div className="mt-3 flex items-center gap-3 font-mono text-[10px] text-muted">
              <span>{summary.n_rows?.toLocaleString('fr-FR')} lignes</span>
              <span>·</span>
              <span>{summary.n_cols} col.</span>
            </div>
          )}
          <div className="mt-3 flex items-center gap-1.5 font-mono text-[10px] text-subtle">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="truncate">{sessionId.slice(0, 8)}…</span>
          </div>
        </div>
      ) : (
        <div className="mt-10 p-4 border border-dashed border-border rounded-token-md">
          <div className="eyebrow mb-1">Aucune session</div>
          <div className="text-[12px] text-muted leading-relaxed">
            Chargez d'abord un dataset dans le module Traitement.
          </div>
        </div>
      )}
    </aside>
  )
}
