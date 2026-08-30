/* =============================================================================
   Multivariée — éboulis, qualité de représentation, cercle de corrélation
   -----------------------------------------------------------------------------
   Toutes les coordonnées, inerties et qualités viennent de /pca/run, /ca/run et
   /mca/run. Rien n'est réestimé ici.

   Une note sur ce qui N'EST PAS tracé : le critère de Kaiser (valeur propre
   supérieure à 1) manque volontairement à l'éboulis. Le backend renvoie des
   POURCENTAGES d'inertie, pas les valeurs propres ; les reconstruire côté
   navigateur supposerait de connaître l'inertie totale, qui dépend de la
   méthode et du nombre d'axes conservés. Une ligne fausse serait pire que pas
   de ligne. Le seuil des 80 % cumulés, lui, se lit directement dans les données
   fournies : il est tracé.
   ========================================================================== */

import { useMemo } from 'react'
import Plot from '../Plot.jsx'
import { useChartTheme, withAlpha } from '../../../lib/chartTheme.js'
import { axisTitle, fmtNum, mergeLayout } from '../plotHelpers.js'

/* ---------------------------------------------------------------------------
   Éboulis des valeurs propres
   ------------------------------------------------------------------------ */
export function ScreePlot({ axes = [], variancePct = [], cumulativePct = [], threshold = 80, t }) {
  const theme = useChartTheme()

  const { traces, layout } = useMemo(() => {
    // Premier axe qui atteint le seuil : au-delà, on n'apprend plus grand-chose.
    const reachIndex = cumulativePct.findIndex((v) => v >= threshold)
    const kept = reachIndex >= 0 ? reachIndex + 1 : axes.length

    const bars = {
      type: 'bar',
      name: t('charts.screeBarName'),
      x: axes,
      y: variancePct,
      marker: {
        // Les axes retenus ressortent, les suivants s'effacent : la décision se
        // lit sur le graphique au lieu de se déduire du tableau.
        color: axes.map((_, i) => (i < kept ? theme.color.accent : withAlpha(theme.color.accent, 0.28))),
        line: { width: 0 },
      },
      hovertemplate: `%{x}<br>${t('charts.screeBarHoverLabel')} : %{y:.2f} %<extra></extra>`,
    }

    const line = {
      type: 'scatter',
      mode: 'lines+markers',
      name: t('charts.screeLineName'),
      x: axes,
      y: cumulativePct,
      yaxis: 'y2',
      line: { color: theme.color.fg, width: 1.8 },
      marker: { size: 6, color: theme.color.fg },
      hovertemplate: `%{x}<br>${t('charts.screeLineHoverLabel')} : %{y:.2f} %<extra></extra>`,
    }

    return {
      traces: [bars, line],
      layout: mergeLayout(theme.layout, {
        showlegend: true,
        legend: { ...theme.layout.legend, y: -0.24, traceorder: 'normal' },
        xaxis: { ...theme.axis, type: 'category', gridcolor: 'rgba(0,0,0,0)' },
        yaxis: { ...theme.axis, title: axisTitle(t('charts.screeYAxis'), theme), rangemode: 'tozero', ticksuffix: ' %' },
        yaxis2: {
          ...theme.axis,
          title: axisTitle(t('charts.screeY2Axis'), theme),
          overlaying: 'y',
          side: 'right',
          range: [0, 105],
          ticksuffix: ' %',
          gridcolor: 'rgba(0,0,0,0)',
        },
        shapes: [{
          type: 'line',
          xref: 'paper', yref: 'y2',
          x0: 0, x1: 1, y0: threshold, y1: threshold,
          line: { color: theme.color.subtle, width: 1.2, dash: 'dash' },
          label: {
            text: t('charts.screeThresholdLabel', { threshold }),
            font: { family: theme.font.mono, size: 10, color: theme.color.subtle },
            textposition: 'start',
            yanchor: 'bottom',
            xanchor: 'left',
          },
        }],
        margin: { l: 64, r: 64, t: 28, b: 76 },
      }),
    }
  }, [axes, variancePct, cumulativePct, threshold, theme, t])

  return <Plot data={traces} layout={layout} config={theme.configStatic} style={{ height: '100%' }} ariaLabel={t('charts.screeAria')} />
}

