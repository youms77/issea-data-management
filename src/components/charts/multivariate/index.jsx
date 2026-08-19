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
export function ScreePlot({ axes = [], variancePct = [], cumulativePct = [], threshold = 80 }) {
  const t = useChartTheme()

  const { traces, layout } = useMemo(() => {
    // Premier axe qui atteint le seuil : au-delà, on n'apprend plus grand-chose.
    const reachIndex = cumulativePct.findIndex((v) => v >= threshold)
    const kept = reachIndex >= 0 ? reachIndex + 1 : axes.length

    const bars = {
      type: 'bar',
      name: 'Inertie de l’axe',
      x: axes,
      y: variancePct,
      marker: {
        // Les axes retenus ressortent, les suivants s'effacent : la décision se
        // lit sur le graphique au lieu de se déduire du tableau.
        color: axes.map((_, i) => (i < kept ? t.color.accent : withAlpha(t.color.accent, 0.28))),
        line: { width: 0 },
      },
      hovertemplate: '%{x}<br>inertie propre : %{y:.2f} %<extra></extra>',
    }

    const line = {
      type: 'scatter',
      mode: 'lines+markers',
      name: 'Inertie cumulée',
      x: axes,
      y: cumulativePct,
      yaxis: 'y2',
      line: { color: t.color.fg, width: 1.8 },
      marker: { size: 6, color: t.color.fg },
      hovertemplate: '%{x}<br>cumul : %{y:.2f} %<extra></extra>',
    }

    return {
      traces: [bars, line],
      layout: mergeLayout(t.layout, {
        showlegend: true,
        legend: { ...t.layout.legend, y: -0.24, traceorder: 'normal' },
        xaxis: { ...t.axis, type: 'category', gridcolor: 'rgba(0,0,0,0)' },
        yaxis: { ...t.axis, title: axisTitle('Inertie de l’axe (%)', t), rangemode: 'tozero', ticksuffix: ' %' },
        yaxis2: {
          ...t.axis,
          title: axisTitle('Cumul (%)', t),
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
          line: { color: t.color.subtle, width: 1.2, dash: 'dash' },
          /* Étiquette posée à GAUCHE : à droite, elle se superposait aux
             graduations du second axe, qui portent elles aussi des
             pourcentages. Deux « 80 % » l'un sur l'autre, illisibles. */
          label: {
            text: `seuil ${threshold} %`,
            font: { family: t.font.mono, size: 10, color: t.color.subtle },
            textposition: 'start',
            yanchor: 'bottom',
            xanchor: 'left',
          },
        }],
        margin: { l: 64, r: 64, t: 28, b: 76 },
      }),
    }
  }, [axes, variancePct, cumulativePct, threshold, t])

  return <Plot data={traces} layout={layout} config={t.configStatic} style={{ height: '100%' }} ariaLabel="Inertie par axe factoriel" />
}

export function screeFootnote(axes = [], cumulativePct = [], threshold = 80) {
  const idx = cumulativePct.findIndex((v) => v >= threshold)
  if (idx < 0) {
    const last = cumulativePct[cumulativePct.length - 1]
    return `Les ${axes.length} axes calculés cumulent ${fmtNum(last, 1)} % de l’inertie, sans atteindre ${threshold} %. La structure est diffuse : aucun petit groupe d’axes ne résume l’ensemble.`
  }
  return `Les ${idx + 1} premiers axes cumulent ${fmtNum(cumulativePct[idx], 1)} % de l’inertie totale (barres pleines). Les suivants ajoutent peu et sont plus difficiles à interpréter.`
}

/* ---------------------------------------------------------------------------
   Qualité de représentation des variables (cos²)
   ------------------------------------------------------------------------ */
