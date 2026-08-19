import { useCallback, useState } from 'react'
import { motion } from 'framer-motion'
import { Layers, Grid3x3, Boxes, Download, Info } from 'lucide-react'
import { Section, Alert, Empty, Tabs, Panel, PanelHeader, PanelBody, Badge, Button, Select } from '../components/ui.jsx'
import { DataProvider, useData } from '../context/DataContext.jsx'
import VariablePicker from '../components/multivariate/VariablePicker.jsx'
import ChartFrame from '../components/charts/ChartFrame.jsx'
import {
  CorrelationCircle, Cos2Quality, ScreePlot,
  CORRELATION_CIRCLE_HELP, COS2_HELP, cos2Footnote, screeFootnote,
} from '../components/charts/multivariate/index.jsx'
import IndividualsCloud from '../components/multivariate/IndividualsCloud.jsx'
import ModalityCloud, {
  fromCaModalityClusters,
  fromMcaModalities,
} from '../components/multivariate/ModalityCloud.jsx'
import ContingencyTable from '../components/multivariate/ContingencyTable.jsx'
import InterpretationCard from '../components/multivariate/Interpretation.jsx'
import api from '../lib/api.js'

/* Les trois méthodes, en onglets sous le titre. Chacune est autonome
 * (aucun workflow imposé, principe UX n°2). */
const METHODS = [
  { value: 'pca', label: 'ACP', icon: Layers },
  { value: 'ca', label: 'AFC', icon: Grid3x3 },
  { value: 'mca', label: 'ACM', icon: Boxes },
]

const METHOD_INTRO = {
  pca: {
    full: 'Analyse en composantes principales',
    hint: 'Résume plusieurs variables quantitatives en quelques axes, pour voir la structure d\u2019ensemble.',
  },
  ca: {
    full: 'Analyse factorielle des correspondances',
    hint: 'Étudie le lien entre deux variables catégorielles à partir de leur tableau croisé.',
  },
  mca: {
    full: 'Analyse des correspondances multiples',
    hint: 'Généralise l\u2019AFC à plusieurs variables catégorielles à la fois.',
  },
}

export default function MultivariatePage() {
  return (
    <DataProvider>
      <Inner />
    </DataProvider>
  )
}

function Inner() {
  const { loaded } = useData()
  const [method, setMethod] = useState('pca')

  return (
    <main className="relative">
      <PageHeader />

      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 pb-32 pt-8">
        <div className="mb-8 overflow-x-auto">
          <Tabs items={METHODS} value={method} onChange={setMethod} />
        </div>

        <div className="mb-10 flex items-start gap-2.5 text-muted">
          <Info size={15} strokeWidth={1.9} className="mt-0.5 shrink-0" />
          <p className="text-[13px] leading-relaxed">
            <span className="text-fg font-medium">{METHOD_INTRO[method].full}.</span>{' '}
            {METHOD_INTRO[method].hint}
          </p>
        </div>

        {/* Chaque méthode a son propre sous-arbre, avec une key : changer d'onglet
            réinitialise proprement l'état (pas de résultats périmés d'une méthode
            affichés sous une autre). */}
        {method === 'pca' && <PcaFlow key="pca" loaded={loaded} />}
        {method === 'ca' && <CaFlow key="ca" loaded={loaded} />}
        {method === 'mca' && <McaFlow key="mca" loaded={loaded} />}
      </div>
    </main>
  )
}

/* =============================================================================
   ACP
   ========================================================================== */
