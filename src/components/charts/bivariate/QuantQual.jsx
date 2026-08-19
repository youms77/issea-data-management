/* =============================================================================
   Bivariée — quantitative × qualitative
   -----------------------------------------------------------------------------
   Boîtes à moustaches, violons, moyennes avec intervalle de confiance, strip.

   Deux règles communes, qui corrigent les deux vrais défauts de la version
   précédente :

   1. AUCUNE étiquette n'est tronquée. L'ancienne version coupait au onzième
      caractère ; on ne savait plus de quel groupe on parlait. Plotly incline les
      étiquettes et réserve la marge nécessaire, et au-delà de douze groupes la
      figure bascule en horizontal, où la place manquante se trouve.

   2. L'ordre des groupes est celui du backend (alphabétique). On ne trie PAS
      par médiane : pour un facteur ordonné (« faible », « moyen », « élevé »),
      réordonner rendrait le graphique faux à lire.
   ========================================================================== */

import { useMemo } from 'react'
import Plot from '../Plot.jsx'
import { useChartTheme, withAlpha } from '../../../lib/chartTheme.js'
import {
  axisTitle, fmtInt, fmtNum, horizontalHeight, mergeLayout, preferHorizontal, tickAngle,
} from '../plotHelpers.js'

/* Axe des catégories commun aux quatre figures. */
function categoryAxis(t, labels, horizontal, label) {
  return {
    ...t.axis,
    type: 'category',
    categoryorder: 'array',
    categoryarray: horizontal ? [...labels].reverse() : labels,
    tickangle: horizontal ? 0 : tickAngle(labels),
    title: axisTitle(label, t),
    gridcolor: 'rgba(0,0,0,0)',
  }
}

function valueAxis(t, label) {
  return { ...t.axis, title: axisTitle(label, t), zeroline: false }
}

/** Effectifs par groupe, en note de bas de figure plutôt que collés sous l'axe. */
export function groupsFootnote(data, extra = '') {
  const groups = data.groups || []
  const counts = groups.map((g) => `${g.label} (n = ${fmtInt(g.n ?? g.n_total)})`).join(' · ')
  return `${extra}${extra ? ' ' : ''}Effectifs : ${counts}.`
}

/* ---------------------------------------------------------------------------
   Boîtes à moustaches
   ------------------------------------------------------------------------ */
export function GroupedBoxplot({ data }) {
  const t = useChartTheme()
  const groups = data.groups || []
  const labels = groups.map((g) => String(g.label))
  const horizontal = preferHorizontal(labels)

  const { traces, layout } = useMemo(() => {
    /* Plotly accepte des quartiles DÉJÀ calculés : on n'a donc pas besoin de
       faire redescendre les valeurs brutes, et les chiffres affichés sont
       exactement ceux du backend. */
    const box = {
      type: 'box',
      name: '',
      q1: groups.map((g) => g.q1),
      median: groups.map((g) => g.median),
      q3: groups.map((g) => g.q3),
      lowerfence: groups.map((g) => g.whisker_lo),
      upperfence: groups.map((g) => g.whisker_hi),
      [horizontal ? 'y' : 'x']: labels,
      orientation: horizontal ? 'h' : 'v',
      marker: { color: withAlpha(t.color.accent, 0.16) },
      line: { color: t.color.accent, width: 1.6 },
      fillcolor: withAlpha(t.color.accent, 0.14),
      /* Pas de `hovertemplate` ici : l'info-bulle native d'une boîte affiche
         déjà le résumé à cinq nombres (min, Q1, médiane, Q3, max), ce qui est
         exactement ce qu'on veut lire. La personnaliser reviendrait à la
         réécrire moins bien. */
      hoverlabel: t.hoverlabel,
    }

    /* Les valeurs aberrantes ne peuvent pas voyager dans une trace `box` à
       quartiles pré-calculés : elles forment leur propre nuage, posé sur le
       même axe catégoriel. */
    const outLabels = []
    const outValues = []
    groups.forEach((g) => {
      (g.outliers || []).forEach((v) => {
        outLabels.push(String(g.label))
        outValues.push(v)
      })
    })
    const outliers = outLabels.length && {
      type: 'scatter',
      mode: 'markers',
      name: 'Valeurs aberrantes',
      [horizontal ? 'y' : 'x']: outLabels,
      [horizontal ? 'x' : 'y']: outValues,
      marker: {
        size: 6,
        color: 'rgba(0,0,0,0)',
        line: { color: t.color.muted, width: 1 },
      },
      hovertemplate: `%{${horizontal ? 'y' : 'x'}}<br>${data.quant_label} : %{${horizontal ? 'x' : 'y'}:.4g}<extra>aberrante</extra>`,
    }

    const cat = categoryAxis(t, labels, horizontal, data.qual_label)
    const val = valueAxis(t, data.quant_label)

    return {
      traces: [box, outliers].filter(Boolean),
      layout: mergeLayout(t.layout, {
        xaxis: horizontal ? val : cat,
        yaxis: horizontal ? cat : val,
        boxgap: 0.45,
        margin: { l: horizontal ? 140 : 68, r: 24, t: 12, b: 56 },
      }),
    }
  }, [groups, labels, horizontal, data.quant_label, data.qual_label, t])

  return (
    <Plot
      data={traces}
      layout={layout}
      config={t.config}
      style={{ height: horizontal ? horizontalHeight(labels.length) : '100%' }}
      ariaLabel={`Distribution de ${data.quant_label} selon ${data.qual_label}`}
    />
  )
}

