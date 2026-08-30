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

   PIÈGE DE COLLISION i18n : chaque fonction ici appelait `const t = useChartTheme()`.
   Comme le paramètre de traduction i18next est conventionnellement nommé `t`
   aussi, la variable de thème a été renommée `theme` partout dans ce fichier —
   sinon le `t` de traduction reçu en prop serait masqué par le thème pour tout
   le corps de chaque fonction (portée JS normale). Chercher `useChartTheme()`
   avant d'écrire du nouveau code ici.
   ========================================================================== */

import { useMemo } from 'react'
import Plot from '../Plot.jsx'
import { useChartTheme, withAlpha } from '../../../lib/chartTheme.js'
import { axisTitle, fmtInt, fmtNum, mergeLayout, scatterOpacity, scatterSize, tickAngle } from '../plotHelpers.js'

/* ---------- métadonnées d'affichage par type de variable ----------
   Les libellés (label/short) suivent la langue via t('univariate:charts.typeMeta.<type>...'),
   lus par les composants appelants — seul le `tone` (couleur, invariant) reste ici. */
export const TYPE_META = {
  quantitative: { tone: 'success' },
  qualitative: { tone: 'neutral' },
  texte: { tone: 'info' },
}

/* =============================================================================
   QUANTITATIF
   ========================================================================== */

/* Histogramme. Les classes arrivent calculées (règle de Sturges) : on les trace
   en barres jointives, et on marque la moyenne et la médiane, les deux repères
   qu'on cherche toujours sur une distribution. Leur écart raconte à lui seul
   l'asymétrie. */
export function Histogram({ data, stats, t }) {
  const theme = useChartTheme()
  const bins = data.bins || []

  const { traces, layout } = useMemo(() => {
    const centers = bins.map((b) => b.bin_mid)
    const widths = bins.map((b) => (b.bin_end - b.bin_start) * 0.985)

    const bars = {
      type: 'bar',
      x: centers,
      y: bins.map((b) => b.count),
      width: widths,
      marker: { color: withAlpha(theme.color.accent, 0.85), line: { width: 0 } },
      customdata: bins.map((b) => [b.bin_start, b.bin_end]),
      hovertemplate: t('charts.hover.binRange'),
    }

    const marks = []
    const add = (value, label, dash) => {
      if (value == null || !Number.isFinite(Number(value))) return
      marks.push({
        type: 'line',
        xref: 'x', yref: 'paper',
        x0: value, x1: value, y0: 0, y1: 1,
        line: { color: theme.color.fg, width: 1.4, dash },
        label: {
          text: label,
          font: { family: theme.font.mono, size: 10, color: theme.color.muted },
          textposition: 'end',
          yanchor: 'bottom',
        },
      })
    }
    add(stats?.mean, t('charts.marks.mean'), 'dash')
    add(stats?.median, t('charts.marks.median'), 'dot')

    return {
      traces: [bars],
      layout: mergeLayout(theme.layout, {
        bargap: 0,
        shapes: marks,
        xaxis: { ...theme.axis, title: axisTitle(t('charts.axis.value'), theme) },
        yaxis: { ...theme.axis, title: axisTitle(t('charts.axis.count'), theme), rangemode: 'tozero' },
        margin: { l: 64, r: 20, t: 20, b: 52 },
      }),
    }
  }, [bins, stats, theme, t])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.histogram')} />
}

/* Courbe de densité : la même information que l'histogramme, sans le choix
   arbitraire du nombre de classes. */
export function Density({ data, t }) {
  const theme = useChartTheme()
  const points = data.points || []

  const { traces, layout } = useMemo(() => ({
    traces: [{
      type: 'scatter',
      mode: 'lines',
      x: points.map((p) => p.x),
      y: points.map((p) => p.y),
      fill: 'tozeroy',
      fillcolor: withAlpha(theme.color.accent, 0.16),
      line: { color: theme.color.accent, width: 2 },
      hovertemplate: t('charts.hover.densityPoint'),
    }],
    layout: mergeLayout(theme.layout, {
      xaxis: { ...theme.axis, title: axisTitle(t('charts.axis.value'), theme) },
      yaxis: { ...theme.axis, title: axisTitle(t('charts.axis.density'), theme), rangemode: 'tozero' },
      margin: { l: 64, r: 20, t: 20, b: 52 },
    }),
  }), [points, theme, t])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.density')} />
}

