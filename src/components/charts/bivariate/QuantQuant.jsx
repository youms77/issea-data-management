/* =============================================================================
   Bivariée — quantitative × quantitative
   -----------------------------------------------------------------------------
   Nuage de points, résidus, densité conjointe.

   Les chiffres affichés (pente, ordonnée à l'origine, R², écart-type des
   résidus) sont TOUS calculés par le backend sur l'échantillon complet, même
   quand le nuage n'en montre qu'un sous-ensemble de 2 000 points. Rien n'est
   réestimé côté navigateur : ce serait un autre résultat, et un résultat faux.
   ========================================================================== */

import { useMemo } from 'react'
import Plot from '../Plot.jsx'
import { useChartTheme, withAlpha } from '../../../lib/chartTheme.js'
import {
  axisTitle, fmtInt, fmtNum, mergeLayout, scatterOpacity, scatterSize, scatterType,
} from '../plotHelpers.js'

/* ---------------------------------------------------------------------------
   Nuage de points + droite de régression
   ------------------------------------------------------------------------ */
export function ScatterPlot({ data, height, t: tr }) {
  const theme = useChartTheme()
  const { points = [], regression, x_label, y_label, n } = data

  const { traces, layout } = useMemo(() => {
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const count = xs.length

    const cloud = {
      type: scatterType(count),
      mode: 'markers',
      x: xs,
      y: ys,
      name: tr('charts.traceNames.observations'),
      marker: {
        size: scatterSize(count),
        color: theme.color.fg,
        opacity: scatterOpacity(count),
        line: { width: 0 },
      },
      hovertemplate: `${tr('charts.hover.xLabel', { label: x_label })}<br>${tr('charts.hover.yLabel', { label: y_label })}<extra></extra>`,
    }

    const line = regression && {
      type: 'scatter',
      mode: 'lines',
      x: [regression.x_min, regression.x_max],
      y: [regression.y_at_x_min, regression.y_at_x_max],
      name: tr('charts.traceNames.linearFit'),
      line: { color: theme.color.accent, width: 2.5 },
      hovertemplate:
        tr('charts.hover.fitFormula', {
          slope: fmtNum(regression.slope, 4),
          sign: regression.intercept >= 0 ? '+' : '−',
          intercept: fmtNum(Math.abs(regression.intercept), 3),
        }) + '<extra></extra>',
    }

    return {
      traces: line ? [cloud, line] : [cloud],
      layout: mergeLayout(theme.layout, {
        xaxis: { ...theme.axis, title: axisTitle(x_label, theme) },
        yaxis: { ...theme.axis, title: axisTitle(y_label, theme) },
        margin: { l: 68, r: 24, t: 12, b: 56 },
      }),
    }
  }, [points, regression, x_label, y_label, theme, tr])

  return (
    <Plot
      data={traces}
      layout={layout}
      config={theme.config}
      style={{ height: '100%' }}
      ariaLabel={tr('charts.ariaLabels.scatter', { y: y_label, x: x_label, n: fmtInt(n) })}
    />
  )
}

/** Note de bas de figure du nuage : les chiffres de la régression, en clair. */
export function scatterFootnote(data, t) {
  const { regression, n, n_displayed } = data
  if (!regression) return t('charts.meta.scatter.footnoteNoRegression', { n: fmtInt(n) })
  const sampled = n_displayed && n_displayed < n
    ? t('charts.meta.scatter.sampledSuffix', { displayed: fmtInt(n_displayed), total: fmtInt(n) })
    : ''
  return t('charts.meta.scatter.footnote', {
    r2: fmtNum(regression.r_squared, 4),
    slope: fmtNum(regression.slope, 4),
    intercept: fmtNum(regression.intercept, 3),
    n: fmtInt(n),
    sampled,
  })
}

/* ---------------------------------------------------------------------------
   Résidus contre valeurs prédites
   ------------------------------------------------------------------------ */