/* ---------------------------------------------------------------------------
   Violons
   -----------------------------------------------------------------------------
   La trace `violin` de plotly recalculerait la densité à partir des valeurs
   brutes. Le backend l'a déjà estimée (noyau gaussien, 80 points par groupe) :
   on trace donc l'aire fermée de cette densité, symétrisée. Même figure, aucun
   recalcul, et un module de moins dans le bundle.
   ------------------------------------------------------------------------ */
export function GroupedViolin({ data }) {
  const t = useChartTheme()
  const groups = data.groups || []
  const labels = groups.map((g) => String(g.label))
  const palette = t.categorical(groups.length)

  const { traces, layout } = useMemo(() => {
    const out = []
    const halfWidth = 0.4 // en unités d'axe, une catégorie faisant 1

    groups.forEach((g, i) => {
      const pts = [...(g.points || [])].sort((a, b) => a.x - b.x)
      if (!pts.length) return
      const maxY = Math.max(...pts.map((p) => p.y), 1e-12)
      const center = i
      const right = pts.map((p) => center + (p.y / maxY) * halfWidth)
      const left = [...pts].reverse().map((p) => center - (p.y / maxY) * halfWidth)
      const vRight = pts.map((p) => p.x)
      const vLeft = [...pts].reverse().map((p) => p.x)

      out.push({
        type: 'scatter',
        mode: 'lines',
        x: [...right, ...left],
        y: [...vRight, ...vLeft],
        fill: 'toself',
        fillcolor: withAlpha(palette[i], 0.22),
        line: { color: palette[i], width: 1.4 },
        hoverinfo: 'skip',
        showlegend: false,
        name: g.label,
      })

      // Boîte interquartile, à l'intérieur du violon.
      out.push({
        type: 'scatter',
        mode: 'lines',
        x: [center - 0.05, center + 0.05, center + 0.05, center - 0.05, center - 0.05],
        y: [g.q1, g.q1, g.q3, g.q3, g.q1],
        fill: 'toself',
        fillcolor: withAlpha(t.color.fg, 0.55),
        line: { width: 0 },
        hoverinfo: 'skip',
        showlegend: false,
      })

      // Médiane, seul repère chiffré au survol.
      out.push({
        type: 'scatter',
        mode: 'lines',
        x: [center - 0.13, center + 0.13],
        y: [g.median, g.median],
        line: { color: t.color.surface, width: 2.4 },
        hovertemplate:
          `${g.label}<br>médiane ${fmtNum(g.median)}<br>Q1 ${fmtNum(g.q1)} · Q3 ${fmtNum(g.q3)}` +
          `<br>n = ${fmtInt(g.n)}<extra></extra>`,
        showlegend: false,
      })
    })

    return {
      traces: out,
      layout: mergeLayout(t.layout, {
        xaxis: {
          ...t.axis,
          tickmode: 'array',
          tickvals: labels.map((_, i) => i),
          ticktext: labels,
          tickangle: tickAngle(labels),
          range: [-0.6, labels.length - 0.4],
          gridcolor: 'rgba(0,0,0,0)',
          title: axisTitle(data.qual_label, t),
        },
        yaxis: valueAxis(t, data.quant_label),
        margin: { l: 68, r: 24, t: 12, b: 56 },
      }),
    }
  }, [groups, labels, palette, data.quant_label, data.qual_label, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel={`Densité de ${data.quant_label} selon ${data.qual_label}`} />
}

/* ---------------------------------------------------------------------------
   Moyennes et intervalles de confiance à 95 %
   ------------------------------------------------------------------------ */
export function MeanBars({ data }) {
  const t = useChartTheme()
  const groups = data.groups || []
  const labels = groups.map((g) => String(g.label))
  const horizontal = preferHorizontal(labels)

  const { traces, layout } = useMemo(() => {
    const means = groups.map((g) => g.mean)
    /* Moyenne générale : moyenne des groupes pondérée par leurs effectifs.
       C'est exactement la moyenne de l'échantillon groupé, pas une estimation
       supplémentaire. Elle donne le repère qui manquait pour situer un groupe. */
    const totalN = groups.reduce((s, g) => s + (g.n || 0), 0)
    const gm = totalN ? groups.reduce((s, g) => s + g.mean * (g.n || 0), 0) / totalN : null

    const err = {
      type: 'data',
      symmetric: false,
      array: groups.map((g) => g.ci_hi - g.mean),
      arrayminus: groups.map((g) => g.mean - g.ci_lo),
      color: t.color.fg,
      thickness: 1.4,
      width: 5,
    }

    const bar = {
      type: 'bar',
      name: 'Moyenne',
      [horizontal ? 'y' : 'x']: labels,
      [horizontal ? 'x' : 'y']: means,
      orientation: horizontal ? 'h' : 'v',
      marker: { color: withAlpha(t.color.accent, 0.85), line: { width: 0 } },
      [horizontal ? 'error_x' : 'error_y']: err,
      customdata: groups.map((g) => [g.ci_lo, g.ci_hi, g.n]),
      hovertemplate:
        `%{${horizontal ? 'y' : 'x'}}<br>moyenne %{${horizontal ? 'x' : 'y'}:.4g}` +
        '<br>IC 95 % : %{customdata[0]:.4g} à %{customdata[1]:.4g}' +
        '<br>n = %{customdata[2]}<extra></extra>',
    }

    const cat = categoryAxis(t, labels, horizontal, data.qual_label)
    const val = valueAxis(t, data.quant_label)

    const shapes = gm == null ? [] : [{
      type: 'line',
      xref: horizontal ? 'x' : 'paper',
      yref: horizontal ? 'paper' : 'y',
      x0: horizontal ? gm : 0,
      x1: horizontal ? gm : 1,
      y0: horizontal ? 0 : gm,
      y1: horizontal ? 1 : gm,
      line: { color: t.color.subtle, width: 1.2, dash: 'dash' },
    }]

    return {
      traces: [bar],
      layout: mergeLayout(t.layout, {
        xaxis: horizontal ? val : cat,
        yaxis: horizontal ? cat : val,
        shapes,
        bargap: 0.45,
        margin: { l: horizontal ? 140 : 68, r: 24, t: 12, b: 56 },
      }),
    }
  }, [groups, labels, horizontal, data.quant_label, data.qual_label, t])

  return (
    <Plot
      data={traces}
      layout={layout}
      config={t.config}
      style={{ height: horizontal ? horizontalHeight(labels.length) : '100%' }}
      ariaLabel={`Moyenne de ${data.quant_label} par ${data.qual_label}, avec intervalles de confiance`}
    />
  )
}

export function meanBarsFootnote(data) {
  return (
    'Barres : moyenne du groupe. Moustaches : intervalle de confiance à 95 % (loi de Student). ' +
    'Ligne pointillée : moyenne générale. Deux intervalles qui ne se recouvrent pas signalent un écart net, ' +
    'mais le test formel reste celui du tableau ci-dessous. ' + groupsFootnote(data)
  )
}

/* ---------------------------------------------------------------------------
   Strip — chaque observation, dispersée horizontalement
   -----------------------------------------------------------------------------
   On emprunte la trace `box` uniquement pour son dispersement natif
   (`boxpoints: all` + `jitter`), mais la boîte elle-même est rendue invisible :
   les quartiles calculés ici le seraient sur l'échantillon de 200 points, donc
   sur d'autres chiffres que ceux de la boîte à moustaches. Deux vues du même
   couple ne doivent jamais afficher deux résumés différents.
   ------------------------------------------------------------------------ */
export function StripPlot({ data }) {
  const t = useChartTheme()
  const groups = data.groups || []
  const labels = groups.map((g) => String(g.label))
  const palette = t.categorical(groups.length)

  const { traces, layout } = useMemo(() => {
    const out = groups.map((g, i) => ({
      type: 'box',
      name: String(g.label),
      y: g.values || [],
      x0: String(g.label),
      boxpoints: 'all',
      jitter: 0.55,
      pointpos: 0,
      fillcolor: 'rgba(0,0,0,0)',
      line: { width: 0 },
      hoveron: 'points',
      marker: { size: 5, color: palette[i], opacity: 0.6, line: { width: 0 } },
      hovertemplate: `${g.label}<br>${data.quant_label} : %{y:.4g}<extra></extra>`,
      showlegend: false,
    }))

    return {
      traces: out,
      layout: mergeLayout(t.layout, {
        xaxis: categoryAxis(t, labels, false, data.qual_label),
        yaxis: valueAxis(t, data.quant_label),
        margin: { l: 68, r: 24, t: 12, b: 56 },
      }),
    }
  }, [groups, labels, palette, data.quant_label, data.qual_label, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel={`Observations de ${data.quant_label} par ${data.qual_label}`} />
}

export function stripFootnote(data) {
  return (
    'Chaque point est une observation, dispersée horizontalement pour éviter les superpositions. ' +
    'Au plus 200 points par groupe sont tracés. ' + groupsFootnote(data)
  )
}
