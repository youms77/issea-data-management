/* =============================================================================
   Bivariée — répartiteur des figures
   -----------------------------------------------------------------------------
   `ChartDispatcher` garde EXACTEMENT la signature de l'ancienne version et le
   même `switch (chartData.graph_type)` : aucun appelant n'a eu à changer.

   Nouveauté : le répartiteur expose aussi `chartMeta(chartData)`, qui renvoie
   le titre, l'aide de lecture et la note de bas de figure propres à chaque type.
   ChartFrame s'en sert pour habiller la figure de façon homogène, au lieu que
   chaque graphique bricole sa propre ligne de légende comme avant.
   ========================================================================== */

import {
  Density2D, ResidualsPlot, ScatterPlot,
  density2dFootnote, residualsFootnote, scatterFootnote,
} from './QuantQuant.jsx'
import {
  GroupedBoxplot, GroupedViolin, MeanBars, StripPlot,
  groupsFootnote, meanBarsFootnote, stripFootnote,
} from './QuantQual.jsx'
import {
  ContingencyHeatmap, GroupedBars, MosaicPlot, StackedBars,
  contingencyFootnote, groupedFootnote, mosaicFootnote, stackedFootnote,
} from './QualQual.jsx'

export { CorrelationMatrix, correlationFootnote } from './CorrelationMatrix.jsx'

/* Titre et aide de lecture, par type de figure. L'aide répond toujours à la
   même question : « qu'est-ce que je regarde, et qu'est-ce qui compte ? ».
   Elle est affichée dans une bulle défilable, jamais collée sur le tracé.
   `t` (i18next, namespace 'bivariate') est passé en paramètre : ces objets ne
   peuvent pas être des constantes de module, la langue peut changer à chaud. */
function metaFor(graphType, t) {
  switch (graphType) {
    case 'scatter':
      return {
        title: t('charts.types.scatter'),
        help: t('charts.meta.scatter.help'),
        footnote: scatterFootnote,
      }
    case 'residuals':
      return {
        title: t('charts.types.residuals'),
        help: t('charts.meta.residuals.help'),
        footnote: residualsFootnote,
      }
    case 'density_2d':
      return {
        title: t('charts.types.density2d'),
        help: t('charts.meta.density2d.help'),
        footnote: density2dFootnote,
      }
    case 'boxplot':
      return {
        title: t('charts.types.boxplot'),
        help: t('charts.meta.boxplot.help'),
        footnote: (d) => groupsFootnote(d, t, t('charts.meta.boxplot.footnoteExtra')),
      }
    case 'violin':
      return {
        title: t('charts.types.violin'),
        help: t('charts.meta.violin.help'),
        footnote: (d) => groupsFootnote(d, t, t('charts.meta.violin.footnoteExtra')),
      }
    case 'mean_bar':
      return {
        title: t('charts.types.meanBar'),
        help: t('charts.meta.meanBar.help'),
        footnote: meanBarsFootnote,
      }
    case 'strip':
      return {
        title: t('charts.types.strip'),
        help: t('charts.meta.strip.help'),
        footnote: stripFootnote,
      }
    case 'heatmap':
      return {
        title: t('charts.types.heatmap'),
        help: t('charts.meta.heatmap.help'),
        footnote: contingencyFootnote,
      }
    case 'grouped_bar':
      return {
        title: t('charts.types.groupedBar'),
        help: t('charts.meta.groupedBar.help'),
        footnote: groupedFootnote,
      }
    case 'stacked_bar':
      return {
        title: t('charts.types.stackedBar'),
        help: t('charts.meta.stackedBar.help'),
        footnote: stackedFootnote,
      }
    case 'mosaic':
      return {
        title: t('charts.types.mosaic'),
        help: t('charts.meta.mosaic.help'),
        footnote: mosaicFootnote,
      }
    default:
      return null
  }
}

/** Titre, aide et note de bas de figure pour un `chart_data` donné. */
export function chartMeta(chartData, t) {
  const meta = metaFor(chartData?.graph_type, t)
  if (!meta) return { title: t('charts.meta.default.title'), help: null, footnote: null }
  return {
    title: meta.title,
    help: meta.help,
    footnote: chartData?.empty ? null : meta.footnote?.(chartData, t) ?? null,
  }
}

/** Choisit la figure d'après `chart_data.graph_type`. Signature inchangée + `t`. */
export function ChartDispatcher({ chartData, t }) {
  if (!chartData) return null
  switch (chartData.graph_type) {
    case 'scatter':     return <ScatterPlot data={chartData} t={t} />
    case 'residuals':   return <ResidualsPlot data={chartData} t={t} />
    case 'density_2d':  return <Density2D data={chartData} t={t} />
    case 'boxplot':     return <GroupedBoxplot data={chartData} t={t} />
    case 'violin':      return <GroupedViolin data={chartData} t={t} />
    case 'mean_bar':    return <MeanBars data={chartData} t={t} />
    case 'strip':       return <StripPlot data={chartData} t={t} />
    case 'heatmap':     return <ContingencyHeatmap data={chartData} t={t} />
    case 'grouped_bar': return <GroupedBars data={chartData} t={t} />
    case 'stacked_bar': return <StackedBars data={chartData} t={t} />
    case 'mosaic':      return <MosaicPlot data={chartData} t={t} />
    default:            return null
  }
}

/** Hauteur conseillée de la figure, selon son type et sa charge. */
export function chartHeight(chartData) {
  if (!chartData) return 380
  switch (chartData.graph_type) {
    case 'heatmap':
      return Math.max(360, Math.min(620, 140 + (chartData.rows?.length || 0) * 34))
    case 'stacked_bar':
      return Math.max(340, Math.min(700, 180 + (chartData.rows?.length || 0) * 34))
    case 'grouped_bar':
      // Une barre par croisement, et non par ligne : la hauteur suit le produit
      // des deux effectifs de modalités, sinon les barres se touchent.
      return Math.max(340, Math.min(760,
        160 + (chartData.rows?.length || 0) * Math.max(1, chartData.cols?.length || 1) * 20))
    case 'mosaic':
      return 460
    case 'boxplot':
    case 'mean_bar':
      return 400
    default:
      return 400
  }
}
