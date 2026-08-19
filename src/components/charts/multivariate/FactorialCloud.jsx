/* =============================================================================
   Nuages factoriels — modalités (AFC, ACM) et individus (ACP, ACM)
   -----------------------------------------------------------------------------
   Trois défauts de la version dessinée à la main sont corrigés ici, et ce sont
   eux qui rendaient les plans factoriels illisibles.

   1. TOUT S'AGGLUTINAIT AU CENTRE. L'ancien tracé imposait un carré et une seule
      échelle, prise sur le maximum absolu des DEUX axes. Une modalité rare, que
      l'analyse des correspondances projette toujours très loin, suffisait alors
      à comprimer tout le reste en une tache centrale. Chaque axe reçoit
      désormais sa propre étendue, calculée sur ses propres coordonnées : le
      nuage occupe la place disponible.

      La contrepartie est réelle et doit être dite : les deux axes n'ayant plus
      la même échelle, une distance lue à l'œil sur le plan n'est plus
      exactement la distance du khi-deux. Les mêmes graphiques produits par
      factoextra sous R font ce choix, pour la même raison. Les positions
      RELATIVES et les oppositions, qui sont ce qu'on interprète réellement,
      restent exactes.

   2. LES ÉTIQUETTES SE RECOUVRAIENT. Aucune librairie ne désencombre le texte
      d'un nuage. On place donc les étiquettes par ordre d'importance, en
      écartant celles dont le cadre chevaucherait une étiquette déjà posée ; les
      modalités masquées restent lisibles au survol. Les plus informatives, les
      plus éloignées de l'origine, sont servies les premières.

   3. LES CLUSTERS NE SE VOYAIENT PAS. Une couleur par groupe ne suffit pas quand
      les points se mêlent. Chaque cluster reçoit son ellipse de concentration,
      qui matérialise l'espace qu'il occupe.
   ========================================================================== */

import { useMemo } from 'react'
import Plot from '../Plot.jsx'
import { useChartTheme, withAlpha } from '../../../lib/chartTheme.js'
import { axisTitle, mergeLayout, scatterOpacity, scatterSize } from '../plotHelpers.js'
import { computeConcentrationEllipse, ellipseBoundaryPoints } from '../../../lib/confidenceEllipse.js'

/* ---------------------------------------------------------------------------
   Étendue d'un axe : les valeurs observées, plus une marge.
   La marge est plus généreuse quand les points portent une étiquette, qui
   déborde du point et sortirait sinon du cadre.
   ------------------------------------------------------------------------ */
function axisRange(values, { padRatio = 0.12, minSpan = 1e-6 } = {}) {
  const finite = values.filter((v) => Number.isFinite(v))
  if (!finite.length) return [-1, 1]
  let lo = Math.min(...finite, 0)
  let hi = Math.max(...finite, 0)
  let span = hi - lo
  if (span < minSpan) {
    span = Math.max(Math.abs(hi), 1) * 0.5
    lo -= span
    hi += span
  }
  const pad = span * padRatio
  return [lo - pad, hi + pad]
}

/* Cadre approximatif d'une étiquette, en unités de données. */
function labelBox(x, y, text, { pxPerX, pxPerY, fontSize }) {
  const w = (String(text).length * fontSize * 0.55) / pxPerX
  const h = (fontSize * 1.5) / pxPerY
  return { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h }
}

function overlaps(a, b) {
  return !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1)
}

/**
 * Décide quelles étiquettes afficher. Les points sont servis par éloignement
 * décroissant de l'origine : dans un plan factoriel, ce sont les positions
 * extrêmes qui portent le sens, celles du centre n'ayant rien de particulier
 * à dire.
 */
function chooseLabels(points, { ax, ay, xRange, yRange, width, height, fontSize, max }) {
  const pxPerX = width / Math.max(xRange[1] - xRange[0], 1e-9)
  const pxPerY = height / Math.max(yRange[1] - yRange[0], 1e-9)

  const ranked = points
    .map((p, i) => {
      const x = Number(p[ax] ?? 0)
      const y = Number(p[ay] ?? 0)
      // Éloignement normalisé, pour que les deux axes pèsent également malgré
      // leurs échelles différentes.
      const nx = x / Math.max(Math.abs(xRange[0]), Math.abs(xRange[1]), 1e-9)
      const ny = y / Math.max(Math.abs(yRange[0]), Math.abs(yRange[1]), 1e-9)
      return { i, x, y, weight: nx * nx + ny * ny }
    })
    .sort((a, b) => b.weight - a.weight)

  const placed = []
  const shown = new Set()
  for (const c of ranked) {
    if (shown.size >= max) break
    const box = labelBox(c.x, c.y, points[c.i].label, { pxPerX, pxPerY, fontSize })
    if (placed.some((b) => overlaps(box, b))) continue
    placed.push(box)
    shown.add(c.i)
  }
  return shown
}