/* Boîte à moustaches horizontale, quartiles pré-calculés, valeurs aberrantes
   dispersées en dessous. */
export function Boxplot({ data, t }) {
  const theme = useChartTheme()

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
      fillcolor: withAlpha(theme.color.accent, 0.16),
      line: { color: theme.color.accent, width: 1.6 },
      hoverlabel: theme.hoverlabel,
    }

    const outliers = (data.outliers || []).length && {
      type: 'scatter',
      mode: 'markers',
      name: t('charts.traceNames.outliers'),
      x: data.outliers,
      y: data.outliers.map(() => ''),
      marker: {
        size: 6,
        color: 'rgba(0,0,0,0)',
        line: { color: theme.color.muted, width: 1 },
      },
      hovertemplate: t('charts.hover.outlierValue'),
    }

    return {
      traces: [box, outliers].filter(Boolean),
      layout: mergeLayout(theme.layout, {
        xaxis: { ...theme.axis, title: axisTitle(t('charts.axis.value'), theme) },
        yaxis: { ...theme.axis, type: 'category', showticklabels: false, gridcolor: 'rgba(0,0,0,0)' },
        margin: { l: 24, r: 24, t: 24, b: 52 },
        boxgap: 0.6,
      }),
    }
  }, [data, theme, t])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.boxplot')} />
}

/* Violon horizontal, densité symétrisée, boîte interquartile à l'intérieur. */
export function Violin({ data, t }) {
  const theme = useChartTheme()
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
      fillcolor: withAlpha(theme.color.accent, 0.2),
      line: { color: theme.color.accent, width: 1.6 },
      hoverinfo: 'skip',
    }

    const iqr = {
      type: 'scatter',
      mode: 'lines',
      x: [data.q1, data.q3, data.q3, data.q1, data.q1],
      y: [-0.09, -0.09, 0.09, 0.09, -0.09],
      fill: 'toself',
      fillcolor: withAlpha(theme.color.fg, 0.55),
      line: { width: 0 },
      hoverinfo: 'skip',
    }

    const median = {
      type: 'scatter',
      mode: 'lines',
      x: [data.median, data.median],
      y: [-0.16, 0.16],
      line: { color: theme.color.surface, width: 2.4 },
      hovertemplate: t('charts.hover.violinMedian', { value: fmtNum(data.median) }),
    }

    return {
      traces: [shape, iqr, median],
      layout: mergeLayout(theme.layout, {
        xaxis: { ...theme.axis, title: axisTitle(t('charts.axis.value'), theme) },
        yaxis: { ...theme.axis, range: [-1.15, 1.15], showticklabels: false, gridcolor: 'rgba(0,0,0,0)', zeroline: false },
        margin: { l: 24, r: 24, t: 24, b: 52 },
      }),
    }
  }, [points, data, theme, t])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.violin')} />
}

/* Courbe des fréquences cumulées (fonction de répartition empirique).
   La seule figure de cette page qui réponde à « quelle proportion des
   observations est en dessous de telle valeur ». Tracée en escalier, parce que
   c'est ce qu'elle est : elle saute d'une marche à chaque observation, et un
   tracé lissé laisserait croire à des valeurs intermédiaires qui n'existent
   pas. Les trois repères en pointillés donnent la lecture inverse : à quelle
   valeur correspondent 25 %, 50 % et 75 % des observations. */