export function ResidualsPlot({ data, t: tr }) {
  const theme = useChartTheme()
  const { points = [], x_label, y_label, residuals_std } = data

  const { traces, layout } = useMemo(() => {
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const count = xs.length
    const xMin = Math.min(...xs)
    const xMax = Math.max(...xs)
    const s = Number(residuals_std) || 0

    const cloud = {
      type: scatterType(count),
      mode: 'markers',
      x: xs,
      y: ys,
      name: tr('charts.traceNames.residuals'),
      marker: {
        size: scatterSize(count),
        color: theme.color.fg,
        opacity: scatterOpacity(count),
        line: { width: 0 },
      },
      hovertemplate: `${tr('charts.hover.xLabel', { label: x_label })}<br>${tr('charts.hover.residualValue')}<extra></extra>`,
    }

    /* Bande à ±2 écarts-types. L'écart-type vient du backend, calculé sur TOUS
       les résidus : la bande reste juste même si le nuage est sous-échantillonné.
       C'est ce qui permet de lire d'un coup d'œil si la dispersion s'ouvre avec
       la valeur prédite (hétéroscédasticité). */
    const band = s > 0 && {
      type: 'scatter',
      mode: 'lines',
      x: [xMin, xMax, xMax, xMin],
      y: [2 * s, 2 * s, -2 * s, -2 * s],
      fill: 'toself',
      fillcolor: withAlpha(theme.color.accent, 0.07),
      line: { width: 0 },
      hoverinfo: 'skip',
      name: tr('charts.traceNames.twoStdBand'),
    }

    return {
      traces: [band, cloud].filter(Boolean),
      layout: mergeLayout(theme.layout, {
        xaxis: { ...theme.axis, title: axisTitle(x_label, theme) },
        yaxis: {
          ...theme.axis,
          title: axisTitle(tr('charts.axis.residual'), theme),
          zeroline: true,
          zerolinecolor: theme.color.accent,
          zerolinewidth: 1.5,
        },
        margin: { l: 68, r: 24, t: 12, b: 56 },
      }),
    }
  }, [points, x_label, y_label, residuals_std, theme, tr])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={tr('charts.ariaLabels.residuals')} />
}

export function residualsFootnote(data, t) {
  return t('charts.meta.residuals.footnote', {
    mean: fmtNum(data.residuals_mean, 3),
    std: fmtNum(data.residuals_std, 3),
    n: fmtInt(data.n),
  })
}

/* ---------------------------------------------------------------------------
   Densité conjointe (noyau gaussien calculé côté serveur)
   ------------------------------------------------------------------------ */
export function Density2D({ data, t: tr }) {
  const theme = useChartTheme()
  const { grid = [], x_edges = [], y_edges = [], x_label, y_label } = data

  const { traces, layout } = useMemo(() => {
    const surface = {
      type: 'contour',
      x: x_edges,
      y: y_edges,
      z: grid,
      colorscale: theme.sequential,
      contours: { coloring: 'heatmap' },
      line: { width: 0.5, color: withAlpha(theme.color.surface, 0.35) },
      /* La barre de couleur manquait : sans elle, une zone sombre ne veut rien
         dire de précis. Elle porte désormais son unité. */
      colorbar: {
        title: { text: tr('charts.axis.density'), font: theme.axisTitleFont, side: 'right' },
        thickness: 10,
        len: 0.85,
        outlinewidth: 0,
        tickfont: { family: theme.font.mono, size: 10, color: theme.color.subtle },
      },
      hovertemplate: tr('charts.hover.densityXY', { xLabel: x_label, yLabel: y_label }) + '<extra></extra>',
    }

    return {
      traces: [surface],
      layout: mergeLayout(theme.layout, {
        xaxis: { ...theme.axis, title: axisTitle(x_label, theme) },
        yaxis: { ...theme.axis, title: axisTitle(y_label, theme) },
        margin: { l: 68, r: 12, t: 12, b: 56 },
      }),
    }
  }, [grid, x_edges, y_edges, x_label, y_label, theme, tr])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={tr('charts.ariaLabels.density2d', { x: x_label, y: y_label })} />
}

export function density2dFootnote(data, t) {
  const method = data.fallback === 'histogram2d'
    ? t('charts.meta.density2d.footnoteHistogram')
    : t('charts.meta.density2d.footnoteKde')
  return t('charts.meta.density2d.footnote', { method, n: fmtInt(data.n) })
}