/* ---------------------------------------------------------------------------
   Nuage des MODALITÉS — peu de points, chacun mérite son étiquette
   ------------------------------------------------------------------------ */
export function ModalityCloud({
  points = [],
  axes = [],
  variancePct = [],
  axeX = null,
  axeY = null,
  colorBy = 'group',
  height = 520,
}) {
  const t = useChartTheme()
  const ax = axeX || axes[0] || 'F1'
  const ay = axeY || axes[1] || 'F2'
  const ix = axes.indexOf(ax)
  const iy = axes.indexOf(ay)

  const { traces, layout } = useMemo(() => {
    const xs = points.map((p) => Number(p[ax] ?? 0))
    const ys = points.map((p) => Number(p[ay] ?? 0))
    const xRange = axisRange(xs, { padRatio: 0.18 })
    const yRange = axisRange(ys, { padRatio: 0.14 })

    // Clé de groupement : rôle structurel (ligne/colonne, variable) ou cluster.
    const keyOf = (p) => (colorBy === 'cluster' && p.cluster != null ? `Profil ${p.cluster + 1}` : p.group || 'Modalités')
    const groups = [...new Set(points.map(keyOf))]
    const palette = t.categorical(groups.length)

    const shown = chooseLabels(points, {
      ax, ay, xRange, yRange,
      width: 760, height: height - 110,
      fontSize: 11,
      max: 45,
    })

    const out = []

    /* Ellipses d'abord, pour qu'elles passent DERRIÈRE les points. */
    groups.forEach((g, gi) => {
      const coords = points
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => keyOf(p) === g)
        .map(({ i }) => [xs[i], ys[i]])
      const ellipse = computeConcentrationEllipse(coords)
      if (!ellipse) return
      const boundary = ellipseBoundaryPoints(ellipse, 64)
      out.push({
        type: 'scatter',
        mode: 'lines',
        x: boundary.map((c) => c[0]),
        y: boundary.map((c) => c[1]),
        fill: 'toself',
        fillcolor: withAlpha(palette[gi], 0.07),
        line: { color: palette[gi], width: 1.4, dash: 'dot' },
        hoverinfo: 'skip',
        showlegend: false,
        legendgroup: g,
      })
    })

    /* Un tracé par groupe : la légende de plotly sait alors masquer un groupe
       d'un clic, ce qui remplace la légende cliquable écrite à la main. */
    groups.forEach((g, gi) => {
      const idx = points.map((_, i) => i).filter((i) => keyOf(points[i]) === g)
      out.push({
        type: 'scatter',
        mode: 'markers+text',
        name: g,
        legendgroup: g,
        x: idx.map((i) => xs[i]),
        y: idx.map((i) => ys[i]),
        text: idx.map((i) => (shown.has(i) ? points[i].label : '')),
        textposition: idx.map((i) => {
          const vertical = ys[i] >= 0 ? 'top' : 'bottom'
          return `${vertical} ${xs[i] >= 0 ? 'right' : 'left'}`
        }),
        textfont: { family: t.font.sans, size: 11, color: t.color.fg },
        marker: {
          size: 10,
          color: palette[gi],
          line: { color: t.color.surface, width: 1.2 },
        },
        customdata: idx.map((i) => [points[i].label, points[i].group ?? '']),
        hovertemplate:
          `<b>%{customdata[0]}</b><br>%{customdata[1]}<br>${ax} : %{x:.3f} · ${ay} : %{y:.3f}<extra></extra>`,
      })
    })

    const pct = (i) => (variancePct[i] != null ? ` (${variancePct[i].toFixed(1)} %)` : '')

    return {
      traces: out,
      layout: mergeLayout(t.layout, {
        showlegend: groups.length > 1,
        legend: { ...t.layout.legend, y: -0.14, traceorder: 'normal' },
        xaxis: {
          ...t.axis,
          range: xRange,
          zeroline: true,
          zerolinecolor: t.color.borderStrong,
          zerolinewidth: 1.5,
          title: axisTitle(`${ax}${pct(ix)}`, t),
        },
        yaxis: {
          ...t.axis,
          range: yRange,
          zeroline: true,
          zerolinecolor: t.color.borderStrong,
          zerolinewidth: 1.5,
          title: axisTitle(`${ay}${pct(iy)}`, t),
        },
        margin: { l: 68, r: 32, t: 20, b: groups.length > 1 ? 88 : 60 },
      }),
    }
  }, [points, ax, ay, ix, iy, variancePct, colorBy, height, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height }} ariaLabel="Nuage des modalités sur le plan factoriel" />
}

