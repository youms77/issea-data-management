import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BarChart3, Info, Play, Sparkles } from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, ErrorBar, Legend, Line, LineChart,
  ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts'
import { Alert, Badge, Button, Empty, Panel, PanelBody, PanelHeader, Select, Skeleton, Tabs } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'
import { fmt } from './TrainPanel.jsx'
import { seriesColor } from '../../lib/seriesColors.js'
import { FONT_SANS, mix, useChartTheme } from '../../lib/chartTheme.js'

const AT_CODES = ['average', 'mean']

/* Modèles économétriques exposant des effets marginaux (section M3, inchangée). */
const MARGINAL_SUPPORTED = ['clf_mnlogit', 'clf_ologit']

const TOOLTIP_STYLE = {
  background: 'var(--surface)', border: '1px solid var(--border)',
  borderRadius: 12, fontSize: 12, color: 'var(--fg)', fontFamily: FONT_SANS,
}

/* Dégradé bleu → rouge, convention SHAP.
   Les deux extrémités étaient écrites en RGB en dur : la couleur ne suivait
   donc pas le thème et échappait au système de couleurs. Elles viennent
   maintenant des tokens (accent et danger), et se règlent au même endroit que
   tout le reste. */
function heatColor(ratio, theme) {
  const clamped = Math.min(Math.max(ratio, 0), 1)
  return mix(theme.color.accent, theme.color.danger, clamped)
}

/**
 * Étape 7 — Effets & interprétation (version finale, M6).
 *
 * S'adapte au run actif :
 *  - logit multinomial / ordonné : effets marginaux AME/MEM (section M3, inchangée) ;
 *  - tous les modèles : importance des variables par permutation ;
 *  - toutes les variables du modèle : dépendance partielle (1 ou 2 variables) ;
 *  - modèles à base d'arbres et linéaires sklearn : valeurs de Shapley (SHAP).
 *
 * Props :
 *  - run : run actif (ou null)
 *  - features : variables explicatives du setup (pour les sélecteurs PDP)
 */
export default function EffectsPanel({ run, features = [] }) {
  const { t } = useTranslation('modeling')
  if (!run) {
    return (
      <Empty
        icon={Sparkles}
        title={t('effects.emptyTitle')}
        description={t('effects.emptyDesc')}
      />
    )
  }
  /* key = run_id : tout l'état interne repart de zéro quand le run change. */
  return <EffectsInner key={run.run_id} run={run} features={features} />
}

function EffectsInner({ run, features }) {
  const { t } = useTranslation('modeling')
  return (
    <div className="space-y-6">
      <Alert tone="neutral">
        {t('effects.guardrail')}
      </Alert>

      {MARGINAL_SUPPORTED.includes(run.model_id) && <MarginalEffectsSection run={run} />}

      <ImportanceSection run={run} />
      <PdpSection run={run} features={features} />
      <ShapSection run={run} />
    </div>
  )
}

/* =============================================================================
   IMPORTANCE PAR PERMUTATION — tous les modèles (chargée automatiquement)
   ========================================================================== */
function ImportanceSection({ run }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const [res, setRes] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null)
    api.modeling.effects(sessionId, run.run_id, { kind: 'permutation_importance' })
      .then((r) => { if (!cancelled) setRes(r) })
      .catch((e) => { if (!cancelled) setError(e.message || t('effects.importance.failed')) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [sessionId, run.run_id])

  const items = res?.items || []

  return (
    <Panel>
      <PanelHeader aside={res && <Badge tone="accent">{t('effects.reportBadge')}</Badge>}>
        {t('effects.importance.title')}
      </PanelHeader>
      <PanelBody className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}
        {loading && <Skeleton className="h-[260px] w-full rounded-token-md" />}

        {!loading && res && (
          <>
            <div style={{ height: Math.max(200, items.length * 34) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={items} layout="vertical" margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category" dataKey="variable" width={130}
                    tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
                    axisLine={false} tickLine={false}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(v, name, p) => [`${fmt(v)} ± ${fmt(p?.payload?.importance_std, 3)}`, res.metric_label_fr]}
                  />
                  <Bar dataKey="importance_mean" fill="var(--accent)" radius={[0, 3, 3, 0]}>
                    <ErrorBar dataKey="importance_std" width={4} strokeWidth={1.2} stroke="var(--fg-subtle)" direction="x" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[12.5px] text-muted leading-relaxed">{res.message_fr}</p>
            <p className="text-[12px] text-subtle leading-relaxed">{res.evaluation_fr}</p>
            {res.warning_fr && <Alert tone="warning">{res.warning_fr}</Alert>}
          </>
        )}
      </PanelBody>
    </Panel>
  )
}

