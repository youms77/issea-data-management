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
import { seriesColor } from '../../lib/seriesColors.js'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

/* Trois règles de méthode, rappelées discrètement (principe UX 11). */
const METHOD_RULES = [
  "Modifiez une chose à la fois : c'est le seul moyen de savoir d'où vient un gain.",
  "La comparaison se fait sur la validation. Le jeu de test ne sert qu'une fois, à la toute fin.",
  "Un modèle simple bien réglé bat souvent un modèle complexe mal réglé.",
]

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
      setError(e.message || 'La comparaison a échoué.')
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
      setError(e.message || 'La suppression a échoué.')
    }
  }

  if (runs.length === 0) {
    return (
      <Empty
        icon={GitCompare}
        title="Aucun modèle à comparer"
        description="Entraînez au moins un modèle à l'étape « Entraînement ». Chaque entraînement vient s'ajouter ici, avec son modèle de référence, et vous pourrez alors les mettre côte à côte."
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
                {checked.length} sélectionné(s)
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={checked.length < 2 || comparing}
                onClick={compare}
              >
                <BarChart3 size={14} /> Comparer la sélection
              </Button>
            </div>
          }
        >
          Modèles entraînés
        </PanelHeader>

        <PanelBody className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="text-left text-subtle border-b border-border">
                  <th className="py-2 px-3 w-9" />
                  <th className="py-2 px-3 font-medium">Modèle</th>
                  <th className="py-2 px-3 font-medium">Réglage</th>
                  <th className="py-2 px-3 font-medium text-right">Blocs</th>
                  {metricKeys.map((key) => (
                    <th key={key} className="py-2 px-3 font-medium text-right whitespace-nowrap">
                      {METRIC_SHORT[key] || key.toUpperCase()}
                      <span className="block text-[10px] font-normal text-subtle">
                        {HIGHER_IS_BETTER[key] ? 'plus haut = mieux' : 'plus bas = mieux'}
                      </span>
                    </th>
                  ))}
                  {icKeys.map((key) => (
                    <th key={key} className="py-2 px-3 font-medium text-right whitespace-nowrap">
                      {key.toUpperCase()}
                      <span className="block text-[10px] font-normal text-subtle">plus bas = mieux</span>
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
                            aria-label={`Sélectionner ${row.label}`}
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
                          {row.is_baseline && <Badge tone="neutral">référence</Badge>}
                          {row.is_tuned && <Badge tone="info">réglé</Badge>}
                          {row.is_frozen && (
                            <Badge tone="warning">
                              <Snowflake size={11} className="inline -mt-px mr-0.5" />figé
                            </Badge>
                          )}
                        </div>
                      </td>

                      <td className="py-2 px-3 text-muted font-mono text-[11.5px]">{row.preset || 'n. d.'}</td>
                      <td className="py-2 px-3 text-right text-muted font-mono tabular-nums">{row.cv_folds ?? 'n. d.'}</td>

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
                            aria-label={`Supprimer ${row.label}`}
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
            {baselineNote || "Les valeurs sont des moyennes de validation croisée, suivies de l'écart-type entre blocs."}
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
        title="Supprimer ce modèle ?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>Annuler</Button>
            <Button variant="danger" onClick={confirmDelete}>Supprimer</Button>
          </>
        }
      >
        <p className="text-[13px] text-muted leading-relaxed">
          « {toDelete?.label} » sera retiré de la liste des modèles entraînés de cette session.
          {toDelete?.is_frozen && " Ce modèle a déjà été évalué sur le jeu de test : le supprimer efface aussi ce résultat."}
          {' '}Cette action est définitive, mais vous pouvez réentraîner le même modèle à tout moment.
        </p>
      </Modal>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Vue comparative — une barre par modèle, un graphique par métrique
--------------------------------------------------------------------------- */

function ComparisonView({ comparison, onEvaluateBest }) {
  const t = useRechartsTheme()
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
              <Snowflake size={14} /> Évaluer le meilleur sur le jeu de test
            </Button>
          )
        }
      >
        Comparaison de la sélection
      </PanelHeader>

      <PanelBody className="space-y-6">
        {warnings.map((w, i) => (
          <Alert key={i} tone="warning">{w}</Alert>
        ))}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {columns.map((col) => {
            const data = rows
              .map((row) => ({
                name: shortLabel(row.label) + (row.is_baseline ? ' (réf.)' : ''),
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
                    {col.higher_is_better ? 'plus haut = mieux' : 'plus bas = mieux'}
                  </span>
                </div>
                {best[col.key] && (
                  <p className="text-[11.5px] text-muted mb-3 flex items-center gap-1.5">
                    <Trophy size={12} className="text-accent shrink-0" />
                    Meilleure valeur : {fmtNum(best[col.key].value)} ({best[col.key].label}
                    {best[col.key].is_baseline ? ', la référence' : ''})
                  </p>
                )}
                <div style={{ height: 200 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 4, right: 8, bottom: 4, left: 4 }}>
                      <CartesianGrid stroke={t.grid.stroke} vertical={false} />
                      <XAxis dataKey="name" interval={0} height={46} angle={-18} textAnchor="end"
                             tick={{ ...t.xAxis.tick, fontSize: 10 }} axisLine={t.xAxis.axisLine} tickLine={false} />
                      <YAxis tick={t.yAxis.tick} axisLine={false} tickLine={false} width={54}
                             tickFormatter={(v) => fmtNum(v, 3)} />
                      <Tooltip cursor={{ fill: t.cursorFill }}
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
        <PanelHeader>Régler les hyperparamètres</PanelHeader>
        <PanelBody>
          <p className="text-[13px] text-muted leading-relaxed">
            Aucun modèle de cette famille n'a d'hyperparamètre à régler par validation croisée.
            Les modèles économétriques estiment leurs coefficients par maximum de vraisemblance :
            il n'y a rien à optimiser, seulement à comparer.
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
      setError(e.message || 'La recherche a échoué.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <Panel>
      <PanelHeader
        aside={
          <InfoPopover ariaLabel="Pourquoi la recherche aléatoire ?">
            <p className="mb-2">
              La <strong>recherche aléatoire</strong> tire au sort des combinaisons dans l'espace des
              réglages. Elle est recommandée : à budget de calcul égal, elle explore bien plus de
              valeurs différentes pour chaque paramètre que la grille exhaustive, qui gaspille ses
              essais sur des paramètres sans influence.
            </p>
            <p>
              La <strong>recherche exhaustive</strong> teste toutes les combinaisons d'une grille.
              Elle n'est raisonnable qu'avec un ou deux paramètres à faire varier.
            </p>
          </InfoPopover>
        }
      >
        Régler les hyperparamètres
      </PanelHeader>

      <PanelBody className="space-y-5">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <Label htmlFor="tune-model">Modèle à régler</Label>
            <Select id="tune-model" value={modelId} onChange={(e) => setModelId(e.target.value)}>
              {tunable.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </Select>
          </div>

          <div>
            <Label htmlFor="tune-search" hint="L'aléatoire est recommandé">Type de recherche</Label>
            <Select id="tune-search" value={search} onChange={(e) => setSearch(e.target.value)}>
              <option value="random">Aléatoire (recommandé)</option>
              <option value="grid">Exhaustive (grille)</option>
            </Select>
          </div>

          <div>
            <Label htmlFor="tune-iter">Nombre d'essais</Label>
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
            <Label htmlFor="tune-folds">Blocs de validation</Label>
            <Select id="tune-folds" value={String(cvFolds)} onChange={(e) => setCvFolds(Number(e.target.value))}>
              {[3, 4, 5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </div>
        </div>

        {estimate && (
          <Alert tone={estimate.available ? 'neutral' : 'warning'}>
            {estimate.message_fr}
            {estimate.available && estimate.estimated_seconds ? (
              <> Durée estimée : environ {formatDuration(estimate.estimated_seconds)}.</>
            ) : null}
          </Alert>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={launch} disabled={running || !estimate?.available}>
            <SlidersHorizontal size={15} />
            {running ? 'Recherche en cours…' : 'Lancer la recherche'}
          </Button>
          {running && (
            <span className="text-[12px] text-muted">
              Chaque combinaison est validée sur le jeu d'entraînement. Le jeu de test reste intact.
            </span>
          )}
        </div>

        {running && <Skeleton height={80} />}

        {result && !running && (
          <div className="space-y-4 border-t border-border pt-5">
            <Alert tone="success">{result.message_fr}</Alert>

            <div>
              <h4 className="text-[13px] font-semibold text-fg mb-2">Réglages retenus</h4>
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
              {trialsOpen ? 'Masquer' : 'Afficher'} le détail des {result.trials.length} essais
            </button>

            {trialsOpen && (
              <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-token-md border border-border">
                <table className="w-full text-[12.5px] border-collapse">
                  <thead className="sticky top-0 bg-surface-2">
                    <tr className="text-left text-subtle border-b border-border">
                      <th className="py-1.5 px-3 font-medium">#</th>
                      <th className="py-1.5 px-3 font-medium">Réglages essayés</th>
                      <th className="py-1.5 px-3 font-medium text-right">
                        {result.scoring_label_fr}
                      </th>
                      <th className="py-1.5 px-3 font-medium text-right">Écart-type</th>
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
  return (
    <div className="rounded-token-md border border-border bg-surface-2 px-4 py-3">
      <div className="flex items-start gap-2.5">
        <Info size={15} className="text-subtle shrink-0 mt-0.5" aria-hidden="true" />
        <ul className="space-y-1 text-[12.5px] text-muted leading-relaxed">
          {METHOD_RULES.map((rule) => <li key={rule}>{rule}</li>)}
        </ul>
      </div>
    </div>
  )
}

function MetricCell({ metric, isBest, digits = 4 }) {
  if (!metric || metric.mean === null || metric.mean === undefined) {
    return <td className="py-2 px-3 text-right font-mono text-subtle">n. d.</td>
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

const METRIC_SHORT = {
  rmse: 'RMSE', mae: 'MAE', r2: 'R²',
  auc: 'AUC', auc_pr: 'AUC-PR', f1: 'F1', f1_macro: 'F1 macro',
  balanced_accuracy: 'Bal. acc.', accuracy: 'Accuracy',
  brier: 'Brier', log_loss: 'Log-loss', deviance: 'Déviance', pinball: 'Pinball',
}

function isBest(value, best) {
  if (value === null || value === undefined || best === null || best === undefined) return false
  return Math.abs(Number(value) - Number(best)) < 1e-12
}

function fmtNum(v, digits = 4) {
  if (v === null || v === undefined) return 'n. d.'
  const n = Number(v)
  if (!Number.isFinite(n)) return 'n. d.'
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
  if (!Number.isFinite(s)) return 'quelques instants'
  if (s < 60) return `${Math.max(1, Math.round(s))} secondes`
  const minutes = Math.round(s / 60)
  return minutes <= 1 ? 'une minute' : `${minutes} minutes`
}
