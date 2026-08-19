/* =============================================================================
   UnsupervisedWorkflow — parcours du module Non supervisé
   -----------------------------------------------------------------------------
   Cinq étapes au lieu de huit : sans variable cible, il n'y a ni séparation
   train/test à protéger, ni prédiction à produire, ni modèle à figer. Ce que
   l'on fait ici décrit les données dont on dispose ; on ne généralise rien.

     1. Variables         — que met-on dans la distance ?
     2. Méthode           — quel algorithme, avec quelles conditions d'emploi ?
     3. Vérifications     — ce qui va fausser le résultat, dit avant de calculer
     4. Réglages & calcul — le nombre de groupes se choisit, il ne se devine pas
     5. Résultats & export

   L'étape 4 embarque les deux aides au réglage prévues par le plan : courbe du
   coude et silhouette (k-moyennes, CAH, mélange gaussien), courbe des
   k-distances (DBSCAN). Elles ne décident pas à la place de l'utilisateur :
   elles donnent un ordre de grandeur, et le disent.
   ========================================================================== */

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, Boxes, Download, ListChecks, Play, SlidersHorizontal, Check, X, AlertTriangle,
} from 'lucide-react'
import {
  CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  Alert, Badge, Button, Card, CardBody, Empty, Input, Label, Panel, PanelBody, PanelHeader,
  Section, Select, Skeleton, cn,
} from '../ui.jsx'
import { ChartTooltip, useRechartsTheme } from '../charts/RechartsTheme.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

import StepNav from './StepNav.jsx'
import ModelPicker from './ModelPicker.jsx'
import UnsupervisedResults, { num } from './UnsupervisedResults.jsx'

const STEPS = [
  { id: 'variables', label: 'Variables à analyser', icon: SlidersHorizontal, available: true },
  { id: 'model', label: 'Choix de la méthode', icon: Boxes, available: true },
  { id: 'prechecks', label: 'Vérifications préalables', icon: ListChecks, available: true },
  { id: 'run', label: 'Réglages & calcul', icon: Play, available: true },
  { id: 'results', label: 'Résultats & export', icon: Activity, available: true },
]

