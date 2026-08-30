import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Info, Activity, Snowflake, FlaskConical, Target } from 'lucide-react'
import {
  ScatterChart, Scatter, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts'
import {
  Alert, Badge, Button, Card, CardBody, Empty, Label, Modal, Panel, PanelBody, PanelHeader,
  Select, Skeleton,
} from '../ui.jsx'
import ChartFrame from '../charts/ChartFrame.jsx'
import { ChartTooltip } from '../charts/RechartsTheme.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'
import { MetricsComparison, metricLabel, thresholdSourceLabel, fmt } from './TrainPanel.jsx'
import ConfusionMatrix from './ConfusionMatrix.jsx'
import { seriesColor } from '../../lib/seriesColors.js'

/**
 * Étape 5 — Diagnostics du modèle (prédictions de validation, jamais le test)
 * + carte « Évaluation finale sur le jeu de test » + robustesse (IIA / Brant).
 *
 * Props :
 *  - run : run actif (ou null)
 *  - onRunUpdated(run) : après gel sur le test, ou après un patch (seuil…)
 */
export default function DiagnosticsPanel({ run, onRunUpdated }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const [diag, setDiag] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!run) { setDiag(null); return }
    let cancelled = false
    setLoading(true)
    setError(null)
    api.modeling
      .diagnostics(sessionId, run.run_id)
      .then((res) => { if (!cancelled) setDiag(res) })
      .catch((e) => { if (!cancelled) setError(e.message || t('diag.failed')) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [sessionId, run?.run_id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Un réglage de seuil ne renvoie que { threshold, threshold_source } côté backend :
  // on fusionne ce patch dans le run affiché (jamais le test, jamais le pipeline).
  const handleRunPatched = useCallback((patch) => {
    onRunUpdated?.({ ...run, ...patch })
  }, [run, onRunUpdated])

  if (!run) {
    return (
      <Empty
        icon={Activity}
        title={t('diag.emptyTitle')}
        description={t('diag.emptyDesc')}
      />
    )
  }

  const isClassification = run.task === 'classification'
  const isRobustModel = run.model_id === 'clf_mnlogit' || run.model_id === 'clf_ologit'

  return (
    <div className="space-y-6" key={run.run_id}>
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      {loading && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[280px] w-full rounded-token-md" />)}
        </div>
      )}

      {!loading && diag && !isClassification && (
        <RegressionDiagnostics diag={diag} />
      )}

      {!loading && diag && isClassification && run.n_classes === 2 && (
        <BinaryDiagnostics diag={diag} run={run} onDiagUpdated={setDiag} onRunPatched={handleRunPatched} />
      )}

      {!loading && diag && isClassification && run.n_classes > 2 && (
        <MulticlassDiagnostics diag={diag} />
      )}

      {!loading && isRobustModel && <RobustnessCard run={run} />}

      <TestEvaluationCard run={run} onRunUpdated={onRunUpdated} />
    </div>
  )
}

/* =====================================================================
   RÉGRESSION — rendu CONDITIONNEL selon les diagnostics disponibles :
   - continu : résidus + histo + QQ-plot + observé/prédit
   - comptage : résidus de déviance + observé/prédit + rootogramme
   - positive asymétrique : résidus + observé/prédit (+ coef par quantile)
===================================================================== */

function RegressionDiagnostics({ diag }) {
  const { t } = useTranslation('modeling')
  // Le premier nuage existe sous deux noms : résidus simples (continu,
  // positive asymétrique) ou résidus de déviance (comptage).
  const residCard = diag.residuals_vs_fitted || diag.deviance_residuals_vs_fitted
  const residTitle = diag.deviance_residuals_vs_fitted
    ? t('diag.residDevianceTitle')
    : t('diag.residTitle')

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {residCard && (
          <DiagCard title={residTitle} help={residCard.message_fr}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" />
                <XAxis type="number" dataKey="fitted" name={t('diag.axis.fitted')} domain={['auto', 'auto']}
                       tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                <YAxis type="number" dataKey="residual" name={t('diag.axis.residual')} domain={['auto', 'auto']}
                       tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<PointTooltip xLabel={t('diag.axis.fitted')} yLabel={t('diag.axis.residual')} xKey="fitted" yKey="residual" />} />
                <ReferenceLine y={0} stroke="var(--fg-muted)" strokeDasharray="4 4" />
                <Scatter data={residCard.points} fill="var(--accent)" fillOpacity={0.55} isAnimationActive />
              </ScatterChart>
            </ResponsiveContainer>
          </DiagCard>
        )}

        {diag.residuals_hist && (
          <DiagCard title={t('diag.residHistTitle')} help={diag.residuals_hist.message_fr}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={diag.residuals_hist.bins} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
                <XAxis dataKey="center" tickFormatter={(v) => fmt(v, 2)}
                       tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                <YAxis tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
                <Tooltip cursor={{ fill: 'var(--accent-weak)' }} content={<HistTooltip />} />
                <ReferenceLine x={0} stroke="var(--fg-muted)" strokeDasharray="4 4" />
                <Bar dataKey="count" name={t('diag.axis.count')} fill="var(--accent)" radius={[3, 3, 0, 0]} isAnimationActive />
              </BarChart>
            </ResponsiveContainer>
          </DiagCard>
        )}

        {diag.qq_plot && (
          <DiagCard title={t('diag.qqTitle')} help={diag.qq_plot.message_fr}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" />
                <XAxis type="number" dataKey="theoretical" name={t('diag.axis.theoreticalQ')} domain={['auto', 'auto']}
                       tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                <YAxis type="number" dataKey="observed" name={t('diag.axis.observedQ')} domain={['auto', 'auto']}
                       tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<PointTooltip xLabel={t('diag.axis.theoretical')} yLabel={t('diag.axis.observed')} xKey="theoretical" yKey="observed" />} />
                <ReferenceLine segment={qqSegment(diag.qq_plot.points)} stroke="var(--fg-muted)" strokeDasharray="4 4" />
                <Scatter data={diag.qq_plot.points} fill="var(--accent)" fillOpacity={0.55} isAnimationActive />
              </ScatterChart>
            </ResponsiveContainer>
          </DiagCard>
        )}

        {diag.observed_vs_predicted && (
          <DiagCard title={t('diag.obsVsPredTitle')} help={diag.observed_vs_predicted.message_fr}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" />
                <XAxis type="number" dataKey="y" name={t('diag.axis.observed')} domain={['auto', 'auto']}
                       tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                <YAxis type="number" dataKey="y_pred" name={t('diag.axis.predicted')} domain={['auto', 'auto']}
                       tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<PointTooltip xLabel={t('diag.axis.observed')} yLabel={t('diag.axis.predicted')} xKey="y" yKey="y_pred" />} />
                <ReferenceLine
                  segment={[
                    { x: diag.observed_vs_predicted.identity.min, y: diag.observed_vs_predicted.identity.min },
                    { x: diag.observed_vs_predicted.identity.max, y: diag.observed_vs_predicted.identity.max },
                  ]}
                  stroke="var(--fg-muted)" strokeDasharray="4 4"
                />
                <Scatter data={diag.observed_vs_predicted.points} fill="var(--accent)" fillOpacity={0.55} isAnimationActive />
              </ScatterChart>
            </ResponsiveContainer>
          </DiagCard>
        )}

        {diag.rootogram && (
          <DiagCard title={t('diag.rootogramTitle')} help={diag.rootogram.message_fr}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={diag.rootogram.bars} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
                <XAxis dataKey="count" tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                <YAxis tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
                <Tooltip cursor={{ fill: 'var(--accent-weak)' }}
                         contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--fg)' }} />
                <Bar dataKey="observed" name={t('diag.axis.observed')} fill="var(--accent)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="expected" name={t('diag.axis.expectedPoisson')} fill="var(--fg-muted)" fillOpacity={0.4} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </DiagCard>
        )}
      </div>

      {diag.quantile_coefficients && <QuantileCoefficients data={diag.quantile_coefficients} />}
    </div>
  )
}

