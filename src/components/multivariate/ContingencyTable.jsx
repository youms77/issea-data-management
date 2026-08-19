import { useMemo, useState } from 'react'
import { Tabs } from '../ui.jsx'

/**
 * Tableau de contingence (effectifs) + profils ligne / profils colonne (AFC).
 * Les trois vues partagent la même donnée brute (`contingencyTable` de /ca/run) :
 * les profils sont de simples pourcentages calculés côté frontend, aucun appel
 * réseau supplémentaire (018 §4 : « calcul frontend, % par ligne/colonne »).
 *
 * Table HTML native stylée par tokens plutôt que la grille type Excel (TanStack) :
 * un tableau de contingence est petit et fixe — pas de tri/filtre/virtualisation
 * à prévoir. La grille lourde reste réservée aux aperçus de données volumineuses.
 *
 * Props (issus de /ca/run) :
 *   contingencyTable : [{<x>: valeurLigne, <modaliteColonne1>: n, ...}, ...]
 *                      → result.contingency_table (première clé = variable ligne)
 *   x, y             : noms des deux variables (result.x, result.y)
 */
export default function ContingencyTable({ contingencyTable = [], x = 'X', y = 'Y' }) {
  const [view, setView] = useState('counts') // counts | rowProfiles | colProfiles

  // La première colonne porte le nom de la variable ligne (x) ; les autres sont
  // les modalités de la variable colonne (y).
  const { rowLabels, colLabels, matrix } = useMemo(() => {
    if (!contingencyTable.length) return { rowLabels: [], colLabels: [], matrix: [] }
    const keys = Object.keys(contingencyTable[0])
    const rowKey = keys[0]
    const cols = keys.slice(1)
    const rows = contingencyTable.map((r) => String(r[rowKey]))
    const m = contingencyTable.map((r) => cols.map((c) => Number(r[c]) || 0))
    return { rowLabels: rows, colLabels: cols, matrix: m }
  }, [contingencyTable])

  const rowTotals = matrix.map((row) => row.reduce((a, b) => a + b, 0))
  const colTotals = colLabels.map((_, j) => matrix.reduce((a, row) => a + row[j], 0))
  const grandTotal = rowTotals.reduce((a, b) => a + b, 0)

  // Selon la vue : effectif brut, % de la ligne, ou % de la colonne.
  const cell = (i, j) => {
    const v = matrix[i][j]
    if (view === 'rowProfiles') return rowTotals[i] ? (v / rowTotals[i]) * 100 : 0
    if (view === 'colProfiles') return colTotals[j] ? (v / colTotals[j]) * 100 : 0
    return v
  }
  const isPct = view !== 'counts'
  const fmt = (v) => (isPct ? `${v.toFixed(1)}%` : String(v))

  // Intensité de fond proportionnelle à la valeur (repère visuel discret, accent).
  const maxForShade = useMemo(() => {
    if (view === 'counts') return Math.max(1, ...matrix.flat())
    return 100
  }, [matrix, view])

  const shade = (v) => {
    const t = Math.min(1, v / maxForShade)
    return `color-mix(in srgb, var(--accent) ${(t * 22).toFixed(1)}%, transparent)`
  }

  if (!contingencyTable.length) return null

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center justify-between gap-4">
        <Tabs
          items={[
            { value: 'counts', label: 'Effectifs' },
            { value: 'rowProfiles', label: 'Profils ligne' },
            { value: 'colProfiles', label: 'Profils colonne' },
          ]}
          value={view}
          onChange={setView}
        />
        <span className="eyebrow hidden sm:inline">
          {view === 'counts' && 'Nombre d\u2019observations par croisement'}
          {view === 'rowProfiles' && `Répartition en % à l\u2019intérieur de chaque ${x}`}
          {view === 'colProfiles' && `Répartition en % à l\u2019intérieur de chaque ${y}`}
        </span>
      </div>

      <div className="overflow-x-auto border border-border rounded-token-md">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-border">
              <th className="sticky left-0 z-10 bg-surface-2 text-left px-3 py-2 font-medium text-muted">
                <span className="font-mono text-[11px] text-subtle">{x} \\ {y}</span>
              </th>
              {colLabels.map((c) => (
                <th key={c} className="bg-surface-2 px-3 py-2 text-right font-medium text-fg whitespace-nowrap">
                  {c}
                </th>
              ))}
              <th className="bg-surface-2 px-3 py-2 text-right font-semibold text-fg border-l border-border">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rowLabels.map((r, i) => (
              <tr key={r} className="border-b border-border last:border-0">
                <th className="sticky left-0 z-10 bg-surface text-left px-3 py-2 font-medium text-fg whitespace-nowrap">
                  {r}
                </th>
                {colLabels.map((c, j) => {
                  const v = cell(i, j)
                  return (
                    <td
                      key={c}
                      className="px-3 py-2 text-right font-mono text-fg"
                      style={{ background: shade(v) }}
                    >
                      {fmt(v)}
                    </td>
                  )
                })}
                <td className="px-3 py-2 text-right font-mono font-semibold text-fg border-l border-border">
                  {view === 'rowProfiles' ? '100%' : view === 'colProfiles'
                    ? (grandTotal ? `${((rowTotals[i] / grandTotal) * 100).toFixed(1)}%` : '0%')
                    : rowTotals[i]}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-border-strong">
              <th className="sticky left-0 z-10 bg-surface-2 text-left px-3 py-2 font-semibold text-fg">
                Total
              </th>
              {colLabels.map((c, j) => (
                <td key={c} className="bg-surface-2 px-3 py-2 text-right font-mono font-semibold text-fg">
                  {view === 'colProfiles' ? '100%' : view === 'rowProfiles'
                    ? (grandTotal ? `${((colTotals[j] / grandTotal) * 100).toFixed(1)}%` : '0%')
                    : colTotals[j]}
                </td>
              ))}
              <td className="bg-surface-2 px-3 py-2 text-right font-mono font-semibold text-fg border-l border-border">
                {isPct ? '100%' : grandTotal}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="text-[12px] text-muted leading-relaxed">
        {view === 'counts' &&
          'Chaque case compte les observations qui croisent une modalité de ligne et une modalité de colonne.'}
        {view === 'rowProfiles' &&
          `Chaque ligne somme à 100% : on lit la composition d\u2019un ${x} donné selon les modalités de ${y}. Deux lignes aux profils proches se ressembleront sur le plan factoriel.`}
        {view === 'colProfiles' &&
          `Chaque colonne somme à 100% : on lit la composition d\u2019un ${y} donné selon les modalités de ${x}.`}
      </p>
    </div>
  )
}