export default function UnsupervisedWorkflow({ models = [], submoduleId = 'clustering' }) {
  const { sessionId, loaded } = useData()

  const [step, setStep] = useState('variables')
  const [variables, setVariables] = useState([])
  const [selected, setSelected] = useState([])
  const [modelId, setModelId] = useState(null)
  const [params, setParams] = useState({})
  const [prechecks, setPrechecks] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  const model = models.find((m) => m.id === modelId) || null

  /* Variables disponibles (même source que la page Multivariée). */
  useEffect(() => {
    if (!loaded || !sessionId) return
    let cancelled = false
    api.multivariateVariables(sessionId)
      .then((res) => { if (!cancelled) setVariables(res.variables || []) })
      .catch(() => { if (!cancelled) setVariables([]) })
    return () => { cancelled = true }
  }, [sessionId, loaded])

  /* Changer de famille remet la méthode à zéro : les réglages n'ont rien à voir. */
  useEffect(() => {
    if (models.length > 0 && !models.some((m) => m.id === modelId)) {
      setModelId(models[0]?.id || null)
    }
  }, [models, modelId])

  /* Chaque changement de méthode repart des préréglages « équilibré » du registre. */
  useEffect(() => {
    if (!model) return
    setParams({ ...(model.hyperparams?.presets?.equilibre || {}) })
    setPrechecks(null)
  }, [model?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  /* Un résultat n'appartient qu'à sa famille : un partitionnement ne se lit pas
   * sous l'onglet « Détection d'anomalies ». La session n'en garde qu'un seul,
   * on ne l'affiche donc que s'il correspond à la famille active. */
  const expectedKind = submoduleId === 'anomaly' ? 'anomaly' : 'clustering'

  /* Retrouver le dernier résultat de la session après un aller-retour. */
  useEffect(() => {
    if (!sessionId) return
    let cancelled = false
    api.modeling.unsupervised.result(sessionId)
      .then((res) => {
        if (!cancelled && res.result?.kind === expectedKind) setResult(res.result)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [sessionId, expectedKind])

  /* Changer de famille remet le parcours au choix de la méthode et retire le
   * résultat de l'autre famille : les variables retenues, elles, restent. */
  useEffect(() => {
    setResult((prev) => (prev && prev.kind !== expectedKind ? null : prev))
    setPrechecks(null)
    setStep((prev) => (prev === 'variables' ? prev : 'model'))
  }, [expectedKind])

  const runPrechecks = useCallback(async () => {
    if (!sessionId || !modelId || selected.length < 2) return
    setError(null)
    setPrechecks('loading')
    try {
      setPrechecks(await api.modeling.unsupervised.prechecks(sessionId, modelId, selected))
    } catch (e) {
      setPrechecks(null)
      setError(e.message || 'Les vérifications ont échoué.')
    }
  }, [sessionId, modelId, selected])

  useEffect(() => {
    if (step === 'prechecks') runPrechecks()
  }, [step, runPrechecks])

  const steps = useMemo(() => STEPS.map((s) => ({
    ...s,
    done: s.id === 'variables' ? selected.length >= 2
      : s.id === 'model' ? !!modelId
        : s.id === 'prechecks' ? !!prechecks && prechecks !== 'loading'
          : s.id === 'run' ? !!result
            : false,
  })), [selected, modelId, prechecks, result])

  if (!loaded) {
    return (
      <Empty
        icon={SlidersHorizontal}
        title="Aucun jeu de données en session"
        description="Passez par le module Prétraitement pour charger un fichier, puis revenez ici."
      />
    )
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8">
      <StepNav steps={steps} current={step} onChange={setStep} />

      <div className="min-w-0 space-y-6">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        {step === 'variables' && (
          <Section eyebrow="Étape 1" title="Choisir les variables."
            subtitle="Ce sont elles, et elles seules, qui définissent la ressemblance entre deux observations. Une variable ajoutée sans raison brouille les groupes autant qu'une variable oubliée les fait manquer.">
            <VariablePicker
              variables={variables}
              selected={selected}
              onChange={setSelected}
              onNext={() => setStep('model')}
            />
          </Section>
        )}

        {step === 'model' && (
          <Section eyebrow="Étape 2" title="Choisir la méthode."
            subtitle="Chaque méthode voit les groupes à sa manière, et se trompe à sa manière. Ses conditions d'emploi sont rappelées dès la sélection.">
            <ModelPicker models={models} selectedModelId={modelId} onSelect={setModelId} />
          </Section>
        )}

        {step === 'prechecks' && (
          <Section eyebrow="Étape 3" title="Vérifications préalables."
            subtitle="Quelques contrôles sur les variables retenues, avant de lancer le calcul.">
            <PrechecksList state={prechecks} onRetry={runPrechecks} nSelected={selected.length} />
          </Section>
        )}

        {step === 'run' && (
          <Section eyebrow="Étape 4" title="Régler et lancer."
            subtitle={expectedKind === 'anomaly'
              ? "La part d'anomalies n'est pas découverte par l'algorithme : c'est vous qui l'annoncez, et elle fixe le seuil de signalement."
              : "Le nombre de groupes n'est pas découvert par l'algorithme : c'est vous qui le fixez. Les courbes ci-dessous servent à le choisir sur des arguments."}>
            <RunPanel
              model={model}
              features={selected}
              params={params}
              onParams={setParams}
              submoduleId={submoduleId}
              onDone={(res) => { setResult(res); setStep('results') }}
              onError={setError}
            />
          </Section>
        )}

        {step === 'results' && (
          <Section eyebrow="Étape 5" title="Lire les résultats."
            subtitle={expectedKind === 'anomaly'
              ? "Une observation signalée n'est pas forcément une erreur : c'est une observation atypique, à examiner avant d'en tirer une conclusion."
              : 'Les groupes ne valent que par ce qui les distingue : lisez les profils avant de leur donner un nom.'}>
            {result ? (
              <div className="space-y-8">
                <ResultHeader result={result} sessionId={sessionId} />
                <UnsupervisedResults result={result} />
              </div>
            ) : (
              <Empty
                icon={Activity}
                title="Aucun résultat pour l'instant"
                description="Choisissez vos variables et votre méthode, puis lancez le calcul à l'étape « Réglages & calcul »."
              />
            )}
          </Section>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Étape 1 — sélection des variables
--------------------------------------------------------------------------- */

function VariablePicker({ variables, selected, onChange, onNext }) {
  const [filter, setFilter] = useState('')

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return variables.filter((v) => !q || v.name.toLowerCase().includes(q))
  }, [variables, filter])

  const numeric = shown.filter((v) => v.type === 'quantitative' || v.type === 'numeric')
  const other = shown.filter((v) => !numeric.includes(v))

  const toggle = (name) => {
    onChange(selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name])
  }

  if (variables.length === 0) return <Skeleton height={220} />

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader aside={
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-subtle">{selected.length} retenue(s)</span>
            <Button size="sm" variant="ghost" onClick={() => onChange(numeric.map((v) => v.name))}>
              Toutes les numériques
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onChange([])}>Vider</Button>
          </div>
        }>
          Variables disponibles
        </PanelHeader>
        <PanelBody className="space-y-4">
          <Input
            placeholder="Filtrer les variables…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filtrer les variables"
          />

          <VariableGroup title="Numériques" hint="mesurées sur une échelle : entrent directement dans la distance"
                         list={numeric} selected={selected} onToggle={toggle} />
          {other.length > 0 && (
            <VariableGroup title="Qualitatives"
                           hint="transformées en indicatrices : chaque modalité devient une colonne"
                           list={other} selected={selected} onToggle={toggle} />
          )}
        </PanelBody>
      </Panel>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onNext} disabled={selected.length < 2}>Continuer</Button>
        {selected.length < 2 && (
          <span className="text-[12.5px] text-muted">
            Retenez au moins deux variables : avec une seule, un simple découpage en classes suffit.
          </span>
        )}
      </div>

      <p className="text-[12.5px] text-muted leading-relaxed">
        Les variables numériques sont standardisées automatiquement avant le calcul des distances,
        sans quoi celle qui s'étend sur la plus grande plage déciderait seule des groupes. Évitez
        d'inclure deux variables qui mesurent la même chose : leur information compterait double.
      </p>
    </div>
  )
}

function VariableGroup({ title, hint, list, selected, onToggle }) {
  if (list.length === 0) return null
  return (
    <div>
      <div className="flex items-baseline gap-2 mb-2">
        <h4 className="text-[12.5px] font-semibold text-fg">{title}</h4>
        <span className="text-[11.5px] text-subtle">{hint}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {list.map((v) => {
          const on = selected.includes(v.name)
          return (
            <button
              key={v.name}
              type="button"
              onClick={() => onToggle(v.name)}
              aria-pressed={on}
              className={cn(
                'px-2.5 py-1.5 rounded-token text-[12.5px] border transition-all duration-token',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                on
                  ? 'border-[var(--accent)] bg-accent-weak text-accent'
                  : 'border-border bg-surface text-muted hover:text-fg hover:border-border-strong',
              )}
            >
              {v.name}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Étape 3 — contrôles préalables
--------------------------------------------------------------------------- */

function PrechecksList({ state, onRetry, nSelected }) {
  if (nSelected < 2) {
    return (
      <Empty
        icon={ListChecks}
        title="Choisissez d'abord vos variables"
        description="Retenez au moins deux variables à l'étape « Variables à analyser », puis revenez ici."
      />
    )
  }
  if (state === 'loading' || state === null) return <Skeleton height={220} />

  const icon = { ok: Check, warning: AlertTriangle, error: X }

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader aside={
          <span className="font-mono text-[11px] text-subtle">
            {state.n_obs} obs · {state.n_columns} colonnes
          </span>
        }>
          Contrôles sur les variables retenues
        </PanelHeader>
        <PanelBody className="p-0">
          <ul className="divide-y divide-[var(--border)]">
            {state.checks.map((c) => {
              const Icon = icon[c.status] || Check
              const color = c.status === 'error' ? 'var(--danger)'
                : c.status === 'warning' ? 'var(--warning)' : 'var(--success)'
              return (
                <li key={c.id} className="flex items-start gap-3 px-4 py-3">
                  <Icon size={15} style={{ color, marginTop: 2, flexShrink: 0 }} strokeWidth={2} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-fg">{c.label_fr}</div>
                    <p className="text-[12.5px] text-muted leading-relaxed">{c.message_fr}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </PanelBody>
      </Panel>

      <Button variant="secondary" onClick={onRetry}>Relancer les contrôles</Button>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Étape 4 — réglages, aides au choix, calcul
--------------------------------------------------------------------------- */

function RunPanel({ model, features, params, onParams, submoduleId, onDone, onError }) {
  const { sessionId } = useData()
  const [running, setRunning] = useState(false)

  if (!model) {
    return <Empty icon={Play} title="Choisissez d'abord une méthode"
                  description="Sélectionnez une méthode à l'étape « Choix de la méthode »." />
  }
  if (features.length < 2) {
    return <Empty icon={Play} title="Choisissez d'abord vos variables"
                  description="Retenez au moins deux variables à l'étape 1." />
  }

  const schema = model.hyperparams?.schema || {}

  const run = async () => {
    setRunning(true)
    onError?.(null)
    try {
      onDone(await api.modeling.unsupervised.fit(sessionId, model.id, features, params))
    } catch (e) {
      onError?.(e.message || 'Le calcul a échoué.')
    } finally {
      setRunning(false)
    }
  }

  const needsK = 'n_clusters' in schema
  const isDbscan = model.id === 'uns_dbscan'

  return (
    <div className="space-y-6">
      {needsK && (
        <KHelper features={features} modelId={model.id}
                 onPick={(k) => onParams({ ...params, n_clusters: k })}
                 current={params.n_clusters} />
      )}

      {isDbscan && (
        <EpsHelper features={features} minSamples={params.min_samples || 5}
                   onPick={(eps) => onParams({ ...params, eps })}
                   current={params.eps} />
      )}

      <Panel>
        <PanelHeader aside={<Badge tone="neutral">{model.label}</Badge>}>Réglages</PanelHeader>
        <PanelBody className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {Object.entries(schema).map(([name, spec]) => (
              <div key={name}>
                <Label htmlFor={`p-${name}`} hint={spec.help_fr}>{spec.label_fr}</Label>
                {spec.type === 'choice' ? (
                  <Select id={`p-${name}`} value={String(params[name] ?? spec.default)}
                          onChange={(e) => onParams({ ...params, [name]: e.target.value })}>
                    {spec.choices.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                ) : (
                  <Input
                    id={`p-${name}`}
                    type="number"
                    min={spec.min}
                    max={spec.max}
                    step={spec.step}
                    value={params[name] ?? spec.default}
                    onChange={(e) => {
                      const raw = e.target.value
                      const value = spec.type === 'integer' ? parseInt(raw, 10) : parseFloat(raw)
                      onParams({ ...params, [name]: Number.isNaN(value) ? spec.default : value })
                    }}
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button onClick={run} disabled={running}>
              <Play size={15} />
              {running ? 'Calcul en cours…' : (submoduleId === 'anomaly' ? 'Détecter les anomalies' : 'Former les groupes')}
            </Button>
            <span className="text-[12px] text-muted">
              {features.length} variable(s) retenue(s) : {features.join(', ')}
            </span>
          </div>

          {running && <Skeleton height={70} />}
        </PanelBody>
      </Panel>
    </div>
  )
}

/* Aide au choix de k : courbe du coude et courbe de silhouette. */
function KHelper({ features, modelId, onPick, current }) {
  const { sessionId } = useData()
  const t = useRechartsTheme()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(null)

  const load = async () => {
    setLoading(true)
    setFailed(null)
    try {
      setData(await api.modeling.unsupervised.suggestK(sessionId, features, { modelId, kMin: 2, kMax: 10 }))
    } catch (e) {
      setFailed(e.message || "Le calcul des courbes a échoué.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel>
      <PanelHeader aside={
        <Button size="sm" variant="secondary" onClick={load} disabled={loading}>
          {loading ? 'Calcul…' : data ? 'Recalculer' : 'Calculer les courbes'}
        </Button>
      }>
        Combien de groupes ?
      </PanelHeader>
      <PanelBody className="space-y-4">
        {!data && !loading && !failed && (
          <p className="text-[13px] text-muted leading-relaxed">
            Deux critères pour trancher : le coude de l'inertie repère où l'ajout d'un groupe cesse
            de payer, la silhouette mesure si les groupes sont réellement séparés. Le calcul essaie
            k de 2 à 10, ce qui prend quelques secondes.
          </p>
        )}
        {failed && <Alert tone="danger">{failed}</Alert>}
        {loading && <Skeleton height={220} />}

        {data && !loading && (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <CurveChart
                title="Inertie (coude)"
                data={data.curve}
                dataKey="inertia"
                marker={data.suggested_elbow}
                theme={t}
              />
              <CurveChart
                title="Silhouette"
                data={data.curve.filter((c) => c.silhouette !== null)}
                dataKey="silhouette"
                marker={data.suggested_silhouette}
                theme={t}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] text-muted mr-1">Retenir :</span>
              {[data.suggested_elbow, data.suggested_silhouette]
                .filter((k, i, arr) => k && arr.indexOf(k) === i)
                .map((k) => (
                  <Button key={k} size="sm"
                          variant={current === k ? 'primary' : 'secondary'}
                          onClick={() => onPick(k)}>
                    {k} groupes
                  </Button>
                ))}
            </div>

            <p className="text-[13px] text-fg leading-relaxed">{data.message_fr}</p>
            <p className="text-[12px] text-muted leading-relaxed border-t border-border pt-3">
              {data.note_fr}
            </p>
          </>
        )}
      </PanelBody>
    </Panel>
  )
}

function CurveChart({ title, data, dataKey, marker, theme }) {
  return (
    <div className="rounded-token-md border border-border bg-surface p-4">
      <h4 className="text-[13px] font-semibold text-fg mb-3">{title}</h4>
      <div style={{ height: 190 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 12, bottom: 4, left: 4 }}>
            <CartesianGrid stroke={theme.grid.stroke} vertical={false} />
            <XAxis dataKey="k" tick={theme.xAxis.tick} axisLine={theme.xAxis.axisLine} tickLine={false} />
            <YAxis tick={theme.yAxis.tick} axisLine={false} tickLine={false} width={56}
                   tickFormatter={(v) => num(v, 3)} />
            <Tooltip cursor={theme.cursorLine}
                     content={<ChartTooltip labelFormatter={(k) => `k = ${k}`}
                                            formatter={(v) => num(v, 4)} />} />
            {marker && <ReferenceLine x={marker} stroke="var(--accent)" strokeDasharray="4 4" />}
            <Line type="monotone" dataKey={dataKey} name={title}
                  stroke="var(--accent)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

/* Aide au choix du rayon de voisinage : courbe des k-distances. */
function EpsHelper({ features, minSamples, onPick, current }) {
  const { sessionId } = useData()
  const t = useRechartsTheme()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(null)

  const load = async () => {
    setLoading(true)
    setFailed(null)
    try {
      setData(await api.modeling.unsupervised.kdistance(sessionId, features, minSamples))
    } catch (e) {
      setFailed(e.message || 'Le calcul de la courbe a échoué.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel>
      <PanelHeader aside={
        <Button size="sm" variant="secondary" onClick={load} disabled={loading}>
          {loading ? 'Calcul…' : data ? 'Recalculer' : 'Calculer la courbe'}
        </Button>
      }>
        Quel rayon de voisinage ?
      </PanelHeader>
      <PanelBody className="space-y-4">
        {!data && !loading && !failed && (
          <p className="text-[13px] text-muted leading-relaxed">
            La courbe des k-distances trie les observations selon la distance à leur {minSamples}ᵉ
            voisin. Là où elle décroche, on quitte les zones denses : c'est l'ordre de grandeur du
            rayon à retenir.
          </p>
        )}
        {failed && <Alert tone="danger">{failed}</Alert>}
        {loading && <Skeleton height={200} />}

        {data && !loading && (
          <>
            <div style={{ height: 210 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.points} margin={{ top: 6, right: 12, bottom: 4, left: 4 }}>
                  <CartesianGrid stroke={t.grid.stroke} vertical={false} />
                  <XAxis dataKey="rank" tick={t.xAxis.tick} axisLine={t.xAxis.axisLine} tickLine={false}
                         label={{ value: 'observations triées', position: 'insideBottom', offset: -2,
                                  fill: 'var(--fg-subtle)', fontSize: 10 }} />
                  <YAxis tick={t.yAxis.tick} axisLine={false} tickLine={false} width={52}
                         tickFormatter={(v) => num(v, 2)} />
                  <Tooltip cursor={t.cursorLine}
                           content={<ChartTooltip formatter={(v) => num(v, 3)} />} />
                  <ReferenceLine y={data.suggested_eps} stroke="var(--accent)" strokeDasharray="4 4"
                                 label={{ value: `rayon ${data.suggested_eps}`, position: 'insideTopLeft',
                                          fill: 'var(--accent)', fontSize: 10 }} />
                  <Line type="monotone" dataKey="distance" name="Distance au voisin"
                        stroke="var(--fg-muted)" strokeWidth={2} dot={false} isAnimationActive />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm"
                      variant={current === data.suggested_eps ? 'primary' : 'secondary'}
                      onClick={() => onPick(data.suggested_eps)}>
                Retenir un rayon de {data.suggested_eps}
              </Button>
            </div>

            <p className="text-[13px] text-fg leading-relaxed">{data.message_fr}</p>
          </>
        )}
      </PanelBody>
    </Panel>
  )
}

/* ---------------------------------------------------------------------------
   Étape 5 — en-tête du résultat et export
--------------------------------------------------------------------------- */

function ResultHeader({ result, sessionId }) {
  return (
    <Card>
      <CardBody className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[15px] font-semibold text-fg">{result.label}</span>
            <Badge tone="neutral">
              {result.kind === 'anomaly' ? 'détection d’anomalies' : 'partitionnement'}
            </Badge>
          </div>
          <p className="text-[12.5px] text-muted">
            {result.features.length} variable(s) : {result.features.join(', ')} ·{' '}
            {Object.entries(result.params || {})
              .filter(([k]) => !k.startsWith('_'))
              .map(([k, v]) => `${k} = ${v}`).join(' · ')}
          </p>
        </div>

        <a
          href={api.modeling.unsupervised.exportUrl(sessionId)}
          download="groupes.csv"
          className="inline-flex items-center justify-center gap-2 font-medium rounded-token
                     transition-all duration-token active:scale-[0.98] text-[13px] px-3.5 py-2 min-h-[36px]
                     bg-surface text-fg border border-border hover:bg-surface-2 hover:border-border-strong
                     focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
          <Download size={15} strokeWidth={1.9} />
          Exporter les données avec {result.kind === 'anomaly' ? 'le signalement' : 'le groupe'}
        </a>
      </CardBody>
    </Card>
  )
}
