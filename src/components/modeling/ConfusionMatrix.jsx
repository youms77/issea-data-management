import { cn } from '../ui.jsx'

/**
 * Matrice de confusion générique (K classes). Partagée entre la classification
 * binaire (2×2, libellés VP/FP/FN/VN) et multiclasse (K×K).
 *
 * Props :
 *  - classes       : ordre des classes (lignes = colonnes)
 *  - cells         : [{ actual, predicted, count, pct }]
 *  - positiveClass : classe positive (binaire uniquement) — active les libellés FR
 */
export default function ConfusionMatrix({ classes = [], cells = [], positiveClass = null }) {
  const cell = (actual, predicted) => cells.find((c) => c.actual === actual && c.predicted === predicted)
  const isBinary = classes.length === 2

  const binaryLabel = (actual, predicted) => {
    if (!isBinary || !positiveClass) return null
    const actualPos = actual === positiveClass
    const predPos = predicted === positiveClass
    if (actualPos && predPos) return 'Vrai positif'
    if (!actualPos && !predPos) return 'Vrai négatif'
    if (!actualPos && predPos) return 'Faux positif'
    return 'Faux négatif'
  }

  return (
    <div className="overflow-x-auto">
      <table className="text-[12.5px]" style={{ borderCollapse: 'separate', borderSpacing: 6 }}>
        <thead>
          <tr>
            <th className="text-[11px] font-medium text-subtle text-left pb-1 pr-2">Réel \ Prédit</th>
            {classes.map((c) => (
              <th key={c} className="px-2 py-1 text-[12px] font-medium text-muted whitespace-nowrap text-center">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {classes.map((actual) => (
            <tr key={actual}>
              <th className="pr-3 py-1 text-[12px] font-medium text-muted text-left whitespace-nowrap">{actual}</th>
              {classes.map((predicted) => {
                const c = cell(actual, predicted) || { count: 0, pct: 0 }
                const diag = actual === predicted
                const label = binaryLabel(actual, predicted)
                return (
                  <td
                    key={predicted}
                    className={cn(
                      'rounded-token-md border px-3 py-2.5 text-center min-w-[92px]',
                      diag
                        ? 'border-transparent bg-[color-mix(in_srgb,var(--success)_14%,transparent)]'
                        : 'border-border bg-surface-2'
                    )}
                  >
                    <div className="font-mono tabular-nums text-[15px] font-semibold text-fg">{c.count}</div>
                    <div className="font-mono tabular-nums text-[11px] text-subtle">{c.pct} %</div>
                    {label && <div className="text-[10px] text-subtle mt-0.5">{label}</div>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}