export function screeFootnote(axes = [], cumulativePct = [], threshold = 80, t) {
  const idx = cumulativePct.findIndex((v) => v >= threshold)
  if (idx < 0) {
    const last = cumulativePct[cumulativePct.length - 1]
    return t('charts.screeFootnoteDiffuse', { count: axes.length, pct: fmtNum(last, 1), threshold })
  }
  return t('charts.screeFootnoteReach', { count: idx + 1, pct: fmtNum(cumulativePct[idx], 1) })
}

/* ---------------------------------------------------------------------------
   Qualité de représentation des variables (cos²)
   ------------------------------------------------------------------------ */
export function Cos2Quality({ cos2 = [], axes = [], axeX = null, axeY = null, labelKey = 'variable', t }) {
  const theme = useChartTheme()
  const ax = axeX || axes[0] || 'F1'
  const ay = axeY || axes[1] || 'F2'

  const { traces, layout, count } = useMemo(() => {
    // `labelKey` : « variable » en ACP, « category » en AFC, « modality » en ACM.
    const rows = cos2
      .map((r) => ({ variable: r[labelKey] ?? r.variable ?? r.category ?? r.modality, quality: ((r[ax] ?? 0) + (r[ay] ?? 0)) * 100 }))
      .sort((a, b) => a.quality - b.quality) // croissant : le meilleur finit en haut

    // Trois paliers de lecture, alignés sur les seuils d'usage : bien représentée
    // au-delà de 70 %, correctement entre 40 et 70, mal en dessous.
    const color = (q) => (q >= 70 ? theme.color.accent : q >= 40 ? withAlpha(theme.color.accent, 0.55) : theme.color.subtle)
    const planeLabel = `${t('charts.cos2PlanePre')} ${ax} × ${ay}${t('charts.cos2PlanePost')}`

    return {
      count: rows.length,
      traces: [{
        type: 'bar',
        orientation: 'h',
        y: rows.map((r) => r.variable),
        x: rows.map((r) => r.quality),
        marker: { color: rows.map((r) => color(r.quality)), line: { width: 0 } },
        text: rows.map((r) => `${r.quality.toFixed(0)} %`),
        textposition: 'outside',
        textfont: { family: theme.font.mono, size: 10, color: theme.color.subtle },
        cliponaxis: false,
        hovertemplate: `%{y}<br>${planeLabel} : %{x:.1f} %<extra></extra>`,
      }],
      layout: mergeLayout(theme.layout, {
        xaxis: { ...theme.axis, range: [0, 105], ticksuffix: ' %', title: axisTitle(planeLabel, theme) },
        yaxis: { ...theme.axis, type: 'category', gridcolor: 'rgba(0,0,0,0)' },
        shapes: [70, 40].map((v) => ({
          type: 'line',
          xref: 'x', yref: 'paper',
          x0: v, x1: v, y0: 0, y1: 1,
          line: { color: theme.color.border, width: 1, dash: 'dot' },
        })),
        margin: { l: 170, r: 56, t: 12, b: 56 },
        bargap: 0.4,
      }),
    }
  }, [cos2, ax, ay, labelKey, theme, t])

  return (
    <Plot
      data={traces}
      layout={layout}
      config={theme.configStatic}
      style={{ height: Math.max(200, 90 + count * 30) }}
      ariaLabel={t('charts.cos2Aria')}
    />
  )
}

/* ---------------------------------------------------------------------------
   Cercle de corrélation
   -----------------------------------------------------------------------------
   Ajouts par rapport à la version dessinée à la main : le cercle intermédiaire
   à 0,5 (en deçà, une variable est mal représentée et sa position ne doit pas
   être commentée), des axes gradués, et une couleur de flèche qui suit le cos².
   ------------------------------------------------------------------------ */
