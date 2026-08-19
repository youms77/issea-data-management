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
export function ScatterPlot({ data, height }) {
  const t = useChartTheme()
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
      name: 'Observations',
      marker: {
        size: scatterSize(count),
        color: t.color.fg,
        opacity: scatterOpacity(count),
        line: { width: 0 },
      },
      hovertemplate: `${x_label} : %{x}<br>${y_label} : %{y}<extra></extra>`,
    }

    const line = regression && {
      type: 'scatter',
      mode: 'lines',
      x: [regression.x_min, regression.x_max],
      y: [regression.y_at_x_min, regression.y_at_x_max],
      name: 'Ajustement linéaire',
      line: { color: t.color.accent, width: 2.5 },
      hovertemplate:
        `Ajustement : y = ${fmtNum(regression.slope, 4)} x ${regression.intercept >= 0 ? '+' : '−'} ` +
        `${fmtNum(Math.abs(regression.intercept), 3)}<extra></extra>`,
    }

    return {
      traces: line ? [cloud, line] : [cloud],
      layout: mergeLayout(t.layout, {
        xaxis: { ...t.axis, title: axisTitle(x_label, t) },
        yaxis: { ...t.axis, title: axisTitle(y_label, t) },
        margin: { l: 68, r: 24, t: 12, b: 56 },
      }),
    }
  }, [points, regression, x_label, y_label, t])

  return (
    <Plot
      data={traces}
      layout={layout}
      config={t.config}
      style={{ height: '100%' }}
      ariaLabel={`Nuage de points de ${y_label} en fonction de ${x_label}, ${fmtInt(n)} observations`}
    />
  )
}

/** Note de bas de figure du nuage : les chiffres de la régression, en clair. */
export function scatterFootnote(data) {
  const { regression, n, n_displayed } = data
  if (!regression) return `n = ${fmtInt(n)}`
  const sampled = n_displayed && n_displayed < n
    ? ` · ${fmtInt(n_displayed)} points tracés sur ${fmtInt(n)}`
    : ''
  return (
    `R² = ${fmtNum(regression.r_squared, 4)} · pente = ${fmtNum(regression.slope, 4)} · ` +
    `ordonnée à l’origine = ${fmtNum(regression.intercept, 3)} · n = ${fmtInt(n)}${sampled}. ` +
    `Ajustement estimé sur les ${fmtInt(n)} observations.`
  )
}

/* ---------------------------------------------------------------------------
   Résidus contre valeurs prédites
   ------------------------------------------------------------------------ */
export function ResidualsPlot({ data }) {
  const t = useChartTheme()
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
      name: 'Résidus',
      marker: {
        size: scatterSize(count),
        color: t.color.fg,
        opacity: scatterOpacity(count),
        line: { width: 0 },
      },
      hovertemplate: `${x_label} : %{x}<br>Résidu : %{y}<extra></extra>`,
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
      fillcolor: withAlpha(t.color.accent, 0.07),
      line: { width: 0 },
      hoverinfo: 'skip',
      name: '± 2 écarts-types',
    }

    return {
      traces: [band, cloud].filter(Boolean),
      layout: mergeLayout(t.layout, {
        xaxis: { ...t.axis, title: axisTitle(x_label, t) },
        yaxis: {
          ...t.axis,
          title: axisTitle(y_label, t),
          zeroline: true,
          zerolinecolor: t.color.accent,
          zerolinewidth: 1.5,
        },
        margin: { l: 68, r: 24, t: 12, b: 56 },
      }),
    }
  }, [points, x_label, y_label, residuals_std, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel="Résidus en fonction des valeurs prédites" />
}

export function residualsFootnote(data) {
  return (
    `Moyenne des résidus = ${fmtNum(data.residuals_mean, 3)} · ` +
    `écart-type = ${fmtNum(data.residuals_std, 3)} · n = ${fmtInt(data.n)}. ` +
    `La bande couvre ± 2 écarts-types : un nuage qui s’élargit vers la droite signale une variance non constante.`
  )
}

/* ---------------------------------------------------------------------------
   Densité conjointe (noyau gaussien calculé côté serveur)
   ------------------------------------------------------------------------ */
export function Density2D({ data }) {
  const t = useChartTheme()
  const { grid = [], x_edges = [], y_edges = [], x_label, y_label } = data

  const { traces, layout } = useMemo(() => {
    const surface = {
      type: 'contour',
      x: x_edges,
      y: y_edges,
      z: grid,
      colorscale: t.sequential,
      contours: { coloring: 'heatmap' },
      line: { width: 0.5, color: withAlpha(t.color.surface, 0.35) },
      /* La barre de couleur manquait : sans elle, une zone sombre ne veut rien
         dire de précis. Elle porte désormais son unité. */
      colorbar: {
        title: { text: 'Densité', font: t.axisTitleFont, side: 'right' },
        thickness: 10,
        len: 0.85,
        outlinewidth: 0,
        tickfont: { family: t.font.mono, size: 10, color: t.color.subtle },
      },
      hovertemplate: `${x_label} : %{x:.3g}<br>${y_label} : %{y:.3g}<br>densité : %{z:.3g}<extra></extra>`,
    }

    return {
      traces: [surface],
      layout: mergeLayout(t.layout, {
        xaxis: { ...t.axis, title: axisTitle(x_label, t) },
        yaxis: { ...t.axis, title: axisTitle(y_label, t) },
        margin: { l: 68, r: 12, t: 12, b: 56 },
      }),
    }
  }, [grid, x_edges, y_edges, x_label, y_label, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel={`Densité conjointe de ${x_label} et ${y_label}`} />
}

export function density2dFootnote(data) {
  const method = data.fallback === 'histogram2d'
    ? 'Histogramme bidimensionnel (l’estimation par noyau n’a pas convergé)'
    : 'Densité estimée par noyau gaussien'
  return `${method} · n = ${fmtInt(data.n)}. Plus la zone est intense, plus les observations y sont concentrées.`
}
