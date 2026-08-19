/* =============================================================================
   Univariée — les figures d'une seule variable
   -----------------------------------------------------------------------------
   Toutes les valeurs viennent du backend : classes de l'histogramme, densité par
   noyau, quartiles, quantiles théoriques du droit de Henry. Rien n'est recalculé
   ici, et surtout pas d'une autre manière que là-bas : deux découpages
   différents de la même variable donneraient deux histogrammes différents à
   côté du même tableau de statistiques.

   `ChartDispatcher`, `GRAPH_TYPES`, `defaultGraphType` et `TYPE_META` gardent
   leur signature d'origine : VariableCard, VariablePicker et Comparator n'ont
   pas eu à changer.
   ========================================================================== */

import { useMemo } from 'react'
import Plot from '../Plot.jsx'
import { useChartTheme, withAlpha } from '../../../lib/chartTheme.js'
import { axisTitle, fmtInt, fmtNum, mergeLayout, scatterOpacity, scatterSize, tickAngle } from '../plotHelpers.js'

/* ---------- métadonnées d'affichage par type de variable ----------
   Un seul endroit à modifier si un libellé change (badge, filtre, colonne). */
export const TYPE_META = {
  quantitative: { label: 'Quantitative', short: 'Quant.', tone: 'success' },
  qualitative: { label: 'Catégorielle', short: 'Catégo.', tone: 'neutral' },
  texte: { label: 'Texte', short: 'Texte', tone: 'info' },
}

/* =============================================================================
   QUANTITATIF
   ========================================================================== */

/* Histogramme. Les classes arrivent calculées (règle de Sturges) : on les trace
   en barres jointives, et on marque la moyenne et la médiane, les deux repères
   qu'on cherche toujours sur une distribution. Leur écart raconte à lui seul
   l'asymétrie. */