export function Cos2Quality({ cos2 = [], axes = [], axeX = null, axeY = null, labelKey = 'variable' }) {
  const t = useChartTheme()
  const ax = axeX || axes[0] || 'F1'
  const ay = axeY || axes[1] || 'F2'

  const { traces, layout, count } = useMemo(() => {
    // `labelKey` : « variable » en ACP, « category » en AFC, « modality » en ACM.
    const rows = cos2
      .map((r) => ({ variable: r[labelKey] ?? r.variable ?? r.category ?? r.modality, quality: ((r[ax] ?? 0) + (r[ay] ?? 0)) * 100 }))
      .sort((a, b) => a.quality - b.quality) // croissant : le meilleur finit en haut

    // Trois paliers de lecture, alignés sur les seuils d'usage : bien représentée
    // au-delà de 70 %, correctement entre 40 et 70, mal en dessous.
    const color = (q) => (q >= 70 ? t.color.accent : q >= 40 ? withAlpha(t.color.accent, 0.55) : t.color.subtle)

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
        textfont: { family: t.font.mono, size: 10, color: t.color.subtle },
        cliponaxis: false,
        hovertemplate: `%{y}<br>qualité sur le plan ${ax} × ${ay} : %{x:.1f} %<extra></extra>`,
      }],
      layout: mergeLayout(t.layout, {
        xaxis: { ...t.axis, range: [0, 105], ticksuffix: ' %', title: axisTitle(`Qualité sur le plan ${ax} × ${ay}`, t) },
        yaxis: { ...t.axis, type: 'category', gridcolor: 'rgba(0,0,0,0)' },
        shapes: [70, 40].map((v) => ({
          type: 'line',
          xref: 'x', yref: 'paper',
          x0: v, x1: v, y0: 0, y1: 1,
          line: { color: t.color.border, width: 1, dash: 'dot' },
        })),
        margin: { l: 170, r: 56, t: 12, b: 56 },
        bargap: 0.4,
      }),
    }
  }, [cos2, ax, ay, labelKey, t])

  return (
    <Plot
      data={traces}
      layout={layout}
      config={t.configStatic}
      style={{ height: Math.max(200, 90 + count * 30) }}
      ariaLabel="Qualité de représentation des variables sur le plan factoriel"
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
  loadings = [], cos2 = [], axes = [], variancePct = [], axeX = null, axeY = null,
}) {
  const t = useChartTheme()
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
      const color = strength >= 0.5 ? t.color.accent : withAlpha(t.color.accent, 0.45)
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
      textfont: { family: t.font.sans, size: 11, color: t.color.fg },
      marker: { size: 7, color: labelColor },
      customdata: labelText.map((v) => [(q[v] ?? 0) * 100]),
      hovertemplate: `%{text}<br>${ax} : %{x:.3f} · ${ay} : %{y:.3f}<br>qualité (cos²) : %{customdata[0]:.0f} %<extra></extra>`,
      showlegend: false,
    }

    const circle = (r, dash) => ({
      type: 'circle',
      xref: 'x', yref: 'y',
      x0: -r, y0: -r, x1: r, y1: r,
      line: { color: r === 1 ? t.color.borderStrong : t.color.border, width: 1, dash },
      fillcolor: 'rgba(0,0,0,0)',
    })

    const pct = (i) => (variancePct[i] != null ? ` (${variancePct[i].toFixed(1)} %)` : '')

    return {
      traces: [...arrows, tips],
      layout: mergeLayout(t.layout, {
        shapes: [circle(1, 'solid'), circle(0.5, 'dot')],
        xaxis: {
          ...t.axis,
          range: [-1.18, 1.18],
          zeroline: true,
          zerolinecolor: t.color.border,
          title: axisTitle(`${ax}${pct(ix)}`, t),
        },
        yaxis: {
          ...t.axis,
          range: [-1.18, 1.18],
          zeroline: true,
          zerolinecolor: t.color.border,
          scaleanchor: 'x',
          scaleratio: 1,
          title: axisTitle(`${ay}${pct(iy)}`, t),
        },
        margin: { l: 64, r: 24, t: 16, b: 56 },
      }),
    }
  }, [loadings, cos2, ax, ay, ix, iy, variancePct, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: 460 }} ariaLabel="Cercle de corrélation des variables" />
}

export const CORRELATION_CIRCLE_HELP =
  'Chaque flèche est une variable, projetée sur le plan des deux axes. Trois choses se lisent ici. La LONGUEUR : plus la flèche approche le cercle extérieur, mieux la variable est représentée sur ce plan ; en deçà du cercle intérieur, tracé à 0,5, sa position ne doit pas être commentée. L’ANGLE ENTRE DEUX FLÈCHES : proche de zéro, les variables varient ensemble ; proche de 180 degrés, en sens opposé ; proche de 90 degrés, elles sont indépendantes sur ce plan. La DIRECTION enfin donne le sens de chaque axe, que rien d’autre ne nomme : c’est en regardant quelles variables tirent d’un côté qu’on décide comment appeler l’axe.'

/* ---------------------------------------------------------------------------
   Lecture chiffrée de la qualité de représentation
   -----------------------------------------------------------------------------
   Écrite ici plutôt que dans la page : la règle de lecture appartient au
   graphique, et les seuils de 70 % et 40 % sont exactement ceux que tracent les
   deux repères en pointillés.
   ------------------------------------------------------------------------ */
export function cos2Footnote(cos2 = [], axes = [], { labelKey = 'variable', noun = 'variables' } = {}) {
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
    `Sur le plan ${ax} × ${ay}, ${wellShown.length} ${noun} sur ${rows.length} dépassent 70 % de qualité et peuvent être commentées en confiance.`,
  ]
  parts.push(`La mieux représentée est « ${best.label} » (${fmtNum(best.q, 0)} %).`)
  if (poorlyShown.length) {
    const names = poorlyShown.slice(0, 3).map((r) => `« ${r.label} »`).join(', ')
    parts.push(
      `En dessous de 40 % : ${names}${poorlyShown.length > 3 ? `, et ${poorlyShown.length - 3} autre${poorlyShown.length - 3 > 1 ? 's' : ''}` : ''}. ` +
      'Ces positions relèvent surtout d’axes non affichés : ne les interprétez pas sur ce plan.'
    )
  } else {
    parts.push('Aucune ne descend sous 40 % : le plan restitue correctement l’ensemble.')
  }
  return parts.join(' ')
}

export const COS2_HELP =
  'Le cos² mesure la part de l’information d’une modalité qui est effectivement restituée par ce plan. Il vaut entre 0 et 1, et on le lit ici en pourcentage. Au-delà de 70 %, la position de la modalité sur le biplot peut être commentée en confiance. Entre 40 et 70 %, avec prudence. En dessous de 40 %, la modalité est mal représentée : elle se distingue sur d’autres axes, et lire sa position sur ce plan conduirait à des conclusions fausses. C’est le contrôle à faire AVANT de commenter le biplot, pas après.'
