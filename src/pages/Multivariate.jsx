import { useCallback, useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Layers, Grid3x3, Boxes, Download, Info } from 'lucide-react'
import { Section, Alert, Empty, Tabs, Panel, PanelHeader, PanelBody, Badge, Button, Select } from '../components/ui.jsx'
import { DataProvider, useData } from '../context/DataContext.jsx'
import VariablePicker from '../components/multivariate/VariablePicker.jsx'
import ChartFrame from '../components/charts/ChartFrame.jsx'
import {
  CorrelationCircle, Cos2Quality, ScreePlot,
  cos2Footnote, screeFootnote,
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
 * (aucun workflow imposé, principe UX n°2). Les libellés viennent de
 * t('page.tabs.<value>') et t('page.methodIntro.<value>.*'), lus par Inner(). */
const METHOD_CODES = [
  { value: 'pca', icon: Layers },
  { value: 'ca', icon: Grid3x3 },
  { value: 'mca', icon: Boxes },
]

export default function MultivariatePage() {
  return (
    <DataProvider>
      <Inner />
    </DataProvider>
  )
}

function Inner() {
  const { t } = useTranslation('multivariate')
  const { loaded } = useData()
  const [method, setMethod] = useState('pca')

  const methods = METHOD_CODES.map((m) => ({ ...m, label: t(`page.tabs.${m.value}`) }))

  return (
    <main className="relative">
      <PageHeader />

      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 pb-32 pt-8">
        <div className="mb-8 overflow-x-auto">
          <Tabs items={methods} value={method} onChange={setMethod} />
        </div>

        <div className="mb-10 flex items-start gap-2.5 text-muted">
          <Info size={15} strokeWidth={1.9} className="mt-0.5 shrink-0" />
          <p className="text-[13px] leading-relaxed">
            <span className="text-fg font-medium">{t(`page.methodIntro.${method}.full`)}.</span>{' '}
            {t(`page.methodIntro.${method}.hint`)}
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
  const { t } = useTranslation('multivariate')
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
        setError(e.message || t('common.analysisError'))
      } finally {
        setRunning(false)
      }
    },
    [sessionId, scale, colorBy, t]
  )

  return (
    <div className="space-y-10">
      <Section
        eyebrow={t('pca.sectionEyebrow')}
        title={t('pca.sectionTitle')}
        subtitle={t('pca.sectionSubtitle')}
      >
        {error && <div className="mb-4"><Alert tone="danger" onClose={() => setError(null)}>{error}</Alert></div>}

        <div className="mb-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <LabeledSelect
            label={t('pca.scaleLabel')}
            value={scale}
            onChange={setScale}
            options={[
              { value: 'reduced', label: t('pca.scaleReduced') },
              { value: 'raw', label: t('pca.scaleRaw') },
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
          ctaLabel={t('pca.cta')}
        />
      </Section>

      <ResultsRegion hasResult={!!result} loaded={loaded} method={t('page.tabs.pca')}>
        {result && (
          <div className="space-y-6">
            <AdequacyPca adequacy={adequacy} />
            <ChartPanel
              title={t('pca.screeTitle')}
              hint={t('pca.screeHint')}
              help={t('pca.screeHelp')}
              footnote={screeFootnote(result.axes, result.cumulative_variance_pct, 80, t)}
              height={340}
            >
              <ScreePlot axes={result.axes} variancePct={result.variance_pct} cumulativePct={result.cumulative_variance_pct} t={t} />
            </ChartPanel>
            <ChartPanel
              title={t('pca.circleTitle')}
              hint={t('pca.circleHint')}
              help={t('charts.correlationCircleHelp')}
              footnote={result.scale === 'reduced'
                ? t('pca.circleFootnoteReduced')
                : t('pca.circleFootnoteRaw')}
              height={460}
            >
              <CorrelationCircle loadings={result.loadings} cos2={result.variable_cos2} axes={result.axes} variancePct={result.variance_pct} t={t} />
            </ChartPanel>
            <ChartPanel
              title={t('pca.cos2Title')}
              hint={t('pca.cos2Hint')}
              help={t('pca.cos2Help')}
              height="auto"
            >
              <Cos2Quality cos2={result.variable_cos2} axes={result.axes} t={t} />
            </ChartPanel>
            <ChartPanel
              title={t('pca.individualsTitle')}
              hint={t('pca.individualsHint')}
              help={t('pca.individualsHelp')}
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
  const { t } = useTranslation('multivariate')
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
        setError(e.message || t('common.analysisError'))
      } finally {
        setRunning(false)
      }
    },
    [sessionId, nClusters, t]
  )

  return (
    <div className="space-y-10">
      <Section
        eyebrow={t('ca.sectionEyebrow')}
        title={t('ca.sectionTitle')}
        subtitle={t('ca.sectionSubtitle')}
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
          ctaLabel={t('ca.cta')}
        />
      </Section>

      <ResultsRegion hasResult={!!result} loaded={loaded} method={t('page.tabs.ca')}>
        {result && (
          <div className="space-y-6">
            <AdequacyCa adequacy={adequacy} />
            <ChartPanel
              title={t('ca.contingencyTitle')}
              hint={t('ca.contingencyHint')}
              help={t('ca.contingencyHelp')}
              height="auto"
            >
              <ContingencyTable contingencyTable={result.contingency_table} x={result.x} y={result.y} />
            </ChartPanel>
            <ChartPanel
              title={t('ca.screeTitle')}
              hint={t('ca.screeHint')}
              help={t('ca.screeHelp')}
              footnote={screeFootnote(result.axes, result.cumulative_variance_pct, 80, t)}
              height={340}
            >
              <ScreePlot axes={result.axes} variancePct={result.variance_pct} cumulativePct={result.cumulative_variance_pct} t={t} />
            </ChartPanel>
            {/* La qualité de représentation se lit AVANT le biplot : elle dit
                quelles modalités on a le droit d'y commenter. */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <ChartPanel
                title={t('ca.qualityTitle', { var: result.x })}
                hint={t('ca.qualityHintRows')}
                help={t('charts.cos2Help')}
                footnote={cos2Footnote(result.row_cos2, result.axes, { labelKey: 'category', nounKey: 'charts.nounModality' }, t)}
                height="auto"
                fileName={t('ca.qualityFileRows', { var: result.x })}
              >
                <Cos2Quality cos2={result.row_cos2} axes={result.axes} labelKey="category" t={t} />
              </ChartPanel>
              <ChartPanel
                title={t('ca.qualityTitle', { var: result.y })}
                hint={t('ca.qualityHintCols')}
                help={t('charts.cos2Help')}
                footnote={cos2Footnote(result.col_cos2, result.axes, { labelKey: 'category', nounKey: 'charts.nounModality' }, t)}
                height="auto"
                fileName={t('ca.qualityFileCols', { var: result.y })}
              >
                <Cos2Quality cos2={result.col_cos2} axes={result.axes} labelKey="category" t={t} />
              </ChartPanel>
            </div>
            <ChartPanel
              title={t('ca.biplotTitle')}
              hint={t('ca.biplotHint')}
              help={t('ca.biplotHelp')}
              height="auto"
            >
              <ModalityCloud
                points={fromCaModalityClusters(result.modality_clusters || [...result.row_coordinates.map((r) => ({ ...r, kind: 'ligne' })), ...result.col_coordinates.map((r) => ({ ...r, kind: 'colonne' }))], t)}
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
  const { t } = useTranslation('multivariate')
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
        setError(e.message || t('common.analysisError'))
      } finally {
        setRunning(false)
      }
    },
    [sessionId, nClusters, t]
  )

  return (
    <div className="space-y-10">
      <Section
        eyebrow={t('mca.sectionEyebrow')}
        title={t('mca.sectionTitle')}
        subtitle={t('mca.sectionSubtitle')}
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
          ctaLabel={t('mca.cta')}
        />
      </Section>

      <ResultsRegion hasResult={!!result} loaded={loaded} method={t('page.tabs.mca')}>
        {result && (
          <div className="space-y-6">
            <AdequacyMca adequacy={adequacy} />
            <ChartPanel
              title={t('mca.eigenTitle')}
              hint={t('mca.eigenHint')}
              help={t('mca.eigenHelp')}
              footnote={screeFootnote(result.axes, result.cumulative_variance_pct, 80, t)}
              height={340}
            >
              <ScreePlot axes={result.axes} variancePct={result.variance_pct_benzecri} cumulativePct={result.cumulative_variance_pct} t={t} />
              <CronbachStrip cronbach={result.cronbach_alpha} />
            </ChartPanel>
            <ChartPanel
              title={t('mca.cos2Title')}
              hint={t('mca.cos2Hint')}
              help={t('charts.cos2Help')}
              footnote={cos2Footnote(result.modalities_cos2, result.axes, { labelKey: 'modality', nounKey: 'charts.nounModality' }, t)}
              height="auto"
              fileName={t('mca.cos2File')}
            >
              <Cos2Quality cos2={result.modalities_cos2} axes={result.axes} labelKey="modality" t={t} />
            </ChartPanel>
            <ChartPanel
              title={t('mca.modalitiesTitle')}
              hint={t('mca.modalitiesHint')}
              help={t('mca.modalitiesHelp')}
              height="auto"
            >
              <ModalityCloud points={fromMcaModalities(result.modalities)} axes={result.axes} variancePct={result.variance_pct_benzecri} />
            </ChartPanel>
            <ChartPanel
              title={t('mca.individualsTitle')}
              hint={t('mca.individualsHint')}
              help={t('mca.individualsHelp')}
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
  const { t } = useTranslation('multivariate')
  if (!adequacy || adequacy.error) return null
  const verdictTone = { bonne: 'success', moyenne: 'warning', faible: 'danger' }[adequacy.verdict] || 'neutral'
  return (
    <Panel>
      <PanelHeader aside={<Badge tone={verdictTone}>{t('adequacy.pcaBadge', { verdict: t(`verdict.${adequacy.verdict}`) })}</Badge>}>{t('adequacy.title')}</PanelHeader>
      <PanelBody className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Stat label={t('adequacy.obs')} value={adequacy.n_obs} />
        <Stat label={t('adequacy.pcaKmo')} value={adequacy.kmo_total?.toFixed(2)} />
        <Stat label={t('adequacy.pcaBartlettChi2')} value={adequacy.bartlett_chi2?.toFixed(1)} />
        <Stat label={t('adequacy.pcaBartlettP')} value={fmtP(adequacy.bartlett_p)} />
        {adequacy.kmo_low_variables?.length > 0 && (
          <p className="col-span-full text-[12px] text-muted">
            {t('adequacy.pcaLowKmo', { vars: adequacy.kmo_low_variables.join(', ') })}
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}

function AdequacyCa({ adequacy }) {
  const { t } = useTranslation('multivariate')
  if (!adequacy || adequacy.error) return null
  return (
    <Panel>
      <PanelHeader aside={<Badge tone={adequacy.p_value < 0.05 ? 'success' : 'neutral'}>{adequacy.p_value < 0.05 ? t('adequacy.caBadgeAssoc') : t('adequacy.caBadgeNoAssoc')}</Badge>}>{t('adequacy.title')}</PanelHeader>
      <PanelBody className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Stat label={t('adequacy.obs')} value={adequacy.n_obs} />
        <Stat label={t('adequacy.caTable')} value={`${adequacy.n_rows}×${adequacy.n_cols}`} />
        <Stat label={t('adequacy.caChi2')} value={adequacy.chi2?.toFixed(1)} />
        <Stat label={t('adequacy.caP')} value={fmtP(adequacy.p_value)} />
        {adequacy.alert_low_freq && (
          <p className="col-span-full text-[12px] text-muted">
            {t('adequacy.caLowFreq', { pct: adequacy.low_freq_pct })}
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}

function AdequacyMca({ adequacy }) {
  const { t } = useTranslation('multivariate')
  if (!adequacy || adequacy.error) return null
  return (
    <Panel>
      <PanelHeader
        aside={
          adequacy.alert_rare_modality || adequacy.alert_disproportionate
            ? <Badge tone="warning">{t('adequacy.mcaBadgeWarn')}</Badge>
            : <Badge tone="success">{t('adequacy.mcaBadgeOk')}</Badge>
        }
      >
        {t('adequacy.title')}
      </PanelHeader>
      <PanelBody className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <Stat label={t('adequacy.obs')} value={adequacy.n_obs} />
          <Stat label={t('adequacy.mcaVariables')} value={adequacy.n_variables} />
          <Stat label={t('adequacy.mcaTotalModalities')} value={adequacy.variables?.reduce((a, v) => a + v.n_modalities, 0)} />
        </div>
        {adequacy.alert_rare_modality && (
          <p className="text-[12px] text-muted">{t('adequacy.mcaRareModality')}</p>
        )}
        {adequacy.alert_disproportionate && (
          <p className="text-[12px] text-muted">{t('adequacy.mcaDisproportionate')}</p>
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
  const { t } = useTranslation('multivariate')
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
      <div className="eyebrow mb-2">{t('common.colorByLabel')}</div>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('common.colorByNone')}</option>
        {(cats || []).map((c) => <option key={c} value={c}>{c}</option>)}
      </Select>
    </div>
  )
}

function ClusterSelect({ value, onChange }) {
  const { t } = useTranslation('multivariate')
  return (
    <div className="max-w-xs">
      <div className="eyebrow mb-2">{t('common.clusterLabel')}</div>
      <Select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        <option value={0}>{t('common.clusterNone')}</option>
        {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{t('common.clusterN', { n })}</option>)}
      </Select>
    </div>
  )
}

function ExportRow({ onExport }) {
  const { t } = useTranslation('multivariate')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const go = async () => {
    setBusy(true)
    setErr(null)
    try {
      await onExport()
    } catch (e) {
      setErr(e.message || t('common.exportFailed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-5 border border-border bg-surface-2 rounded-token-md">
      <div className="flex-1">
        <div className="eyebrow mb-1">{t('common.exportEyebrow')}</div>
        <p className="text-[13px] text-muted">{t('common.exportDesc')}</p>
        {err && <p className="text-[12px] text-[var(--danger)] mt-1">{err}</p>}
      </div>
      <Button variant="secondary" size="md" icon={Download} loading={busy} onClick={go}>
        {t('common.exportButton')}
      </Button>
    </div>
  )
}

function ResultsRegion({ hasResult, loaded, method, children }) {
  const { t } = useTranslation('multivariate')
  return (
    <div id="resultats-multivaries" className="scroll-mt-24">
      {hasResult ? children : (
        <Empty
          title={loaded ? t('common.resultsEmptyTitleRun', { method }) : t('common.resultsEmptyTitleNoData')}
          description={loaded ? t('common.resultsEmptyDescRun') : t('common.resultsEmptyDescNoData')}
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
  const { t } = useTranslation('multivariate')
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
          <span className="eyebrow text-accent">{t('page.moduleEyebrow')}</span>
          <span className="eyebrow">{t('page.taglineEyebrow')}</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="text-fg text-3xl lg:text-4xl font-semibold tracking-tight max-w-3xl"
        >
          {t('page.heroTitlePrefix')}<span className="text-accent">{t('page.heroTitleAccent')}</span>{t('page.heroTitleSuffix')}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-3 text-muted max-w-2xl text-[14px] leading-relaxed"
        >
          {t('page.heroSubtitle')}
        </motion.p>
      </div>
    </div>
  )
}

function fmtP(p) {
  if (p == null) return '—'
  return p < 0.001 ? '< 0,001' : p.toFixed(3).replace('.', ',')
}