export function Histogram({ data, stats }) {
  const t = useChartTheme()
  const bins = data.bins || []

  const { traces, layout } = useMemo(() => {
    const centers = bins.map((b) => b.bin_mid)
    const widths = bins.map((b) => (b.bin_end - b.bin_start) * 0.985)

    const bars = {
      type: 'bar',
      x: centers,
      y: bins.map((b) => b.count),
      width: widths,
      marker: { color: withAlpha(t.color.accent, 0.85), line: { width: 0 } },
      customdata: bins.map((b) => [b.bin_start, b.bin_end]),
      hovertemplate:
        'de %{customdata[0]:.4g} à %{customdata[1]:.4g}<br>%{y} observations<extra></extra>',
    }

    const marks = []
    const add = (value, label, dash) => {
      if (value == null || !Number.isFinite(Number(value))) return
      marks.push({
        type: 'line',
        xref: 'x', yref: 'paper',
        x0: value, x1: value, y0: 0, y1: 1,
        line: { color: t.color.fg, width: 1.4, dash },
        label: {
          text: label,
          font: { family: t.font.mono, size: 10, color: t.color.muted },
          textposition: 'end',
          yanchor: 'bottom',
        },
      })
    }
    add(stats?.mean, 'moyenne', 'dash')
    add(stats?.median, 'médiane', 'dot')

    return {
      traces: [bars],
      layout: mergeLayout(t.layout, {
        bargap: 0,
        shapes: marks,
        xaxis: { ...t.axis, title: axisTitle('Valeur', t) },
        yaxis: { ...t.axis, title: axisTitle('Effectif', t), rangemode: 'tozero' },
        margin: { l: 64, r: 20, t: 20, b: 52 },
      }),
    }
  }, [bins, stats, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel="Histogramme de la distribution" />
}

/* Courbe de densité : la même information que l'histogramme, sans le choix
   arbitraire du nombre de classes. */
export function Density({ data }) {
  const t = useChartTheme()
  const points = data.points || []

  const { traces, layout } = useMemo(() => ({
    traces: [{
      type: 'scatter',
      mode: 'lines',
      x: points.map((p) => p.x),
      y: points.map((p) => p.y),
      fill: 'tozeroy',
      fillcolor: withAlpha(t.color.accent, 0.16),
      line: { color: t.color.accent, width: 2 },
      hovertemplate: 'valeur %{x:.4g}<br>densité %{y:.3g}<extra></extra>',
    }],
    layout: mergeLayout(t.layout, {
      xaxis: { ...t.axis, title: axisTitle('Valeur', t) },
      yaxis: { ...t.axis, title: axisTitle('Densité', t), rangemode: 'tozero' },
      margin: { l: 64, r: 20, t: 20, b: 52 },
    }),
  }), [points, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel="Courbe de densité" />
}

/* Boîte à moustaches horizontale, quartiles pré-calculés, valeurs aberrantes
   dispersées en dessous. */
export function Boxplot({ data }) {
  const t = useChartTheme()

  const { traces, layout } = useMemo(() => {
    const box = {
      type: 'box',
      name: '',
      orientation: 'h',
      y: [''],
      q1: [data.q1],
      median: [data.median],
      q3: [data.q3],
      lowerfence: [data.whisker_lo],
      upperfence: [data.whisker_hi],
      fillcolor: withAlpha(t.color.accent, 0.16),
      line: { color: t.color.accent, width: 1.6 },
      hoverlabel: t.hoverlabel,
    }

    const outliers = (data.outliers || []).length && {
      type: 'scatter',
      mode: 'markers',
      name: 'Valeurs aberrantes',
      x: data.outliers,
      y: data.outliers.map(() => ''),
      marker: {
        size: 6,
        color: 'rgba(0,0,0,0)',
        line: { color: t.color.muted, width: 1 },
      },
      hovertemplate: 'valeur aberrante : %{x:.4g}<extra></extra>',
    }

    return {
      traces: [box, outliers].filter(Boolean),
      layout: mergeLayout(t.layout, {
        xaxis: { ...t.axis, title: axisTitle('Valeur', t) },
        yaxis: { ...t.axis, type: 'category', showticklabels: false, gridcolor: 'rgba(0,0,0,0)' },
        margin: { l: 24, r: 24, t: 24, b: 52 },
        boxgap: 0.6,
      }),
    }
  }, [data, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel="Boîte à moustaches" />
}

/* Violon horizontal, densité symétrisée, boîte interquartile à l'intérieur. */
export function Violin({ data }) {
  const t = useChartTheme()
  const points = data.points || []

  const { traces, layout } = useMemo(() => {
    const maxY = Math.max(...points.map((p) => p.y), 1e-12)
    const xs = points.map((p) => p.x)
    const up = points.map((p) => p.y / maxY)
    const down = [...points].reverse().map((p) => -p.y / maxY)

    const shape = {
      type: 'scatter',
      mode: 'lines',
      x: [...xs, ...[...xs].reverse()],
      y: [...up, ...down],
      fill: 'toself',
      fillcolor: withAlpha(t.color.accent, 0.2),
      line: { color: t.color.accent, width: 1.6 },
      hoverinfo: 'skip',
    }

    const iqr = {
      type: 'scatter',
      mode: 'lines',
      x: [data.q1, data.q3, data.q3, data.q1, data.q1],
      y: [-0.09, -0.09, 0.09, 0.09, -0.09],
      fill: 'toself',
      fillcolor: withAlpha(t.color.fg, 0.55),
      line: { width: 0 },
      hoverinfo: 'skip',
    }

    const median = {
      type: 'scatter',
      mode: 'lines',
      x: [data.median, data.median],
      y: [-0.16, 0.16],
      line: { color: t.color.surface, width: 2.4 },
      hovertemplate: `médiane ${fmtNum(data.median)}<extra></extra>`,
    }

    return {
      traces: [shape, iqr, median],
      layout: mergeLayout(t.layout, {
        xaxis: { ...t.axis, title: axisTitle('Valeur', t) },
        yaxis: { ...t.axis, range: [-1.15, 1.15], showticklabels: false, gridcolor: 'rgba(0,0,0,0)', zeroline: false },
        margin: { l: 24, r: 24, t: 24, b: 52 },
      }),
    }
  }, [points, data, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel="Graphique en violon" />
}

/* Courbe des fréquences cumulées (fonction de répartition empirique).
   La seule figure de cette page qui réponde à « quelle proportion des
   observations est en dessous de telle valeur ». Tracée en escalier, parce que
   c'est ce qu'elle est : elle saute d'une marche à chaque observation, et un
   tracé lissé laisserait croire à des valeurs intermédiaires qui n'existent
   pas. Les trois repères en pointillés donnent la lecture inverse : à quelle
   valeur correspondent 25 %, 50 % et 75 % des observations. */
export function Ecdf({ data }) {
  const t = useChartTheme()
  const points = data.points || []

  const { traces, layout } = useMemo(() => {
    const curve = {
      type: 'scatter',
      mode: 'lines',
      line: { shape: 'hv', color: t.color.accent, width: 2 },
      x: points.map((p) => p.x),
      y: points.map((p) => p.p),
      hovertemplate: '%{y:.1%} des observations sont ≤ %{x:.4g}<extra></extra>',
      name: 'Fréquences cumulées',
    }

    const shapes = []
    const annotations = []
    for (const q of data.quartiles || []) {
      if (q.value == null || !Number.isFinite(Number(q.value))) continue
      // Deux segments par quartile : l'horizontal part de l'axe des ordonnées
      // jusqu'à la courbe, le vertical redescend vers l'axe des abscisses.
      // C'est exactement le geste qu'on fait à la main sur une courbe cumulative.
      shapes.push({
        type: 'line', xref: 'paper', yref: 'y',
        x0: 0, x1: 1, y0: q.p, y1: q.p,
        line: { color: t.color.subtle, width: 1, dash: 'dot' },
      })
      shapes.push({
        type: 'line', xref: 'x', yref: 'y',
        x0: q.value, x1: q.value, y0: 0, y1: q.p,
        line: { color: t.color.muted, width: 1, dash: 'dash' },
      })
      annotations.push({
        x: q.value, y: 0, xref: 'x', yref: 'y',
        text: q.label, showarrow: false,
        font: { family: t.font.mono, size: 10, color: t.color.muted },
        yanchor: 'top', yshift: -2,
      })
    }

    return {
      traces: [curve],
      layout: mergeLayout(t.layout, {
        shapes,
        annotations,
        xaxis: { ...t.axis, title: axisTitle('Valeur', t) },
        yaxis: {
          ...t.axis,
          title: axisTitle('Proportion cumulée', t),
          range: [0, 1.02],
          tickformat: '.0%',
        },
        margin: { l: 72, r: 24, t: 16, b: 64 },
      }),
    }
  }, [points, data, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel="Courbe des fréquences cumulées" />
}

/* Droite de Henry. Les points alignés indiquent une distribution normale ; on
   colore ceux qui s'écartent nettement de la droite de référence pour que la
   lecture ne dépende pas de l'acuité visuelle. */
export function QQPlot({ data }) {
  const t = useChartTheme()
  const points = data.points || []
  const ref = data.ref_line

  const { traces, layout } = useMemo(() => {
    const slope = ref ? (ref.y2 - ref.y1) / ((ref.x2 - ref.x1) || 1) : 1
    const intercept = ref ? ref.y1 - slope * ref.x1 : 0
    const residuals = points.map((p) => p.sample - (slope * p.theoretical + intercept))
    const spread = Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / (residuals.length || 1))
    const off = residuals.map((r) => Math.abs(r) > 2 * spread)

    const cloud = {
      type: 'scatter',
      mode: 'markers',
      x: points.map((p) => p.theoretical),
      y: points.map((p) => p.sample),
      marker: {
        size: scatterSize(points.length),
        opacity: scatterOpacity(points.length) + 0.15,
        color: off.map((o) => (o ? t.color.warning : t.color.accent)),
        line: { width: 0 },
      },
      hovertemplate: 'quantile théorique %{x:.3f}<br>quantile observé %{y:.4g}<extra></extra>',
    }

    const line = ref && {
      type: 'scatter',
      mode: 'lines',
      x: [ref.x1, ref.x2],
      y: [ref.y1, ref.y2],
      line: { color: t.color.fg, width: 1.6, dash: 'dash' },
      hoverinfo: 'skip',
    }

    return {
      traces: [line, cloud].filter(Boolean),
      layout: mergeLayout(t.layout, {
        xaxis: { ...t.axis, title: axisTitle('Quantiles théoriques (loi normale)', t) },
        yaxis: { ...t.axis, title: axisTitle('Quantiles observés', t) },
        margin: { l: 68, r: 20, t: 20, b: 56 },
      }),
    }
  }, [points, ref, t])

  return <Plot data={traces} layout={layout} config={t.config} style={{ height: '100%' }} ariaLabel="Droite de Henry, contrôle de normalité" />
}

/* =============================================================================
   QUALITATIF
   ========================================================================== */

/* Couleur d'une modalité.
   Une première version déclinait l'accent en intensité décroissante, pour ne
   pas laisser croire que des modalités classées par fréquence formaient des
   familles distinctes. Le raisonnement se défendait, le résultat non : sur un
   anneau ou un treemap, il faut pouvoir relier une part à son entrée de
   légende, et un camaïeu de bleus ne le permet pas.

   On utilise donc la palette catégorielle, en gardant deux garde-fous : la
   modalité la plus fréquente reçoit toujours la première couleur, ce qui rend
   la lecture stable d'un graphique à l'autre, et un éventuel regroupement
   « Autres » garde un gris neutre, parce qu'il n'est pas une modalité mais un
   reste. */
function categoryColors(cats, t) {
  const real = cats.filter((c) => !c.is_other).length
  const palette = t.categorical(Math.max(real, 1))
  let i = 0
  return cats.map((c) => (c.is_other ? t.color.subtle : palette[i++ % palette.length]))
}

export function CategoryBar({ data }) {
  const t = useChartTheme()
  const cats = data.categories || []

  const { traces, layout } = useMemo(() => ({
    traces: [{
      type: 'bar',
      orientation: 'h',
      y: cats.map((c) => c.label),
      x: cats.map((c) => c.count),
      marker: { color: categoryColors(cats, t), line: { width: 0 } },
      text: cats.map((c) => `${c.percentage} %`),
      textposition: 'outside',
      textfont: { family: t.font.mono, size: 10, color: t.color.subtle },
      cliponaxis: false,
      customdata: cats.map((c) => c.percentage),
      hovertemplate: '%{y}<br>%{x} observations (%{customdata} %)<extra></extra>',
    }],
    layout: mergeLayout(t.layout, {
      xaxis: { ...t.axis, title: axisTitle('Effectif', t), rangemode: 'tozero' },
      yaxis: { ...t.axis, type: 'category', autorange: 'reversed', gridcolor: 'rgba(0,0,0,0)' },
      margin: { l: 160, r: 56, t: 16, b: 48 },
      bargap: 0.35,
    }),
  }), [cats, t])

  return <Plot data={traces} layout={layout} config={t.configStatic} style={{ height: '100%' }} ariaLabel="Répartition des modalités" />
}

export function Donut({ data }) {
  const t = useChartTheme()
  const cats = data.categories || []

  const { traces, layout } = useMemo(() => ({
    traces: [{
      type: 'pie',
      hole: 0.55,
      labels: cats.map((c) => c.label),
      values: cats.map((c) => c.count),
      marker: {
        colors: categoryColors(cats, t),
        line: { color: t.color.surface, width: 2 },
      },
      textinfo: 'percent',
      textposition: 'inside',
      insidetextorientation: 'horizontal',
      textfont: { family: t.font.mono, size: 11, color: t.color.surface },
      sort: false,
      direction: 'clockwise',
      hovertemplate: '%{label}<br>%{value} observations (%{percent})<extra></extra>',
    }],
    layout: mergeLayout(t.layout, {
      showlegend: true,
      legend: { ...t.layout.legend, orientation: 'v', x: 1.02, y: 0.5, yanchor: 'middle', xanchor: 'left' },
      margin: { l: 12, r: 160, t: 16, b: 16 },
    }),
  }), [cats, t])

  return <Plot data={traces} layout={layout} config={t.configStatic} style={{ height: '100%' }} ariaLabel="Répartition en anneau" />
}

/* Diagramme de Pareto. Les barres suivent l'effectif décroissant, la courbe
   donne le cumul en pourcentage sur un second axe. Le repère à 80 % est le
   point de lecture du diagramme : il montre combien de modalités suffisent à
   couvrir l'essentiel des observations. Contrairement au diagramme en barres,
   aucune modalité n'est regroupée sous « Autres » : un tel regroupement
   déplacerait une masse d'un coup à la fin et fausserait le cumul. */
export function Pareto({ data }) {
  const t = useChartTheme()
  const rows = data.rows || []

  const { traces, layout } = useMemo(() => {
    const labels = rows.map((r) => r.label)
    const palette = t.categorical(Math.max(rows.length, 1))

    const bars = {
      type: 'bar',
      x: labels,
      y: rows.map((r) => r.count),
      marker: { color: labels.map((_, i) => palette[i % palette.length]), line: { width: 0 } },
      customdata: rows.map((r) => [r.percentage, r.cumulative]),
      hovertemplate: '%{x}<br>%{y} observations (%{customdata[0]} %)'
        + '<br>cumul : %{customdata[1]} %<extra></extra>',
      name: 'Effectif',
    }

    const line = {
      type: 'scatter',
      mode: 'lines+markers',
      x: labels,
      y: rows.map((r) => r.cumulative),
      yaxis: 'y2',
      line: { color: t.color.fg, width: 1.8 },
      marker: { size: 5, color: t.color.fg },
      hovertemplate: '%{x}<br>cumul : %{y:.1f} %<extra></extra>',
      name: 'Cumul',
    }

    return {
      traces: [bars, line],
      layout: mergeLayout(t.layout, {
        showlegend: false,
        bargap: 0.25,
        xaxis: { ...t.axis, type: 'category', tickangle: tickAngle(labels) },
        yaxis: { ...t.axis, title: axisTitle('Effectif', t), rangemode: 'tozero' },
        yaxis2: {
          ...t.axis,
          title: axisTitle('Cumul (%)', t),
          overlaying: 'y',
          side: 'right',
          range: [0, 105],
          gridcolor: 'rgba(0,0,0,0)',
        },
        shapes: [{
          type: 'line',
          xref: 'paper', yref: 'y2',
          x0: 0, x1: 1, y0: 80, y1: 80,
          line: { color: t.color.muted, width: 1, dash: 'dot' },
          // Étiquette à droite : à gauche elle se superpose aux graduations
          // de l'axe des effectifs, qui commence lui aussi près du bord.
          label: {
            text: '80 %',
            font: { family: t.font.mono, size: 10, color: t.color.muted },
            textposition: 'end',
            xanchor: 'right',
            yanchor: 'bottom',
          },
        }],
        margin: { l: 64, r: 64, t: 16, b: 96 },
      }),
    }
  }, [rows, t])

  return <Plot data={traces} layout={layout} config={t.configStatic} style={{ height: '100%' }} ariaLabel="Diagramme de Pareto" />
}

export function TreemapChart({ data }) {
  const t = useChartTheme()
  const cats = data.categories || []

  const { traces, layout } = useMemo(() => ({
    traces: [{
      type: 'treemap',
      labels: cats.map((c) => c.label),
      parents: cats.map(() => ''),
      values: cats.map((c) => c.count),
      marker: {
        colors: categoryColors(cats, t),
        line: { color: t.color.surface, width: 2 },
      },
      textinfo: 'label+percent entry',
      textfont: { family: t.font.sans, size: 12, color: t.color.surface },
      hovertemplate: '%{label}<br>%{value} observations (%{percentEntry})<extra></extra>',
      tiling: { pad: 2 },
    }],
    layout: mergeLayout(t.layout, { margin: { l: 0, r: 0, t: 8, b: 8 } }),
  }), [cats, t])

  return <Plot data={traces} layout={layout} config={t.configStatic} style={{ height: '100%' }} ariaLabel="Répartition en aires proportionnelles" />
}

/* =============================================================================
   TEXTE — nuage de mots
   -----------------------------------------------------------------------------
   Reste en HTML : aucun type de tracé ne fait cela, et une mise en page par
   flux se comporte mieux qu'un placement calculé quand la carte est étroite.
   Les mots sont ordonnés par fréquence décroissante et plafonnés, faute de quoi
   la longue traîne remplit l'espace sans rien apprendre.
   ========================================================================== */

const WORDCLOUD_MAX = 60

export function WordCloud({ data }) {
  const t = useChartTheme()
  const words = (data.words || []).slice(0, WORDCLOUD_MAX)
  if (!words.length) return null

  const counts = words.map((w) => w.count)
  const max = Math.max(...counts)
  const min = Math.min(...counts)

  const size = (count) => {
    if (max === min) return 20
    return 13 + ((count - min) / (max - min)) * 26
  }
  /* Les mots reprennent la palette catégorielle en cycle. Le nuage n'a pas de
     légende : la couleur n'y code aucune donnée, elle sert à séparer les mots
     les uns des autres pour que l'œil puisse les détacher du bloc. La taille,
     elle, porte bien l'information de fréquence. */
  const palette = t.categorical(10)
  const color = (i) => palette[i % palette.length]

  return (
    <div className="h-full flex flex-col justify-center">
      <div className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-2 px-2 py-4">
        {words.map((w, i) => (
          <span
            key={`${w.text}-${i}`}
            title={`${w.count} occurrence${w.count > 1 ? 's' : ''} · ${w.percentage} %`}
            className="leading-none font-medium"
            style={{ fontSize: `${size(w.count)}px`, color: color(i) }}
          >
            {w.text}
          </span>
        ))}
      </div>
    </div>
  )
}

/* =============================================================================
   Répartiteur, aides de lecture et notes de bas de figure
   ========================================================================== */

const META = {
  histogram: {
    title: 'Histogramme',
    help: 'La hauteur d’une barre est le nombre d’observations tombant dans l’intervalle. Le nombre de classes suit la règle de Sturges, appliquée par le serveur. Les deux traits verticaux sont la moyenne (tirets) et la médiane (pointillés) : leur écart mesure l’asymétrie. Moyenne nettement à droite de la médiane, la distribution traîne vers les grandes valeurs, et la moyenne cesse d’être un bon résumé.',
    footnote: (d) => `${d.bins?.length ?? 0} classes (règle de Sturges) · n = ${fmtInt(d.n)}.`,
  },
  density: {
    title: 'Courbe de densité',
    help: 'Même information que l’histogramme, sans avoir à choisir un nombre de classes : la courbe lisse la distribution par estimation à noyau. Elle est plus fidèle pour comparer des formes, et notamment pour repérer une distribution à deux bosses, qu’un découpage grossier peut effacer. En contrepartie elle peut déborder un peu au-delà des valeurs réellement observées.',
    footnote: (d) => `Densité estimée par noyau gaussien · n = ${fmtInt(d.n)}.`,
  },
  boxplot: {
    title: 'Boîte à moustaches',
    help: 'Cinq nombres : le trait central est la médiane, la boîte va du premier au troisième quartile et contient donc la moitié centrale des observations, les moustaches s’étendent jusqu’à 1,5 fois l’écart interquartile. Les points au-delà sont signalés comme aberrants au sens de cette règle, ce qui ne veut pas dire qu’ils sont faux : une valeur extrême peut être parfaitement réelle et mérite d’être vérifiée plutôt que supprimée.',
    footnote: (d) =>
      `Médiane ${fmtNum(d.median)} · Q1 ${fmtNum(d.q1)} · Q3 ${fmtNum(d.q3)} · écart interquartile ${fmtNum(d.iqr)} · ` +
      `${fmtInt(d.n_outliers)} valeur${d.n_outliers > 1 ? 's' : ''} au-delà des moustaches sur ${fmtInt(d.n)}.`,
  },
  violin: {
    title: 'Graphique en violon',
    help: 'La boîte à moustaches et la courbe de densité réunies : l’épaisseur donne la forme de la distribution, la barre sombre au centre reprend l’écart interquartile et le trait clair la médiane. C’est la seule des trois vues qui révèle une distribution à deux bosses tout en donnant les repères chiffrés.',
    footnote: (d) => `Médiane ${fmtNum(d.median)} · Q1 ${fmtNum(d.q1)} · Q3 ${fmtNum(d.q3)} · n = ${fmtInt(d.n)}.`,
  },
  ecdf: {
    title: 'Courbe des fréquences cumulées',
    help: 'La courbe donne, pour chaque valeur, la proportion des observations qui lui sont inférieures ou égales. Elle répond à une question que ni l’histogramme ni la densité ne traitent : ceux-ci montrent OÙ se concentrent les valeurs, celle-ci COMBIEN se trouvent en dessous d’un seuil. On y lit un quantile directement : on part de la proportion voulue sur l’axe vertical, on rejoint la courbe, on redescend sur l’axe horizontal. Les trois repères tracés font ce chemin pour les quartiles. Le tracé est en escalier parce qu’il l’est réellement : chaque marche est une observation. Une marche haute et isolée signale une valeur très fréquente ; un long palier horizontal, un intervalle où rien n’a été observé.',
    footnote: (d) => {
      const q = Object.fromEntries((d.quartiles || []).map((x) => [x.label, x.value]))
      return `Q1 ${fmtNum(q.Q1)} · médiane ${fmtNum(q['Médiane'])} · Q3 ${fmtNum(q.Q3)} · `
        + `étendue de ${fmtNum(d.min)} à ${fmtNum(d.max)} · n = ${fmtInt(d.n)}.`
    },
  },
  pareto: {
    title: 'Diagramme de Pareto',
    help: 'Les barres reprennent les effectifs classés du plus grand au plus petit, la courbe donne le cumul en pourcentage sur l’axe de droite. La lecture tient en une question : combien de modalités faut-il pour couvrir l’essentiel des observations ? On la lit à l’intersection de la courbe et du repère à 80 %. Une courbe qui grimpe très vite indique que quelques modalités concentrent presque tout, et que les suivantes peuvent souvent être regroupées ; une courbe proche de la diagonale indique au contraire une répartition étale, où aucun regroupement ne s’impose. À la différence du diagramme en barres, aucune modalité n’est ici regroupée sous « Autres » : cela déplacerait une masse d’un seul coup et fausserait le cumul.',
    footnote: (d) =>
      `${fmtInt(d.n_for_80)} modalité${d.n_for_80 > 1 ? 's' : ''} sur ${fmtInt(d.n_unique)} `
      + `(${d.share_of_modalities_for_80} %) couvrent 80 % des ${fmtInt(d.total)} observations`
      + (d.truncated ? ' · 60 premières modalités affichées.' : '.'),
  },
  qq_plot: {
    title: 'Droite de Henry',
    help: 'On porte les quantiles observés contre ceux qu’aurait une loi normale. Si la distribution est normale, les points suivent la droite. Une courbure aux deux extrémités signale des queues plus épaisses que la normale ; une courbure d’un seul côté, une asymétrie. Les points en orange s’écartent de plus de deux écarts-types de la droite. Ce graphique complète le test de Shapiro : sur un grand échantillon, ce test rejette la normalité pour un écart minuscule, alors que le graphique montre si l’écart compte vraiment.',
    footnote: (d) => `R² de l’alignement = ${fmtNum(d.r_squared, 4)} · n = ${fmtInt(d.n)}. Plus il est proche de 1, plus les points suivent la droite.`,
  },
  bar: {
    title: 'Répartition des modalités',
    help: 'Les modalités sont classées par effectif décroissant et l’intensité de la couleur suit ce rang. Au-delà de vingt modalités, les suivantes sont regroupées sous « Autres » par le serveur, pour que le graphique reste lisible ; le nombre exact de modalités regroupées est indiqué dans son libellé.',
    footnote: (d) => `${fmtInt(d.n_unique)} modalités distinctes · ${fmtInt(d.total)} observations.`,
  },
  donut: {
    title: 'Répartition en anneau',
    help: 'L’anneau se lit bien jusqu’à cinq ou six parts. Au-delà, l’œil compare mal des angles voisins et les barres horizontales sont nettement plus fiables. Il reste utile quand le message est « une modalité domine » plutôt que « voici le classement complet ».',
    footnote: (d) => `${fmtInt(d.n_unique)} modalités distinctes · ${fmtInt(d.total)} observations.`,
  },
  treemap: {
    title: 'Aires proportionnelles',
    help: 'La surface de chaque rectangle est proportionnelle à l’effectif de la modalité. C’est la vue qui supporte le mieux un grand nombre de modalités très inégales, là où l’anneau devient illisible et où les barres exigent de longs défilements.',
    footnote: (d) => `${fmtInt(d.n_unique)} modalités distinctes · ${fmtInt(d.total)} observations.`,
  },
  wordcloud: {
    title: 'Nuage de mots',
    help: 'La taille d’un mot suit sa fréquence. Cette vue sert aux variables que les graphiques catégoriels ne peuvent plus représenter : texte libre, ou plus de cinquante modalités distinctes. Elle donne une impression d’ensemble, pas une mesure : pour comparer deux fréquences précisément, revenez aux barres.',
    footnote: (d) => {
      const shown = Math.min((d.words || []).length, WORDCLOUD_MAX)
      const mode = d.mode === 'tokens' ? 'Mots comptés dans le texte libre' : 'Modalités les plus fréquentes'
      return `${mode} · ${shown} mots affichés sur ${fmtInt(d.n_unique)} distincts.`
    },
  },
}

export function chartMeta(chartData) {
  const meta = META[chartData?.graph_type]
  if (!meta) return { title: 'Graphique', help: null, footnote: null }
  return {
    title: meta.title,
    help: meta.help,
    footnote: chartData?.empty ? null : meta.footnote?.(chartData) ?? null,
  }
}

/** Choisit la figure d'après `chart_data.graph_type`. Signature inchangée. */
export function ChartDispatcher({ chartData, stats }) {
  if (!chartData) return null
  switch (chartData.graph_type) {
    case 'histogram': return <Histogram data={chartData} stats={stats} />
    case 'density':   return <Density data={chartData} />
    case 'boxplot':   return <Boxplot data={chartData} />
    case 'violin':    return <Violin data={chartData} />
    case 'ecdf':      return <Ecdf data={chartData} />
    case 'qq_plot':   return <QQPlot data={chartData} />
    case 'bar':       return <CategoryBar data={chartData} />
    case 'pareto':    return <Pareto data={chartData} />
    case 'donut':
    case 'pie':       return <Donut data={chartData} />
    case 'treemap':   return <TreemapChart data={chartData} />
    case 'wordcloud': return <WordCloud data={chartData} />
    default:          return null
  }
}

/** Hauteur conseillée : les barres horizontales grandissent avec les modalités. */
export function chartHeight(chartData) {
  if (!chartData) return 280
  if (chartData.graph_type === 'bar') {
    return Math.max(240, Math.min(560, 90 + (chartData.categories?.length || 0) * 26))
  }
  if (chartData.graph_type === 'pareto') {
    // Les libellés sont en abscisse et souvent longs : la figure a besoin de
    // hauteur pour eux, et d'autant plus qu'il y a de modalités.
    return Math.max(320, Math.min(520, 260 + (chartData.rows?.length || 0) * 4))
  }
  if (chartData.graph_type === 'boxplot' || chartData.graph_type === 'violin') return 220
  if (chartData.graph_type === 'wordcloud') return 260
  return 300
}

/* ---------- options de type de graphique ---------- */

export const GRAPH_TYPES = {
  quantitative: [
    { value: 'histogram', label: 'Histogramme' },
    { value: 'density',   label: 'Courbe de densité' },
    { value: 'ecdf',      label: 'Fréquences cumulées' },
    { value: 'boxplot',   label: 'Boîte à moustaches' },
    { value: 'violin',    label: 'Graphique en violon' },
    { value: 'qq_plot',   label: 'Droite de Henry (normalité)' },
  ],
  qualitative: [
    { value: 'bar',     label: 'Barres horizontales' },
    { value: 'pareto',  label: 'Diagramme de Pareto' },
    { value: 'donut',   label: 'Anneau' },
    { value: 'treemap', label: 'Aires proportionnelles' },
  ],
  // Un seul choix : au-delà de 50 modalités ou pour du texte libre, le nuage de
  // mots est la seule représentation qui reste lisible.
  texte: [
    { value: 'wordcloud', label: 'Nuage de mots' },
  ],
}

export function defaultGraphType(varType) {
  if (varType === 'quantitative') return 'histogram'
  if (varType === 'texte') return 'wordcloud'
  return 'bar'
}

/* Au-delà de ce nombre de parts, l'anneau cesse d'être lisible : on le signale
   sans l'interdire, l'utilisateur reste maître de son choix. */
export const DONUT_READABLE_MAX = 6

export function donutWarning(chartData) {
  const n = chartData?.categories?.length ?? 0
  if (chartData?.graph_type !== 'donut' && chartData?.graph_type !== 'pie') return null
  if (n <= DONUT_READABLE_MAX) return null
  return `Avec ${n} parts, l’œil compare mal des angles voisins. Les barres horizontales donneront une lecture plus fiable.`
}
