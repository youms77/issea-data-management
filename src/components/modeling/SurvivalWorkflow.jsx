/* =============================================================================
   SurvivalWorkflow — analyse de survie (module Modèles spécialisés)
   -----------------------------------------------------------------------------
   Quatre étapes. La première est la plus importante et c'est celle qu'on
   bâcle d'habitude : dire ce qu'est la durée, ce qu'est l'événement, et quelle
   modalité le signale. Sans cette déclaration explicite, tout le reste est
   faux sans prévenir, puisqu'une observation censurée traitée comme un décès
   raccourcit artificiellement les durées.

   La courbe de Kaplan-Meier est présentée avec sa table des sujets encore à
   risque : commenter la queue d'une courbe sans elle est l'erreur classique.
   ========================================================================== */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, ListChecks, Play, SlidersHorizontal, TrendingDown } from 'lucide-react'
import {
  Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Scatter,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import {
  Alert, Badge, Button, Card, CardBody, Empty, Label, Panel, PanelBody, PanelHeader,
  Section, Select, Skeleton, cn,
} from '../ui.jsx'
import { ChartTooltip, useRechartsTheme } from '../charts/RechartsTheme.jsx'
import { seriesColor } from '../../lib/seriesColors.js'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

import StepNav from './StepNav.jsx'
import ModelPicker from './ModelPicker.jsx'
import { num } from './UnsupervisedResults.jsx'

const STEPS = [
  { id: 'setup', label: 'Durée et événement', icon: SlidersHorizontal, available: true },
  { id: 'model', label: 'Choix de la méthode', icon: ListChecks, available: true },
  { id: 'curves', label: 'Courbes de survie', icon: TrendingDown, available: true },
  { id: 'cox', label: 'Modèle de Cox', icon: Activity, available: true },
]

export default function SurvivalWorkflow({ models = [], variables = [] }) {
  const { sessionId } = useData()

  const [step, setStep] = useState('setup')
  const [duration, setDuration] = useState('')
  const [event, setEvent] = useState('')
  const [eventValue, setEventValue] = useState('')
  const [eventInfo, setEventInfo] = useState(null)
  const [group, setGroup] = useState('')
  const [covariates, setCovariates] = useState([])
  const [modelId, setModelId] = useState(models[0]?.id || null)

  const [km, setKm] = useState(null)
  const [cox, setCox] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  const numeric = useMemo(
    () => variables.filter((v) => v.type === 'quantitative' || v.type === 'numeric'),
    [variables],
  )

  useEffect(() => {
    if (models.length > 0 && !models.some((m) => m.id === modelId)) setModelId(models[0].id)
  }, [models, modelId])

  /* Modalités de la variable d'événement : c'est la question qu'il ne faut
     surtout pas trancher à la place de l'utilisateur. */
  useEffect(() => {
    if (!sessionId || !event) { setEventInfo(null); return }
    let cancelled = false
    api.modeling.survival.eventOptions(sessionId, event)
      .then((res) => {
        if (cancelled) return
        setEventInfo(res)
        if (!res.needs_choice) setEventValue('')
      })
      .catch(() => { if (!cancelled) setEventInfo(null) })
    return () => { cancelled = true }
  }, [sessionId, event])

  /* Retrouver les derniers résultats de la session. */
  useEffect(() => {
    if (!sessionId) return
    let cancelled = false
    api.modeling.survival.results(sessionId)
      .then((res) => {
        if (cancelled) return
        if (res.kaplan_meier) setKm(res.kaplan_meier)
        if (res.cox) setCox(res.cox)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [sessionId])

  const ready = !!duration && !!event && (!eventInfo?.needs_choice || !!eventValue)

  const runKm = useCallback(async () => {
    setBusy('km')
    setError(null)
    try {
      setKm(await api.modeling.survival.kaplanMeier(sessionId, {
        duration, event, eventValue: eventValue || null, group: group || null,
      }))
      setStep('curves')
    } catch (e) {
      setError(e.message || "L'estimation de la courbe a échoué.")
    } finally {
      setBusy(null)
    }
  }, [sessionId, duration, event, eventValue, group])

  const runCox = useCallback(async () => {
    setBusy('cox')
    setError(null)
    try {
      setCox(await api.modeling.survival.cox(sessionId, {
        duration, event, eventValue: eventValue || null, covariates,
      }))
    } catch (e) {
      setError(e.message || "L'ajustement du modèle de Cox a échoué.")
    } finally {
      setBusy(null)
    }
  }, [sessionId, duration, event, eventValue, covariates])

  const steps = useMemo(() => STEPS.map((s) => ({
    ...s,
    done: s.id === 'setup' ? ready
      : s.id === 'model' ? !!modelId
        : s.id === 'curves' ? !!km
          : !!cox,
  })), [ready, modelId, km, cox])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8">
      <StepNav steps={steps} current={step} onChange={setStep} />

      <div className="min-w-0 space-y-6">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        {step === 'setup' && (
          <Section eyebrow="Étape 1" title="Déclarer la durée et l'événement."
            subtitle="C'est l'étape décisive. Une observation encore en cours de suivi est dite censurée : on sait seulement que sa durée dépasse celle observée. La traiter comme un événement fausserait tout, sans le moindre message d'erreur.">
            <SetupCard
              variables={variables}
              numeric={numeric}
              duration={duration} onDuration={setDuration}
              event={event} onEvent={setEvent}
              eventInfo={eventInfo}
              eventValue={eventValue} onEventValue={setEventValue}
              group={group} onGroup={setGroup}
              ready={ready}
              onNext={() => setStep('model')}
            />
          </Section>
        )}

        {step === 'model' && (
          <Section eyebrow="Étape 2" title="Choisir la méthode."
            subtitle="Kaplan-Meier décrit et compare des courbes, le modèle de Cox mesure l'effet de plusieurs variables à la fois. Les deux se complètent, dans cet ordre.">
            <ModelPicker models={models} selectedModelId={modelId} onSelect={setModelId} />
          </Section>
        )}

        {step === 'curves' && (
          <Section eyebrow="Étape 3" title="Estimer et comparer les courbes."
            subtitle="La courbe descend à chaque événement observé. Lisez-la toujours avec la table des sujets encore à risque : la fin d'une courbe repose souvent sur une poignée de personnes.">
            {!ready ? (
              <Empty icon={TrendingDown} title="Déclarez d'abord la durée et l'événement"
                     description="Revenez à l'étape 1 : sans ces deux variables, aucune courbe ne peut être estimée." />
            ) : (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={runKm} disabled={busy === 'km'}>
                    <Play size={15} />{busy === 'km' ? 'Estimation…' : 'Estimer la courbe'}
                  </Button>
                  {group && <span className="text-[12.5px] text-muted">Comparaison par « {group} ».</span>}
                </div>
                {busy === 'km' && <Skeleton height={300} />}
                {km && busy !== 'km' && <KmResults km={km} />}
              </div>
            )}
          </Section>
        )}

        {step === 'cox' && (
          <Section eyebrow="Étape 4" title="Mesurer l'effet de plusieurs variables."
            subtitle="Le modèle de Cox donne un rapport de risque par variable, à conditions égales par ailleurs. Son hypothèse centrale, les risques proportionnels, est contrôlée juste après l'ajustement.">
            {!ready ? (
              <Empty icon={Activity} title="Déclarez d'abord la durée et l'événement"
                     description="Revenez à l'étape 1." />
            ) : (
              <div className="space-y-6">
                <CovariatePicker
                  variables={variables.filter((v) => v.name !== duration && v.name !== event)}
                  selected={covariates}
                  onChange={setCovariates}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={runCox} disabled={busy === 'cox' || covariates.length === 0}>
                    <Play size={15} />{busy === 'cox' ? 'Ajustement…' : 'Ajuster le modèle'}
                  </Button>
                  {covariates.length === 0 && (
                    <span className="text-[12.5px] text-muted">Choisissez au moins une variable explicative.</span>
                  )}
                </div>
                {busy === 'cox' && <Skeleton height={280} />}
                {cox && busy !== 'cox' && <CoxResults cox={cox} />}
              </div>
            )}
          </Section>
        )}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Étape 1 — déclaration
--------------------------------------------------------------------------- */

function SetupCard({ variables, numeric, duration, onDuration, event, onEvent,
                     eventInfo, eventValue, onEventValue, group, onGroup, ready, onNext }) {
  const qualitative = variables.filter((v) => !numeric.includes(v))

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader>Variables de l'analyse</PanelHeader>
        <PanelBody className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="surv-duration" hint="Temps écoulé depuis une origine commune">
                Durée observée
              </Label>
              <Select id="surv-duration" value={duration} onChange={(e) => onDuration(e.target.value)}>
                <option value="">Choisir la durée…</option>
                {numeric.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
              </Select>
              <p className="mt-1 text-[11.5px] text-subtle">
                Toutes les observations doivent partir de la même origine : inclusion dans l'étude,
                mise en service, date de diagnostic.
              </p>
            </div>

            <div>
              <Label htmlFor="surv-event" hint="L'événement s'est-il produit ?">
                Indicateur d'événement
              </Label>
              <Select id="surv-event" value={event} onChange={(e) => onEvent(e.target.value)}>
                <option value="">Choisir l'indicateur…</option>
                {variables.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
              </Select>
            </div>
          </div>

          {eventInfo && (
            <Alert tone={eventInfo.needs_choice ? 'warning' : 'neutral'}>
              {eventInfo.message_fr}
            </Alert>
          )}

          {eventInfo?.needs_choice && (
            <div className="max-w-sm">
              <Label htmlFor="surv-event-value">Modalité signalant l'événement</Label>
              <Select id="surv-event-value" value={eventValue} onChange={(e) => onEventValue(e.target.value)}>
                <option value="">Choisir la modalité…</option>
                {eventInfo.modalities.map((m) => (
                  <option key={m.label} value={m.label}>{m.label} ({m.count})</option>
                ))}
              </Select>
            </div>
          )}

          <div className="max-w-sm">
            <Label htmlFor="surv-group" hint="Facultatif : une courbe par modalité">
              Variable de comparaison
            </Label>
            <Select id="surv-group" value={group} onChange={(e) => onGroup(e.target.value)}>
              <option value="">Aucune (courbe unique)</option>
              {qualitative.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
            </Select>
          </div>
        </PanelBody>
      </Panel>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onNext} disabled={!ready}>Continuer</Button>
        {!ready && (
          <span className="text-[12.5px] text-muted">
            La durée et l'indicateur d'événement sont indispensables.
          </span>
        )}
      </div>
    </div>
  )
}

function CovariatePicker({ variables, selected, onChange }) {
  const toggle = (name) => {
    onChange(selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name])
  }
  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono text-[11px] text-subtle">{selected.length} retenue(s)</span>}>
        Variables explicatives
      </PanelHeader>
      <PanelBody className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {variables.map((v) => {
            const on = selected.includes(v.name)
            return (
              <button
                key={v.name}
                type="button"
                onClick={() => toggle(v.name)}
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
        <p className="text-[12px] text-muted leading-relaxed">
          Comptez environ dix événements observés par coefficient estimé. Une variable qualitative
          à quatre modalités consomme trois coefficients : la sobriété paie ici plus qu'ailleurs.
        </p>
      </PanelBody>
    </Panel>
  )
}

/* ---------------------------------------------------------------------------
   Résultats Kaplan-Meier
--------------------------------------------------------------------------- */

function KmResults({ km }) {
  const t = useRechartsTheme()

  /* Recharts trace des séries alignées sur un axe commun : on fusionne les
     courbes sur l'union des instants, en propageant la dernière valeur connue
     de chaque groupe (une courbe de survie est constante entre deux événements). */
  const merged = useMemo(() => {
    const times = new Set()
    for (const c of km.curves) for (const p of c.points) times.add(p.time)
    const sorted = [...times].sort((a, b) => a - b)
    const cursors = km.curves.map(() => 0)
    const last = km.curves.map(() => ({ survival: 1, ci_low: 1, ci_high: 1 }))
    return sorted.map((time) => {
      const row = { time }
      km.curves.forEach((c, i) => {
        while (cursors[i] < c.points.length && c.points[cursors[i]].time <= time) {
          last[i] = c.points[cursors[i]]
          cursors[i] += 1
        }
        row[`s${i}`] = last[i].survival
        row[`band${i}`] = [last[i].ci_low, last[i].ci_high]
      })
      return row
    })
  }, [km])

  return (
    <div className="space-y-6">
      <Alert tone="neutral">{km.message_fr}</Alert>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Tile label="Observations" value={km.n_obs} digits={0} />
        <Tile label="Événements observés" value={km.n_events} digits={0} />
        <Tile label="Censure" value={km.censoring_share} digits={3} hint="% des observations" />
      </div>

      <Panel>
        <PanelHeader aside={<span className="font-mono text-[11px] text-subtle">
          intervalle à {Math.round(km.confidence * 100)} %
        </span>}>
          Courbe de survie {km.group ? `par « ${km.group} »` : ''}
        </PanelHeader>
        <PanelBody className="space-y-4">
          <div style={{ height: 360 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={merged} margin={{ top: 12, right: 16, bottom: 12, left: 4 }}>
                <CartesianGrid stroke={t.grid.stroke} />
                <XAxis type="number" dataKey="time" domain={['dataMin', 'dataMax']}
                       tick={t.xAxis.tick} axisLine={t.xAxis.axisLine} tickLine={false}
                       tickFormatter={(v) => num(v, 3)}
                       label={{ value: km.duration, position: 'insideBottom', offset: -6,
                                fill: 'var(--fg-subtle)', fontSize: 11 }} />
                <YAxis domain={[0, 1]} tick={t.yAxis.tick} axisLine={false} tickLine={false} width={56}
                       tickFormatter={(v) => `${Math.round(v * 100)} %`}
                       label={{ value: 'Survie', angle: -90, position: 'insideLeft',
                                fill: 'var(--fg-subtle)', fontSize: 11 }} />
                <Tooltip content={<ChartTooltip
                  labelFormatter={(v) => `${km.duration} = ${num(v, 4)}`}
                  formatter={(v) => (Array.isArray(v) ? `[${num(v[0], 3)} ; ${num(v[1], 3)}]`
                    : `${(100 * v).toFixed(1)} %`)} />} />
                {km.curves.map((c, i) => (
                  <Area key={`b${i}`} type="stepAfter" dataKey={`band${i}`} name={`IC ${c.name}`}
                        stroke="none" fill={seriesColor(i)} fillOpacity={0.12} isAnimationActive={false} />
                ))}
                {km.curves.map((c, i) => (
                  <Line key={`l${i}`} type="stepAfter" dataKey={`s${i}`} name={c.name}
                        stroke={seriesColor(i)} strokeWidth={2} dot={false} isAnimationActive />
                ))}
                {km.curves.map((c, i) => (
                  <Scatter key={`c${i}`} name={`censures ${c.name}`}
                           data={c.censoring_marks.map((m) => ({ time: m.time, [`s${i}`]: m.survival }))}
                           dataKey={`s${i}`} fill={seriesColor(i)} shape="cross" legendType="none" />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap gap-4">
            {km.curves.map((c, i) => (
              <span key={c.name} className="inline-flex items-center gap-1.5 text-[12px] text-muted">
                <span className="w-3 h-0.5 rounded" style={{ background: seriesColor(i) }} />
                {c.name} ({c.n_obs} obs, {c.n_events} évén.)
              </span>
            ))}
          </div>

          <p className="text-[12.5px] text-muted leading-relaxed">{km.note_fr}</p>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader>Médianes et sujets encore à risque</PanelHeader>
        <PanelBody className="space-y-5">
          {km.curves.map((c, i) => (
            <div key={c.name}>
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: seriesColor(i) }} />
                <span className="text-[13px] font-semibold text-fg">{c.name}</span>
                <span className="text-[12px] text-muted">{c.median_note_fr}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px] border-collapse">
                  <thead>
                    <tr className="text-left text-subtle border-b border-border">
                      <th className="py-1.5 px-3 font-medium">{km.duration}</th>
                      {c.risk_table.map((r, k) => (
                        <th key={k} className="py-1.5 px-3 font-medium text-right font-mono">
                          {num(r.time, 3)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-border">
                      <td className="py-1.5 px-3 text-muted">Sujets à risque</td>
                      {c.risk_table.map((r, k) => (
                        <td key={k} className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">
                          {r.n_risk}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 text-muted">Événements cumulés</td>
                      {c.risk_table.map((r, k) => (
                        <td key={k} className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">
                          {r.n_events_cum}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </PanelBody>
      </Panel>

      {km.logrank && <LogrankPanel logrank={km.logrank} />}
    </div>
  )
}

function LogrankPanel({ logrank }) {
  return (
    <Panel>
      <PanelHeader aside={
        <Badge tone={logrank.p_value <= 0.05 ? 'accent' : 'neutral'}>
          p = {logrank.p_value < 0.0001 ? logrank.p_value.toExponential(2) : num(logrank.p_value, 4)}
        </Badge>
      }>
        Test du log-rank
      </PanelHeader>
      <PanelBody className="space-y-4">
        <p className="text-[13px] text-fg leading-relaxed">{logrank.verdict_fr}</p>

        {logrank.pairwise.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px] border-collapse">
              <thead>
                <tr className="text-left text-subtle border-b border-border">
                  <th className="py-1.5 px-3 font-medium">Comparaison</th>
                  <th className="py-1.5 px-3 font-medium text-right">p brut</th>
                  <th className="py-1.5 px-3 font-medium text-right">p corrigé</th>
                  <th className="py-1.5 px-3 font-medium">Lecture</th>
                </tr>
              </thead>
              <tbody>
                {logrank.pairwise.map((r, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className="py-1.5 px-3 text-fg">{r.group_a} contre {r.group_b}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums text-subtle">
                      {num(r.p_value, 4)}
                    </td>
                    <td className={cn('py-1.5 px-3 text-right font-mono tabular-nums',
                      r.significant ? 'text-fg font-semibold' : 'text-muted')}>
                      {num(r.p_value_adjusted, 4)}
                    </td>
                    <td className="py-1.5 px-3 text-muted">
                      {r.significant ? 'différence établie' : 'rien d’établi'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {logrank.pairwise.length > 0 && (
          <p className="text-[12px] text-muted leading-relaxed">
            Les p corrigés appliquent la méthode de Holm-Bonferroni : multiplier les comparaisons
            multiplie aussi les fausses découvertes, et la correction rétablit le niveau de risque
            annoncé.
          </p>
        )}

        <p className="text-[12px] text-muted leading-relaxed border-t border-border pt-3">
          {logrank.note_fr}
        </p>
      </PanelBody>
    </Panel>
  )
}

/* ---------------------------------------------------------------------------
   Résultats du modèle de Cox
--------------------------------------------------------------------------- */

function CoxResults({ cox }) {
  const t = useRechartsTheme()
  const ph = cox.proportional_hazards || {}

  return (
    <div className="space-y-6">
      <Alert tone="neutral">{cox.message_fr}</Alert>
      {cox.warnings.map((w, i) => <Alert key={i} tone="warning">{w}</Alert>)}

      <Panel>
        <PanelHeader aside={
          cox.concordance !== null && cox.concordance !== undefined
            ? <Badge tone="neutral">concordance {num(cox.concordance, 3)}</Badge>
            : null
        }>
          Rapports de risque
        </PanelHeader>
        <PanelBody className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="text-left text-subtle border-b border-border">
                  <th className="py-2 px-3 font-medium">Variable</th>
                  <th className="py-2 px-3 font-medium text-right">Coef.</th>
                  <th className="py-2 px-3 font-medium text-right">Rapport de risque</th>
                  <th className="py-2 px-3 font-medium text-right">IC</th>
                  <th className="py-2 px-3 font-medium text-right">p</th>
                </tr>
              </thead>
              <tbody>
                {cox.coefficients.map((r) => {
                  const significant = r.p_value <= 0.05
                  return (
                    <tr key={r.variable} className="border-b border-border last:border-0">
                      <td className="py-2 px-3 text-fg font-medium">{r.variable}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-muted">
                        {num(r.coefficient, 4)}
                      </td>
                      <td className={cn('py-2 px-3 text-right font-mono tabular-nums',
                        significant ? 'text-fg font-semibold' : 'text-muted')}>
                        {num(r.hazard_ratio, 4)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-subtle whitespace-nowrap">
                        [{num(r.hr_ci_low, 3)} ; {num(r.hr_ci_high, 3)}]
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-muted">
                        {r.p_value < 0.0001 ? r.p_value.toExponential(2) : num(r.p_value, 4)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <ul className="space-y-1.5">
            {cox.coefficients.map((r) => (
              <li key={r.variable} className="text-[12.5px] text-muted leading-relaxed">
                <span className="text-fg font-medium">{r.variable}</span> : {r.reading_fr}
              </li>
            ))}
          </ul>

          {cox.concordance_note_fr && (
            <p className="text-[12.5px] text-muted leading-relaxed border-t border-border pt-3">
              {cox.concordance_note_fr}
            </p>
          )}
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader aside={
          ph.available
            ? <Badge tone={ph.status === 'ok' ? 'success' : 'warning'}>
                {ph.status === 'ok' ? 'hypothèse tenue' : 'hypothèse en doute'}
              </Badge>
            : null
        }>
          Contrôle des risques proportionnels
        </PanelHeader>
        <PanelBody className="space-y-4">
          <p className="text-[13px] text-fg leading-relaxed">{ph.message_fr}</p>

          {ph.available && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px] border-collapse">
                  <thead>
                    <tr className="text-left text-subtle border-b border-border">
                      <th className="py-1.5 px-3 font-medium">Variable</th>
                      <th className="py-1.5 px-3 font-medium text-right">Corrélation au temps</th>
                      <th className="py-1.5 px-3 font-medium text-right">p</th>
                      <th className="py-1.5 px-3 font-medium">Lecture</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ph.per_variable.map((r) => (
                      <tr key={r.variable} className="border-b border-border last:border-0">
                        <td className="py-1.5 px-3 text-fg">{r.variable}</td>
                        <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">
                          {num(r.rho, 3)}
                        </td>
                        <td className={cn('py-1.5 px-3 text-right font-mono tabular-nums',
                          r.ok ? 'text-muted' : 'text-fg font-semibold')}>
                          {r.p_value < 0.0001 ? r.p_value.toExponential(2) : num(r.p_value, 4)}
                        </td>
                        <td className="py-1.5 px-3 text-muted">
                          {r.ok ? 'effet stable dans le temps'
                            : r.rho > 0 ? 'effet qui se renforce avec le temps'
                              : 'effet qui s’estompe avec le temps'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[12px] text-muted leading-relaxed">{ph.note_fr}</p>
            </>
          )}
        </PanelBody>
      </Panel>

      {cox.baseline_survival?.length > 0 && (
        <Panel>
          <PanelHeader>Survie de base</PanelHeader>
          <PanelBody className="space-y-3">
            <div style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={cox.baseline_survival} margin={{ top: 8, right: 16, bottom: 8, left: 4 }}>
                  <CartesianGrid stroke={t.grid.stroke} />
                  <XAxis type="number" dataKey="time" domain={['dataMin', 'dataMax']}
                         tick={t.xAxis.tick} axisLine={t.xAxis.axisLine} tickLine={false}
                         tickFormatter={(v) => num(v, 3)} />
                  <YAxis domain={[0, 1]} tick={t.yAxis.tick} axisLine={false} tickLine={false} width={52}
                         tickFormatter={(v) => `${Math.round(v * 100)} %`} />
                  <Tooltip content={<ChartTooltip formatter={(v) => `${(100 * v).toFixed(1)} %`} />} />
                  <Line type="stepAfter" dataKey="survival" name="Survie de base"
                        stroke="var(--accent)" strokeWidth={2} dot={false} isAnimationActive />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[12px] text-muted leading-relaxed">
              Survie d'un individu de référence, dont toutes les variables valent zéro après le
              codage interne. Elle ne décrit personne en particulier : elle sert de socle que les
              rapports de risque viennent multiplier.
            </p>
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}

function Tile({ label, value, digits = 3, hint }) {
  return (
    <Card>
      <CardBody className="py-3">
        <div className="text-[12px] text-muted">{label}</div>
        <div className="text-[20px] font-semibold text-fg tabular-nums font-mono">{num(value, digits)}</div>
        {hint && <div className="text-[11px] text-subtle">{hint}</div>}
      </CardBody>
    </Card>
  )
}