export function Ecdf({ data, t }) {
  const theme = useChartTheme()
  const points = data.points || []

  const { traces, layout } = useMemo(() => {
    const curve = {
      type: 'scatter',
      mode: 'lines',
      line: { shape: 'hv', color: theme.color.accent, width: 2 },
      x: points.map((p) => p.x),
      y: points.map((p) => p.p),
      hovertemplate: t('charts.hover.ecdfPoint'),
      name: t('charts.traceNames.cumulativeFreq'),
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
        line: { color: theme.color.subtle, width: 1, dash: 'dot' },
      })
      shapes.push({
        type: 'line', xref: 'x', yref: 'y',
        x0: q.value, x1: q.value, y0: 0, y1: q.p,
        line: { color: theme.color.muted, width: 1, dash: 'dash' },
      })
      annotations.push({
        x: q.value, y: 0, xref: 'x', yref: 'y',
        text: q.label, showarrow: false,
        font: { family: theme.font.mono, size: 10, color: theme.color.muted },
        yanchor: 'top', yshift: -2,
      })
    }

    return {
      traces: [curve],
      layout: mergeLayout(theme.layout, {
        shapes,
        annotations,
        xaxis: { ...theme.axis, title: axisTitle(t('charts.axis.value'), theme) },
        yaxis: {
          ...theme.axis,
          title: axisTitle(t('charts.axis.cumulativeProportion'), theme),
          range: [0, 1.02],
          tickformat: '.0%',
        },
        margin: { l: 72, r: 24, t: 16, b: 64 },
      }),
    }
  }, [points, data, theme, t])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.ecdf')} />
}

/* Droite de Henry. Les points alignés indiquent une distribution normale ; on
   colore ceux qui s'écartent nettement de la droite de référence pour que la
   lecture ne dépende pas de l'acuité visuelle. */
export function QQPlot({ data, t }) {
  const theme = useChartTheme()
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
        color: off.map((o) => (o ? theme.color.warning : theme.color.accent)),
        line: { width: 0 },
      },
      hovertemplate: t('charts.hover.qqCloud'),
    }

    const line = ref && {
      type: 'scatter',
      mode: 'lines',
      x: [ref.x1, ref.x2],
      y: [ref.y1, ref.y2],
      line: { color: theme.color.fg, width: 1.6, dash: 'dash' },
      hoverinfo: 'skip',
    }

    return {
      traces: [line, cloud].filter(Boolean),
      layout: mergeLayout(theme.layout, {
        xaxis: { ...theme.axis, title: axisTitle(t('charts.axis.theoreticalQuantiles'), theme) },
        yaxis: { ...theme.axis, title: axisTitle(t('charts.axis.observedQuantiles'), theme) },
        margin: { l: 68, r: 20, t: 20, b: 56 },
      }),
    }
  }, [points, ref, theme, t])

  return <Plot data={traces} layout={layout} config={theme.config} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.qq_plot')} />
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
function categoryColors(cats, theme) {
  const real = cats.filter((c) => !c.is_other).length
  const palette = theme.categorical(Math.max(real, 1))
  let i = 0
  return cats.map((c) => (c.is_other ? theme.color.subtle : palette[i++ % palette.length]))
}

export function CategoryBar({ data, t }) {
  const theme = useChartTheme()
  const cats = data.categories || []

  const { traces, layout } = useMemo(() => ({
    traces: [{
      type: 'bar',
      orientation: 'h',
      y: cats.map((c) => c.label),
      x: cats.map((c) => c.count),
      marker: { color: categoryColors(cats, theme), line: { width: 0 } },
      text: cats.map((c) => `${c.percentage} %`),
      textposition: 'outside',
      textfont: { family: theme.font.mono, size: 10, color: theme.color.subtle },
      cliponaxis: false,
      customdata: cats.map((c) => c.percentage),
      hovertemplate: t('charts.hover.categoryBar'),
    }],
    layout: mergeLayout(theme.layout, {
      xaxis: { ...theme.axis, title: axisTitle(t('charts.axis.count'), theme), rangemode: 'tozero' },
      yaxis: { ...theme.axis, type: 'category', autorange: 'reversed', gridcolor: 'rgba(0,0,0,0)' },
      margin: { l: 160, r: 56, t: 16, b: 48 },
      bargap: 0.35,
    }),
  }), [cats, theme, t])

  return <Plot data={traces} layout={layout} config={theme.configStatic} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.bar')} />
}

