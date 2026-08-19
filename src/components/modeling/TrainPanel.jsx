import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Play, Zap, Scale, Target, Snowflake, Square } from 'lucide-react'
import { Alert, Badge, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Skeleton, Tabs, cn } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

const PRESETS = [
  { value: 'rapide', label: 'Rapide', icon: Zap,
    help: "Réglages légers pour un premier aperçu en quelques secondes." },
  { value: 'equilibre', label: 'Équilibré', icon: Scale,
    help: "Le bon compromis précision / temps de calcul pour la plupart des cas." },
  { value: 'precis', label: 'Précis', icon: Target,
    help: "Réglages plus poussés : meilleur potentiel, calcul plus long." },
]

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
        title="Choisissez d'abord un modèle"
        description="Sélectionnez un modèle à l'étape « Choix du modèle », puis revenez ici pour l'entraîner."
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
      setError(e.message || "L'entraînement a échoué")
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
          setNotice('Entraînement annulé avant la fin.')
        } else {
          setTraining(false)
          setPhase('idle')
          setError(status.error || "L'entraînement a échoué.")
        }
      } catch (e) {
        setTraining(false)
        setPhase('idle')
        setError(e.message || "Le suivi de l'entraînement a échoué.")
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
      setError(e.message || "L'entraînement a échoué")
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
          Paramètres d'entraînement
        </PanelHeader>
        <PanelBody className="space-y-5">
          <div>
            <Label hint="Trois niveaux de réglages prédéfinis ; affinez ensuite dans les réglages avancés si besoin.">
              Préréglage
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
                Réglages avancés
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
              Entraîner le modèle
            </Button>
            {(phase === 'running' || phase === 'cancelling') && (
              <Button variant="danger" icon={Square} onClick={cancelTraining} disabled={phase === 'cancelling'}>
                {phase === 'cancelling' ? 'Annulation…' : 'Annuler'}
              </Button>
            )}
          </div>

          {training && phase === 'estimating' && (
            <p className="text-[12.5px] text-subtle">Estimation de la durée avant de lancer l'entraînement…</p>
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
                {fmt(elapsed, 3)} s écoulées
                {estimate?.estimated_seconds ? ` · estimation ≈ ${fmt(estimate.estimated_seconds, 3)} s` : ''}
                {' · '}vous pouvez annuler à tout moment.
              </p>
              {estimate?.message_fr && <p className="text-[11.5px] text-subtle leading-relaxed">{estimate.message_fr}</p>}
            </div>
          )}

          {training && !cancellable && phase === 'idle' && (
            <p className="text-[12.5px] text-subtle">
              Entraînement et validation croisée en cours, quelques secondes selon le modèle…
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
          {spec.choices.map((c) => <option key={c} value={c}>{c}</option>)}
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

export const METRIC_LABEL = {
  rmse: 'RMSE', mae: 'MAE', r2: 'R²', deviance: 'Déviance', pinball: 'Perte pinball',
  auc: 'AUC', auc_pr: 'AUC-PR', f1: 'F1', balanced_accuracy: 'Balanced accuracy',
  accuracy: 'Accuracy', brier: 'Brier', log_loss: 'Log-loss', f1_macro: 'F1 macro',
}

// Familles de comptage : leur résumé se lit en ratio de taux (IRR).
const COUNT_KINDS = ['poisson', 'negbin', 'zip', 'zinb']

export function MetricsComparison({ run }) {
  const metrics = Object.keys(run.validation_metrics || {})
  const baseline = run.baseline
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-left text-subtle border-b border-border">
            <th className="py-2 pr-4 font-medium">Métrique (validation croisée)</th>
            <th className="py-2 pr-4 font-medium text-right">{run.label}</th>
            {baseline && <th className="py-2 pr-4 font-medium text-right">Baseline · {baseline.label}</th>}
          </tr>
        </thead>
        <tbody>
          {metrics.map((m) => (
            <tr key={m} className="border-b border-border last:border-0">
              <td className="py-2 pr-4 text-fg">{METRIC_LABEL[m] || m}</td>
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
          La baseline est entraînée automatiquement sur les mêmes données et les mêmes découpages,
          pour situer la performance du modèle choisi.
        </p>
      )}
      {run.metrics_note_fr && (
        <p className="mt-2 text-[12px] text-subtle leading-relaxed">{run.metrics_note_fr}</p>
      )}
    </div>
  )
}

function RunResults({ run }) {
  const kind = run.summary?.kind
  return (
    <Panel>
      <PanelHeader
        aside={
          <span className="inline-flex items-center gap-2">
            {run.is_frozen && (
              <Badge tone="info"><Snowflake size={11} strokeWidth={2} /> Modèle figé</Badge>
            )}
            <span className="font-mono">préréglage : {run.preset}</span>
          </span>
        }
      >
        Résultats : {run.label}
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
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone="neutral">
        {run.n_classes} classe{run.n_classes > 1 ? 's' : ''} : {run.classes?.join(', ')}
      </Badge>
      {run.positive_class && <Badge tone="accent">Classe positive : {run.positive_class}</Badge>}
      {run.n_classes === 2 && (
        <Badge tone="neutral">Seuil : {fmt(run.threshold, 2)} ({run.threshold_source})</Badge>
      )}
    </div>
  )
}

function OlsSummary({ summary }) {
  return (
    <div>
      <div className="eyebrow mb-2">Coefficients estimés (moindres carrés ordinaires)</div>
      <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border rounded-token">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-surface-2">
            <tr className="text-left text-subtle border-b border-border">
              <th className="py-2 px-3 font-medium">Variable</th>
              <th className="py-2 px-3 font-medium text-right">Coefficient</th>
              <th className="py-2 px-3 font-medium text-right">Erreur-type</th>
              <th className="py-2 px-3 font-medium text-right">p-value</th>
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
        R² ajusté = {fmt(summary.r2_adj)} · F = {fmt(summary.f_statistic)} (p = {fmt(summary.f_pvalue, 3)}) · n = {summary.n_obs}
      </p>
    </div>
  )
}

/* ---------- Régression logistique binaire : coefficients + odds ratios ---------- */

function LogitSummary({ summary }) {
  return (
    <div>
      <Badge tone="accent">Classe positive : {summary.positive_class}</Badge>
      <div className="eyebrow mt-3 mb-2">Coefficients, odds ratios (IC 95 %)</div>
      <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border rounded-token">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-surface-2">
            <tr className="text-left text-subtle border-b border-border">
              <th className="py-2 px-3 font-medium">Variable</th>
              <th className="py-2 px-3 font-medium text-right">Coef.</th>
              <th className="py-2 px-3 font-medium text-right">Erreur-type</th>
              <th className="py-2 px-3 font-medium text-right">p-value</th>
              <th className="py-2 px-3 font-medium text-right">Odds ratio</th>
              <th className="py-2 px-3 font-medium text-right">IC 95 %</th>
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
        Pseudo-R² de McFadden = {fmt(summary.pseudo_r2, 3)} · test LR : p = {fmt(summary.llr_pvalue, 3)} · n = {summary.n_obs}
      </p>
    </div>
  )
}

/* ---------- Logit multinomial : une équation par modalité (onglets) ---------- */

function MnlogitSummary({ summary }) {
  const [activeCat, setActiveCat] = useState(summary.equations[0]?.category)
  const eq = summary.equations.find((e) => e.category === activeCat) || summary.equations[0]
  const tabs = summary.equations.map((e) => ({ value: e.category, label: e.category }))

  return (
    <div className="space-y-3">
      <Badge tone="accent">Catégorie de référence : {summary.reference}</Badge>
      <Tabs items={tabs} value={eq?.category} onChange={setActiveCat} />
      {eq && (
        <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border rounded-token">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2">
              <tr className="text-left text-subtle border-b border-border">
                <th className="py-2 px-3 font-medium">Variable</th>
                <th className="py-2 px-3 font-medium text-right">Coef.</th>
                <th className="py-2 px-3 font-medium text-right">Erreur-type</th>
                <th className="py-2 px-3 font-medium text-right">p-value</th>
                <th className="py-2 px-3 font-medium text-right">RRR</th>
                <th className="py-2 px-3 font-medium text-right">IC 95 %</th>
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
        Équation « {eq?.category} » contre « {summary.reference} » · Log-vraisemblance = {fmt(summary.log_likelihood)} ·
        LR χ² : p = {fmt(summary.llr_pvalue, 3)} · pseudo-R² = {fmt(summary.pseudo_r2, 3)} ·
        AIC = {fmt(summary.aic)} · BIC = {fmt(summary.bic)} · n = {summary.n_obs}
      </p>
    </div>
  )
}

/* ---------- Logit ordonné : coefficients + seuils (cutpoints) ---------- */

function OlogitSummary({ summary }) {
  return (
    <div className="space-y-4">
      <Badge tone="accent">Ordre des modalités : {summary.class_order.join(' < ')}</Badge>
      <div>
        <div className="eyebrow mb-2">Coefficients et odds ratios (IC 95 %)</div>
        <div className="overflow-x-auto max-h-[300px] overflow-y-auto border border-border rounded-token">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2">
              <tr className="text-left text-subtle border-b border-border">
                <th className="py-2 px-3 font-medium">Variable</th>
                <th className="py-2 px-3 font-medium text-right">Coef.</th>
                <th className="py-2 px-3 font-medium text-right">Erreur-type</th>
                <th className="py-2 px-3 font-medium text-right">p-value</th>
                <th className="py-2 px-3 font-medium text-right">Odds ratio</th>
                <th className="py-2 px-3 font-medium text-right">IC 95 %</th>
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
        <div className="eyebrow mb-2">Seuils estimés (cutpoints)</div>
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
        Pseudo-R² = {fmt(summary.pseudo_r2, 3)} · AIC = {fmt(summary.aic)} · BIC = {fmt(summary.bic)} · n = {summary.n_obs}
      </p>
    </div>
  )
}

/* ---------- Logit ordinal généralisé : coefficients par seuil (comparaison visuelle) ---------- */

function GologitSummary({ summary }) {
  const [activeThreshold, setActiveThreshold] = useState(summary.thresholds[0]?.label)
  const t = summary.thresholds.find((x) => x.label === activeThreshold) || summary.thresholds[0]
  const tabs = summary.thresholds.map((x) => ({ value: x.label, label: x.label }))

  return (
    <div className="space-y-3">
      <Badge tone="accent">Ordre des modalités : {summary.class_order.join(' < ')}</Badge>
      <Tabs items={tabs} value={t?.label} onChange={setActiveThreshold} />
      {t && (
        <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-border rounded-token">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2">
              <tr className="text-left text-subtle border-b border-border">
                <th className="py-2 px-3 font-medium">Variable</th>
                <th className="py-2 px-3 font-medium text-right">Coef.</th>
                <th className="py-2 px-3 font-medium text-right">Erreur-type</th>
                <th className="py-2 px-3 font-medium text-right">p-value</th>
                <th className="py-2 px-3 font-medium text-right">Odds ratio</th>
                <th className="py-2 px-3 font-medium text-right">IC 95 %</th>
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r) => (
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
      {t && (
        <p className="text-[12px] text-subtle font-mono tabular-nums">
          Seuil « {t.label} » · Log-vraisemblance = {fmt(t.log_likelihood)} · pseudo-R² = {fmt(t.pseudo_r2, 3)} ·
          AIC = {fmt(t.aic)} · BIC = {fmt(t.bic)} · n = {t.n_obs}
        </p>
      )}
    </div>
  )
}

/* ---------- Comptage : IRR (ratio de taux) + inflation + dispersion ---------- */

function CountSummary({ summary }) {
  return (
    <div className="space-y-4">
      <Badge tone="accent">Modèle : {summary.kind_label_fr}</Badge>
      <RateRatioTable rows={summary.coefficients}
                      title="Coefficients et ratios de taux (IRR, IC 95 %)" expLabel="IRR" />
      {summary.inflation_coefficients && (
        <div>
          <div className="eyebrow mb-2">Partie « inflation » (probabilité de zéro structurel, en odds ratio)</div>
          <RateRatioTable rows={summary.inflation_coefficients} expLabel="Odds ratio" compact />
        </div>
      )}
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      <p className="text-[12px] text-subtle font-mono tabular-nums">
        {summary.alpha != null && <>Dispersion α = {fmt(summary.alpha)} · </>}
        Déviance = {fmt(summary.deviance)} · AIC = {fmt(summary.aic)} · BIC = {fmt(summary.bic)} · n = {summary.n_obs}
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
  return (
    <div>
      {title && <div className="eyebrow mb-2">{title}</div>}
      <div className="overflow-x-auto max-h-[320px] overflow-y-auto border border-border rounded-token">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-surface-2">
            <tr className="text-left text-subtle border-b border-border">
              <th className="py-2 px-3 font-medium">Variable</th>
              <th className="py-2 px-3 font-medium text-right">Coef.</th>
              <th className="py-2 px-3 font-medium text-right">Erreur-type</th>
              <th className="py-2 px-3 font-medium text-right">p-value</th>
              <th className="py-2 px-3 font-medium text-right">{expLabel}</th>
              {!compact && <th className="py-2 px-3 font-medium text-right">IC 95 %</th>}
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
  return (
    <div className="space-y-3">
      <RateRatioTable
        rows={summary.coefficients}
        title={`Coefficients et ${summary.exp_label || 'exp(coef)'} (IC 95 %)`}
        expLabel={summary.exp_label || 'exp(coef)'}
      />
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      <p className="text-[12px] text-subtle font-mono tabular-nums">
        {summary.deviance != null && <>Déviance = {fmt(summary.deviance)} · </>}
        {summary.r2_adj != null && <>R² ajusté (sur log) = {fmt(summary.r2_adj)} · </>}
        {summary.aic != null && <>AIC = {fmt(summary.aic)} · </>}
        {summary.smearing != null && <>facteur de Duan = {fmt(summary.smearing)} · </>}
        n = {summary.n_obs}
      </p>
    </div>
  )
}

/* ---------- Régression quantile : coefficients par quantile (onglets) ---------- */

function QuantileSummary({ summary }) {
  const [tau, setTau] = useState(summary.per_tau[Math.floor(summary.per_tau.length / 2)]?.tau)
  const block = summary.per_tau.find((t) => t.tau === tau) || summary.per_tau[0]
  const tabs = summary.per_tau.map((t) => ({ value: t.tau, label: `τ = ${t.tau}` }))
  return (
    <div className="space-y-3">
      <Badge tone="accent">Quantiles estimés : {summary.quantiles.join(' · ')}</Badge>
      <Tabs items={tabs} value={block?.tau} onChange={setTau} />
      {block && (
        <div className="overflow-x-auto max-h-[300px] overflow-y-auto border border-border rounded-token">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-surface-2">
              <tr className="text-left text-subtle border-b border-border">
                <th className="py-2 px-3 font-medium">Variable</th>
                <th className="py-2 px-3 font-medium text-right">Coef.</th>
                <th className="py-2 px-3 font-medium text-right">Erreur-type</th>
                <th className="py-2 px-3 font-medium text-right">p-value</th>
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
          Pseudo-R² (τ = {block.tau}) = {fmt(block.pseudo_r2, 3)} · n = {summary.n_obs}
        </p>
      )}
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
      <p className="text-[12px] text-subtle">
        Le graphique des coefficients en fonction du quantile est disponible dans l'étape « Diagnostics ».
      </p>
    </div>
  )
}

/* ---------- Tweedie : lecture sur les prédictions ---------- */

function TweedieSummary({ summary }) {
  return (
    <div className="space-y-2">
      <Badge tone="accent">Paramètre « power » = {fmt(summary.power)}</Badge>
      <p className="text-[12px] text-subtle leading-relaxed">{summary.message_fr}</p>
    </div>
  )
}

function CoefTable({ rows }) {
  return (
    <div>
      <div className="eyebrow mb-2">Coefficients estimés</div>
      <div className="overflow-x-auto max-h-[300px] overflow-y-auto border border-border rounded-token">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-surface-2">
            <tr className="text-left text-subtle border-b border-border">
              <th className="py-2 px-3 font-medium">Variable</th>
              <th className="py-2 px-3 font-medium text-right">Coefficient</th>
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
  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{runs.length} entraînement(s)</span>}>
        Historique des modèles entraînés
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
                <span className="text-subtle text-[11px] font-mono">{r.preset}</span>
                {r.validation_metrics?.r2 && (
                  <span className="font-mono tabular-nums text-[12px] text-muted">
                    R² {fmt(r.validation_metrics.r2.mean, 3)}
                  </span>
                )}
                {!r.validation_metrics?.r2 && !r.validation_metrics?.auc && r.validation_metrics?.deviance && (
                  <span className="font-mono tabular-nums text-[12px] text-muted">
                    Dév. {fmt(r.validation_metrics.deviance.mean, 3)}
                  </span>
                )}
                {!r.validation_metrics?.r2 && !r.validation_metrics?.auc && !r.validation_metrics?.deviance && r.validation_metrics?.mae && (
                  <span className="font-mono tabular-nums text-[12px] text-muted">
                    MAE {fmt(r.validation_metrics.mae.mean, 3)}
                  </span>
                )}
                {r.is_frozen && <Badge tone="info">figé</Badge>}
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