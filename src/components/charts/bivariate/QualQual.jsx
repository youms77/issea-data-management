/* =============================================================================
   Bivariée — qualitative × qualitative
   -----------------------------------------------------------------------------
   Tableau croisé en carte de chaleur, barres empilées, mosaïque.

   Convention de lecture du backend, respectée partout ici :
     `rows` = modalités de `x_label`   (première variable)
     `cols` = modalités de `y_label`   (seconde variable)
     `counts[r][c]` = effectif du croisement.

   Deux corrections de fond par rapport à la version précédente :

   1. LES COULEURS NE SE RÉPÈTENT PLUS. L'ancien code alternait trois couleurs
      seulement : au-delà de trois modalités, deux catégories différentes
      recevaient la même teinte et la légende devenait fausse. On utilise la
      palette catégorielle du thème, étendue si nécessaire.

   2. LE SIGNE DES RÉSIDUS SE LIT. Un résidu standardisé est une grandeur
      divergente autour de zéro ; il était rendu par l'accent d'un côté et par
      la couleur du texte de l'autre, ce qui ne se lisait pas. Il utilise
      désormais une échelle divergente centrée sur zéro.
   ========================================================================== */

import { useMemo, useState } from 'react'
import Plot from '../Plot.jsx'
import { Tabs } from '../../ui.jsx'
import { useChartTheme } from '../../../lib/chartTheme.js'
import { axisTitle, fmtInt, mergeLayout, tickAngle } from '../plotHelpers.js'

/* ---------------------------------------------------------------------------
   Carte de chaleur du tableau croisé
   ------------------------------------------------------------------------ */
export function ContingencyHeatmap({ data, t: tr }) {
  const theme = useChartTheme()
  const [view, setView] = useState('counts')
  const { rows = [], cols = [], counts = [], percentages = [], residuals = [], x_label, y_label } = data
  const VIEWS = useMemo(() => ([
    { value: 'counts', label: tr('charts.views.counts') },
    { value: 'pct', label: tr('charts.views.pct') },
    { value: 'residuals', label: tr('charts.views.residuals') },
  ]), [tr])

  const { traces, layout } = useMemo(() => {
    const z = view === 'counts' ? counts : view === 'pct' ? percentages : residuals
    const isDiverging = view === 'residuals'

    let extent = 0
    z.forEach((row) => row.forEach((v) => {
      const a = Math.abs(v)
      if (a > extent) extent = a
    }))

    const template =
      view === 'pct' ? '%{z:.1f} %' : view === 'residuals' ? '%{z:.2f}' : '%{z:.0f}'

    const heat = {
      type: 'heatmap',
      x: cols,
      y: rows,
      z,
      colorscale: isDiverging ? theme.diverging : theme.sequential,
      ...(isDiverging ? { zmid: 0, zmin: -extent, zmax: extent } : { zmin: 0 }),
      xgap: 2,
      ygap: 2,
      texttemplate: template,
      textfont: { family: theme.font.mono, size: 11 },
      colorbar: {
        title: {
          text: view === 'counts' ? tr('charts.colorbar.counts') : view === 'pct' ? tr('charts.colorbar.pct') : tr('charts.colorbar.residual'),
          font: theme.axisTitleFont,
          side: 'right',
        },
        thickness: 10,
        len: 0.85,
        outlinewidth: 0,
        tickfont: { family: theme.font.mono, size: 10, color: theme.color.subtle },
      },
      hovertemplate:
        (view === 'pct' ? tr('charts.hover.heatmapPct', { xLabel: x_label, yLabel: y_label })
          : view === 'residuals' ? tr('charts.hover.heatmapResiduals', { xLabel: x_label, yLabel: y_label })
          : tr('charts.hover.heatmapCounts', { xLabel: x_label, yLabel: y_label })) +
        '<extra></extra>',
    }

    return {
      traces: [heat],
      layout: mergeLayout(theme.layout, {
        xaxis: {
          ...theme.axis,
          type: 'category',
          side: 'bottom',
          tickangle: tickAngle(cols),
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(y_label, theme),
        },
        yaxis: {
          ...theme.axis,
          type: 'category',
          autorange: 'reversed',
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(x_label, theme),
        },
        margin: { l: 140, r: 12, t: 12, b: 64 },
      }),
    }
  }, [view, counts, percentages, residuals, rows, cols, x_label, y_label, theme, tr])

  return (
    <div className="h-full flex flex-col gap-3">
      <div className="shrink-0 overflow-x-auto">
        <Tabs items={VIEWS} value={view} onChange={setView} />
      </div>
      <div className="flex-1 min-h-0">
        <Plot
          data={traces}
          layout={layout}
          config={theme.config}
          style={{ height: '100%' }}
          ariaLabel={tr('charts.ariaLabels.heatmap', { x: x_label, y: y_label })}
        />
      </div>
      {view === 'residuals' && (
        <p className="shrink-0 text-[11.5px] text-subtle leading-relaxed">
          {tr('charts.meta.heatmap.residualsHelp')}
        </p>
      )}
    </div>
  )
}

