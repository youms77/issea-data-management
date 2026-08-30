/* =============================================================================
   ImprovePanel — Étape 6 : comparaison et amélioration (M5, prompt 025)
   -----------------------------------------------------------------------------
   Trois cartes, dans l'ordre où on s'en sert :

     1. le tableau des modèles entraînés, avec la baseline en dernière ligne et
        la meilleure valeur de chaque colonne discrètement soulignée ;
     2. la vue comparative (barres Recharts) sur la sélection cochée ;
     3. le réglage des hyperparamètres, dont le coût est annoncé avant de
        lancer quoi que ce soit.

   Toutes les valeurs affichées viennent de la validation croisée sur le jeu
   d'entraînement. Les colonnes de test n'apparaissent que pour les modèles que
   l'utilisateur a lui-même figés.
   ========================================================================== */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BarChart3, GitCompare, Info, Snowflake, SlidersHorizontal, Trash2, Trophy,
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  Alert, Badge, Button, Empty, InfoPopover, Label, Modal, Panel, PanelBody, PanelHeader,
  Select, Skeleton, cn,
} from '../ui.jsx'
import { ChartTooltip, useRechartsTheme } from '../charts/RechartsTheme.jsx'
import { presetLabel } from './TrainPanel.jsx'
import { seriesColor } from '../../lib/seriesColors.js'
import { useData } from '../../context/DataContext.jsx'
import i18n from '../../i18n/index.js'
import api from '../../lib/api.js'