export function Donut({ data, t }) {
  const theme = useChartTheme()
  const cats = data.categories || []

  const { traces, layout } = useMemo(() => ({
    traces: [{
      type: 'pie',
      hole: 0.55,
      labels: cats.map((c) => c.label),
      values: cats.map((c) => c.count),
      marker: {
        colors: categoryColors(cats, theme),
        line: { color: theme.color.surface, width: 2 },
      },
      textinfo: 'percent',
      textposition: 'inside',
      insidetextorientation: 'horizontal',
      textfont: { family: theme.font.mono, size: 11, color: theme.color.surface },
      sort: false,
      direction: 'clockwise',
      hovertemplate: t('charts.hover.donut'),
    }],
    layout: mergeLayout(theme.layout, {
      showlegend: true,
      legend: { ...theme.layout.legend, orientation: 'v', x: 1.02, y: 0.5, yanchor: 'middle', xanchor: 'left' },
      margin: { l: 12, r: 160, t: 16, b: 16 },
    }),
  }), [cats, theme, t])

  return <Plot data={traces} layout={layout} config={theme.configStatic} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.donut')} />
}

/* Diagramme de Pareto. Les barres suivent l'effectif décroissant, la courbe
   donne le cumul en pourcentage sur un second axe. Le repère à 80 % est le
   point de lecture du diagramme : il montre combien de modalités suffisent à
   couvrir l'essentiel des observations. Contrairement au diagramme en barres,
   aucune modalité n'est regroupée sous « Autres » : un tel regroupement
   déplacerait une masse d'un coup à la fin et fausserait le cumul. */
export function Pareto({ data, t }) {
  const theme = useChartTheme()
  const rows = data.rows || []

  const { traces, layout } = useMemo(() => {
    const labels = rows.map((r) => r.label)
    const palette = theme.categorical(Math.max(rows.length, 1))

    const bars = {
      type: 'bar',
      x: labels,
      y: rows.map((r) => r.count),
      marker: { color: labels.map((_, i) => palette[i % palette.length]), line: { width: 0 } },
      customdata: rows.map((r) => [r.percentage, r.cumulative]),
      hovertemplate: t('charts.hover.paretoBar'),
      name: t('charts.traceNames.count'),
    }

    const line = {
      type: 'scatter',
      mode: 'lines+markers',
      x: labels,
      y: rows.map((r) => r.cumulative),
      yaxis: 'y2',
      line: { color: theme.color.fg, width: 1.8 },
      marker: { size: 5, color: theme.color.fg },
      hovertemplate: t('charts.hover.paretoLine'),
      name: t('charts.traceNames.cumulative'),
    }

    return {
      traces: [bars, line],
      layout: mergeLayout(theme.layout, {
        showlegend: false,
        bargap: 0.25,
        xaxis: { ...theme.axis, type: 'category', tickangle: tickAngle(labels) },
        yaxis: { ...theme.axis, title: axisTitle(t('charts.axis.count'), theme), rangemode: 'tozero' },
        yaxis2: {
          ...theme.axis,
          title: axisTitle(t('charts.axis.cumulativePercent'), theme),
          overlaying: 'y',
          side: 'right',
          range: [0, 105],
          gridcolor: 'rgba(0,0,0,0)',
        },
        shapes: [{
          type: 'line',
          xref: 'paper', yref: 'y2',
          x0: 0, x1: 1, y0: 80, y1: 80,
          line: { color: theme.color.muted, width: 1, dash: 'dot' },
          // Étiquette à droite : à gauche elle se superpose aux graduations
          // de l'axe des effectifs, qui commence lui aussi près du bord.
          label: {
            text: t('charts.eightyPercentLabel'),
            font: { family: theme.font.mono, size: 10, color: theme.color.muted },
            textposition: 'end',
            xanchor: 'right',
            yanchor: 'bottom',
          },
        }],
        margin: { l: 64, r: 64, t: 16, b: 96 },
      }),
    }
  }, [rows, theme, t])

  return <Plot data={traces} layout={layout} config={theme.configStatic} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.pareto')} />
}

