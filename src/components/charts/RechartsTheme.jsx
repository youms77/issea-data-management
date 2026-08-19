/* =============================================================================
   Recharts, habillé par le thème commun
   -----------------------------------------------------------------------------
   Le module Modélisation garde Recharts : ses figures sont des courbes, des
   nuages et des barres, que cette librairie rend très bien, et une migration
   de vingt-quatre graphiques n'apporterait rien qu'un risque en phase de
   finalisation.

   En revanche il n'y avait aucune raison qu'elles ne RESSEMBLENT pas aux
   autres. Le module cumulait trois info-bulles différentes (`TOOLTIP_STYLE`,
   `PointTooltip`, des `contentStyle` posés à la volée) et deux conventions
   d'axes. Tout passe désormais par src/lib/chartTheme.js, la même source que
   les figures plotly : mêmes polices, mêmes graduations, même info-bulle.
   ========================================================================== */

import { useChartTheme } from '../../lib/chartTheme.js'

/** Info-bulle commune. `rows` permet de composer un contenu sur mesure. */
export function ChartTooltip({ active, payload, label, formatter, labelFormatter, rows }) {
  const t = useChartTheme()
  if (!active || !payload?.length) return null

  const items = rows
    ? rows(payload[0]?.payload, payload)
    : payload.map((p) => ({
      key: p.dataKey ?? p.name,
      label: p.name,
      value: formatter ? formatter(p.value, p) : p.value,
      color: p.color || p.fill,
    }))

  const heading = labelFormatter ? labelFormatter(label) : label

  return (
    <div
      className="rounded-token-md border border-border bg-surface shadow-token-md px-3 py-2 text-[12px]"
      style={{ fontFamily: t.font.sans }}
    >
      {heading !== undefined && heading !== null && heading !== '' && (
        <div className="font-semibold text-fg mb-1">{String(heading)}</div>
      )}
      {items.filter(Boolean).map((it, i) => (
        <div key={it.key ?? i} className="flex items-center gap-2 text-muted leading-relaxed">
          {it.color && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: it.color }} />}
          {it.label && <span>{it.label}</span>}
          <span className="font-mono text-fg ml-auto">{String(it.value)}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * Réglages d'axes, de grille et de curseur, dans la forme attendue par Recharts.
 * Usage : `const rc = useRechartsTheme()` puis `<XAxis {...rc.xAxis} />`.
 */
export function useRechartsTheme() {
  const t = useChartTheme()
  return {
    color: t.color,
    series: t.series,
    categorical: t.categorical,
    grid: { stroke: t.recharts.grid.stroke, strokeDasharray: '0' },
    xAxis: {
      tick: t.recharts.tick,
      axisLine: t.recharts.axisLine,
      tickLine: t.recharts.axisLine,
    },
    yAxis: {
      tick: t.recharts.tick,
      axisLine: t.recharts.axisLine,
      tickLine: t.recharts.axisLine,
    },
    cursorFill: t.recharts.cursor,
    cursorLine: { strokeDasharray: '3 3', stroke: t.color.borderStrong },
  }
}