export function CorrelationCircle({
  loadings = [], cos2 = [], axes = [], variancePct = [], axeX = null, axeY = null, t,
}) {
  const theme = useChartTheme()
  const ax = axeX || axes[0] || 'F1'
  const ay = axeY || axes[1] || 'F2'
  const ix = axes.indexOf(ax)
  const iy = axes.indexOf(ay)

  const { traces, layout } = useMemo(() => {
    const q = Object.fromEntries(cos2.map((r) => [r.variable, (r[ax] ?? 0) + (r[ay] ?? 0)]))

    const arrows = []
    const labelX = []
    const labelY = []
    const labelText = []
    const labelColor = []

    loadings.forEach((row) => {
      const x = Number(row[ax] ?? 0)
      const y = Number(row[ay] ?? 0)
      const strength = Math.min(1, Math.max(0, q[row.variable] ?? 0.5))
      const color = strength >= 0.5 ? theme.color.accent : withAlpha(theme.color.accent, 0.45)
      arrows.push({
        type: 'scatter',
        mode: 'lines',
        x: [0, x],
        y: [0, y],
        line: { color, width: 1.8 },
        hoverinfo: 'skip',
        showlegend: false,
      })
      labelX.push(x)
      labelY.push(y)
      labelText.push(row.variable)
      labelColor.push(color)
    })

    const tips = {
      type: 'scatter',
      mode: 'markers+text',
      x: labelX,
      y: labelY,
      text: labelText,
      // `textposition: auto` écarte les étiquettes du point selon la place ;
      // c'est ce qui manquait le plus à la version dessinée à la main.
      textposition: labelX.map((x, i) => {
        const vertical = labelY[i] >= 0 ? 'top' : 'bottom'
        return `${vertical} ${x >= 0 ? 'right' : 'left'}`
      }),
      textfont: { family: theme.font.sans, size: 11, color: theme.color.fg },
      marker: { size: 7, color: labelColor },
      customdata: labelText.map((v) => [(q[v] ?? 0) * 100]),
      hovertemplate: `%{text}<br>${ax} : %{x:.3f} · ${ay} : %{y:.3f}<br>${t('charts.qualityCos2')} : %{customdata[0]:.0f} %<extra></extra>`,
      showlegend: false,
    }

    const circle = (r, dash) => ({
      type: 'circle',
      xref: 'x', yref: 'y',
      x0: -r, y0: -r, x1: r, y1: r,
      line: { color: r === 1 ? theme.color.borderStrong : theme.color.border, width: 1, dash },
      fillcolor: 'rgba(0,0,0,0)',
    })

    const pct = (i) => (variancePct[i] != null ? ` (${variancePct[i].toFixed(1)} %)` : '')

    return {
      traces: [...arrows, tips],
      layout: mergeLayout(theme.layout, {
        shapes: [circle(1, 'solid'), circle(0.5, 'dot')],
        xaxis: {
          ...theme.axis,
          range: [-1.18, 1.18],
          zeroline: true,
          zerolinecolor: theme.color.border,
          title: axisTitle(`${ax}${pct(ix)}`, theme),
        },
        yaxis: {
          ...theme.axis,
          range: [-1.18, 1.18],
          zeroline: true,
          zerolinecolor: theme.color.border,
          scaleanchor: 'x',
          scaleratio: 1,
          title: axisTitle(`${ay}${pct(iy)}`, theme),
        },
        margin: { l: 64, r: 24, t: 16, b: 56 },
      }),
    }
  }, [loadings, cos2, ax, ay, ix, iy, variancePct, theme, t])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: 460 }} ariaLabel={t('charts.circleAria')} />
}

/* ---------------------------------------------------------------------------
   Lecture chiffrée de la qualité de représentation
   -----------------------------------------------------------------------------
   Écrite ici plutôt que dans la page : la règle de lecture appartient au
   graphique, et les seuils de 70 % et 40 % sont exactement ceux que tracent les
   deux repères en pointillés.
   ------------------------------------------------------------------------ */
export function cos2Footnote(cos2 = [], axes = [], { labelKey = 'variable', nounKey = 'charts.nounVariable' } = {}, t) {
  const ax = axes[0] || 'F1'
  const ay = axes[1] || 'F2'
  if (!cos2.length) return null

  const rows = cos2.map((r) => ({
    label: r[labelKey] ?? r.variable ?? r.category ?? r.modality,
    q: ((r[ax] ?? 0) + (r[ay] ?? 0)) * 100,
  }))
  const wellShown = rows.filter((r) => r.q >= 70)
  const poorlyShown = rows.filter((r) => r.q < 40)
  const best = rows.reduce((a, b) => (b.q > a.q ? b : a))

  const parts = [
    t('charts.cos2FootnoteMain', { ax, ay, well: wellShown.length, total: rows.length, noun: t(nounKey) }),
    t('charts.cos2FootnoteBest', { label: best.label, pct: fmtNum(best.q, 0) }),
  ]
  if (poorlyShown.length) {
    let names = poorlyShown.slice(0, 3).map((r) => `"${r.label}"`).join(', ')
    if (poorlyShown.length > 3) {
      names += t('charts.cos2FootnotePoorMore', { count: poorlyShown.length - 3 })
    }
    parts.push(t('charts.cos2FootnotePoor', { names }))
  } else {
    parts.push(t('charts.cos2FootnoteAllGood'))
  }
  return parts.join(' ')
}