export function TreemapChart({ data, t }) {
  const theme = useChartTheme()
  const cats = data.categories || []

  const { traces, layout } = useMemo(() => ({
    traces: [{
      type: 'treemap',
      labels: cats.map((c) => c.label),
      parents: cats.map(() => ''),
      values: cats.map((c) => c.count),
      marker: {
        colors: categoryColors(cats, theme),
        line: { color: theme.color.surface, width: 2 },
      },
      textinfo: 'label+percent entry',
      textfont: { family: theme.font.sans, size: 12, color: theme.color.surface },
      hovertemplate: t('charts.hover.treemap'),
      tiling: { pad: 2 },
    }],
    layout: mergeLayout(theme.layout, { margin: { l: 0, r: 0, t: 8, b: 8 } }),
  }), [cats, theme, t])

  return <Plot data={traces} layout={layout} config={theme.configStatic} style={{ height: '100%' }} ariaLabel={t('charts.ariaLabels.treemap')} />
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

export function WordCloud({ data, t }) {
  const theme = useChartTheme()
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
  const palette = theme.categorical(10)
  const color = (i) => palette[i % palette.length]

  return (
    <div className="h-full flex flex-col justify-center">
      <div className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-2 px-2 py-4">
        {words.map((w, i) => (
          <span
            key={`${w.text}-${i}`}
            title={t(w.count > 1 ? 'charts.wordCloudTooltip_other' : 'charts.wordCloudTooltip_one', { count: w.count, pct: w.percentage })}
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

function metaFor(graphType, t) {
  switch (graphType) {
    case 'histogram':
      return {
        title: t('charts.types.histogram'),
        help: t('charts.meta.histogram.help'),
        footnote: (d) => t('charts.meta.histogram.footnote', { bins: d.bins?.length ?? 0, n: fmtInt(d.n) }),
      }
    case 'density':
      return {
        title: t('charts.types.density'),
        help: t('charts.meta.density.help'),
        footnote: (d) => t('charts.meta.density.footnote', { n: fmtInt(d.n) }),
      }
    case 'boxplot':
      return {
        title: t('charts.types.boxplot'),
        help: t('charts.meta.boxplot.help'),
        footnote: (d) => t(d.n_outliers > 1 ? 'charts.meta.boxplot.footnote_other' : 'charts.meta.boxplot.footnote_one', {
          median: fmtNum(d.median), q1: fmtNum(d.q1), q3: fmtNum(d.q3), iqr: fmtNum(d.iqr),
          nOutliers: fmtInt(d.n_outliers), n: fmtInt(d.n),
        }),
      }
    case 'violin':
      return {
        title: t('charts.types.violin'),
        help: t('charts.meta.violin.help'),
        footnote: (d) => t('charts.meta.violin.footnote', { median: fmtNum(d.median), q1: fmtNum(d.q1), q3: fmtNum(d.q3), n: fmtInt(d.n) }),
      }
    case 'ecdf':
      return {
        title: t('charts.types.ecdf'),
        help: t('charts.meta.ecdf.help'),
        // Les quartiles sont lus par POSITION (0=Q1, 1=médiane, 2=Q3), jamais par le
        // texte de `label` : ce texte est traduit côté serveur pour l'annotation
        // affichée sur le graphique (voir Ecdf ci-dessus) et ne peut donc pas servir
        // de clé de correspondance stable entre les langues.
        footnote: (d) => {
          const q = d.quartiles || []
          return t('charts.meta.ecdf.footnote', {
            q1: fmtNum(q[0]?.value), median: fmtNum(q[1]?.value), q3: fmtNum(q[2]?.value),
            min: fmtNum(d.min), max: fmtNum(d.max), n: fmtInt(d.n),
          })
        },
      }
    case 'pareto':
      return {
        title: t('charts.types.pareto'),
        help: t('charts.meta.pareto.help'),
        footnote: (d) => t(d.n_for_80 > 1 ? 'charts.meta.pareto.footnote_other' : 'charts.meta.pareto.footnote_one', {
          nFor80: fmtInt(d.n_for_80), nUnique: fmtInt(d.n_unique), share: d.share_of_modalities_for_80,
          total: fmtInt(d.total),
          truncated: d.truncated ? t('charts.meta.pareto.truncatedSuffix') : t('charts.meta.pareto.notTruncatedSuffix'),
        }),
      }
    case 'qq_plot':
      return {
        title: t('charts.types.qq_plot'),
        help: t('charts.meta.qq_plot.help'),
        footnote: (d) => t('charts.meta.qq_plot.footnote', { r2: fmtNum(d.r_squared, 4), n: fmtInt(d.n) }),
      }
    case 'bar':
      return {
        title: t('charts.types.bar'),
        help: t('charts.meta.bar.help'),
        footnote: (d) => t('charts.meta.bar.footnote', { nUnique: fmtInt(d.n_unique), total: fmtInt(d.total) }),
      }
    case 'donut':
    case 'pie':
      return {
        title: t('charts.types.donut'),
        help: t('charts.meta.donut.help'),
        footnote: (d) => t('charts.meta.donut.footnote', { nUnique: fmtInt(d.n_unique), total: fmtInt(d.total) }),
      }
    case 'treemap':
      return {
        title: t('charts.types.treemap'),
        help: t('charts.meta.treemap.help'),
        footnote: (d) => t('charts.meta.treemap.footnote', { nUnique: fmtInt(d.n_unique), total: fmtInt(d.total) }),
      }
    case 'wordcloud':
      return {
        title: t('charts.types.wordcloud'),
        help: t('charts.meta.wordcloud.help'),
        footnote: (d) => {
          const shown = Math.min((d.words || []).length, WORDCLOUD_MAX)
          const mode = d.mode === 'tokens' ? t('charts.meta.wordcloud.modeTokens') : t('charts.meta.wordcloud.modeCategories')
          return t('charts.meta.wordcloud.footnote', { mode, shown, nUnique: fmtInt(d.n_unique) })
        },
      }
    default:
      return null
  }
}

export function chartMeta(chartData, t) {
  const meta = metaFor(chartData?.graph_type, t)
  if (!meta) return { title: t('charts.meta.default.title'), help: null, footnote: null }
  return {
    title: meta.title,
    help: meta.help,
    footnote: chartData?.empty ? null : meta.footnote?.(chartData) ?? null,
  }
}

/** Choisit la figure d'après `chart_data.graph_type`. Signature inchangée + `t`. */
export function ChartDispatcher({ chartData, stats, t }) {
  if (!chartData) return null
  switch (chartData.graph_type) {
    case 'histogram': return <Histogram data={chartData} stats={stats} t={t} />
    case 'density':   return <Density data={chartData} t={t} />
    case 'boxplot':   return <Boxplot data={chartData} t={t} />
    case 'violin':    return <Violin data={chartData} t={t} />
    case 'ecdf':      return <Ecdf data={chartData} t={t} />
    case 'qq_plot':   return <QQPlot data={chartData} t={t} />
    case 'bar':       return <CategoryBar data={chartData} t={t} />
    case 'pareto':    return <Pareto data={chartData} t={t} />
    case 'donut':
    case 'pie':       return <Donut data={chartData} t={t} />
    case 'treemap':   return <TreemapChart data={chartData} t={t} />
    case 'wordcloud': return <WordCloud data={chartData} t={t} />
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

/* ---------- options de type de graphique ----------
   Les VALEURS (codes) restent en dur ; les libellés suivent la langue via
   t('univariate:charts.types.<value>') lus par les composants appelants. */

export const GRAPH_TYPES = {
  quantitative: [
    { value: 'histogram' },
    { value: 'density' },
    { value: 'ecdf' },
    { value: 'boxplot' },
    { value: 'violin' },
    { value: 'qq_plot' },
  ],
  qualitative: [
    { value: 'bar' },
    { value: 'pareto' },
    { value: 'donut' },
    { value: 'treemap' },
  ],
  // Un seul choix : au-delà de 50 modalités ou pour du texte libre, le nuage de
  // mots est la seule représentation qui reste lisible.
  texte: [
    { value: 'wordcloud' },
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

export function donutWarning(chartData, t) {
  const n = chartData?.categories?.length ?? 0
  if (chartData?.graph_type !== 'donut' && chartData?.graph_type !== 'pie') return null
  if (n <= DONUT_READABLE_MAX) return null
  return t('charts.donutWarning', { count: n })
}