export function contingencyFootnote(data, t) {
  return t('charts.meta.heatmap.footnote', {
    nRows: data.rows?.length ?? 0, xLabel: data.x_label, nCols: data.cols?.length ?? 0, yLabel: data.y_label,
    total: fmtInt(data.grand_total),
  })
}

/* ---------------------------------------------------------------------------
   Barres empilées à 100 % — la composition de chaque ligne
   ------------------------------------------------------------------------ */
export function StackedBars({ data, t: tr }) {
  const theme = useChartTheme()
  const { rows = [], cols = [], counts = [], row_totals = [], x_label, y_label } = data

  const { traces, layout } = useMemo(() => {
    const palette = theme.categorical(cols.length)

    const out = cols.map((col, c) => ({
      type: 'bar',
      orientation: 'h',
      name: String(col),
      y: rows.map(String),
      x: rows.map((_, r) => {
        const total = row_totals[r] || 1
        return ((counts[r]?.[c] ?? 0) / total) * 100
      }),
      customdata: rows.map((_, r) => [counts[r]?.[c] ?? 0, row_totals[r] ?? 0]),
      marker: { color: palette[c], line: { width: 0 } },
      hovertemplate: tr('charts.hover.stackedBar', { xLabel: x_label, yLabel: y_label, col }) + '<extra></extra>',
    }))

    return {
      traces: out,
      layout: mergeLayout(theme.layout, {
        barmode: 'stack',
        bargap: 0.35,
        showlegend: true,
        xaxis: {
          ...theme.axis,
          range: [0, 100],
          ticksuffix: ' %',
          title: axisTitle(tr('charts.axis.compositionAccordingTo', { y: y_label }), theme),
        },
        yaxis: {
          ...theme.axis,
          type: 'category',
          autorange: 'reversed',
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(x_label, theme),
        },
        // `traceorder: normal` : la légende se lit dans l'ordre où les segments
        // s'empilent de gauche à droite. Plotly l'inverse par défaut sur les
        // barres empilées, ce qui oblige à lire la légende à l'envers.
        legend: { ...theme.layout.legend, y: -0.22, traceorder: 'normal' },
        margin: { l: 140, r: 24, t: 12, b: 84 },
      }),
    }
  }, [rows, cols, counts, row_totals, x_label, y_label, theme, tr])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={tr('charts.ariaLabels.stackedBar', { x: x_label, y: y_label })} />
}

/* Barres groupées. Complément indispensable des barres empilées : celles-ci
   ramènent chaque modalité à 100 % et permettent de comparer des compositions,
   au prix de la disparition complète des effectifs. Ici les barres sont
   juxtaposées et graduées en effectif brut, ce qui rend la comparaison directe
   entre deux cases du tableau et fait apparaître les groupes trop petits pour
   qu'on commente leur composition. */
export function GroupedBars({ data, t: tr }) {
  const theme = useChartTheme()
  const { rows = [], cols = [], counts = [], row_totals = [], x_label, y_label } = data

  const { traces, layout } = useMemo(() => {
    const palette = theme.categorical(cols.length)

    const out = cols.map((col, c) => ({
      type: 'bar',
      orientation: 'h',
      name: String(col),
      y: rows.map(String),
      x: rows.map((_, r) => counts[r]?.[c] ?? 0),
      customdata: rows.map((_, r) => {
        const total = row_totals[r] || 0
        const value = counts[r]?.[c] ?? 0
        return [total, total > 0 ? (value / total) * 100 : 0]
      }),
      marker: { color: palette[c], line: { width: 0 } },
      hovertemplate: tr('charts.hover.groupedBar', { xLabel: x_label, yLabel: y_label, col }) + '<extra></extra>',
    }))

    return {
      traces: out,
      layout: mergeLayout(theme.layout, {
        barmode: 'group',
        bargap: 0.3,
        bargroupgap: 0.08,
        showlegend: true,
        xaxis: { ...theme.axis, rangemode: 'tozero', title: axisTitle(tr('charts.axis.effective'), theme) },
        yaxis: {
          ...theme.axis,
          type: 'category',
          autorange: 'reversed',
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(x_label, theme),
        },
        legend: { ...theme.layout.legend, y: -0.22, traceorder: 'normal' },
        margin: { l: 140, r: 24, t: 12, b: 84 },
      }),
    }
  }, [rows, cols, counts, row_totals, x_label, y_label, theme, tr])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={tr('charts.ariaLabels.groupedBar', { x: x_label, y: y_label })} />
}

