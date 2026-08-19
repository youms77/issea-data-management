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
   Elle est affichée dans une bulle défilable, jamais collée sur le tracé. */
const META = {
  scatter: {
    title: 'Nuage de points',
    help: 'Chaque point est une observation. La droite bleue est l’ajustement linéaire des moindres carrés, estimé sur toutes les observations même lorsque le nuage n’en affiche qu’un échantillon. Regardez d’abord la FORME : un nuage étiré indique un lien, un nuage rond une absence de lien, un nuage courbé un lien réel mais non linéaire, que le coefficient de corrélation sous-estimera. Un ou deux points très éloignés peuvent à eux seuls faire pivoter la droite.',
    footnote: scatterFootnote,
  },
  residuals: {
    title: 'Résidus de la régression',
    help: 'On porte l’erreur de prédiction (résidu) contre la valeur prédite. Le graphique doit ressembler à un nuage sans forme, centré sur la ligne bleue. Un entonnoir qui s’ouvre vers la droite signale une variance non constante : les intervalles de confiance de la régression deviennent alors trop optimistes. Une courbure signale qu’un terme manque au modèle. La bande claire couvre plus ou moins deux écarts-types des résidus.',
    footnote: residualsFootnote,
  },
  density_2d: {
    title: 'Densité conjointe',
    help: 'Là où le nuage de points sature, la densité prend le relais : elle montre où les observations se concentrent réellement. Utile quand plusieurs milliers de points se superposent au même endroit et donnent une tache uniforme. Deux zones denses séparées peuvent révéler deux sous-populations mélangées, que la corrélation globale masquerait.',
    footnote: density2dFootnote,
  },
  boxplot: {
    title: 'Boîtes à moustaches par groupe',
    help: 'Chaque boîte résume un groupe par cinq nombres : la ligne centrale est la médiane, la boîte va du premier au troisième quartile (elle contient donc la moitié centrale des observations), les moustaches s’étendent jusqu’à 1,5 fois l’écart interquartile. Les points isolés sont les valeurs qui dépassent ces moustaches. Comparez d’abord les positions des médianes, puis les hauteurs des boîtes : des dispersions très inégales fragilisent l’analyse de variance.',
    footnote: (d) => groupsFootnote(d, 'La boîte couvre les 50 % centraux ; les moustaches vont jusqu’à 1,5 écart interquartile.'),
  },
  violin: {
    title: 'Densité par groupe',
    help: 'Le violon affiche la forme complète de la distribution de chaque groupe, là où la boîte n’en donne que cinq nombres. C’est le seul graphique qui révèle une distribution à deux bosses, qu’une boîte à moustaches présenterait comme parfaitement ordinaire. La barre sombre au centre reprend l’écart interquartile, le trait clair la médiane.',
    footnote: (d) => groupsFootnote(d, 'Densité estimée par noyau gaussien, calculée par le serveur.'),
  },
  mean_bar: {
    title: 'Moyennes et intervalles de confiance',
    help: 'La barre donne la moyenne du groupe, la moustache son intervalle de confiance à 95 % : l’intervalle dans lequel la vraie moyenne se trouve, avec ce niveau de confiance. Un intervalle large vient d’un petit effectif ou d’une forte dispersion. Deux intervalles nettement disjoints indiquent un écart solide, mais le verdict formel reste celui du test affiché sous le graphique.',
    footnote: meanBarsFootnote,
  },
  strip: {
    title: 'Observations par groupe',
    help: 'Toutes les observations, dispersées horizontalement pour éviter qu’elles se recouvrent. C’est la vue la plus honnête sur de petits effectifs, là où une boîte à moustaches donnerait une fausse impression de robustesse : avec cinq observations, une médiane et des quartiles ne veulent pas dire grand-chose, et il vaut mieux voir les cinq points.',
    footnote: stripFootnote,
  },
  heatmap: {
    title: 'Tableau croisé',
    help: 'Les trois vues répondent à trois questions. Les EFFECTIFS donnent le tableau brut. Le POURCENTAGE DU TOTAL situe chaque case dans l’ensemble. Les RÉSIDUS STANDARDISÉS sont les plus informatifs : ils mesurent l’écart de chaque case à ce qu’on observerait si les deux variables étaient indépendantes. Au-delà de 2 en valeur absolue, l’écart mérite d’être commenté ; c’est là que se lit le détail de ce que le test du khi-deux résume en un seul chiffre.',
    footnote: contingencyFootnote,
  },
  grouped_bar: {
    title: 'Effectifs par croisement',
    help: 'Les barres sont juxtaposées et graduées en effectif brut : deux barres de même longueur représentent le même nombre d’observations. C’est la lecture la plus directe d’un tableau croisé, et celle que les trois autres vues ne donnent pas. Les barres empilées ramènent chaque modalité à 100 % et font disparaître les effectifs ; la mosaïque les restitue par la largeur des colonnes, mais au prix d’une comparaison moins immédiate. Regardez ici si un groupe est trop peu nombreux pour que sa composition mérite un commentaire : un groupe de dix observations produit des pourcentages qui bougent de dix points dès qu’une observation change de case.',
    footnote: groupedFootnote,
  },
  stacked_bar: {
    title: 'Composition par modalité',
    help: 'Chaque barre est ramenée à 100 %, ce qui permet de comparer des compositions même quand les effectifs sont très différents. Attention à la contrepartie : une barre construite sur 12 observations occupe la même longueur qu’une barre construite sur 12 000. L’effectif réel apparaît au survol, et la mosaïque donne la vue qui tient compte des tailles.',
    footnote: stackedFootnote,
  },
  mosaic: {
    title: 'Mosaïque',
    help: 'La mosaïque corrige exactement ce que les barres empilées masquent : ici la largeur d’une colonne est proportionnelle à l’effectif de la modalité. Une colonne fine repose sur peu d’observations et sa composition est donc fragile. La surface de chaque case est proportionnelle à l’effectif du croisement, ce qui rend visible d’un seul coup d’œil ce qui pèse vraiment dans le tableau.',
    footnote: mosaicFootnote,
  },
}

/** Titre, aide et note de bas de figure pour un `chart_data` donné. */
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
export function ChartDispatcher({ chartData }) {
  if (!chartData) return null
  switch (chartData.graph_type) {
    case 'scatter':     return <ScatterPlot data={chartData} />
    case 'residuals':   return <ResidualsPlot data={chartData} />
    case 'density_2d':  return <Density2D data={chartData} />
    case 'boxplot':     return <GroupedBoxplot data={chartData} />
    case 'violin':      return <GroupedViolin data={chartData} />
    case 'mean_bar':    return <MeanBars data={chartData} />
    case 'strip':       return <StripPlot data={chartData} />
    case 'heatmap':     return <ContingencyHeatmap data={chartData} />
    case 'grouped_bar': return <GroupedBars data={chartData} />
    case 'stacked_bar': return <StackedBars data={chartData} />
    case 'mosaic':      return <MosaicPlot data={chartData} />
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