/* =============================================================================
   DÉPENDANCE PARTIELLE — 1 ou 2 variables, bouton « Calculer »
   ========================================================================== */
function PdpSection({ run, features }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const [f1, setF1] = useState(features[0] || '')
  const [f2, setF2] = useState('')
  const [targetClass, setTargetClass] = useState('')
  const [res, setRes] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const compute = async (klass = targetClass) => {
    if (!f1) return
    setLoading(true); setError(null)
    try {
      const payload = { kind: 'pdp', features: f2 && f2 !== f1 ? [f1, f2] : [f1] }
      if (klass) payload.target_class = klass
      const r = await api.modeling.effects(sessionId, run.run_id, payload)
      setRes(r)
      if (r.target_class) setTargetClass(r.target_class)
    } catch (e) {
      setError(e.message || t('effects.pdp.failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel>
      <PanelHeader>{t('effects.pdp.title')}</PanelHeader>
      <PanelBody className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className="eyebrow block mb-1">{t('effects.pdp.variable')}</span>
            <Select value={f1} onChange={(e) => setF1(e.target.value)}>
              {features.map((f) => <option key={f} value={f}>{f}</option>)}
            </Select>
          </div>
          <div>
            <span className="eyebrow block mb-1">{t('effects.pdp.variable2')}</span>
            <Select value={f2} onChange={(e) => setF2(e.target.value)}>
              <option value="">{t('effects.pdp.none')}</option>
              {features.filter((f) => f !== f1).map((f) => <option key={f} value={f}>{f}</option>)}
            </Select>
          </div>
          {res?.classes && (
            <div>
              <span className="eyebrow block mb-1">{t('effects.pdp.explainedClass')}</span>
              <Select
                value={targetClass}
                onChange={(e) => { setTargetClass(e.target.value); compute(e.target.value) }}
              >
                {res.classes.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
          )}
          <Button icon={Play} loading={loading} onClick={() => compute()}>{t('effects.pdp.compute')}</Button>
        </div>

        {loading && <Skeleton className="h-[280px] w-full rounded-token-md" />}

        {!loading && res && res.plot_kind === 'line' && (
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={res.points} margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" />
                <XAxis
                  dataKey="x" type="number" domain={['dataMin', 'dataMax']}
                  tickFormatter={(v) => fmt(v, 3)}
                  tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--border)' }} tickLine={false}
                  label={{ value: res.features[0], position: 'insideBottom', offset: -4, fill: 'var(--fg-subtle)', fontSize: 11 }}
                />
                <YAxis
                  tickFormatter={(v) => fmt(v, 3)}
                  tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
                  axisLine={false} tickLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [fmt(v), res.y_label_fr]} labelFormatter={(v) => `${res.features[0]} = ${fmt(v)}`} />
                <Line type="monotone" dataKey="y" stroke="var(--accent)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {!loading && res && res.plot_kind === 'bars' && (
          <div style={{ height: Math.max(200, res.points.length * 34) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={res.points} layout="vertical" margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => fmt(v, 3)} tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                <YAxis type="category" dataKey="x" width={130} tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [fmt(v), res.y_label_fr]} />
                <Bar dataKey="y" fill="var(--accent)" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {!loading && res && res.plot_kind === 'heatmap' && <PdpHeatmap res={res} />}

        {!loading && res && (
          <p className="text-[12.5px] text-muted leading-relaxed">
            <span className="font-medium text-fg">{res.y_label_fr}.</span> {res.message_fr}
          </p>
        )}
      </PanelBody>
    </Panel>
  )
}

/* Heatmap compacte (grille CSS) : intensité de l'accent = valeur prédite. */
function PdpHeatmap({ res }) {
  const { t } = useTranslation('modeling')
  const { xs, ys, byKey, lo, hi } = useMemo(() => {
    const xs = res.x_values, ys = res.y_values
    const byKey = {}
    let lo = Infinity, hi = -Infinity
    for (const p of res.points) {
      byKey[`${p.x}||${p.y}`] = p.value
      if (p.value < lo) lo = p.value
      if (p.value > hi) hi = p.value
    }
    return { xs, ys, byKey, lo, hi }
  }, [res])

  const alpha = (v) => (hi > lo ? 0.06 + 0.88 * ((v - lo) / (hi - lo)) : 0.5)
  const label = (v, isCat) => (isCat ? String(v) : fmt(v, 3))

  return (
    <div className="space-y-2 overflow-x-auto">
      <div
        className="grid gap-[2px] w-fit"
        style={{ gridTemplateColumns: `88px repeat(${xs.length}, minmax(30px, 1fr))` }}
      >
        {[...ys].reverse().map((yv) => (
          <FragmentRow key={String(yv)} yv={yv} xs={xs} byKey={byKey} alpha={alpha} res={res} label={label} />
        ))}
        <div />
        {xs.map((xv) => (
          <div key={String(xv)} className="text-[10px] font-mono text-subtle text-center pt-1 truncate" title={label(xv, res.x_is_categorical)}>
            {label(xv, res.x_is_categorical)}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-4 text-[11px] text-subtle">
        <span>{t('effects.pdp.axes', { x: res.features[0], y: res.features[1] })}</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm" style={{ background: 'color-mix(in srgb, var(--accent) 8%, transparent)' }} /> {fmt(lo, 3)}
          <span className="w-3 h-3 rounded-sm ml-2" style={{ background: 'var(--accent)' }} /> {fmt(hi, 3)}
        </span>
      </div>
    </div>
  )
}

function FragmentRow({ yv, xs, byKey, alpha, res, label }) {
  return (
    <>
      <div className="text-[10px] font-mono text-subtle pr-2 flex items-center justify-end truncate" title={label(yv, res.y_is_categorical)}>
        {label(yv, res.y_is_categorical)}
      </div>
      {xs.map((xv) => {
        const v = byKey[`${xv}||${yv}`]
        return (
          <div
            key={String(xv)}
            className="h-[26px] rounded-[3px]"
            title={`${res.features[0]} = ${label(xv, res.x_is_categorical)} · ${res.features[1]} = ${label(yv, res.y_is_categorical)} → ${fmt(v)}`}
            style={{ background: v === undefined ? 'transparent' : `color-mix(in srgb, var(--accent) ${Math.round(alpha(v) * 100)}%, transparent)` }}
          />
        )
      })}
    </>
  )
}

/* =============================================================================
   VALEURS DE SHAPLEY — modèles à base d'arbres et linéaires sklearn
   ========================================================================== */
function ShapSection({ run }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const [res, setRes] = useState(null)
  const [targetClass, setTargetClass] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const compute = async (klass = targetClass) => {
    setLoading(true); setError(null)
    try {
      const payload = { kind: 'shap', max_samples: 500 }
      if (klass) payload.target_class = klass
      const r = await api.modeling.effects(sessionId, run.run_id, payload)
      setRes(r)
      if (r.target_class) setTargetClass(r.target_class)
    } catch (e) {
      setError(e.message || t('effects.shap.failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Panel>
      <PanelHeader aside={res?.available && <Badge tone="accent">{t('effects.reportBadge')}</Badge>}>
        {t('effects.shap.title')}
      </PanelHeader>
      <PanelBody className="space-y-4">
        {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

        <div className="flex flex-wrap items-end gap-3">
          {res?.available && res.classes && (
            <div>
              <span className="eyebrow block mb-1">{t('effects.shap.explainedClass')}</span>
              <Select
                value={targetClass}
                onChange={(e) => { setTargetClass(e.target.value); compute(e.target.value) }}
              >
                {res.classes.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
          )}
          <Button icon={BarChart3} loading={loading} onClick={() => compute()}>
            {res ? t('effects.shap.recompute') : t('effects.shap.compute')}
          </Button>
        </div>

        {loading && <Skeleton className="h-[320px] w-full rounded-token-md" />}

        {!loading && res && res.available === false && (
          <Alert tone="info">{res.message_fr}</Alert>
        )}

        {!loading && res?.available && (
          <>
            <div>
              <p className="eyebrow mb-2">{t('effects.shap.globalTitle')}</p>
              <div style={{ height: Math.max(180, res.global_importance.length * 30) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={res.global_importance} layout="vertical" margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => fmt(v, 3)} tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                    <YAxis type="category" dataKey="variable" width={130} tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [fmt(v), t('effects.shap.meanAbsShap')]} />
                    <Bar dataKey="mean_abs_shap" fill="var(--accent)" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <ShapBeeswarm beeswarm={res.beeswarm} />

            <p className="text-[12.5px] text-muted leading-relaxed">{res.message_fr}</p>
            <p className="text-[12px] text-subtle">
              {t('effects.shap.computedOn', { n: res.n_samples })}
              {res.target_class ? t('effects.shap.explainedClassSuffix', { class: res.target_class }) : ''}.
            </p>
          </>
        )}
      </PanelBody>
    </Panel>
  )
}

/* Beeswarm simplifié : une ligne par variable, x = valeur SHAP,
   couleur = valeur de la variable (bleu = basse, rouge = élevée). */
function ShapBeeswarm({ beeswarm }) {
  const { t } = useTranslation('modeling')
  const theme = useChartTheme()
  const { rows, vars } = useMemo(() => {
    const vars = beeswarm.variables
    const idxOf = {}
    vars.forEach((v, i) => { idxOf[v] = i })
    const rows = beeswarm.points.map((p, i) => ({
      x: p.shap,
      y: idxOf[p.variable] + (((i * 37) % 100) / 100 - 0.5) * 0.5,
      t: p.value_norm,
      variable: p.variable,
      valueLabel: p.value_label,
    }))
    return { rows, vars }
  }, [beeswarm])

  return (
    <div>
      <p className="eyebrow mb-2">{t('effects.shap.beeswarmTitle')}</p>
      <div style={{ height: Math.max(220, vars.length * 44) }}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 24, bottom: 8, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" horizontal={false} />
            <XAxis
              type="number" dataKey="x"
              tickFormatter={(v) => fmt(v, 3)}
              tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
              axisLine={{ stroke: 'var(--border)' }} tickLine={false}
              label={{ value: t('effects.shap.shapAxis'), position: 'insideBottom', offset: -4, fill: 'var(--fg-subtle)', fontSize: 11 }}
            />
            <YAxis
              type="number" dataKey="y" reversed
              domain={[-0.6, vars.length - 0.4]}
              ticks={vars.map((_, i) => i)}
              tickFormatter={(v) => vars[Math.round(v)] ?? ''}
              width={130}
              tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
              axisLine={false} tickLine={false}
            />
            <ZAxis range={[28, 28]} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              cursor={{ strokeDasharray: '3 3', stroke: 'var(--border)' }}
              formatter={(v, name, p) => {
                if (name === 'x') return [fmt(v), t('effects.shap.shapTooltip', { variable: p?.payload?.variable, value: p?.payload?.valueLabel })]
                return null
              }}
              labelFormatter={() => ''}
            />
            <Scatter data={rows} isAnimationActive={false} fillOpacity={0.75}>
              {rows.map((r, i) => <Cell key={i} fill={heatColor(r.t, theme)} />)}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      {/* Échelle de couleur explicite : sans elle, on voit bien que les points
          varient du bleu au rouge sans savoir ce que cela mesure. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11.5px] text-subtle">
        <span>{t('effects.shap.colorScaleLabel')}</span>
        <span className="inline-flex items-center gap-1.5">
          <span>{t('effects.shap.colorLow')}</span>
          <span
            className="inline-block h-2 w-24 rounded-full"
            style={{ background: `linear-gradient(to right, ${heatColor(0, theme)}, ${heatColor(0.5, theme)}, ${heatColor(1, theme)})` }}
          />
          <span>{t('effects.shap.colorHigh')}</span>
        </span>
        <span className="w-full">
          {t('effects.shap.beeswarmHint')}
        </span>
      </div>
    </div>
  )
}

/* =============================================================================
   EFFETS MARGINAUX (M3) — logit multinomial et logit ordonné, inchangé
   ========================================================================== */
function MarginalEffectsSection({ run }) {
  const { t } = useTranslation('modeling')
  const AT_OPTIONS = AT_CODES.map((value) => ({ value, label: t(`effects.at.${value}`) }))
  const { sessionId } = useData()
  const [at, setAt] = useState('average')
  const [effects, setEffects] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    api.modeling
      .marginalEffects(sessionId, run.run_id, at)
      .then((res) => { if (!cancelled) setEffects(res) })
      .catch((e) => { if (!cancelled) setError(e.message || t('effects.marginal.failed')) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [sessionId, run.run_id, at]) // eslint-disable-line react-hooks/exhaustive-deps

  const chart = effects ? buildChartData(effects) : null

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <Tabs items={AT_OPTIONS} value={at} onChange={setAt} />

      {loading && <Skeleton className="h-[320px] w-full rounded-token-md" />}

      {!loading && effects && chart && (
        <>
          <Panel>
            <PanelHeader aside={effects.reference && <span className="font-mono">{t('effects.marginal.reference', { ref: effects.reference })}</span>}>
              {effects.kind_fr}
            </PanelHeader>
            <PanelBody className="space-y-5">
              <div style={{ height: Math.max(240, chart.variables.length * 34) }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart.rows} layout="vertical" margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" horizontal={false} />
                    <XAxis
                      type="number"
                      tickFormatter={(v) => `${v} pp`}
                      tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
                      axisLine={{ stroke: 'var(--border)' }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="variable"
                      width={130}
                      tick={{ fill: 'var(--fg-muted)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(v, name) => [`${fmt(v, 3)} pp`, name]}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {chart.categories.map((cat, i) => (
                      <Bar key={cat} dataKey={cat} name={cat} fill={seriesColor(i)} radius={[0, 3, 3, 0]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[12.5px] text-muted leading-relaxed">{effects.message_fr}</p>
              <p className="text-[12px] text-subtle leading-relaxed">{effects.coherence_check.message_fr}</p>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader>{t('effects.marginal.fullTableTitle')}</PanelHeader>
            <PanelBody className="p-0">
              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-[12.5px]">
                  <thead className="sticky top-0 bg-surface-2">
                    <tr className="text-left text-subtle border-b border-border">
                      <th className="py-2 px-3 font-medium">{t('effects.marginal.colVariable')}</th>
                      <th className="py-2 px-3 font-medium">{t('effects.marginal.colCategory')}</th>
                      <th className="py-2 px-3 font-medium text-right">{t('effects.marginal.colEffectPp')}</th>
                      <th className="py-2 px-3 font-medium text-right">{t('effects.marginal.colStdError')}</th>
                      <th className="py-2 px-3 font-medium text-right">{t('effects.marginal.colPValue')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {effects.effects.map((r, i) => (
                      <tr key={i} className="border-b border-border last:border-0">
                        <td className="py-1.5 px-3 font-mono text-fg">{r.variable}</td>
                        <td className="py-1.5 px-3 text-fg">{r.category}</td>
                        <td className="py-1.5 px-3 text-right font-mono tabular-nums text-fg">{fmt(r.effect_pp, 3)}</td>
                        <td className="py-1.5 px-3 text-right font-mono tabular-nums text-muted">{fmt(r.std_error)}</td>
                        <td
                          className="py-1.5 px-3 text-right font-mono tabular-nums"
                          style={{ color: r.p_value !== null && r.p_value < 0.05 ? 'var(--success)' : 'var(--fg-muted)' }}
                        >
                          {r.p_value !== null ? fmt(r.p_value, 3) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PanelBody>
          </Panel>
        </>
      )}
    </div>
  )
}

/* Reshape [{variable, category, effect_pp}] → une ligne par variable, une colonne par modalité. */
function buildChartData(effects) {
  const categories = effects.classes
  const byVar = {}
  for (const r of effects.effects) {
    byVar[r.variable] = byVar[r.variable] || { variable: r.variable }
    byVar[r.variable][r.category] = r.effect_pp
  }
  const variables = Object.keys(byVar)
  return { rows: variables.map((v) => byVar[v]), categories, variables }
}