/* Régression quantile : chaque coefficient en fonction du quantile (τ). */
function QuantileCoefficients({ data }) {
  const { t } = useTranslation('modeling')
  const curves = data.curves.filter((c) => !/^\((constante|constant)\)$/i.test(c.variable))
  const rows = data.quantiles.map((q) => {
    const row = { tau: q }
    curves.forEach((c) => { row[c.variable] = c.points.find((p) => p.tau === q)?.coefficient })
    return row
  })
  return (
    <div className="rounded-token-md border border-border bg-surface p-4">
      <div className="text-[13px] font-semibold text-fg mb-1">{t('diag.quantileCoef.title')}</div>
      <div className="flex flex-wrap gap-3 mb-2">
        {curves.map((c, i) => (
          <span key={c.variable} className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
            <span className="inline-block w-3 h-[3px] rounded" style={{ background: seriesColor(i) }} />
            <span className="font-mono">{c.variable}</span>
          </span>
        ))}
      </div>
      <div className="h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 8, left: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" />
            <XAxis dataKey="tau" type="number" domain={['dataMin', 'dataMax']}
                   tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
            <YAxis tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }}
                     contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--fg)' }} />
            <ReferenceLine y={0} stroke="var(--fg-muted)" strokeDasharray="4 4" />
            {curves.map((c, i) => (
              <Line key={c.variable} type="monotone" dataKey={c.variable} stroke={seriesColor(i)} dot={{ r: 3 }} strokeWidth={2} isAnimationActive />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[12px] text-subtle leading-relaxed">{data.message_fr}</p>
    </div>
  )
}

/* =====================================================================
   CLASSIFICATION BINAIRE — matrice, ROC/PR, calibration, seuil
===================================================================== */

function BinaryDiagnostics({ diag, run, onDiagUpdated, onRunPatched }) {
  const { t } = useTranslation('modeling')
  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader>{t('diag.confusionValidation')}</PanelHeader>
        <PanelBody>
          <ConfusionMatrix
            classes={diag.confusion_matrix.classes}
            cells={diag.confusion_matrix.cells}
            positiveClass={diag.positive_class}
          />
          <p className="mt-3 text-[12.5px] text-muted leading-relaxed">{diag.confusion_matrix.message_fr}</p>
        </PanelBody>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <RocCard roc={diag.roc_curve} />
        <PrCard pr={diag.pr_curve} />
        <CalibrationCard cal={diag.calibration_curve} />
        <ProbaDistributionCard
          dist={diag.proba_distribution}
          positive={diag.positive_class}
          negative={diag.proba_distribution.classes.find((c) => c !== diag.positive_class)}
        />
      </div>

      <ThresholdCard run={run} diag={diag} onDiagUpdated={onDiagUpdated} onRunPatched={onRunPatched} />
    </div>
  )
}

