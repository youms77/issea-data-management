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
import { useTranslation } from 'react-i18next'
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

const STEP_CODES = [
  { id: 'setup', icon: SlidersHorizontal, available: true },
  { id: 'model', icon: ListChecks, available: true },
  { id: 'curves', icon: TrendingDown, available: true },
  { id: 'cox', icon: Activity, available: true },
]

export default function SurvivalWorkflow({ models = [], variables = [] }) {
  const { sessionId } = useData()
  const { t } = useTranslation('modeling')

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
      setError(e.message || t('spe.survival.errors.km'))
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
      setError(e.message || t('spe.survival.errors.cox'))
    } finally {
      setBusy(null)
    }
  }, [sessionId, duration, event, eventValue, covariates])

  const steps = useMemo(() => STEP_CODES.map((s) => ({
    ...s,
    label: t(`spe.survival.steps.${s.id}`),
    done: s.id === 'setup' ? ready
      : s.id === 'model' ? !!modelId
        : s.id === 'curves' ? !!km
          : !!cox,
  })), [ready, modelId, km, cox, t])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8">
      <StepNav steps={steps} current={step} onChange={setStep} />

      <div className="min-w-0 space-y-6">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        {step === 'setup' && (
          <Section eyebrow={t('steps.eyebrow', { n: 1 })} title={t('spe.survival.step1.title')}
            subtitle={t('spe.survival.step1.subtitle')}>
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
          <Section eyebrow={t('steps.eyebrow', { n: 2 })} title={t('spe.survival.step2.title')}
            subtitle={t('spe.survival.step2.subtitle')}>
            <ModelPicker models={models} selectedModelId={modelId} onSelect={setModelId} />
          </Section>
        )}

        {step === 'curves' && (
          <Section eyebrow={t('steps.eyebrow', { n: 3 })} title={t('spe.survival.step3.title')}
            subtitle={t('spe.survival.step3.subtitle')}>
            {!ready ? (
              <Empty icon={TrendingDown} title={t('spe.survival.step3.emptyTitle')}
                     description={t('spe.survival.step3.emptyDesc')} />
            ) : (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={runKm} disabled={busy === 'km'}>
                    <Play size={15} />{busy === 'km' ? t('spe.survival.step3.estimating') : t('spe.survival.step3.estimate')}
                  </Button>
                  {group && <span className="text-[12.5px] text-muted">{t('spe.survival.step3.comparisonBy', { group })}</span>}
                </div>
                {busy === 'km' && <Skeleton height={300} />}
                {km && busy !== 'km' && <KmResults km={km} />}
              </div>
            )}
          </Section>
        )}

        {step === 'cox' && (
          <Section eyebrow={t('steps.eyebrow', { n: 4 })} title={t('spe.survival.step4.title')}
            subtitle={t('spe.survival.step4.subtitle')}>
            {!ready ? (
              <Empty icon={Activity} title={t('spe.survival.step4.emptyTitle')}
                     description={t('spe.survival.step4.emptyDesc')} />
            ) : (
              <div className="space-y-6">
                <CovariatePicker
                  variables={variables.filter((v) => v.name !== duration && v.name !== event)}
                  selected={covariates}
                  onChange={setCovariates}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={runCox} disabled={busy === 'cox' || covariates.length === 0}>
                    <Play size={15} />{busy === 'cox' ? t('spe.survival.step4.fitting') : t('spe.survival.step4.fit')}
                  </Button>
                  {covariates.length === 0 && (
                    <span className="text-[12.5px] text-muted">{t('spe.survival.step4.pickOne')}</span>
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
  const { t } = useTranslation('modeling')
  const qualitative = variables.filter((v) => !numeric.includes(v))

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader>{t('spe.survival.setup.panelTitle')}</PanelHeader>
        <PanelBody className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="surv-duration" hint={t('spe.survival.setup.durationHint')}>
                {t('spe.survival.setup.durationLabel')}
              </Label>
              <Select id="surv-duration" value={duration} onChange={(e) => onDuration(e.target.value)}>
                <option value="">{t('spe.survival.setup.durationPlaceholder')}</option>
                {numeric.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
              </Select>
              <p className="mt-1 text-[11.5px] text-subtle">
                {t('spe.survival.setup.durationNote')}
              </p>
            </div>

            <div>
              <Label htmlFor="surv-event" hint={t('spe.survival.setup.eventHint')}>
                {t('spe.survival.setup.eventLabel')}
              </Label>
              <Select id="surv-event" value={event} onChange={(e) => onEvent(e.target.value)}>
                <option value="">{t('spe.survival.setup.eventPlaceholder')}</option>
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
              <Label htmlFor="surv-event-value">{t('spe.survival.setup.eventValueLabel')}</Label>
              <Select id="surv-event-value" value={eventValue} onChange={(e) => onEventValue(e.target.value)}>
                <option value="">{t('spe.survival.setup.eventValuePlaceholder')}</option>
                {eventInfo.modalities.map((m) => (
                  <option key={m.label} value={m.label}>{m.label} ({m.count})</option>
                ))}
              </Select>
            </div>
          )}

          <div className="max-w-sm">
            <Label htmlFor="surv-group" hint={t('spe.survival.setup.groupHint')}>
              {t('spe.survival.setup.groupLabel')}
            </Label>
            <Select id="surv-group" value={group} onChange={(e) => onGroup(e.target.value)}>
              <option value="">{t('spe.survival.setup.groupNone')}</option>
              {qualitative.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
            </Select>
          </div>
        </PanelBody>
      </Panel>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onNext} disabled={!ready}>{t('spe.survival.setup.continue')}</Button>
        {!ready && (
          <span className="text-[12.5px] text-muted">
            {t('spe.survival.setup.required')}
          </span>
        )}
      </div>
    </div>
  )
}

function CovariatePicker({ variables, selected, onChange }) {
  const { t } = useTranslation('modeling')
  const toggle = (name) => {
    onChange(selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name])
  }
  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono text-[11px] text-subtle">{t('spe.survival.cox.selectedCount', { count: selected.length })}</span>}>
        {t('spe.survival.cox.covariatesTitle')}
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
          {t('spe.survival.cox.covariatesNote')}
        </p>
      </PanelBody>
    </Panel>
  )
}

/* ---------------------------------------------------------------------------
   Résultats Kaplan-Meier
--------------------------------------------------------------------------- */

function KmResults({ km }) {
  const { t } = useTranslation('modeling')
  const theme = useRechartsTheme()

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
        <Tile label={t('spe.survival.km.observations')} value={km.n_obs} digits={0} />
        <Tile label={t('spe.survival.km.events')} value={km.n_events} digits={0} />
        <Tile label={t('spe.survival.km.censoring')} value={km.censoring_share} digits={3} hint={t('spe.survival.km.censoringHint')} />
      </div>

      <Panel>
        <PanelHeader aside={<span className="font-mono text-[11px] text-subtle">
          {t('spe.survival.km.ciAt', { pct: Math.round(km.confidence * 100) })}
        </span>}>
          {km.group ? t('spe.survival.km.curveByGroup', { group: km.group }) : t('spe.survival.km.curve')}
        </PanelHeader>
        <PanelBody className="space-y-4">
          <div style={{ height: 360 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={merged} margin={{ top: 12, right: 16, bottom: 12, left: 4 }}>
                <CartesianGrid stroke={theme.grid.stroke} />
                <XAxis type="number" dataKey="time" domain={['dataMin', 'dataMax']}
                       tick={theme.xAxis.tick} axisLine={theme.xAxis.axisLine} tickLine={false}
                       tickFormatter={(v) => num(v, 3)}
                       label={{ value: km.duration, position: 'insideBottom', offset: -6,
                                fill: 'var(--fg-subtle)', fontSize: 11 }} />
                <YAxis domain={[0, 1]} tick={theme.yAxis.tick} axisLine={false} tickLine={false} width={56}
                       tickFormatter={(v) => `${Math.round(v * 100)} %`}
                       label={{ value: t('spe.survival.km.axisSurvival'), angle: -90, position: 'insideLeft',
                                fill: 'var(--fg-subtle)', fontSize: 11 }} />
                <Tooltip content={<ChartTooltip
                  labelFormatter={(v) => `${km.duration} = ${num(v, 4)}`}
                  formatter={(v) => (Array.isArray(v) ? `[${num(v[0], 3)} ; ${num(v[1], 3)}]`
                    : `${(100 * v).toFixed(1)} %`)} />} />
                {km.curves.map((c, i) => (
                  <Area key={`b${i}`} type="stepAfter" dataKey={`band${i}`} name={t('spe.survival.km.ciTrace', { name: c.name })}
                        stroke="none" fill={seriesColor(i)} fillOpacity={0.12} isAnimationActive={false} />
                ))}
                {km.curves.map((c, i) => (
                  <Line key={`l${i}`} type="stepAfter" dataKey={`s${i}`} name={c.name}
                        stroke={seriesColor(i)} strokeWidth={2} dot={false} isAnimationActive />
                ))}
                {km.curves.map((c, i) => (
                  <Scatter key={`c${i}`} name={t('spe.survival.km.censoringTrace', { name: c.name })}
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
                {t('spe.survival.km.legendItem', { name: c.name, obs: c.n_obs, events: c.n_events })}
              </span>
            ))}
          </div>

          <p className="text-[12.5px] text-muted leading-relaxed">{km.note_fr}</p>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader>{t('spe.survival.km.riskTableTitle')}</PanelHeader>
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
                      <td className="py-1.5 px-3 text-muted">{t('spe.survival.km.subjectsAtRisk')}</td>
                      {c.risk_table.map((r, k) => (
                        <td key={k} className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">
                          {r.n_risk}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="py-1.5 px-3 text-muted">{t('spe.survival.km.cumulativeEvents')}</td>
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
  const { t } = useTranslation('modeling')
  return (
    <Panel>
      <PanelHeader aside={
        <Badge tone={logrank.p_value <= 0.05 ? 'accent' : 'neutral'}>
          p = {logrank.p_value < 0.0001 ? logrank.p_value.toExponential(2) : num(logrank.p_value, 4)}
        </Badge>
      }>
        {t('spe.survival.logrank.title')}
      </PanelHeader>
      <PanelBody className="space-y-4">
        <p className="text-[13px] text-fg leading-relaxed">{logrank.verdict_fr}</p>

        {logrank.pairwise.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px] border-collapse">
              <thead>
                <tr className="text-left text-subtle border-b border-border">
                  <th className="py-1.5 px-3 font-medium">{t('spe.survival.logrank.comparison')}</th>
                  <th className="py-1.5 px-3 font-medium text-right">{t('spe.survival.logrank.pRaw')}</th>
                  <th className="py-1.5 px-3 font-medium text-right">{t('spe.survival.logrank.pAdjusted')}</th>
                  <th className="py-1.5 px-3 font-medium">{t('spe.survival.logrank.reading')}</th>
                </tr>
              </thead>
              <tbody>
                {logrank.pairwise.map((r, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className="py-1.5 px-3 text-fg">{t('spe.survival.logrank.versus', { a: r.group_a, b: r.group_b })}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums text-subtle">
                      {num(r.p_value, 4)}
                    </td>
                    <td className={cn('py-1.5 px-3 text-right font-mono tabular-nums',
                      r.significant ? 'text-fg font-semibold' : 'text-muted')}>
                      {num(r.p_value_adjusted, 4)}
                    </td>
                    <td className="py-1.5 px-3 text-muted">
                      {r.significant ? t('spe.survival.logrank.established') : t('spe.survival.logrank.nothing')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {logrank.pairwise.length > 0 && (
          <p className="text-[12px] text-muted leading-relaxed">
            {t('spe.survival.logrank.holmNote')}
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
  const { t } = useTranslation('modeling')
  const theme = useRechartsTheme()
  const ph = cox.proportional_hazards || {}

  return (
    <div className="space-y-6">
      <Alert tone="neutral">{cox.message_fr}</Alert>
      {cox.warnings.map((w, i) => <Alert key={i} tone="warning">{w}</Alert>)}

      <Panel>
        <PanelHeader aside={
          cox.concordance !== null && cox.concordance !== undefined
            ? <Badge tone="neutral">{t('spe.survival.cox.concordanceBadge', { value: num(cox.concordance, 3) })}</Badge>
            : null
        }>
          {t('spe.survival.cox.hazardRatiosTitle')}
        </PanelHeader>
        <PanelBody className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="text-left text-subtle border-b border-border">
                  <th className="py-2 px-3 font-medium">{t('spe.survival.cox.thVariable')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('spe.survival.cox.thCoef')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('spe.survival.cox.thHazardRatio')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('spe.survival.cox.thCi')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('spe.survival.cox.thP')}</th>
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
                {ph.status === 'ok' ? t('spe.survival.cox.phHeld') : t('spe.survival.cox.phDoubt')}
              </Badge>
            : null
        }>
          {t('spe.survival.cox.phTitle')}
        </PanelHeader>
        <PanelBody className="space-y-4">
          <p className="text-[13px] text-fg leading-relaxed">{ph.message_fr}</p>

          {ph.available && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px] border-collapse">
                  <thead>
                    <tr className="text-left text-subtle border-b border-border">
                      <th className="py-1.5 px-3 font-medium">{t('spe.survival.cox.thVariable')}</th>
                      <th className="py-1.5 px-3 font-medium text-right">{t('spe.survival.cox.thTimeCorr')}</th>
                      <th className="py-1.5 px-3 font-medium text-right">{t('spe.survival.cox.thP')}</th>
                      <th className="py-1.5 px-3 font-medium">{t('spe.survival.logrank.reading')}</th>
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
                          {r.ok ? t('spe.survival.cox.effectStable')
                            : r.rho > 0 ? t('spe.survival.cox.effectStrengthens')
                              : t('spe.survival.cox.effectFades')}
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
          <PanelHeader>{t('spe.survival.cox.baselineTitle')}</PanelHeader>
          <PanelBody className="space-y-3">
            <div style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={cox.baseline_survival} margin={{ top: 8, right: 16, bottom: 8, left: 4 }}>
                  <CartesianGrid stroke={theme.grid.stroke} />
                  <XAxis type="number" dataKey="time" domain={['dataMin', 'dataMax']}
                         tick={theme.xAxis.tick} axisLine={theme.xAxis.axisLine} tickLine={false}
                         tickFormatter={(v) => num(v, 3)} />
                  <YAxis domain={[0, 1]} tick={theme.yAxis.tick} axisLine={false} tickLine={false} width={52}
                         tickFormatter={(v) => `${Math.round(v * 100)} %`} />
                  <Tooltip content={<ChartTooltip formatter={(v) => `${(100 * v).toFixed(1)} %`} />} />
                  <Line type="stepAfter" dataKey="survival" name={t('spe.survival.cox.baselineTrace')}
                        stroke="var(--accent)" strokeWidth={2} dot={false} isAnimationActive />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[12px] text-muted leading-relaxed">
              {t('spe.survival.cox.baselineNote')}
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