/* ---------------------------------------------------------------------------
   Nuage des INDIVIDUS — beaucoup de points, aucune étiquette
   ------------------------------------------------------------------------ */
export function IndividualsCloud({
  individuals = [],
  cos2ById = {},
  axes = [],
  variancePct = [],
  axeX = null,
  axeY = null,
  colorBy = null,
  groups = [],
  showEllipses = true,
  height = 520,
}) {
  const t = useChartTheme()
  const ax = axeX || axes[0] || 'F1'
  const ay = axeY || axes[1] || 'F2'
  const ix = axes.indexOf(ax)
  const iy = axes.indexOf(ay)
  const hasGroups = Boolean(colorBy) && groups.length > 0

  const { traces, layout } = useMemo(() => {
    const xs = individuals.map((d) => Number(d[ax] ?? 0))
    const ys = individuals.map((d) => Number(d[ay] ?? 0))
    const xRange = axisRange(xs, { padRatio: 0.08 })
    const yRange = axisRange(ys, { padRatio: 0.08 })

    const keys = hasGroups ? groups : ['Individus']
    const palette = t.categorical(keys.length)
    const out = []

    if (hasGroups && showEllipses) {
      keys.forEach((g, gi) => {
        const coords = individuals
          .map((d, i) => ({ d, i }))
          .filter(({ d }) => d.group === g)
          .map(({ i }) => [xs[i], ys[i]])
        const ellipse = computeConcentrationEllipse(coords)
        if (!ellipse) return
        const boundary = ellipseBoundaryPoints(ellipse, 72)
        out.push({
          type: 'scatter',
          mode: 'lines',
          x: boundary.map((c) => c[0]),
          y: boundary.map((c) => c[1]),
          fill: 'toself',
          fillcolor: withAlpha(palette[gi], 0.08),
          line: { color: palette[gi], width: 1.4, dash: 'dot' },
          hoverinfo: 'skip',
          showlegend: false,
          legendgroup: g,
        })
      })
    }

    keys.forEach((g, gi) => {
      const idx = individuals
        .map((_, i) => i)
        .filter((i) => (hasGroups ? individuals[i].group === g : true))
      if (!idx.length) return
      out.push({
        type: 'scatter',
        mode: 'markers',
        name: g,
        legendgroup: g,
        x: idx.map((i) => xs[i]),
        y: idx.map((i) => ys[i]),
        marker: {
          size: scatterSize(idx.length) - 1,
          color: palette[gi],
          opacity: scatterOpacity(idx.length) + 0.2,
          line: { width: 0 },
        },
        customdata: idx.map((i) => {
          const id = individuals[i].id
          const q = cos2ById[id]
          return [id, q == null ? '' : `${q.toFixed(0)} %`]
        }),
        hovertemplate:
          `Individu %{customdata[0]}<br>${ax} : %{x:.3f} · ${ay} : %{y:.3f}` +
          '<br>qualité (cos²) : %{customdata[1]}<extra></extra>',
      })
    })

    const pct = (i) => (variancePct[i] != null ? ` (${variancePct[i].toFixed(1)} %)` : '')

    return {
      traces: out,
      layout: mergeLayout(t.layout, {
        showlegend: hasGroups,
        legend: { ...t.layout.legend, y: -0.14, traceorder: 'normal' },
        xaxis: {
          ...t.axis,
          range: xRange,
          zeroline: true,
          zerolinecolor: t.color.borderStrong,
          zerolinewidth: 1.5,
          title: axisTitle(`${ax}${pct(ix)}`, t),
        },
        yaxis: {
          ...t.axis,
          range: yRange,
          zeroline: true,
          zerolinecolor: t.color.borderStrong,
          zerolinewidth: 1.5,
          title: axisTitle(`${ay}${pct(iy)}`, t),
        },
        margin: { l: 68, r: 32, t: 20, b: hasGroups ? 88 : 60 },
      }),
    }
  }, [individuals, cos2ById, ax, ay, ix, iy, variancePct, hasGroups, groups, showEllipses, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height }} ariaLabel="Nuage des individus sur le plan factoriel" />
}

export const AXIS_SCALE_NOTE =
  'Les deux axes ont des échelles différentes, pour que le nuage occupe toute la place disponible plutôt que de se tasser au centre. Les positions relatives et les oppositions restent exactes ; seule une distance lue à la règle entre deux points éloignés perd sa proportionnalité stricte.'