function PcaFlow({ loaded }) {
  const { sessionId } = useData()
  const [scale, setScale] = useState('reduced')
  const [colorBy, setColorBy] = useState('')
  const [adequacy, setAdequacy] = useState(null)
  const [result, setResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState(null)
  const [lastColumns, setLastColumns] = useState([])

  const run = useCallback(
    async ({ columns }) => {
      setRunning(true)
      setError(null)
      setLastColumns(columns)
      try {
        // Adéquation + analyse en parallèle : les deux ne dépendent que des colonnes.
        const [adq, res] = await Promise.all([
          api.multivariatePcaAdequacy(sessionId, columns).catch(() => null),
          api.multivariatePcaRun(sessionId, columns, { scale, colorBy: colorBy || null }),
        ])
        setAdequacy(adq)
        setResult(res)
        scrollToResults()
      } catch (e) {
        setError(e.message || "Erreur lors de l'analyse")
      } finally {
        setRunning(false)
      }
    },
    [sessionId, scale, colorBy]
  )

  return (
    <div className="space-y-10">
      <Section
        eyebrow="Sélection"
        title="Choisissez les variables quantitatives."
        subtitle="L'ACP les résume en axes. Options : centrer-réduire (recommandé si les unités diffèrent) et colorer les individus par une variable existante."
      >
        {error && <div className="mb-4"><Alert tone="danger" onClose={() => setError(null)}>{error}</Alert></div>}

        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <LabeledSelect
            label="Mise à l'échelle"
            value={scale}
            onChange={setScale}
            options={[
              { value: 'reduced', label: 'Centrée-réduite (recommandé)' },
              { value: 'raw', label: 'Brute (mêmes unités)' },
            ]}
          />
          <ColorBySelect sessionId={sessionId} value={colorBy} onChange={setColorBy} />
        </div>

        <VariablePicker
          mode="multi"
          requiredType="quantitative"
          minCount={2}
          onRun={run}
          running={running}
          ctaLabel="Lancer l'ACP"
        />
      </Section>

      <ResultsRegion hasResult={!!result} loaded={loaded} method="ACP">
        {result && (
          <div className="space-y-6">
            <AdequacyPca adequacy={adequacy} />
            <ChartPanel
              title="Variance par axe"
              hint="Combien chaque axe résume d'information. On retient les premiers."
              help="Chaque barre donne la part d'information que l'axe résume à lui seul, la courbe le cumul depuis le premier. La question à laquelle ce graphique répond est : combien d'axes garder ? Deux repères pratiques. Le décrochement : là où les barres cessent de baisser franchement pour former un plateau, les axes suivants ne captent plus que du bruit. Le cumul : atteindre 70 à 80 % est confortable, mais ce n'est qu'un usage, pas une règle. Un axe n'est utile que si vous savez l'interpréter, et c'est le cercle de corrélation qui le dira."
              footnote={screeFootnote(result.axes, result.cumulative_variance_pct)}
              height={340}
            >
              <ScreePlot axes={result.axes} variancePct={result.variance_pct} cumulativePct={result.cumulative_variance_pct} />
            </ChartPanel>
            <ChartPanel
              title="Cercle de corrélation"
              hint="Comment chaque variable se projette sur le plan des deux premiers axes."
              help={CORRELATION_CIRCLE_HELP}
              footnote={result.scale === 'reduced'
                ? 'Analyse centrée-réduite : les coordonnées sont des corrélations, comprises entre -1 et 1, et le cercle a donc un sens strict.'
                : 'Analyse non réduite : les coordonnées ne sont pas bornées par le cercle unité. Comparez les directions plutôt que les longueurs.'}
              height={460}
            >
              <CorrelationCircle loadings={result.loadings} cos2={result.variable_cos2} axes={result.axes} variancePct={result.variance_pct} />
            </ChartPanel>
            <ChartPanel
              title="Qualité de représentation des variables"
              hint="Une variable bien représentée sur ce plan a un cos² élevé."
              help="Le cos² mesure la part de l'information d'une variable qui est effectivement restituée par ce plan. Au-delà de 70 %, sa position sur le cercle peut être commentée en confiance. Entre 40 et 70 %, prudence. En dessous, la variable vit ailleurs, sur d'autres axes : ne concluez rien de sa position ici, même si sa flèche pointe dans une direction qui vous arrange."
              height="auto"
            >
              <Cos2Quality cos2={result.variable_cos2} axes={result.axes} />
            </ChartPanel>
            <ChartPanel
              title="Nuage des individus"
              hint="Chaque point est une observation. Filtrez par qualité, colorez par groupe."
              help="Chaque point est une observation projetée sur le plan. Deux points proches se ressemblent du point de vue des variables retenues. Le curseur écarte les individus mal représentés sur ce plan : leur position y est peu fiable, et les garder brouille la lecture. Les ellipses, quand une variable de coloration est choisie, entourent la moyenne de chaque groupe à 95 % : deux ellipses disjointes signalent des groupes réellement distincts sur ce plan, deux ellipses qui se chevauchent ne permettent pas de les séparer."
              height="auto"
            >
              <IndividualsCloud
                individuals={result.individuals}
                cos2={result.individuals_cos2}
                axes={result.axes}
                variancePct={result.variance_pct}
                colorBy={result.color_by || null}
                groups={result.groups || []}
              />
            </ChartPanel>
            <InterpretationCard analysisType="multivariate" context={buildPcaContext(result)} />
            <ExportRow onExport={() => api.multivariatePcaExport(sessionId, lastColumns, { scale })} />
          </div>
        )}
      </ResultsRegion>
    </div>
  )
}

/* =============================================================================
   AFC
   ========================================================================== */
function CaFlow({ loaded }) {
  const { sessionId } = useData()
  const [nClusters, setNClusters] = useState(0) // 0 = pas de regroupement
  const [adequacy, setAdequacy] = useState(null)
  const [result, setResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState(null)
  const [pair, setPair] = useState({ x: '', y: '' })

  const run = useCallback(
    async ({ x, y }) => {
      setRunning(true)
      setError(null)
      setPair({ x, y })
      try {
        const [adq, res] = await Promise.all([
          api.multivariateCaAdequacy(sessionId, x, y).catch(() => null),
          api.multivariateCaRun(sessionId, x, y, { nClusters: nClusters >= 2 ? nClusters : null }),
        ])
        setAdequacy(adq)
        setResult(res)
        scrollToResults()
      } catch (e) {
        setError(e.message || "Erreur lors de l'analyse")
      } finally {
        setRunning(false)
      }
    },
    [sessionId, nClusters]
  )

  return (
    <div className="space-y-10">
      <Section
        eyebrow="Sélection"
        title="Choisissez deux variables catégorielles."
        subtitle="L'AFC étudie leur association à partir du tableau croisé. Option : regrouper les modalités qui se ressemblent (k-means) pour faire émerger des profils."
      >
        {error && <div className="mb-4"><Alert tone="danger" onClose={() => setError(null)}>{error}</Alert></div>}

        <div className="mb-5">
          <ClusterSelect value={nClusters} onChange={setNClusters} />
        </div>

        <VariablePicker
          mode="pair"
          requiredType="qualitative"
          onRun={run}
          running={running}
          ctaLabel="Lancer l'AFC"
        />
      </Section>

      <ResultsRegion hasResult={!!result} loaded={loaded} method="AFC">
        {result && (
          <div className="space-y-6">
            <AdequacyCa adequacy={adequacy} />
            <ChartPanel
              title="Tableau de contingence et profils"
              hint="Les effectifs croisés, puis leur lecture en pourcentages par ligne ou par colonne."
              help="Le tableau brut donne les effectifs. Les profils-lignes ramènent chaque ligne à 100 % et répondent à la question « comment se répartit Y à l'intérieur de chaque modalité de X ». Les profils-colonnes font l'inverse. C'est exactement sur ces profils que travaille l'analyse factorielle des correspondances : deux modalités se retrouvent proches sur le plan factoriel quand leurs profils se ressemblent."
              height="auto"
            >
              <ContingencyTable contingencyTable={result.contingency_table} x={result.x} y={result.y} />
            </ChartPanel>
            <ChartPanel
              title="Inertie par axe"
              hint="Part de l'association captée par chaque axe factoriel."
              help="L'inertie totale mesure toute l'association présente dans le tableau croisé. Chaque axe en capte une part. Deux axes suffisent souvent à en restituer l'essentiel sur un tableau de taille modeste, ce qui rend le plan directement lisible. Si le cumul des deux premiers reste faible, le plan affiché ne montre qu'une partie de l'histoire et les proximités qu'on y lit doivent être annoncées comme partielles."
              footnote={screeFootnote(result.axes, result.cumulative_variance_pct)}
              height={340}
            >
              <ScreePlot axes={result.axes} variancePct={result.variance_pct} cumulativePct={result.cumulative_variance_pct} />
            </ChartPanel>
            {/* La qualité de représentation se lit AVANT le biplot : elle dit
                quelles modalités on a le droit d'y commenter. Placée après, on
                aurait déjà tiré des conclusions sur des points mal projetés. */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <ChartPanel
                title={`Qualité de représentation · ${result.x}`}
                hint="Modalités en ligne du tableau croisé."
                help={COS2_HELP}
                footnote={cos2Footnote(result.row_cos2, result.axes, { labelKey: 'category', noun: 'modalités' })}
                height="auto"
                fileName={`qualite-lignes-${result.x}`}
              >
                <Cos2Quality cos2={result.row_cos2} axes={result.axes} labelKey="category" />
              </ChartPanel>
              <ChartPanel
                title={`Qualité de représentation · ${result.y}`}
                hint="Modalités en colonne du tableau croisé."
                help={COS2_HELP}
                footnote={cos2Footnote(result.col_cos2, result.axes, { labelKey: 'category', noun: 'modalités' })}
                height="auto"
                fileName={`qualite-colonnes-${result.y}`}
              >
                <Cos2Quality cos2={result.col_cos2} axes={result.axes} labelKey="category" />
              </ChartPanel>
            </div>
            <ChartPanel
              title="Biplot lignes et colonnes"
              hint="Modalités proches = souvent associées. Basculez sur les clusters si vous les avez demandés."
              help="Les modalités des deux variables sont projetées sur le même plan. Deux modalités d'une MÊME variable qui se touchent ont des profils semblables. Une modalité de ligne proche d'une modalité de colonne indique une association plus forte qu'attendue sous indépendance. Deux précautions : une modalité rare est projetée loin de l'origine par construction, ce qui exagère son importance ; et une modalité proche du centre n'a rien de particulier à dire, elle suit le profil moyen."
              height="auto"
            >
              <ModalityCloud
                points={fromCaModalityClusters(result.modality_clusters || [...result.row_coordinates.map((r) => ({ ...r, kind: 'ligne' })), ...result.col_coordinates.map((r) => ({ ...r, kind: 'colonne' }))])}
                axes={result.axes}
                variancePct={result.variance_pct}
              />
            </ChartPanel>
            <InterpretationCard analysisType="multivariate" context={buildCaContext(result)} />
            <ExportRow onExport={() => api.multivariateCaExport(sessionId, pair.x, pair.y)} />
          </div>
        )}
      </ResultsRegion>
    </div>
  )
}

/* =============================================================================
   ACM
   ========================================================================== */
function McaFlow({ loaded }) {
  const { sessionId } = useData()
  const [nClusters, setNClusters] = useState(0)
  const [adequacy, setAdequacy] = useState(null)
  const [result, setResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState(null)
  const [lastColumns, setLastColumns] = useState([])

  const run = useCallback(
    async ({ columns }) => {
      setRunning(true)
      setError(null)
      setLastColumns(columns)
      try {
        const [adq, res] = await Promise.all([
          api.multivariateMcaAdequacy(sessionId, columns).catch(() => null),
          api.multivariateMcaRun(sessionId, columns, { nClusters: nClusters >= 2 ? nClusters : null }),
        ])
        setAdequacy(adq)
        setResult(res)
        scrollToResults()
      } catch (e) {
        setError(e.message || "Erreur lors de l'analyse")
      } finally {
        setRunning(false)
      }
    },
    [sessionId, nClusters]
  )

  return (
    <div className="space-y-10">
      <Section
        eyebrow="Sélection"
        title="Choisissez les variables catégorielles."
        subtitle="L'ACM les étudie ensemble. Option : regrouper les modalités qui se ressemblent (k-means) pour faire émerger des profils."
      >
        {error && <div className="mb-4"><Alert tone="danger" onClose={() => setError(null)}>{error}</Alert></div>}

        <div className="mb-5">
          <ClusterSelect value={nClusters} onChange={setNClusters} />
        </div>

        <VariablePicker
          mode="multi"
          requiredType="qualitative"
          minCount={2}
          onRun={run}
          running={running}
          ctaLabel="Lancer l'ACM"
        />
      </Section>

      <ResultsRegion hasResult={!!result} loaded={loaded} method="ACM">
        {result && (
          <div className="space-y-6">
            <AdequacyMca adequacy={adequacy} />
            <ChartPanel
              title="Valeurs propres et alpha de Cronbach"
              hint="Variance par axe (correction de Benzécri) et cohérence interne de chaque axe."
              help="L'analyse des correspondances multiples sous-estime mécaniquement les pourcentages d'inertie ; la correction de Benzécri les redresse, et ce sont ces valeurs corrigées qui sont affichées. L'alpha de Cronbach indiqué sous le graphique mesure la cohérence interne de chaque axe : au-delà de 0,8, les variables qui le composent racontent bien la même chose, en dessous de 0,6 l'axe mélange des dimensions et son interprétation sera fragile."
              footnote={screeFootnote(result.axes, result.cumulative_variance_pct)}
              height={340}
            >
              <ScreePlot axes={result.axes} variancePct={result.variance_pct_benzecri} cumulativePct={result.cumulative_variance_pct} />
              <CronbachStrip cronbach={result.cronbach_alpha} />
            </ChartPanel>
            <ChartPanel
              title="Qualité de représentation des modalités"
              hint="Quelles modalités ce plan restitue-t-il fidèlement ?"
              help={COS2_HELP}
              footnote={cos2Footnote(result.modalities_cos2, result.axes, { labelKey: 'modality', noun: 'modalités' })}
              height="auto"
              fileName="qualite-modalites"
            >
              <Cos2Quality cos2={result.modalities_cos2} axes={result.axes} labelKey="modality" />
            </ChartPanel>
            <ChartPanel
              title="Nuage des modalités"
              hint="Modalités proches = souvent présentes chez les mêmes individus. Basculez sur les clusters si demandés."
              help="Deux modalités proches sont souvent portées par les mêmes individus. C'est ce nuage qui permet de NOMMER les axes : regardez ce qui s'oppose de part et d'autre de l'origine, et cherchez le fil commun. Attention aux modalités rares : elles sont projetées très loin du centre par construction et peuvent créer un axe à elles seules. Si l'une d'elles domine un axe, regroupez-la dans le module Traitement et relancez."
              height="auto"
            >
              <ModalityCloud points={fromMcaModalities(result.modalities)} axes={result.axes} variancePct={result.variance_pct_benzecri} />
            </ChartPanel>
            <ChartPanel
              title="Nuage des individus"
              hint="Chaque point est une observation, filtrable par qualité de représentation."
              help="Chaque point est une observation projetée sur le plan. Deux points proches ont des réponses semblables sur les variables retenues. Le curseur écarte les individus mal représentés sur ce plan, dont la position est peu fiable. Un nuage sans structure visible n'est pas un échec : il dit que ces variables ne séparent pas les individus, ce qui est un résultat en soi."
              height="auto"
            >
              <IndividualsCloud individuals={result.individuals} cos2={result.individuals_cos2} axes={result.axes} variancePct={result.variance_pct_benzecri} />
            </ChartPanel>
            <InterpretationCard analysisType="multivariate" context={buildMcaContext(result)} />
            <ExportRow onExport={() => api.multivariateMcaExport(sessionId, lastColumns)} />
          </div>
        )}
      </ResultsRegion>
    </div>
  )
}

/* =============================================================================
   Blocs d'adéquation (ton neutre, jamais bloquant — principe 14)
   ========================================================================== */
function AdequacyPca({ adequacy }) {
  if (!adequacy || adequacy.error) return null
  const verdictTone = { bonne: 'success', moyenne: 'warning', faible: 'danger' }[adequacy.verdict] || 'neutral'
  return (
    <Panel>
      <PanelHeader aside={<Badge tone={verdictTone}>Adéquation {adequacy.verdict}</Badge>}>Contrôle préalable</PanelHeader>
      <PanelBody className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Stat label="Observations" value={adequacy.n_obs} />
        <Stat label="KMO global" value={adequacy.kmo_total?.toFixed(2)} />
        <Stat label="Bartlett χ²" value={adequacy.bartlett_chi2?.toFixed(1)} />
        <Stat label="Bartlett p" value={fmtP(adequacy.bartlett_p)} />
        {adequacy.kmo_low_variables?.length > 0 && (
          <p className="col-span-full text-[12px] text-muted">
            KMO faible (&lt; 0,5) pour : {adequacy.kmo_low_variables.join(', ')}. Ces variables sont moins
            adaptées à l'ACP, sans que cela l'empêche.
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}

function AdequacyCa({ adequacy }) {
  if (!adequacy || adequacy.error) return null
  return (
    <Panel>
      <PanelHeader aside={<Badge tone={adequacy.p_value < 0.05 ? 'success' : 'neutral'}>{adequacy.p_value < 0.05 ? 'Association détectée' : 'Association non significative'}</Badge>}>Contrôle préalable</PanelHeader>
      <PanelBody className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Stat label="Observations" value={adequacy.n_obs} />
        <Stat label="Tableau" value={`${adequacy.n_rows}×${adequacy.n_cols}`} />
        <Stat label="χ²" value={adequacy.chi2?.toFixed(1)} />
        <Stat label="p" value={fmtP(adequacy.p_value)} />
        {adequacy.alert_low_freq && (
          <p className="col-span-full text-[12px] text-muted">
            {adequacy.low_freq_pct}% des cases ont un effectif attendu &lt; 5 : le χ² est à interpréter avec prudence.
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}

function AdequacyMca({ adequacy }) {
  if (!adequacy || adequacy.error) return null
  return (
    <Panel>
      <PanelHeader
        aside={
          adequacy.alert_rare_modality || adequacy.alert_disproportionate
            ? <Badge tone="warning">Points d'attention</Badge>
            : <Badge tone="success">Sélection équilibrée</Badge>
        }
      >
        Contrôle préalable
      </PanelHeader>
      <PanelBody className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <Stat label="Observations" value={adequacy.n_obs} />
          <Stat label="Variables" value={adequacy.n_variables} />
          <Stat label="Modalités totales" value={adequacy.variables?.reduce((a, v) => a + v.n_modalities, 0)} />
        </div>
        {adequacy.alert_rare_modality && (
          <p className="text-[12px] text-muted">
            Certaines modalités apparaissent moins de 5 fois : elles peuvent dominer un axe. Envisagez de les
            regrouper dans le module Traitement.
          </p>
        )}
        {adequacy.alert_disproportionate && (
          <p className="text-[12px] text-muted">
            Une variable a beaucoup plus de modalités que les autres : elle pèsera davantage sur les axes.
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}

function CronbachStrip({ cronbach = [] }) {
  if (!cronbach.length) return null
  const tone = (a) => (a == null ? 'neutral' : a >= 0.8 ? 'success' : a >= 0.6 ? 'warning' : 'neutral')
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {cronbach.map((c) => (
        <Badge key={c.axe} tone={tone(c.alpha)}>
          {c.axe} · α = {c.alpha == null ? '—' : c.alpha.toFixed(2)}
        </Badge>
      ))}
    </div>
  )
}

/* =============================================================================
   Contextes légers pour l'assistant IA (jamais le payload brut)
   ========================================================================== */
function buildPcaContext(r) {
  return {
    method: 'ACP',
    variables: r.columns,
    scale: r.scale,
    n_components: r.n_components,
    variance_pct: r.variance_pct,
    cumulative_variance_pct: r.cumulative_variance_pct,
    loadings: r.loadings,
    color_by: r.color_by || null,
  }
}
function buildCaContext(r) {
  return {
    method: 'AFC',
    x: r.x,
    y: r.y,
    total_inertia: r.total_inertia,
    variance_pct: r.variance_pct,
    row_coordinates: r.row_coordinates,
    col_coordinates: r.col_coordinates,
    n_clusters: r.n_clusters || null,
  }
}
function buildMcaContext(r) {
  return {
    method: 'ACM',
    variables: r.columns,
    variance_pct_benzecri: r.variance_pct_benzecri,
    cronbach_alpha: r.cronbach_alpha,
    modalities: r.modalities?.map((m) => ({ variable: m.variable, modality: m.modality, F1: m.F1, F2: m.F2 })),
    n_clusters: r.n_clusters || null,
  }
}

/* =============================================================================
   Petits éléments réutilisés dans la page
   ========================================================================== */
/* Toutes les figures de la page passent par ChartFrame : même en-tête, même
   bulle d'aide défilable, mêmes outils de téléchargement et de plein écran,
   mêmes états. `hint` reste le sous-titre d'une ligne ; `help` porte la lecture
   détaillée, qui n'a plus à s'étaler au-dessus du graphique. */
function ChartPanel({ title, hint, help, footnote, height = 380, fileName, children }) {
  return (
    <ChartFrame
      title={title}
      subtitle={hint}
      help={help}
      footnote={footnote}
      height={height}
      fileName={fileName || title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}
    >
      {children}
    </ChartFrame>
  )
}

function Stat({ label, value }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className="font-mono text-[18px] text-fg mt-0.5">{value ?? '—'}</div>
    </div>
  )
}

function LabeledSelect({ label, value, onChange, options }) {
  return (
    <div>
      <div className="eyebrow mb-2">{label}</div>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    </div>
  )
}

function ColorBySelect({ sessionId, value, onChange }) {
  const [cats, setCats] = useState(null)
  // Charge à la volée les variables catégorielles disponibles pour la coloration.
  const load = useCallback(async () => {
    if (cats !== null) return
    try {
      const res = await api.multivariateVariables(sessionId)
      setCats((res.variables || []).filter((v) => v.type === 'qualitative').map((v) => v.name))
    } catch {
      setCats([])
    }
  }, [sessionId, cats])
  return (
    <div onMouseEnter={load} onFocus={load}>
      <div className="eyebrow mb-2">Colorer les individus par (facultatif)</div>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Aucune coloration</option>
        {(cats || []).map((c) => <option key={c} value={c}>{c}</option>)}
      </Select>
    </div>
  )
}

function ClusterSelect({ value, onChange }) {
  return (
    <div className="max-w-xs">
      <div className="eyebrow mb-2">Regrouper les modalités (facultatif)</div>
      <Select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        <option value={0}>Pas de regroupement</option>
        {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} groupes</option>)}
      </Select>
    </div>
  )
}

function ExportRow({ onExport }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const go = async () => {
    setBusy(true)
    setErr(null)
    try {
      await onExport()
    } catch (e) {
      setErr(e.message || 'Export échoué')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-5 border border-border bg-surface-2 rounded-token-md">
      <div className="flex-1">
        <div className="eyebrow mb-1">Emporter les résultats</div>
        <p className="text-[13px] text-muted">Un classeur Excel avec les coordonnées, contributions et qualités.</p>
        {err && <p className="text-[12px] text-[var(--danger)] mt-1">{err}</p>}
      </div>
      <Button variant="secondary" size="md" icon={Download} loading={busy} onClick={go}>
        Exporter (.xlsx)
      </Button>
    </div>
  )
}

function ResultsRegion({ hasResult, loaded, method, children }) {
  return (
    <div id="resultats-multivaries" className="scroll-mt-24">
      {hasResult ? children : (
        <Empty
          title={loaded ? `Lancez une ${method} pour voir les résultats.` : 'Aucun dataset en session.'}
          description={
            loaded
              ? 'Graphiques, tableaux puis interprétation apparaîtront ici.'
              : 'Passez par le module Traitement pour charger un fichier, puis revenez ici.'
          }
        />
      )}
    </div>
  )
}

function scrollToResults() {
  setTimeout(() => {
    document.getElementById('resultats-multivaries')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, 100)
}

/* =============================================================================
   En-tête de module — aligné sur Univariée / Bivariée
   ========================================================================== */
function PageHeader() {
  return (
    <div className="relative border-b border-border overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-30 pointer-events-none" aria-hidden="true" />
      <div className="relative max-w-[1400px] mx-auto px-6 lg:px-10 py-10 lg:py-14">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-4"
        >
          <span className="h-px w-8" style={{ background: 'var(--accent)' }} />
          <span className="eyebrow text-accent">Module 04 · Analyse multivariée</span>
          <span className="eyebrow">Plusieurs variables, une structure</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="text-fg text-3xl lg:text-4xl font-semibold tracking-tight max-w-3xl"
        >
          Faire apparaître la <span className="text-accent">structure</span> cachée.
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-3 text-muted max-w-2xl text-[14px] leading-relaxed"
        >
          Trois méthodes complémentaires : ACP pour les variables quantitatives, AFC pour un couple de
          variables catégorielles, ACM pour plusieurs. Choisissez une méthode et lancez l'analyse.
        </motion.p>
      </div>
    </div>
  )
}

function fmtP(p) {
  if (p == null) return '—'
  return p < 0.001 ? '< 0,001' : p.toFixed(3).replace('.', ',')
}
