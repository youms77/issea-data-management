import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown, Play, Zap, Scale, Target, Snowflake, Square } from 'lucide-react'
import { Alert, Badge, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Skeleton, Tabs, cn } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import i18n from '../../i18n/index.js'
import api from '../../lib/api.js'

const PRESET_CODES = [
  { value: 'rapide', icon: Zap },
  { value: 'equilibre', icon: Scale },
  { value: 'precis', icon: Target },
]

/** Libellé d'une métrique pour l'affichage compact des tableaux (distinct du
 *  catalogue backend METRIC_LABELS) — lu hors composant, d'où l'import direct d'i18n. */
export const metricLabel = (key) =>
  i18n.t(`modeling:metricLabel.${key}`, { defaultValue: (key || '').toUpperCase() })

/** Libellé affiché d'une valeur de choix d'hyperparamètre (la valeur elle-même
 *  reste envoyée au backend : parade « texte = clé »). */
export const hpChoiceLabel = (value) =>
  i18n.t(`modeling:hpChoices.${value}`, { defaultValue: value })

/** Libellé d'un préréglage stocké côté run (code stable : rapide/equilibre/precis/tuned). */
export const presetLabel = (code) =>
  code ? i18n.t(`modeling:train.presets.${code}`, { defaultValue: code }) : ''

/** Origine du seuil de décision (code stable : default/validation). */
export const thresholdSourceLabel = (code) =>
  code ? i18n.t(`modeling:thresholdSource.${code}`, { defaultValue: code }) : ''

/**
 * Étape 4 — Paramètres & entraînement.
 * Préréglages + réglages avancés repliés, entraînement avec validation
 * croisée (stratifiée en classification), résultats côte à côte avec la
 * BASELINE, historique. Le résumé économétrique (logit / logit multinomial /
 * logit ordonné) est rendu selon `summary.kind`.
 *
 * Props :
 *  - model        : entrée du registre du modèle sélectionné (ou null)
 *  - runs         : liste des runs de la session
 *  - activeRun    : run affiché (résultat du dernier entraînement ou sélection)
 *  - onTrained(run), onSelectRun(runId)
 *  - extraParams  : paramètres additionnels à fusionner à l'entraînement
 *                   (ex. { reference_category } choisi à l'étape « Modèle »)
 */