function RocCard({ roc }) {
  const { t } = useTranslation('modeling')
  return (
    <DiagCard
      title={t('diag.roc.title')}
      help={roc.message_fr}
      metrics={t('diag.roc.metrics', { auc: fmt(roc.auc, 3), youden: fmt(roc.youden.threshold, 2) })}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={roc.points} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" />
          <XAxis type="number" dataKey="fpr" domain={[0, 1]} name={t('diag.axis.fpr')}
                 tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
          <YAxis type="number" dataKey="tpr" domain={[0, 1]} name={t('diag.axis.tpr')}
                 tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
          <Tooltip content={<PointTooltip xLabel={t('diag.axis.fprShort')} yLabel={t('diag.axis.tprShort')} xKey="fpr" yKey="tpr" />} />
          <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="var(--fg-muted)" strokeDasharray="4 4" />
          <Line type="monotone" dataKey="tpr" stroke="var(--accent)" strokeWidth={2} dot={false} isAnimationActive />
        </LineChart>
      </ResponsiveContainer>
    </DiagCard>
  )
}

function PrCard({ pr }) {
  const { t } = useTranslation('modeling')
  return (
    <DiagCard
      title={t('diag.pr.title')}
      help={pr.message_fr}
      metrics={t('diag.pr.metrics', { v: fmt(pr.auc_pr, 3) })}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={pr.points} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" />
          <XAxis type="number" dataKey="recall" domain={[0, 1]} name={t('diag.axis.recall')}
                 tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
          <YAxis type="number" dataKey="precision" domain={[0, 1]} name={t('diag.axis.precision')}
                 tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
          <Tooltip content={<PointTooltip xLabel={t('diag.axis.recall')} yLabel={t('diag.axis.precision')} xKey="recall" yKey="precision" />} />
          <Line type="monotone" dataKey="precision" stroke="var(--accent)" strokeWidth={2} dot={false} isAnimationActive />
        </LineChart>
      </ResponsiveContainer>
    </DiagCard>
  )
}