export function groupedFootnote(data, t) {
  const smallest = Math.min(...(data.row_totals || [0]))
  const alerte = smallest > 0 && smallest < 30
    ? t('charts.meta.groupedBar.alerte', { xLabel: data.x_label, count: fmtInt(smallest) })
    : ''
  return t('charts.meta.groupedBar.footnote', { alerte, total: fmtInt(data.grand_total) })
}

export function stackedFootnote(data, t) {
  return t('charts.meta.stackedBar.footnote', { xLabel: data.x_label, total: fmtInt(data.grand_total) })
}

/* ---------------------------------------------------------------------------
   Mosaïque — largeur proportionnelle à l'effectif, hauteur à la composition
   -----------------------------------------------------------------------------
   L'ancienne version était un SVG à `viewBox`, dont le texte grossissait ou
   rapetissait avec le conteneur. On la reconstruit avec des barres empilées de
   LARGEUR VARIABLE, ce qui est exactement la définition d'une mosaïque, et
   rend le survol disponible sans effort.
   ------------------------------------------------------------------------ */
export function MosaicPlot({ data, t: tr }) {
  const theme = useChartTheme()
  const { rows = [], cols = [], counts = [], row_totals = [], grand_total = 0, x_label, y_label } = data

  const { traces, layout } = useMemo(() => {
    const palette = theme.categorical(cols.length)
    const gap = 0.008 // respiration entre colonnes, en fraction de la largeur

    // Position et largeur de chaque colonne, proportionnelles à son effectif.
    const widths = rows.map((_, r) => Math.max((row_totals[r] || 0) / (grand_total || 1) - gap, 0.004))
    const centers = []
    let cursor = 0
    widths.forEach((w) => {
      centers.push(cursor + w / 2)
      cursor += w + gap
    })

    const out = cols.map((col, c) => ({
      type: 'bar',
      name: String(col),
      x: centers,
      y: rows.map((_, r) => {
        const total = row_totals[r] || 1
        return ((counts[r]?.[c] ?? 0) / total) * 100
      }),
      width: widths,
      marker: { color: palette[c], line: { width: 0 } },
      customdata: rows.map((_, r) => [String(rows[r]), counts[r]?.[c] ?? 0, row_totals[r] ?? 0]),
      hovertemplate: tr('charts.hover.mosaic', { xLabel: x_label, yLabel: y_label, col }) + '<extra></extra>',
    }))

    return {
      traces: out,
      layout: mergeLayout(theme.layout, {
        barmode: 'stack',
        showlegend: true,
        xaxis: {
          ...theme.axis,
          tickmode: 'array',
          tickvals: centers,
          ticktext: rows.map(String),
          tickangle: tickAngle(rows),
          range: [-0.01, cursor],
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(tr('charts.axis.widthProportionalTo', { x: x_label }), theme),
        },
        yaxis: {
          ...theme.axis,
          range: [0, 100],
          ticksuffix: ' %',
          title: axisTitle(tr('charts.axis.partOf', { y: y_label }), theme),
        },
        legend: { ...theme.layout.legend, y: -0.28, traceorder: 'normal' },
        margin: { l: 68, r: 24, t: 12, b: 96 },
      }),
    }
  }, [rows, cols, counts, row_totals, grand_total, x_label, y_label, theme, tr])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={tr('charts.ariaLabels.mosaic', { x: x_label, y: y_label })} />
}

export function mosaicFootnote(data, t) {
  return t('charts.meta.mosaic.footnote', { xLabel: data.x_label, yLabel: data.y_label, total: fmtInt(data.grand_total) })
}