export default function TrainPanel({ model, runs = [], activeRun, onTrained, onSelectRun, extraParams = null }) {
  const { t } = useTranslation('modeling')
  const PRESETS = PRESET_CODES.map((p) => ({
    ...p,
    label: t(`train.presets.${p.value}`),
    help: t(`train.presets.${p.value === 'equilibre' ? 'equilibreHelp' : p.value === 'precis' ? 'precisHelp' : 'rapideHelp'}`),
  }))
  const { sessionId } = useData()
  const [preset, setPreset] = useState('equilibre')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [overrides, setOverrides] = useState({})
  const [training, setTraining] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [cancellable, setCancellable] = useState(false)
  const [phase, setPhase] = useState('idle')       // 'idle' | 'estimating' | 'running' | 'cancelling'
  const [estimate, setEstimate] = useState(null)   // { estimated_seconds, n_obs, message_fr }
  const [elapsed, setElapsed] = useState(0)
  const jobIdRef = useRef(null)
  const pollRef = useRef(null)

  useEffect(() => {
    api.modeling.trainCapabilities()
      .then((res) => setCancellable(!!res.cancellable))
      .catch(() => setCancellable(false))
  }, [])

  useEffect(() => () => { if (pollRef.current) clearTimeout(pollRef.current) }, [])

  const schema = model?.hyperparams?.schema || {}
  const presetValues = model?.hyperparams?.presets?.[preset] || {}
  // Les paramètres "dynamiques" (ex. reference_category) sont pilotés depuis
  // l'étape « Modèle » (ModelPicker) via extraParams — pas dans les réglages avancés.
  const schemaKeys = Object.keys(schema).filter((k) => schema[k].dynamic !== 'target_classes')

  const effectiveParams = useMemo(() => {
    const out = {}
    for (const k of schemaKeys) {
      out[k] = overrides[k] !== undefined && overrides[k] !== ''
        ? overrides[k]
        : (presetValues[k] !== undefined ? presetValues[k] : schema[k].default)
    }
    return out
  }, [schemaKeys, overrides, presetValues, schema])

  if (!model) {
    return (
      <Empty
        icon={Play}
        title={t('train.pickModelTitle')}
        description={t('train.pickModelDesc')}
      />
    )
  }

  const finalTrainParams = () => {
    const hasExtra = extraParams && Object.keys(extraParams).length > 0
    const hasOverrides = Object.keys(overrides).some((k) => overrides[k] !== undefined && overrides[k] !== '') || hasExtra
    const finalParams = { ...effectiveParams, ...(extraParams || {}) }
    return hasOverrides ? finalParams : null
  }

  const trainSync = async () => {
    setTraining(true)
    setError(null)
    setNotice(null)
    try {
      const run = await api.modeling.train(sessionId, model.id, { preset, params: finalTrainParams() })
      onTrained?.(run)
    } catch (e) {
      setError(e.message || t('train.failed'))
    } finally {
      setTraining(false)
    }
  }

  const pollStatus = (jobId) => {
    pollRef.current = setTimeout(async () => {
      try {
        const status = await api.modeling.trainStatus(jobId)
        setElapsed(status.elapsed_seconds)
        if (status.status === 'running') {
          pollStatus(jobId)
        } else if (status.status === 'done') {
          setTraining(false)
          setPhase('idle')
          onTrained?.(status.run)
        } else if (status.status === 'cancelled') {
          setTraining(false)
          setPhase('idle')
          setNotice(t('train.cancelled'))
        } else {
          setTraining(false)
          setPhase('idle')
          setError(status.error || t('train.statusFailed'))
        }
      } catch (e) {
        setTraining(false)
        setPhase('idle')
        setError(e.message || t('train.trackFailed'))
      }
    }, 1200)
  }

  const train = async () => {
    if (!cancellable) return trainSync()
    setTraining(true)
    setError(null)
    setNotice(null)
    setEstimate(null)
    setElapsed(0)
    setPhase('estimating')
    try {
      const params = finalTrainParams()
      const est = await api.modeling.trainEstimate(sessionId, model.id, { preset, params })
      setEstimate(est)
      setPhase('running')
      const { job_id } = await api.modeling.trainAsyncStart(sessionId, model.id, {
        preset, params, estimatedSeconds: est.estimated_seconds,
      })
      jobIdRef.current = job_id
      pollStatus(job_id)
    } catch (e) {
      setError(e.message || t('train.failed'))
      setTraining(false)
      setPhase('idle')
    }
  }

  const cancelTraining = async () => {
    if (!jobIdRef.current) return
    setPhase('cancelling')
    try {
      await api.modeling.trainCancel(jobIdRef.current)
    } catch {
      // le prochain sondage confirmera l'état réel
    }
  }

  const presetHelp = PRESETS.find((p) => p.value === preset)?.help

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}
      {notice && <Alert tone="neutral" onClose={() => setNotice(null)}>{notice}</Alert>}
      <Panel>
        <PanelHeader aside={<span className="font-mono">{model.label}</span>}>
          {t('train.paramsTitle')}
        </PanelHeader>
        <PanelBody className="space-y-5">
          <div>
            <Label hint={t('train.presetHint')}>
              {t('train.presetLabel')}
            </Label>
            <Tabs items={PRESETS} value={preset} onChange={(v) => { setPreset(v); setOverrides({}) }} />
            <p className="mt-2 text-[12.5px] text-muted">{presetHelp}</p>
          </div>

          {schemaKeys.length > 0 && (
            <div className="border border-border rounded-token-md">
              <button
                type="button"
                onClick={() => setAdvancedOpen((v) => !v)}
                aria-expanded={advancedOpen}
                className="w-full flex items-center justify-between px-4 py-2.5 text-[13px] font-medium text-muted hover:text-fg transition-colors duration-token focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-token-md"
              >
                {t('train.advanced')}
                <ChevronDown size={15} className={cn('transition-transform duration-token', advancedOpen && 'rotate-180')} />
              </button>
              {advancedOpen && (
                <div className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-border">
                  {schemaKeys.map((key) => (
                    <HyperparamField
                      key={key}
                      name={key}
                      spec={schema[key]}
                      value={effectiveParams[key]}
                      onChange={(v) => setOverrides((prev) => ({ ...prev, [key]: v }))}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-3">
            <Button
              icon={Play}
              loading={training && phase !== 'running' && phase !== 'cancelling'}
              disabled={training}
              onClick={train}
            >
              {t('train.trainButton')}
            </Button>
            {(phase === 'running' || phase === 'cancelling') && (
              <Button variant="danger" icon={Square} onClick={cancelTraining} disabled={phase === 'cancelling'}>
                {phase === 'cancelling' ? t('train.cancelling') : t('train.cancel')}
              </Button>
            )}
          </div>

          {training && phase === 'estimating' && (
            <p className="text-[12.5px] text-subtle">{t('train.estimating')}</p>
          )}

          {training && (phase === 'running' || phase === 'cancelling') && (
            <div className="space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
                <div
                  className="h-full bg-accent transition-[width] duration-500 ease-linear"
                  style={{
                    width: `${Math.min(96, estimate?.estimated_seconds
                      ? (elapsed / estimate.estimated_seconds) * 100
                      : Math.min(90, elapsed * 2))}%`,
                  }}
                />
              </div>
              <p className="text-[12.5px] text-subtle font-mono tabular-nums">
                {t('train.elapsed', { n: fmt(elapsed, 3) })}
                {estimate?.estimated_seconds ? t('train.estimateSuffix', { n: fmt(estimate.estimated_seconds, 3) }) : ''}
                {t('train.cancelAnytime')}
              </p>
              {estimate?.message_fr && <p className="text-[11.5px] text-subtle leading-relaxed">{estimate.message_fr}</p>}
            </div>
          )}

          {training && !cancellable && phase === 'idle' && (
            <p className="text-[12.5px] text-subtle">
              {t('train.runningSync')}
            </p>
          )}
        </PanelBody>
      </Panel>

      {training && phase !== 'running' && phase !== 'cancelling' && (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-token-md" />
          <Skeleton className="h-40 w-full rounded-token-md" />
        </div>
      )}

      {!training && activeRun && <RunResults key={activeRun.run_id} run={activeRun} />}

      {runs.length > 0 && (
        <RunHistory runs={runs} activeRunId={activeRun?.run_id} onSelectRun={onSelectRun} />
      )}
    </div>
  )
}

/* ---------- Champ d'hyperparamètre généré depuis le schéma du registre ---------- */

function HyperparamField({ name, spec, value, onChange }) {
  if (spec.type === 'text') {
    return (
      <div className="sm:col-span-2">
        <Label htmlFor={`hp-${name}`} hint={spec.help_fr}>{spec.label_fr}</Label>
        <Input
          id={`hp-${name}`}
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={spec.default}
          className="font-mono"
        />
      </div>
    )
  }
  if (spec.type === 'choice') {
    return (
      <div>
        <Label htmlFor={`hp-${name}`} hint={spec.help_fr}>{spec.label_fr}</Label>
        <Select id={`hp-${name}`} value={value} onChange={(e) => onChange(e.target.value)}>
          {spec.choices.map((c) => <option key={c} value={c}>{hpChoiceLabel(c)}</option>)}
        </Select>
      </div>
    )
  }
  return (
    <div>
      <Label htmlFor={`hp-${name}`} hint={spec.help_fr}>{spec.label_fr}</Label>
      <Input
        id={`hp-${name}`}
        type="number"
        min={spec.min}
        max={spec.max}
        step={spec.step}
        value={value}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        className="font-mono tabular-nums"
      />
    </div>
  )
}

/* ---------- Résultats du run : métriques vs baseline + résumé économétrique ---------- */

// Familles de comptage : leur résumé se lit en ratio de taux (IRR).
const COUNT_KINDS = ['poisson', 'negbin', 'zip', 'zinb']

export function MetricsComparison({ run }) {
  const { t } = useTranslation('modeling')
  const metrics = Object.keys(run.validation_metrics || {})
  const baseline = run.baseline
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-left text-subtle border-b border-border">
            <th className="py-2 pr-4 font-medium">{t('train.metricsHeader')}</th>
            <th className="py-2 pr-4 font-medium text-right">{run.label}</th>
            {baseline && <th className="py-2 pr-4 font-medium text-right">{t('train.baselineHeader', { label: baseline.label })}</th>}
          </tr>
        </thead>
        <tbody>
          {metrics.map((m) => (
            <tr key={m} className="border-b border-border last:border-0">
              <td className="py-2 pr-4 text-fg">{metricLabel(m)}</td>
              <td className="py-2 pr-4 text-right font-mono tabular-nums text-fg">
                {fmt(run.validation_metrics[m].mean)}
                <span className="text-subtle text-[11px]"> ± {fmt(run.validation_metrics[m].std, 3)}</span>
              </td>
              {baseline && (
                <td className="py-2 pr-4 text-right font-mono tabular-nums text-muted">
                  {fmt(baseline.metrics[m]?.mean)}
                  <span className="text-subtle text-[11px]"> ± {fmt(baseline.metrics[m]?.std, 3)}</span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {baseline && (
        <p className="mt-2 text-[12px] text-subtle">
          {t('train.baselineNote')}
        </p>
      )}
      {run.metrics_note_fr && (
        <p className="mt-2 text-[12px] text-subtle leading-relaxed">{run.metrics_note_fr}</p>
      )}
    </div>
  )
}

function RunResults({ run }) {
  const { t } = useTranslation('modeling')
  const kind = run.summary?.kind
  return (
    <Panel>
      <PanelHeader
        aside={
          <span className="inline-flex items-center gap-2">
            {run.is_frozen && (
              <Badge tone="info"><Snowflake size={11} strokeWidth={2} /> {t('train.frozen')}</Badge>
            )}
            <span className="font-mono">{t('train.presetBadge', { preset: presetLabel(run.preset) })}</span>
          </span>
        }
      >
        {t('train.resultsTitle', { label: run.label })}
      </PanelHeader>
      <PanelBody className="space-y-6">
        {run.task === 'classification' && <ClassificationBanner run={run} />}
        <MetricsComparison run={run} />
        {kind === 'logit' && <LogitSummary summary={run.summary} />}
        {kind === 'mnlogit' && <MnlogitSummary summary={run.summary} />}
        {kind === 'ologit' && <OlogitSummary summary={run.summary} />}
        {COUNT_KINDS.includes(kind) && <CountSummary summary={run.summary} />}
        {(kind === 'gamma' || kind === 'loglinear') && <ExpCoefSummary summary={run.summary} />}
        {kind === 'quantile' && <QuantileSummary summary={run.summary} />}
        {kind === 'tweedie' && <TweedieSummary summary={run.summary} />}
        {!kind && run.summary && <OlsSummary summary={run.summary} />}
        {!run.summary && run.coefficients && <CoefTable rows={run.coefficients} />}
      </PanelBody>
    </Panel>
  )
}

function ClassificationBanner({ run }) {
  const { t } = useTranslation('modeling')
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone="neutral">
        {t('train.classes', { count: run.n_classes, list: run.classes?.join(', ') })}
      </Badge>
      {run.positive_class && <Badge tone="accent">{t('train.positiveClass', { class: run.positive_class })}</Badge>}
      {run.n_classes === 2 && (
        <Badge tone="neutral">{t('train.threshold', { value: fmt(run.threshold, 2), source: thresholdSourceLabel(run.threshold_source) })}</Badge>
      )}
    </div>
  )
}

function OlsSummary({ summary }) {
  const { t } = useTranslation('modeling')
  return (
    <div>
      <div className="eyebrow mb-2">{t('train.ols.title')}</div>
      <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border rounded-token">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-surface-2">
            <tr className="text-left text-subtle border-b border-border">
              <th className="py-2 px-3 font-medium">{t('commonTable.variable')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.coefficient')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.stdError')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.pValue')}</th>
            </tr>
          </thead>
          <tbody>
            {summary.coefficients.map((r) => (
              <tr key={r.variable} className="border-b border-border last:border-0">
                <td className="py-1.5 px-3 font-mono text-fg">{r.variable}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.coefficient)}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">{fmt(r.std_error)}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums"
                    style={{ color: r.p_value < 0.05 ? 'var(--success)' : 'var(--fg-muted)' }}>
                  {fmt(r.p_value, 3)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[12px] text-subtle font-mono tabular-nums">
        {t('train.ols.footer', { r2adj: fmt(summary.r2_adj), f: fmt(summary.f_statistic), p: fmt(summary.f_pvalue, 3), n: summary.n_obs })}
      </p>
    </div>
  )
}

/* ---------- Régression logistique binaire : coefficients + odds ratios ---------- */

function LogitSummary({ summary }) {
  const { t } = useTranslation('modeling')
  return (
    <div>
      <Badge tone="accent">{t('train.positiveClass', { class: summary.positive_class })}</Badge>
      <div className="eyebrow mt-3 mb-2">{t('train.logit.coefTitle')}</div>
      <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border rounded-token">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-surface-2">
            <tr className="text-left text-subtle border-b border-border">
              <th className="py-2 px-3 font-medium">{t('commonTable.variable')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.coef')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.stdError')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.pValue')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.oddsRatio')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.ci95')}</th>
            </tr>
          </thead>
          <tbody>
            {summary.coefficients.map((r) => (
              <tr key={r.variable} className="border-b border-border last:border-0">
                <td className="py-1.5 px-3 font-mono text-fg">{r.variable}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.coefficient)}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">{fmt(r.std_error)}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums"
                    style={{ color: r.p_value < 0.05 ? 'var(--success)' : 'var(--fg-muted)' }}>
                  {fmt(r.p_value, 3)}
                </td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.odds_ratio)}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-subtle">
                  [{fmt(r.or_ci_low)} ; {fmt(r.or_ci_high)}]
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      <p className="mt-1 text-[12px] text-subtle font-mono tabular-nums">
        {t('train.logit.footer', { r2: fmt(summary.pseudo_r2, 3), p: fmt(summary.llr_pvalue, 3), n: summary.n_obs })}
      </p>
    </div>
  )
}

/* ---------- Logit multinomial : une équation par modalité (onglets) ---------- */

function MnlogitSummary({ summary }) {
  const { t } = useTranslation('modeling')
  const [activeCat, setActiveCat] = useState(summary.equations[0]?.category)
  const eq = summary.equations.find((e) => e.category === activeCat) || summary.equations[0]
  const tabs = summary.equations.map((e) => ({ value: e.category, label: e.category }))

  return (
    <div className="space-y-3">
      <Badge tone="accent">{t('train.mnlogit.reference', { ref: summary.reference })}</Badge>
      <Tabs items={tabs} value={eq?.category} onChange={setActiveCat} />
      {eq && (
        <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border rounded-token">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2">
              <tr className="text-left text-subtle border-b border-border">
                <th className="py-2 px-3 font-medium">{t('commonTable.variable')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.coef')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.stdError')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.pValue')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('train.mnlogit.rrr')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.ci95')}</th>
              </tr>
            </thead>
            <tbody>
              {eq.rows.map((r) => (
                <tr key={r.variable} className="border-b border-border last:border-0">
                  <td className="py-1.5 px-3 font-mono text-fg">{r.variable}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.coefficient)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">{fmt(r.std_error)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums"
                      style={{ color: r.p_value < 0.05 ? 'var(--success)' : 'var(--fg-muted)' }}>
                    {fmt(r.p_value, 3)}
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.rrr)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-subtle">
                    [{fmt(r.rrr_ci_low)} ; {fmt(r.rrr_ci_high)}]
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      <p className="text-[12px] text-subtle font-mono tabular-nums">
        {t('train.mnlogit.footer', {
          cat: eq?.category, ref: summary.reference, ll: fmt(summary.log_likelihood),
          p: fmt(summary.llr_pvalue, 3), r2: fmt(summary.pseudo_r2, 3),
          aic: fmt(summary.aic), bic: fmt(summary.bic), n: summary.n_obs,
        })}
      </p>
    </div>
  )
}

/* ---------- Logit ordonné : coefficients + seuils (cutpoints) ---------- */

function OlogitSummary({ summary }) {
  const { t } = useTranslation('modeling')
  return (
    <div className="space-y-4">
      <Badge tone="accent">{t('train.ologit.order', { order: summary.class_order.join(' < ') })}</Badge>
      <div>
        <div className="eyebrow mb-2">{t('train.ologit.coefTitle')}</div>
        <div className="overflow-x-auto max-h-[300px] overflow-y-auto border border-border rounded-token">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2">
              <tr className="text-left text-subtle border-b border-border">
                <th className="py-2 px-3 font-medium">{t('commonTable.variable')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.coef')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.stdError')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.pValue')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.oddsRatio')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.ci95')}</th>
              </tr>
            </thead>
            <tbody>
              {summary.coefficients.map((r) => (
                <tr key={r.variable} className="border-b border-border last:border-0">
                  <td className="py-1.5 px-3 font-mono text-fg">{r.variable}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.coefficient)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">{fmt(r.std_error)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums"
                      style={{ color: r.p_value < 0.05 ? 'var(--success)' : 'var(--fg-muted)' }}>
                    {fmt(r.p_value, 3)}
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.odds_ratio)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-subtle">
                    [{fmt(r.or_ci_low)} ; {fmt(r.or_ci_high)}]
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <div className="eyebrow mb-2">{t('train.ologit.cutpointsTitle')}</div>
        <div className="flex flex-wrap gap-2">
          {summary.cutpoints.map((c) => (
            <Badge key={c.between} tone="neutral">
              {c.between} : <span className="text-fg font-mono">{fmt(c.value)}</span>
            </Badge>
          ))}
        </div>
      </div>
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      <p className="text-[12px] text-subtle font-mono tabular-nums">
        {t('train.ologit.footer', { r2: fmt(summary.pseudo_r2, 3), aic: fmt(summary.aic), bic: fmt(summary.bic), n: summary.n_obs })}
      </p>
    </div>
  )
}

/* ---------- Logit ordinal généralisé : coefficients par seuil (comparaison visuelle) ---------- */

function GologitSummary({ summary }) {
  const { t } = useTranslation('modeling')
  const [activeThreshold, setActiveThreshold] = useState(summary.thresholds[0]?.label)
  const thr = summary.thresholds.find((x) => x.label === activeThreshold) || summary.thresholds[0]
  const tabs = summary.thresholds.map((x) => ({ value: x.label, label: x.label }))

  return (
    <div className="space-y-3">
      <Badge tone="accent">{t('train.ologit.order', { order: summary.class_order.join(' < ') })}</Badge>
      <Tabs items={tabs} value={thr?.label} onChange={setActiveThreshold} />
      {thr && (
        <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border rounded-token">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2">
              <tr className="text-left text-subtle border-b border-border">
                <th className="py-2 px-3 font-medium">{t('commonTable.variable')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.coef')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.stdError')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.pValue')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.oddsRatio')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.ci95')}</th>
              </tr>
            </thead>
            <tbody>
              {thr.rows.map((r) => (
                <tr key={r.variable} className="border-b border-border last:border-0">
                  <td className="py-1.5 px-3 font-mono text-fg">{r.variable}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.coefficient)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">{fmt(r.std_error)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums"
                      style={{ color: r.p_value < 0.05 ? 'var(--success)' : 'var(--fg-muted)' }}>
                    {fmt(r.p_value, 3)}
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.odds_ratio)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-subtle">
                    [{fmt(r.or_ci_low)} ; {fmt(r.or_ci_high)}]
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      {thr && (
        <p className="text-[12px] text-subtle font-mono tabular-nums">
          {t('train.gologit.footer', {
            label: thr.label, ll: fmt(thr.log_likelihood), r2: fmt(thr.pseudo_r2, 3),
            aic: fmt(thr.aic), bic: fmt(thr.bic), n: thr.n_obs,
          })}
        </p>
      )}
    </div>
  )
}

/* ---------- Comptage : IRR (ratio de taux) + inflation + dispersion ---------- */

function CountSummary({ summary }) {
  const { t } = useTranslation('modeling')
  return (
    <div className="space-y-4">
      <Badge tone="accent">{t('train.count.model', { label: summary.kind_label_fr })}</Badge>
      <RateRatioTable rows={summary.coefficients}
                      title={t('train.count.ratioTitle')} expLabel="IRR" />
      {summary.inflation_coefficients && (
        <div>
          <div className="eyebrow mb-2">{t('train.count.inflationTitle')}</div>
          <RateRatioTable rows={summary.inflation_coefficients} expLabel={t('commonTable.oddsRatio')} compact />
        </div>
      )}
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      <p className="text-[12px] text-subtle font-mono tabular-nums">
        {summary.alpha != null && t('train.count.dispersion', { alpha: fmt(summary.alpha) })}
        {t('train.count.footer', { deviance: fmt(summary.deviance), aic: fmt(summary.aic), bic: fmt(summary.bic), n: summary.n_obs })}
      </p>
      {summary.overdispersion_test && (
        <p className="text-[12px] leading-relaxed"
           style={{ color: summary.overdispersion_test.conclusion === 'surdispersion_detectee' ? 'var(--warning)' : 'var(--fg-muted)' }}>
          {summary.overdispersion_test.message_fr}
        </p>
      )}
    </div>
  )
}

/* Table générique : sert au comptage (IRR) et aux GLM positifs (exp(coef)). */
function RateRatioTable({ rows, title, expLabel = 'IRR', compact = false }) {
  const { t } = useTranslation('modeling')
  return (
    <div>
      {title && <div className="eyebrow mb-2">{title}</div>}
      <div className="overflow-x-auto max-h-[320px] overflow-y-auto border border-border rounded-token">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-surface-2">
            <tr className="text-left text-subtle border-b border-border">
              <th className="py-2 px-3 font-medium">{t('commonTable.variable')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.coef')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.stdError')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.pValue')}</th>
              <th className="py-2 px-3 font-medium text-right">{expLabel}</th>
              {!compact && <th className="py-2 px-3 font-medium text-right">{t('commonTable.ci95')}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.variable} className="border-b border-border last:border-0">
                <td className="py-1.5 px-3 font-mono text-fg">{r.variable}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.coefficient)}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">{fmt(r.std_error)}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums"
                    style={{ color: r.p_value != null && r.p_value < 0.05 ? 'var(--success)' : 'var(--fg-muted)' }}>
                  {fmt(r.p_value, 3)}
                </td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.rate_ratio ?? r.exp_coef)}</td>
                {!compact && (
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-subtle">
                    [{fmt(r.irr_ci_low ?? r.exp_ci_low)} ; {fmt(r.irr_ci_high ?? r.exp_ci_high)}]
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ---------- Gamma / log-linéaire : coefficients + effet multiplicatif exp(coef) ---------- */

function ExpCoefSummary({ summary }) {
  const { t } = useTranslation('modeling')
  const expLabel = summary.exp_label || 'exp(coef)'
  return (
    <div className="space-y-3">
      <RateRatioTable
        rows={summary.coefficients}
        title={t('train.expCoef.title', { label: expLabel })}
        expLabel={expLabel}
      />
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      <p className="text-[12px] text-subtle font-mono tabular-nums">
        {summary.deviance != null && t('train.expCoef.deviance', { v: fmt(summary.deviance) })}
        {summary.r2_adj != null && t('train.expCoef.r2adj', { v: fmt(summary.r2_adj) })}
        {summary.aic != null && t('train.expCoef.aic', { v: fmt(summary.aic) })}
        {summary.smearing != null && t('train.expCoef.smearing', { v: fmt(summary.smearing) })}
        {t('train.expCoef.nObs', { n: summary.n_obs })}
      </p>
    </div>
  )
}

/* ---------- Régression quantile : coefficients par quantile (onglets) ---------- */

function QuantileSummary({ summary }) {
  const { t } = useTranslation('modeling')
  const [tau, setTau] = useState(summary.per_tau[Math.floor(summary.per_tau.length / 2)]?.tau)
  const block = summary.per_tau.find((x) => x.tau === tau) || summary.per_tau[0]
  const tabs = summary.per_tau.map((x) => ({ value: x.tau, label: `τ = ${x.tau}` }))
  return (
    <div className="space-y-3">
      <Badge tone="accent">{t('train.quantile.estimated', { list: summary.quantiles.join(' · ') })}</Badge>
      <Tabs items={tabs} value={block?.tau} onChange={setTau} />
      {block && (
        <div className="overflow-x-auto max-h-[300px] overflow-y-auto border border-border rounded-token">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2">
              <tr className="text-left text-subtle border-b border-border">
                <th className="py-2 px-3 font-medium">{t('commonTable.variable')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.coef')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.stdError')}</th>
                <th className="py-2 px-3 font-medium text-right">{t('commonTable.pValue')}</th>
              </tr>
            </thead>
            <tbody>
              {block.rows.map((r) => (
                <tr key={r.variable} className="border-b border-border last:border-0">
                  <td className="py-1.5 px-3 font-mono text-fg">{r.variable}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.coefficient)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">{fmt(r.std_error)}</td>
                  <td className="py-1.5 px-3 text-right font-mono tabular-nums"
                      style={{ color: r.p_value != null && r.p_value < 0.05 ? 'var(--success)' : 'var(--fg-muted)' }}>
                    {fmt(r.p_value, 3)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {block?.pseudo_r2 != null && (
        <p className="text-[12px] text-subtle font-mono tabular-nums">
          {t('train.quantile.pseudoR2', { tau: block.tau, r2: fmt(block.pseudo_r2, 3), n: summary.n_obs })}
        </p>
      )}
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      <p className="text-[12px] text-subtle">
        {t('train.quantile.plotNote')}
      </p>
    </div>
  )
}

/* ---------- Tweedie : lecture sur les prédictions ---------- */

function TweedieSummary({ summary }) {
  const { t } = useTranslation('modeling')
  return (
    <div className="space-y-2">
      <Badge tone="accent">{t('train.tweedie.power', { value: fmt(summary.power) })}</Badge>
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
    </div>
  )
}

function CoefTable({ rows }) {
  const { t } = useTranslation('modeling')
  return (
    <div>
      <div className="eyebrow mb-2">{t('train.coefTable.title')}</div>
      <div className="overflow-x-auto max-h-[300px] overflow-y-auto border border-border rounded-token">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-surface-2">
            <tr className="text-left text-subtle border-b border-border">
              <th className="py-2 px-3 font-medium">{t('commonTable.variable')}</th>
              <th className="py-2 px-3 font-medium text-right">{t('commonTable.coefficient')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.variable} className="border-b border-border last:border-0">
                <td className="py-1.5 px-3 font-mono text-fg">{r.variable}</td>
                <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.coefficient)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ---------- Historique des runs (alimentera la comparaison en M5) ---------- */

function RunHistory({ runs, activeRunId, onSelectRun }) {
  const { t } = useTranslation('modeling')
  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{t('train.history.aside', { count: runs.length })}</span>}>
        {t('train.history.title')}
      </PanelHeader>
      <PanelBody className="p-0">
        <ul className="divide-y divide-[var(--border)]">
          {runs.map((r) => (
            <li key={r.run_id}>
              <button
                type="button"
                onClick={() => onSelectRun?.(r.run_id)}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-2.5 text-left text-[13px] transition-colors duration-token',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                  r.run_id === activeRunId ? 'bg-accent-weak' : 'hover:bg-surface-2'
                )}
              >
                <span className="flex-1 min-w-0 truncate text-fg font-medium">{r.label}</span>
                <span className="text-subtle text-[11px] font-mono">{presetLabel(r.preset)}</span>
                {r.validation_metrics?.r2 && (
                  <span className="font-mono tabular-nums text-[12px] text-muted">
                    R² {fmt(r.validation_metrics.r2.mean, 3)}
                  </span>
                )}
                {!r.validation_metrics?.r2 && !r.validation_metrics?.auc && r.validation_metrics?.deviance && (
                  <span className="font-mono tabular-nums text-[12px] text-muted">
                    {t('train.history.deviance')} {fmt(r.validation_metrics.deviance.mean, 3)}
                  </span>
                )}
                {!r.validation_metrics?.r2 && !r.validation_metrics?.auc && !r.validation_metrics?.deviance && r.validation_metrics?.mae && (
                  <span className="font-mono tabular-nums text-[12px] text-muted">
                    {t('train.history.mae')} {fmt(r.validation_metrics.mae.mean, 3)}
                  </span>
                )}
                {r.is_frozen && <Badge tone="info">{t('train.frozenShort')}</Badge>}
              </button>
            </li>
          ))}
        </ul>
      </PanelBody>
    </Panel>
  )
}

export function fmt(v, digits = 4) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  const n = Number(v)
  if (!Number.isFinite(n)) return '—'
  return n.toPrecision(digits).replace(/\.?0+$/, (m) => (m.includes('.') ? '' : m))
}