export default function ImprovePanel({
  runs = [],
  baseline = null,
  baselineNote = null,
  models = [],
  activeRunId = null,
  onSelectRun,
  onRunsChanged,
  onGoToDiagnostics,
}) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()

  const [checked, setChecked] = useState([])
  const [comparison, setComparison] = useState(null)
  const [comparing, setComparing] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [toDelete, setToDelete] = useState(null)

  /* Une sélection ne survit pas à la disparition du modèle sélectionné. */
  useEffect(() => {
    setChecked((prev) => prev.filter((id) => runs.some((r) => r.run_id === id)))
  }, [runs])

  const rows = useMemo(() => (baseline ? [...runs, baseline] : runs), [runs, baseline])

  /* Colonnes du tableau : union ordonnée des métriques présentes. */
  const metricKeys = useMemo(() => {
    const keys = []
    for (const row of rows) {
      for (const key of Object.keys(row.validation_metrics || {})) {
        if (!keys.includes(key)) keys.push(key)
      }
    }
    return keys
  }, [rows])

  const icKeys = useMemo(() => {
    const keys = []
    for (const row of rows) {
      for (const key of Object.keys(row.information_criteria || {})) {
        if (!keys.includes(key)) keys.push(key)
      }
    }
    return keys
  }, [rows])

  /* Meilleure valeur par colonne, calculée localement pour souligner la cellule. */
  const bestByKey = useMemo(() => {
    const out = {}
    for (const key of metricKeys) {
      const higher = HIGHER_IS_BETTER[key] === true
      let best = null
      for (const row of rows) {
        const value = row.validation_metrics?.[key]?.mean
        if (value === null || value === undefined || !Number.isFinite(Number(value))) continue
        if (best === null || (higher ? value > best : value < best)) best = value
      }
      if (best !== null) out[key] = best
    }
    for (const key of icKeys) {
      let best = null
      for (const row of rows) {
        const value = row.information_criteria?.[key]
        if (value === null || value === undefined || !Number.isFinite(Number(value))) continue
        if (best === null || value < best) best = value
      }
      if (best !== null) out[key] = best
    }
    return out
  }, [rows, metricKeys, icKeys])

  const toggle = useCallback((runId) => {
    setChecked((prev) => (prev.includes(runId) ? prev.filter((id) => id !== runId) : [...prev, runId]))
    setComparison(null)
  }, [])

  const compare = async () => {
    setComparing(true)
    setError(null)
    try {
      setComparison(await api.modeling.compare(sessionId, checked))
    } catch (e) {
      setComparison(null)
      setError(e.message || t('improve.compareFailed'))
    } finally {
      setComparing(false)
    }
  }

  const confirmDelete = async () => {
    const run = toDelete
    setToDelete(null)
    if (!run) return
    try {
      const res = await api.modeling.deleteRun(sessionId, run.run_id)
      setNotice(res.message_fr)
      setComparison(null)
      await onRunsChanged?.()
    } catch (e) {
      setError(e.message || t('improve.deleteFailed'))
    }
  }

  if (runs.length === 0) {
    return (
      <Empty
        icon={GitCompare}
        title={t('improve.emptyTitle')}
        description={t('improve.emptyDesc')}
      />
    )
  }

  return (
    <div className="space-y-8">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}
      {notice && <Alert tone="success" onClose={() => setNotice(null)}>{notice}</Alert>}

      <MethodNote />

      {/* ---------------- Tableau comparatif ---------------- */}
      <Panel>
        <PanelHeader
          aside={
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-subtle">
                {t('improve.selectedCount', { count: checked.length })}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={checked.length < 2 || comparing}
                onClick={compare}
              >
                <BarChart3 size={14} /> {t('improve.compareSelection')}
              </Button>
            </div>
          }
        >
          {t('improve.trainedModels')}
        </PanelHeader>

        <PanelBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="text-left text-subtle border-b border-border">
                  <th className="py-2 px-3 w-9" />
                  <th className="py-2 px-3 font-medium">{t('improve.colModel')}</th>
                  <th className="py-2 px-3 font-medium">{t('improve.colTuning')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('improve.colFolds')}</th>
                  {metricKeys.map((key) => (
                    <th key={key} className="py-2 px-3 font-medium text-right whitespace-nowrap">
                      {metricShort(key)}
                      <span className="block text-[10px] font-normal text-subtle">
                        {HIGHER_IS_BETTER[key] ? t('higherBetter') : t('lowerBetter')}
                      </span>
                    </th>
                  ))}
                  {icKeys.map((key) => (
                    <th key={key} className="py-2 px-3 font-medium text-right whitespace-nowrap">
                      {key.toUpperCase()}
                      <span className="block text-[10px] font-normal text-subtle">{t('lowerBetter')}</span>
                    </th>
                  ))}
                  <th className="py-2 px-3 w-10" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const key = row.run_id || 'baseline'
                  const selectable = !!row.run_id
                  return (
                    <tr
                      key={key}
                      className={cn(
                        'border-b border-border last:border-0 transition-colors duration-token',
                        row.is_baseline ? 'bg-surface-2' : 'hover:bg-surface-2',
                        row.run_id && row.run_id === activeRunId && 'bg-accent-weak',
                      )}
                    >
                      <td className="py-2 px-3">
                        {selectable && (
                          <input
                            type="checkbox"
                            aria-label={t('improve.selectAria', { label: row.label })}
                            checked={checked.includes(row.run_id)}
                            onChange={() => toggle(row.run_id)}
                            className="accent-[var(--accent)] cursor-pointer"
                          />
                        )}
                      </td>

                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          {selectable ? (
                            <button
                              type="button"
                              onClick={() => onSelectRun?.(row.run_id)}
                              className="text-fg font-medium hover:text-accent transition-colors duration-token text-left"
                            >
                              {row.label}
                            </button>
                          ) : (
                            <span className="text-fg font-medium">{row.label}</span>
                          )}
                          {row.is_baseline && <Badge tone="neutral">{t('improve.badgeReference')}</Badge>}
                          {row.is_tuned && <Badge tone="info">{t('improve.badgeTuned')}</Badge>}
                          {row.is_frozen && (
                            <Badge tone="warning">
                              <Snowflake size={11} className="inline -mt-px mr-0.5" />{t('improve.badgeFrozen')}
                            </Badge>
                          )}
                        </div>
                      </td>

                      <td className="py-2 px-3 text-muted font-mono text-[11.5px]">{presetLabel(row.preset) || t('na')}</td>
                      <td className="py-2 px-3 text-right text-muted font-mono tabular-nums">{row.cv_folds ?? t('na')}</td>

                      {metricKeys.map((mk) => (
                        <MetricCell
                          key={mk}
                          metric={row.validation_metrics?.[mk]}
                          isBest={isBest(row.validation_metrics?.[mk]?.mean, bestByKey[mk])}
                        />
                      ))}

                      {icKeys.map((ik) => (
                        <MetricCell
                          key={ik}
                          metric={row.information_criteria?.[ik] !== undefined
                            ? { mean: row.information_criteria[ik] } : undefined}
                          isBest={isBest(row.information_criteria?.[ik], bestByKey[ik])}
                          digits={1}
                        />
                      ))}

                      <td className="py-2 px-3 text-right">
                        {selectable && (
                          <button
                            type="button"
                            onClick={() => setToDelete(row)}
                            aria-label={t('improve.deleteAria', { label: row.label })}
                            className="text-subtle hover:text-danger transition-colors duration-token p-1 rounded-token
                                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-3 border-t border-border text-[12px] text-muted leading-relaxed">
            {baselineNote || t('improve.tableFooterDefault')}
          </div>
        </PanelBody>
      </Panel>

      {/* ---------------- Vue comparative ---------------- */}
      {comparing && <Skeleton height={280} />}
      {comparison && !comparing && (
        <ComparisonView
          comparison={comparison}
          onEvaluateBest={onGoToDiagnostics}
        />
      )}

      {/* ---------------- Réglage des hyperparamètres ---------------- */}
      <TuningCard
        models={models}
        onTuned={async (res) => {
          setNotice(res.message_fr)
          setComparison(null)
          await onRunsChanged?.(res.run)
        }}
      />

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t('improve.deleteTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>{t('improve.cancel')}</Button>
            <Button variant="danger" onClick={confirmDelete}>{t('improve.delete')}</Button>
          </>
        }
      >
        <p className="text-[13px] text-muted leading-relaxed">
          {t('improve.deleteBody', { label: toDelete?.label })}
          {toDelete?.is_frozen && t('improve.deleteBodyFrozen')}
          {t('improve.deleteBodyEnd')}
        </p>
      </Modal>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Vue comparative — une barre par modèle, un graphique par métrique
--------------------------------------------------------------------------- */

function ComparisonView({ comparison, onEvaluateBest }) {
  const { t } = useTranslation('modeling')
  const theme = useRechartsTheme()
  const { columns = [], rows = [], best = {}, warnings = [] } = comparison

  /* Le meilleur modèle non-référence, non figé : celui qu'on proposera d'évaluer. */
  const champion = useMemo(() => {
    const counts = new Map()
    for (const col of columns) {
      const winner = best[col.key]
      if (!winner || winner.is_baseline || !winner.run_id) continue
      counts.set(winner.run_id, (counts.get(winner.run_id) || 0) + 1)
    }
    let bestId = null
    let bestCount = 0
    for (const [runId, count] of counts) {
      if (count > bestCount) { bestId = runId; bestCount = count }
    }
    return rows.find((r) => r.run_id === bestId) || null
  }, [columns, best, rows])

  return (
    <Panel>
      <PanelHeader
        aside={
          champion && !champion.is_frozen && (
            <Button size="sm" variant="secondary" onClick={() => onEvaluateBest?.(champion.run_id)}>
              <Snowflake size={14} /> {t('improve.evaluateBest')}
            </Button>
          )
        }
      >
        {t('improve.comparisonTitle')}
      </PanelHeader>

      <PanelBody className="space-y-6">
        {warnings.map((w, i) => (
          <Alert key={i} tone="warning">{w}</Alert>
        ))}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {columns.map((col) => {
            const data = rows
              .map((row) => ({
                name: shortLabel(row.label) + (row.is_baseline ? t('improve.refSuffix') : ''),
                value: col.key in (row.information_criteria || {})
                  ? row.information_criteria[col.key]
                  : row.validation_metrics?.[col.key]?.mean,
                std: row.validation_metrics?.[col.key]?.std,
              }))
              .filter((d) => d.value !== null && d.value !== undefined && Number.isFinite(Number(d.value)))
            if (data.length === 0) return null

            return (
              <div key={col.key} className="rounded-token-md border border-border bg-surface p-4">
                <div className="flex items-baseline justify-between gap-3 mb-1">
                  <h4 className="text-[13px] font-semibold text-fg">{col.label_fr}</h4>
                  <span className="text-[10.5px] text-subtle whitespace-nowrap">
                    {col.higher_is_better ? t('higherBetter') : t('lowerBetter')}
                  </span>
                </div>
                {best[col.key] && (
                  <p className="text-[11.5px] text-muted mb-3 flex items-center gap-1.5">
                    <Trophy size={12} className="text-accent shrink-0" />
                    {t('improve.bestValue', {
                      value: fmtNum(best[col.key].value),
                      label: best[col.key].label,
                      ref: best[col.key].is_baseline ? t('improve.bestValueRef') : '',
                    })}
                  </p>
                )}
                <div style={{ height: 200 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 4 }}>
                      <CartesianGrid stroke={theme.grid.stroke} vertical={false} />
                      <XAxis dataKey="name" interval={0} height={46} angle={-18} textAnchor="end"
                             tick={{ ...theme.xAxis.tick, fontSize: 10 }} axisLine={theme.xAxis.axisLine} tickLine={false} />
                      <YAxis tick={theme.yAxis.tick} axisLine={false} tickLine={false} width={54}
                             tickFormatter={(v) => fmtNum(v, 3)} />
                      <Tooltip cursor={{ fill: theme.cursorFill }}
                               content={<ChartTooltip formatter={(v) => fmtNum(v)} />} />
                      <Bar dataKey="value" name={col.label_fr} radius={[3, 3, 0, 0]} isAnimationActive>
                        {data.map((d, i) => (
                          <Cell key={d.name} fill={seriesColor(i)} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )
          })}
        </div>

        <p className="text-[12px] text-muted leading-relaxed border-t border-border pt-4">
          {comparison.note_fr}
        </p>
      </PanelBody>
    </Panel>
  )
}

/* ---------------------------------------------------------------------------
   Carte de réglage des hyperparamètres
--------------------------------------------------------------------------- */

function TuningCard({ models = [], onTuned }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()

  const tunable = useMemo(
    () => models.filter((m) => m.available && m.engine === 'sklearn'
      && Object.keys(m.hyperparams?.schema || {}).length > 0),
    [models],
  )

  const [modelId, setModelId] = useState('')
  const [search, setSearch] = useState('random')
  const [nIter, setNIter] = useState(20)
  const [cvFolds, setCvFolds] = useState(5)
  const [estimate, setEstimate] = useState(null)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState(null)
  const [trialsOpen, setTrialsOpen] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (tunable.length > 0 && !tunable.some((m) => m.id === modelId)) setModelId(tunable[0].id)
  }, [tunable, modelId])

  /* Le coût est annoncé avant de lancer : c'est la promesse de l'étape. */
  useEffect(() => {
    if (!sessionId || !modelId) return
    let cancelled = false
    setEstimate(null)
    api.modeling.tuneEstimate(sessionId, modelId, { search, nIter, cvFolds })
      .then((res) => { if (!cancelled) setEstimate(res) })
      .catch(() => { if (!cancelled) setEstimate(null) })
    return () => { cancelled = true }
  }, [sessionId, modelId, search, nIter, cvFolds])

  if (tunable.length === 0) {
    return (
      <Panel>
        <PanelHeader>{t('improve.tuning.title')}</PanelHeader>
        <PanelBody>
          <p className="text-[13px] text-muted leading-relaxed">
            {t('improve.tuning.noneTunable')}
          </p>
        </PanelBody>
      </Panel>
    )
  }

  const launch = async () => {
    setRunning(true)
    setError(null)
    setResult(null)
    try {
      const res = await api.modeling.tune(sessionId, modelId, { search, nIter, cvFolds })
      setResult(res)
      await onTuned?.(res)
    } catch (e) {
      setError(e.message || t('improve.tuning.searchFailed'))
    } finally {
      setRunning(false)
    }
  }

  return (
    <Panel>
      <PanelHeader
        aside={
          <InfoPopover ariaLabel={t('improve.tuning.infoAria')}>
            <p className="mb-2">
              {t('improve.tuning.infoRandomPrefix')}<strong>{t('improve.tuning.infoRandomBold')}</strong>{t('improve.tuning.infoRandomSuffix')}
            </p>
            <p>
              {t('improve.tuning.infoGridPrefix')}<strong>{t('improve.tuning.infoGridBold')}</strong>{t('improve.tuning.infoGridSuffix')}
            </p>
          </InfoPopover>
        }
      >
        {t('improve.tuning.title')}
      </PanelHeader>

      <PanelBody className="space-y-5">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <Label htmlFor="tune-model">{t('improve.tuning.modelLabel')}</Label>
            <Select id="tune-model" value={modelId} onChange={(e) => setModelId(e.target.value)}>
              {tunable.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </Select>
          </div>

          <div>
            <Label htmlFor="tune-search" hint={t('improve.tuning.searchHint')}>{t('improve.tuning.searchLabel')}</Label>
            <Select id="tune-search" value={search} onChange={(e) => setSearch(e.target.value)}>
              <option value="random">{t('improve.tuning.searchRandom')}</option>
              <option value="grid">{t('improve.tuning.searchGrid')}</option>
            </Select>
          </div>

          <div>
            <Label htmlFor="tune-iter">{t('improve.tuning.iterLabel')}</Label>
            <Select
              id="tune-iter"
              value={String(nIter)}
              disabled={search === 'grid'}
              onChange={(e) => setNIter(Number(e.target.value))}
            >
              {[10, 15, 20, 30, 40].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </div>

          <div>
            <Label htmlFor="tune-folds">{t('improve.tuning.foldsLabel')}</Label>
            <Select id="tune-folds" value={String(cvFolds)} onChange={(e) => setCvFolds(Number(e.target.value))}>
              {[3, 4, 5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </div>
        </div>

        {estimate && (
          <Alert tone={estimate.available ? 'neutral' : 'warning'}>
            {estimate.message_fr}
            {estimate.available && estimate.estimated_seconds
              ? t('improve.tuning.estimatedDuration', { duration: formatDuration(estimate.estimated_seconds) })
              : null}
          </Alert>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={launch} disabled={running || !estimate?.available}>
            <SlidersHorizontal size={15} />
            {running ? t('improve.tuning.running') : t('improve.tuning.launch')}
          </Button>
          {running && (
            <span className="text-[12px] text-muted">
              {t('improve.tuning.runningNote')}
            </span>
          )}
        </div>

        {running && <Skeleton height={80} />}

        {result && !running && (
          <div className="space-y-4 border-t border-border pt-5">
            <Alert tone="success">{result.message_fr}</Alert>

            <div>
              <h4 className="text-[13px] font-semibold text-fg mb-2">{t('improve.tuning.keptSettings')}</h4>
              <div className="flex flex-wrap gap-2">
                {Object.entries(result.best_params).map(([k, v]) => (
                  <span key={k}
                        className="rounded-token border border-border bg-surface-2 px-2.5 py-1 text-[12px] font-mono text-fg">
                    {k} = {String(v)}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTrialsOpen((v) => !v)}
              className="text-[12.5px] text-accent hover:underline focus-visible:outline-none
                         focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-token"
            >
              {(trialsOpen ? t('improve.tuning.hide') : t('improve.tuning.show'))}{t('improve.tuning.trialsToggle', { count: result.trials.length })}
            </button>

            {trialsOpen && (
              <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-token-md border border-border">
                <table className="w-full text-[12.5px] border-collapse">
                  <thead className="sticky top-0 bg-surface-2">
                    <tr className="text-left text-subtle border-b border-border">
                      <th className="py-1.5 px-3 font-medium">{t('improve.tuning.trialNum')}</th>
                      <th className="py-1.5 px-3 font-medium">{t('improve.tuning.trialParams')}</th>
                      <th className="py-1.5 px-3 font-medium text-right">
                        {result.scoring_label_fr}
                      </th>
                      <th className="py-1.5 px-3 font-medium text-right">{t('improve.tuning.trialStd')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.trials.map((trial, i) => (
                      <tr key={i} className="border-b border-border last:border-0">
                        <td className="py-1.5 px-3 text-subtle font-mono">{i + 1}</td>
                        <td className="py-1.5 px-3 font-mono text-[11.5px] text-fg">
                          {Object.entries(trial.params).map(([k, v]) => `${k} = ${v}`).join(' · ')}
                        </td>
                        <td className={cn('py-1.5 px-3 text-right font-mono tabular-nums',
                          i === 0 ? 'text-fg font-semibold' : 'text-muted')}>
                          {fmtNum(trial.score)}
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono tabular-nums text-subtle">
                          {fmtNum(trial.score_std, 3)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}

/* ---------------------------------------------------------------------------
   Petits éléments partagés
--------------------------------------------------------------------------- */

function MethodNote() {
  const { t } = useTranslation('modeling')
  const rules = t('improve.rules', { returnObjects: true })
  return (
    <div className="rounded-token-md border border-border bg-surface-2 px-4 py-3">
      <div className="flex items-start gap-2.5">
        <Info size={15} className="text-subtle shrink-0 mt-0.5" aria-hidden="true" />
        <ul className="space-y-1 text-[12.5px] text-muted leading-relaxed">
          {(Array.isArray(rules) ? rules : []).map((rule) => <li key={rule}>{rule}</li>)}
        </ul>
      </div>
    </div>
  )
}

function MetricCell({ metric, isBest, digits = 4 }) {
  if (!metric || metric.mean === null || metric.mean === undefined) {
    return <td className="py-2 px-3 text-right font-mono text-subtle">{i18n.t('modeling:na')}</td>
  }
  return (
    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
      <span className={cn('text-fg', isBest && 'underline decoration-[var(--accent)] decoration-2 underline-offset-4')}>
        {fmtNum(metric.mean, digits)}
      </span>
      {metric.std !== undefined && metric.std !== null && (
        <span className="text-subtle text-[11px]"> ± {fmtNum(metric.std, 2)}</span>
      )}
    </td>
  )
}

/* Sens de lecture des métriques, aligné sur METRIC_HIGHER_IS_BETTER du backend
   (ml_compare.py). Le tableau souligne localement la meilleure valeur ; la vue
   comparative, elle, reprend le verdict calculé côté serveur. */
const HIGHER_IS_BETTER = {
  r2: true, auc: true, auc_pr: true, f1: true, f1_macro: true,
  balanced_accuracy: true, accuracy: true,
  rmse: false, mae: false, brier: false, log_loss: false, deviance: false, pinball: false,
}

const metricShort = (key) =>
  i18n.t(`modeling:metricShort.${key}`, { defaultValue: (key || '').toUpperCase() })

function isBest(value, best) {
  if (value === null || value === undefined || best === null || best === undefined) return false
  return Math.abs(Number(value) - Number(best)) < 1e-12
}

function fmtNum(v, digits = 4) {
  if (v === null || v === undefined) return i18n.t('modeling:na')
  const n = Number(v)
  if (!Number.isFinite(n)) return i18n.t('modeling:na')
  if (n === 0) return '0'
  if (Math.abs(n) >= 1000) return n.toFixed(0)
  // toPrecision garde les zéros de fin (0,5200) : on les retire sans toucher aux entiers.
  const text = n.toPrecision(digits)
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text
}

function shortLabel(label = '') {
  const clean = String(label).replace(/\s*\(.*?\)\s*/g, ' ').trim()
  return clean.length > 22 ? `${clean.slice(0, 21)}…` : clean
}

function formatDuration(seconds) {
  const s = Number(seconds)
  if (!Number.isFinite(s)) return i18n.t('modeling:improve.duration.instant')
  if (s < 60) return i18n.t('modeling:improve.duration.seconds', { n: Math.max(1, Math.round(s)) })
  const minutes = Math.round(s / 60)
  return minutes <= 1
    ? i18n.t('modeling:improve.duration.oneMinute')
    : i18n.t('modeling:improve.duration.minutes', { n: minutes })
}