function CalibrationCard({ cal }) {
  const { t } = useTranslation('modeling')
  return (
    <DiagCard
      title={t('diag.calibration.title')}
      help={cal.message_fr}
      metrics={t('diag.calibration.metrics', { v: fmt(cal.brier, 4) })}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" />
          <XAxis type="number" dataKey="predicted_mean" domain={[0, 1]} name={t('diag.axis.predictedProba')}
                 tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
          <YAxis type="number" dataKey="observed_rate" domain={[0, 1]} name={t('diag.axis.observedRate')}
                 tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
          <Tooltip content={<PointTooltip xLabel={t('diag.axis.predictedShort')} yLabel={t('diag.axis.observedShort')} xKey="predicted_mean" yKey="observed_rate" />} />
          <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="var(--fg-muted)" strokeDasharray="4 4" />
          <Scatter data={cal.points} fill="var(--accent)" fillOpacity={0.7} isAnimationActive />
        </ScatterChart>
      </ResponsiveContainer>
    </DiagCard>
  )
}

function ProbaDistributionCard({ dist, positive, negative }) {
  const { t } = useTranslation('modeling')
  return (
    <DiagCard title={t('diag.probaDist.title')} help={dist.message_fr}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dist.bins} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
          <XAxis dataKey="center" tickFormatter={(v) => fmt(v, 2)}
                 tick={{ fill: 'var(--fg-muted)', fontSize: 10 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
          <YAxis tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
          <Tooltip cursor={{ fill: 'var(--accent-weak)' }} contentStyle={{
            background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--fg)',
          }} />
          <Bar dataKey={negative} name={negative} stackId="p" fill="var(--fg-subtle)" />
          <Bar dataKey={positive} name={positive} stackId="p" fill="var(--accent)" />
        </BarChart>
      </ResponsiveContainer>
    </DiagCard>
  )
}

/* ---------- Seuil de décision (validation uniquement) ---------- */

