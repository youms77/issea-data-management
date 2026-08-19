import { useEffect, useState } from 'react'
import { useData } from '../../context/DataContext.jsx'

const SECTIONS = [
  { id: 'import',       num: '01', label: 'Import',          tip: 'CSV · XLSX' },
  { id: 'overview',     num: '02', label: 'Aperçu',          tip: 'Résumé · Doublons' },
  { id: 'columns',      num: '03', label: 'Colonnes',        tip: 'Renommer · Supprimer' },
  { id: 'types',        num: '04', label: 'Types',           tip: 'Conversion forcée' },
  { id: 'categorical',  num: '05', label: 'Catégorielles',   tip: 'Distribution · Recodage' },
  { id: 'discretize',   num: '06', label: 'Discrétisation',  tip: 'Découpage en classes' },
  { id: 'missing',      num: '07', label: 'Manquants',       tip: 'Imputation · Suppression' },
  { id: 'outliers',     num: '08', label: 'Outliers',        tip: 'Détection · Traitement' },
  { id: 'prepare',      num: '09', label: 'Préparation',     tip: 'Normalisation · Encodage' },
  { id: 'export',       num: '10', label: 'Export',          tip: 'CSV · XLSX' },
]

export default function Sidebar() {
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
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [loaded])

  return (
    <aside className="hidden lg:block sticky top-20 self-start w-64 shrink-0">
      <div className="eyebrow fg-subtle mb-4">Sommaire</div>

      <nav className="flex flex-col">
        {SECTIONS.map((s) => {
          const isActive = active === s.id
          const gated = !loaded && s.id !== 'import'
          return (
            <a
              key={s.id}
              href={`#${s.id}`}
              aria-current={isActive ? 'true' : undefined}
              onClick={(e) => {
                if (gated) e.preventDefault()
              }}
              className={`group relative py-2 pr-2 border-l pl-4 -ml-px transition-colors duration-150
                ${gated ? 'opacity-40 cursor-not-allowed border-app' : 'hover:border-strong border-app'}`}
              style={isActive ? { borderColor: 'var(--accent)' } : undefined}
            >
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-[10px] fg-subtle">{s.num}</span>
                <span
                  className={`text-[13px] transition-colors ${
                    isActive ? 'fg-default font-medium' : 'fg-muted group-hover:fg-default'
                  }`}
                >
                  {s.label}
                </span>
              </div>
              <div className="font-mono text-[10px] fg-subtle mt-0.5 pl-[22px] tracking-wide">{s.tip}</div>
            </a>
          )
        })}
      </nav>

      <SessionBadge />
    </aside>
  )
}

function SessionBadge() {
  const { sessionId, filename, summary } = useData()
  if (!sessionId) {
    return (
      <div className="mt-8 p-4 border border-dashed border-app rounded-token-md">
        <div className="eyebrow fg-subtle mb-1">Aucune session</div>
        <div className="text-[12px] fg-muted leading-relaxed">
          Importez un fichier pour commencer.
        </div>
      </div>
    )
  }
  return (
    <div className="mt-8 p-4 border border-app bg-inset rounded-token-md shadow-token-sm">
      <div className="eyebrow fg-subtle mb-2">Session active</div>
      <div className="text-[13px] fg-default font-medium truncate">{filename}</div>
      {summary && (
        <div className="mt-2 flex items-center gap-2 font-mono text-[10px] fg-muted">
          <span>{summary.n_rows?.toLocaleString('fr-FR')} lignes</span>
          <span className="fg-subtle">·</span>
          <span>{summary.n_cols} col.</span>
        </div>
      )}
      <div className="mt-3 flex items-center gap-1.5 font-mono text-[10px] fg-subtle">
        <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
        <span className="truncate">{sessionId.slice(0, 8)}…</span>
      </div>
    </div>
  )
}