function ThresholdCard({ run, diag, onDiagUpdated, onRunPatched }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const tt = diag.threshold_table
  const [pending, setPending] = useState(run.threshold ?? 0.5)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => { setPending(run.threshold ?? 0.5) }, [run.threshold, run.run_id])

  const row = tt.rows.reduce(
    (best, r) => (Math.abs(r.threshold - pending) < Math.abs(best.threshold - pending) ? r : best),
    tt.rows[0],
  )

  const apply = async () => {
    setApplying(true)
    setError(null)
    try {
      const res = await api.modeling.setThreshold(sessionId, run.run_id, pending)
      const fresh = await api.modeling.diagnostics(sessionId, run.run_id)
      onDiagUpdated(fresh)
      onRunPatched({ threshold: res.threshold, threshold_source: res.threshold_source })
    } catch (e) {
      setError(e.message || t('diag.threshold.applyFailed'))
    } finally {
      setApplying(false)
    }
  }

  return (
    <Panel>
      <PanelHeader aside={run.is_frozen ? <Badge tone="info">{t('diag.threshold.locked')}</Badge> : null}>
        {t('diag.threshold.title')}
      </PanelHeader>
      <PanelBody className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}
        <p className="text-[12.5px] text-muted leading-relaxed">{tt.message_fr}</p>

        <div>
          <Label hint={t('diag.threshold.hint')}>
            {t('diag.threshold.label')}<span className="font-mono text-fg">{pending.toFixed(2)}</span>
          </Label>
          <input
            type="range" min={0.05} max={0.95} step={0.01} value={pending}
            disabled={run.is_frozen}
            onChange={(e) => setPending(Number(e.target.value))}
            className="w-full accent-[var(--accent)]"
          />
          <div className="flex justify-between text-[11px] font-mono text-subtle">
            <span>0,05</span>
            <span>{t('diag.threshold.youden', { v: fmt(tt.youden_threshold, 2) })}</span>
            <span>0,95</span>
          </div>
        </div>

        {row && (
          <div className="grid grid-cols-3 gap-4 max-w-md">
            <MiniStat label={t('diag.threshold.precision')} value={row.precision} />
            <MiniStat label={t('diag.threshold.recall')} value={row.recall} />
            <MiniStat label={t('diag.threshold.f1')} value={row.f1} />
          </div>
        )}

        <Button icon={Target} disabled={run.is_frozen} loading={applying} onClick={apply}>
          {t('diag.threshold.apply')}
        </Button>

        {run.is_frozen ? (
          <p className="text-[12px] text-subtle">
            {t('diag.threshold.frozenNote')}
          </p>
        ) : (
          <p className="text-[12px] text-subtle">
            {t('diag.threshold.currentNote', { value: fmt(run.threshold, 2), source: thresholdSourceLabel(run.threshold_source) })}
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}

function MiniStat({ label, value }) {
  return (
    <div className="rounded-token border border-border bg-surface-2 px-3 py-2.5">
      <div className="eyebrow mb-1">{label}</div>
      <div className="text-[16px] font-semibold font-mono tabular-nums text-fg">{fmt(value, 3)}</div>
    </div>
  )
}

/* =====================================================================
   CLASSIFICATION MULTICLASSE — matrice K×K, ROC un-contre-tous, métriques
===================================================================== */

function MulticlassDiagnostics({ diag }) {
  const { t } = useTranslation('modeling')
  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader>{t('diag.confusionValidation')}</PanelHeader>
        <PanelBody>
          <ConfusionMatrix classes={diag.confusion_matrix.classes} cells={diag.confusion_matrix.cells} />
          <p className="mt-3 text-[12.5px] text-muted leading-relaxed">{diag.confusion_matrix.message_fr}</p>
        </PanelBody>
      </Panel>

      <Card>
        <CardBody className="space-y-3">
          <div className="text-[13px] font-semibold text-fg">{t('diag.multiclass.predVsActualTitle')}</div>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mergeClassCounts(diag.class_predictions)} margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                <YAxis tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                <Tooltip cursor={{ fill: 'var(--accent-weak)' }} contentStyle={{
                  background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--fg)',
                }} />
                <Bar dataKey="actual" name={t('diag.multiclass.actual')} fill="var(--fg-subtle)" radius={[3, 3, 0, 0]} />
                <Bar dataKey="predicted" name={t('diag.multiclass.predicted')} fill="var(--accent)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="flex items-start gap-1.5 text-[12px] text-subtle leading-relaxed">
            <Info size={13} strokeWidth={1.8} className="mt-[2px] shrink-0" />
            {diag.class_predictions.message_fr}
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-3">
          <div className="text-[13px] font-semibold text-fg">{t('diag.multiclass.rocOvrTitle')}</div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" />
                <XAxis type="number" dataKey="fpr" domain={[0, 1]} name={t('diag.axis.fprShort')}
                       tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                <YAxis type="number" domain={[0, 1]} name={t('diag.axis.tprShort')}
                       tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
                <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="var(--fg-muted)" strokeDasharray="4 4" />
                {diag.roc_ovr.curves.map((c, i) => (
                  <Line key={c.class} data={c.points} dataKey="tpr" name={c.class}
                        stroke={seriesColor(i)} strokeWidth={2} dot={false} isAnimationActive />
                ))}
                <Tooltip
                  contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--fg)' }}
                  formatter={(v, name) => [Number(v).toFixed(3), name]}
                  labelFormatter={(v) => t('diag.multiclass.fprLabel', { v: Number(v).toFixed(2) })}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-2">
            {diag.roc_ovr.curves.map((c, i) => (
              <Badge key={c.class} tone="neutral">
                <span className="inline-block w-2 h-2 rounded-full" style={{ background: seriesColor(i) }} />
                {t('diag.multiclass.curveBadge', { class: c.class, auc: fmt(c.auc, 3), youden: fmt(c.youden.threshold, 2) })}
              </Badge>
            ))}
          </div>
          <p className="text-[12px] text-subtle leading-relaxed">{diag.roc_ovr.message_fr}</p>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="space-y-2">
          <div className="text-[13px] font-semibold text-fg">{t('diag.multiclass.metricsTitle')}</div>
          <table className="w-full text-[13px]">
            <tbody>
              {diag.metrics.order.map((k) => (
                <tr key={k} className="border-b border-border last:border-0">
                  <td className="py-1.5 pr-4 text-fg">{metricLabel(k)}</td>
                  <td className="py-1.5 text-right font-mono tabular-nums text-fg">{fmt(diag.metrics.values[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {diag.metrics.imbalance_ratio && diag.metrics.imbalance_ratio >= 3 && (
            <Alert tone="warning">{t('diag.multiclass.imbalance', { ratio: diag.metrics.imbalance_ratio })}</Alert>
          )}
          <p className="text-[12px] text-subtle leading-relaxed">{diag.metrics.message_fr}</p>
        </CardBody>
      </Card>
    </div>
  )
}

function mergeClassCounts({ predicted, actual }) {
  return actual.map((a) => ({
    label: a.label,
    actual: a.count,
    predicted: predicted.find((p) => p.label === a.label)?.count ?? 0,
  }))
}

/* =====================================================================
   ROBUSTESSE — test d'IIA de Hausman (mnlogit) / test de Brant (ologit)
===================================================================== */

function RobustnessCard({ run }) {
  if (run.model_id === 'clf_mnlogit') return <IiaCard run={run} />
  if (run.model_id === 'clf_ologit') return <BrantCard run={run} />
  return null
}

function IiaCard({ run }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const classes = run.classes || []
  const reference = run.summary?.reference || run.reference_category || classes[0]
  const testable = classes.filter((c) => c !== reference)
  const [dropped, setDropped] = useState(testable[0] || '')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const test = async () => {
    if (!dropped) return
    setLoading(true)
    setError(null)
    try {
      const res = await api.modeling.iiaTest(sessionId, run.run_id, dropped)
      setResults((prev) => [res, ...prev.filter((r) => r.dropped_category !== dropped)])
    } catch (e) {
      setError(e.message || t('diag.iia.failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel>
      <PanelHeader>{t('diag.iia.title')}</PanelHeader>
      <PanelBody className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}
        <p className="text-[13px] text-muted leading-relaxed max-w-2xl">
          {t('diag.iia.intro', { reference })}
        </p>
        <div className="flex items-center gap-3">
          <Select value={dropped} onChange={(e) => setDropped(e.target.value)} className="max-w-xs">
            {testable.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Button icon={FlaskConical} loading={loading} onClick={test}>{t('diag.iia.test')}</Button>
        </div>
        {results.length > 0 && (
          <div className="space-y-2">
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-left text-subtle border-b border-border">
                    <th className="py-2 pr-4 font-medium">{t('diag.iia.droppedCat')}</th>
                    <th className="py-2 pr-4 font-medium text-right">{t('diag.iia.statistic')}</th>
                    <th className="py-2 pr-4 font-medium text-right">{t('diag.iia.df')}</th>
                    <th className="py-2 pr-4 font-medium text-right">{t('diag.iia.pValue')}</th>
                    <th className="py-2 pr-4 font-medium">{t('diag.iia.reading')}</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr key={r.dropped_category} className="border-b border-border last:border-0">
                      <td className="py-1.5 pr-4 font-mono text-fg">{r.dropped_category}</td>
                      <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-fg">{fmt(r.statistic)}</td>
                      <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-muted">{r.df}</td>
                      <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-fg">
                        {r.p_value !== null ? fmt(r.p_value, 4) : '—'}
                      </td>
                      <td className="py-1.5 pr-4">
                        <Badge tone={r.conclusion === 'iia_rejetee' ? 'warning' : 'success'}>
                          {r.conclusion === 'iia_rejetee' ? t('diag.iia.rejected') : t('diag.iia.notRejected')}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {results.map((r) => (
              <p key={r.dropped_category} className="text-[12px] text-subtle leading-relaxed">{r.message_fr}</p>
            ))}
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}

function BrantCard({ run }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const test = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.modeling.brantTest(sessionId, run.run_id)
      setResult(res)
    } catch (e) {
      setError(e.message || t('diag.brant.failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel>
      <PanelHeader>{t('diag.brant.title')}</PanelHeader>
      <PanelBody className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}
        <p className="text-[13px] text-muted leading-relaxed max-w-2xl">
          {t('diag.brant.intro')}
        </p>
        <Button icon={FlaskConical} loading={loading} onClick={test}>{t('diag.brant.run')}</Button>
        {result && (
          <div className="space-y-3">
            <Badge tone={result.conclusion === 'parallelisme_rejete' ? 'warning' : 'success'}>
              {t('diag.brant.globalBadge', {
                stat: fmt(result.global.statistic), df: result.global.df, p: fmt(result.global.p_value, 4),
                verdict: result.conclusion === 'parallelisme_rejete' ? t('diag.brant.notParallel') : t('diag.brant.parallel'),
              })}
            </Badge>
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-left text-subtle border-b border-border">
                    <th className="py-2 pr-4 font-medium">{t('diag.brant.variable')}</th>
                    <th className="py-2 pr-4 font-medium text-right">{t('diag.brant.statistic')}</th>
                    <th className="py-2 pr-4 font-medium text-right">{t('diag.brant.df')}</th>
                    <th className="py-2 pr-4 font-medium text-right">{t('diag.brant.pValue')}</th>
                    <th className="py-2 pr-4 font-medium">{t('diag.brant.reading')}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.per_variable.map((r) => (
                    <tr key={r.variable} className="border-b border-border last:border-0">
                      <td className="py-1.5 pr-4 font-mono text-fg">{r.variable}</td>
                      <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-fg">{fmt(r.statistic)}</td>
                      <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-muted">{r.df}</td>
                      <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-fg">{fmt(r.p_value, 4)}</td>
                      <td className="py-1.5 pr-4">
                        <Badge tone={r.parallel_ok ? 'success' : 'warning'}>
                          {r.parallel_ok ? t('diag.brant.parallelOk') : t('diag.brant.gap')}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[12px] text-subtle leading-relaxed">{result.message_fr}</p>
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}

/* =====================================================================
   ÉVALUATION FINALE SUR LE JEU DE TEST — généralisée régression/classification
===================================================================== */

function TestEvaluationCard({ run, onRunUpdated }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [evaluating, setEvaluating] = useState(false)
  const [error, setError] = useState(null)

  const evaluate = async () => {
    setEvaluating(true)
    setError(null)
    try {
      const updated = await api.modeling.evaluateTest(sessionId, run.run_id)
      onRunUpdated?.(updated)
      setConfirmOpen(false)
    } catch (e) {
      setError(e.message || t('diag.test.failed'))
    } finally {
      setEvaluating(false)
    }
  }

  const metricKeys = run.task === 'classification'
    ? (run.metrics_order || [])
    : (run.test_metrics
        ? Object.keys(run.test_metrics).filter((k) => k !== 'n_test' && typeof run.test_metrics[k] !== 'object')
        : ['rmse', 'mae', 'r2'])

  return (
    <Panel>
      <PanelHeader
        aside={run.is_frozen ? <Badge tone="info"><Snowflake size={11} strokeWidth={2} /> {t('diag.test.frozen')}</Badge> : null}
      >
        {t('diag.test.title')}
      </PanelHeader>
      <PanelBody className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        {!run.is_frozen ? (
          <>
            <p className="text-[13px] text-muted leading-relaxed max-w-2xl">
              {t('diag.test.leadPrefix')}
              <span className="text-fg font-medium">{t('diag.test.leadEmphasis')}</span>
              {t('diag.test.leadSuffix')}
            </p>
            <Button icon={FlaskConical} variant="secondary" onClick={() => setConfirmOpen(true)}>
              {t('diag.test.evaluate')}
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-2xl">
              {metricKeys
                .filter((m) => run.test_metrics?.[m] !== undefined && typeof run.test_metrics[m] !== 'object')
                .map((m) => (
                  <div key={m} className="rounded-token border border-border bg-surface-2 px-3 py-2.5">
                    <div className="eyebrow mb-1">{t('diag.test.metricTest', { metric: metricLabel(m) })}</div>
                    <div className="text-[16px] font-semibold font-mono tabular-nums text-fg">
                      {fmt(run.test_metrics?.[m])}
                    </div>
                  </div>
                ))}
            </div>

            {run.task === 'classification' && run.test_metrics?.confusion && (
              <div>
                <div className="eyebrow mb-2">{t('diag.test.confusionTest')}</div>
                <ConfusionMatrix
                  classes={run.test_metrics.confusion.classes}
                  cells={run.test_metrics.confusion.cells}
                  positiveClass={run.positive_class}
                />
              </div>
            )}

            {run.task === 'classification' && run.test_metrics?.threshold_used !== undefined && (
              <p className="text-[12.5px] text-subtle">
                {t('diag.test.thresholdApplied', { v: fmt(run.test_metrics.threshold_used, 2) })}
              </p>
            )}

            <p className="text-[12.5px] text-subtle">
              {t('diag.test.doneNote', { n: run.test_metrics?.n_test })}
            </p>
            <MetricsComparison run={run} />
          </div>
        )}

        <Modal
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          title={t('diag.test.confirmTitle')}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmOpen(false)}>{t('diag.test.cancel')}</Button>
              <Button loading={evaluating} onClick={evaluate}>{t('diag.test.confirm')}</Button>
            </>
          }
        >
          <p className="leading-relaxed">
            {t('diag.test.confirmBodyPrefix')}
            <span className="font-medium">{t('diag.test.confirmBodyEmphasis')}</span>
            {t('diag.test.confirmBodySuffix')}
          </p>
        </Modal>
      </PanelBody>
    </Panel>
  )
}

/* ---------- Habillage commun d'un graphique de diagnostic ---------- */

/* Encadré des figures de diagnostic.
   Il imposait 240 px à TOUTES les figures, QQ-plot compris, où c'était trop
   petit pour juger d'un alignement. Il passe par ChartFrame : hauteur adaptée,
   plein écran et téléchargement disponibles comme partout ailleurs, et le
   commentaire du backend devient une note de bas de figure au style commun,
   au lieu d'un paragraphe qui décalait les cartes les unes par rapport aux
   autres dans la grille. */
function DiagCard({ title, help, metrics, height = 300, children }) {
  return (
    <ChartFrame
      title={title}
      footnote={help}
      metrics={metrics}
      height={height}
      fileName={title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}
    >
      {children}
    </ChartFrame>
  )
}

/* Les info-bulles du module passent toutes par `ChartTooltip`, qui lit le thème
   commun : même fond, même bordure, même police que les figures plotly des
   autres modules. Ces deux composants n'en sont plus que des mises en forme. */
function PointTooltip({ active, payload, xLabel, yLabel, xKey, yKey }) {
  return (
    <ChartTooltip
      active={active}
      payload={payload}
      rows={(p) => (p ? [
        { key: 'x', label: xLabel, value: fmt(p[xKey]) },
        { key: 'y', label: yLabel, value: fmt(p[yKey]) },
      ] : [])}
    />
  )
}

function HistTooltip({ active, payload }) {
  const { t } = useTranslation('modeling')
  return (
    <ChartTooltip
      active={active}
      payload={payload}
      rows={(p) => (p ? [{ key: 'n', label: t('diag.axis.count'), value: p.count }] : [])}
      labelFormatter={() => payload?.[0]?.payload?.bin}
    />
  )
}

function qqSegment(points) {
  if (!points?.length) return [{ x: 0, y: 0 }, { x: 0, y: 0 }]
  const xs = points.map((p) => p.theoretical)
  const lo = Math.min(...xs)
  const hi = Math.max(...xs)
  return [{ x: lo, y: lo }, { x: hi, y: hi }]
}