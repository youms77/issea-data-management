import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronUp, ChevronDown, Lock, Play } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts'
import { Alert, Button, Label, Panel, PanelBody, PanelHeader, Select, Skeleton, Badge, cn } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

/**
 * Étape 1 — Données & variables.
 * Choix de la cible (filtrée par type de problème ET, en classification, par
 * sous-module — binaire = 2 modalités, multinomial/ordinal = 3+), des
 * explicatives, du pourcentage d'entraînement, et pour l'ordinal : l'ORDRE
 * des modalités. Puis « Préparer les données » : split verrouillé côté serveur.
 *
 * Props :
 *  - task        : "regression" | "classification"
 *  - submodule   : "binary" | "multinomial" | "ordinal" | null (regression)
 *  - setup       : dernière réponse de /setup (ou null)
 *  - onSetup(res): remonte la réponse au parent
 */
export default function SetupStep({ task, submodule, setup, onSetup }) {
  const { t } = useTranslation('modeling')
  const { sessionId, loaded } = useData()
  const [variables, setVariables] = useState([])
  const [loadingVars, setLoadingVars] = useState(false)
  const [error, setError] = useState(null)

  const [target, setTarget] = useState(setup?.target || '')
  const [features, setFeatures] = useState(setup?.features || [])
  const [trainPct, setTrainPct] = useState(setup ? Math.round(setup.train_size * 100) : 80)
  const [classOrder, setClassOrder] = useState(setup?.class_order || [])
  const [loadingModalities, setLoadingModalities] = useState(false)
  const [preparing, setPreparing] = useState(false)

  useEffect(() => {
    if (!loaded || !sessionId) return
    let cancelled = false
    setLoadingVars(true)
    api
      .multivariateVariables(sessionId)
      .then((res) => { if (!cancelled) setVariables(res.variables || []) })
      .catch((e) => { if (!cancelled) setError(e.message || t('setupStep.loadError')) })
      .finally(() => { if (!cancelled) setLoadingVars(false) })
    return () => { cancelled = true }
  }, [sessionId, loaded])

  // Réinitialise le formulaire si l'on change de famille (binaire ↔ multinomiale ↔ ordinale) :
  // le nombre de modalités attendu change, l'ancienne cible n'est plus valide.
  const prevSubmodule = useRefLike(submodule)
  useEffect(() => {
    if (prevSubmodule.current !== submodule) {
      setTarget('')
      setFeatures([])
      setClassOrder([])
      prevSubmodule.current = submodule
    }
  }, [submodule]) // eslint-disable-line react-hooks/exhaustive-deps

  const targetCandidates = useMemo(() => {
    if (task === 'regression') return variables.filter((v) => v.type === 'quantitative')
    return variables.filter((v) => {
      if (v.type !== 'qualitative') return false
      if (submodule === 'binary') return v.unique_count === 2
      if (submodule === 'multinomial' || submodule === 'ordinal') return v.unique_count >= 3
      return true
    })
  }, [variables, task, submodule])

  const featureCandidates = useMemo(
    () => variables.filter((v) => v.name !== target),
    [variables, target],
  )

  // Ordre des modalités (logit ordonné uniquement) : chargé dès que la cible est choisie.
  useEffect(() => {
    if (!(task === 'classification' && submodule === 'ordinal' && target && sessionId)) return
    let cancelled = false
    setLoadingModalities(true)
    api
      .categorical(sessionId, target)
      .then((res) => {
        if (cancelled) return
        const labels = Object.keys(res.value_counts || {}).sort()
        setClassOrder((prev) =>
          prev.length && prev.length === labels.length && prev.every((p) => labels.includes(p)) ? prev : labels
        )
      })
      .catch(() => { if (!cancelled) setClassOrder([]) })
      .finally(() => { if (!cancelled) setLoadingModalities(false) })
    return () => { cancelled = true }
  }, [task, submodule, target, sessionId])

  const toggleFeature = (name) =>
    setFeatures((prev) => (prev.includes(name) ? prev.filter((f) => f !== name) : [...prev, name]))

  const allSelected = featureCandidates.length > 0 && features.length === featureCandidates.length
  const toggleAll = () => setFeatures(allSelected ? [] : featureCandidates.map((v) => v.name))

  const isOrdinal = task === 'classification' && submodule === 'ordinal'

  const prepare = async () => {
    if (!sessionId || !target || features.length === 0) return
    if (isOrdinal && classOrder.length === 0) {
      setError(t('setupStep.needClassOrder'))
      return
    }
    setPreparing(true)
    setError(null)
    try {
      const res = await api.modeling.setup(sessionId, {
        task,
        target,
        features,
        train_size: trainPct / 100,
        submodule: task === 'classification' ? submodule : null,
        class_order: isOrdinal ? classOrder : null,
      })
      onSetup?.(res)
    } catch (e) {
      setError(e.message || t('setupStep.prepareFailed'))
    } finally {
      setPreparing(false)
    }
  }

  if (!loaded) {
    return (
      <Alert tone="neutral">
        {t('setupStep.noSession')}
      </Alert>
    )
  }

  const targetHint = () => {
    if (task === 'regression') {
      if (submodule === 'count') return t('setupStep.targetHint.count')
      if (submodule === 'skewed_positive') return t('setupStep.targetHint.skewedPositive')
      return t('setupStep.targetHint.regression')
    }
    if (submodule === 'binary') return t('setupStep.targetHint.binary')
    if (submodule === 'multinomial') return t('setupStep.targetHint.multinomial')
    if (submodule === 'ordinal') return t('setupStep.targetHint.ordinal')
    return t('setupStep.targetHint.classification')
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <Panel>
        <PanelHeader
          aside={<span className="font-mono">{t('setupStep.variablesAside', { count: variables.length })}</span>}
        >
          {t('setupStep.panelTitle')}
        </PanelHeader>
        <PanelBody className="space-y-6">
          {loadingVars ? (
            <div className="py-8 text-center eyebrow">{t('setupStep.loading')}</div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <Label htmlFor="mod-target" hint={targetHint()}>
                    {t('setupStep.targetLabel')}
                  </Label>
                  <Select
                    id="mod-target"
                    value={target}
                    onChange={(e) => {
                      setTarget(e.target.value)
                      setFeatures((prev) => prev.filter((f) => f !== e.target.value))
                    }}
                  >
                    <option value="">{t('setupStep.targetPlaceholder')}</option>
                    {targetCandidates.map((v) => (
                      <option key={v.name} value={v.name}>{v.name}</option>
                    ))}
                  </Select>
                  {targetCandidates.length === 0 && (
                    <p className="mt-1.5 text-[12px] text-subtle">
                      {task === 'regression'
                        ? t('setupStep.noTarget.regression')
                        : submodule === 'binary'
                          ? t('setupStep.noTarget.binary')
                          : t('setupStep.noTarget.other')}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="mod-train" hint={t('setupStep.trainHint')}>
                    {t('setupStep.trainLabel')} <span className="font-mono text-fg">{trainPct} %</span>
                  </Label>
                  <input
                    id="mod-train"
                    type="range"
                    min={60}
                    max={90}
                    step={5}
                    value={trainPct}
                    onChange={(e) => setTrainPct(Number(e.target.value))}
                    className="w-full accent-[var(--accent)]"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-subtle">
                    <span>60 %</span><span>90 %</span>
                  </div>
                </div>
              </div>

              {isOrdinal && target && (
                <div>
                  <Label hint={t('setupStep.classOrderHint')}>
                    {t('setupStep.classOrderLabel')}
                  </Label>
                  {loadingModalities ? (
                    <Skeleton className="h-24 w-full rounded-token-md" />
                  ) : (
                    <ModalityOrderPicker order={classOrder} onChange={setClassOrder} />
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <Label>{t('setupStep.featuresLabel')}</Label>
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="text-[12px] text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-token"
                  >
                    {allSelected ? t('setupStep.deselectAll') : t('setupStep.selectAll')}
                  </button>
                </div>
                <div className="max-h-56 overflow-y-auto border border-border rounded-token bg-surface divide-y divide-[var(--border)]">
                  {featureCandidates.map((v) => (
                    <label
                      key={v.name}
                      className="flex items-center gap-3 px-3 py-2 text-[13px] cursor-pointer hover:bg-surface-2 transition-colors duration-token"
                    >
                      <input
                        type="checkbox"
                        checked={features.includes(v.name)}
                        onChange={() => toggleFeature(v.name)}
                        className="accent-[var(--accent)]"
                      />
                      <span className="flex-1 text-fg font-mono text-[12px]">{v.name}</span>
                      <Badge tone={v.type === 'quantitative' ? 'accent' : 'neutral'}>
                        {v.type === 'quantitative' ? t('setupStep.quant') : t('setupStep.qual')}
                      </Badge>
                    </label>
                  ))}
                  {featureCandidates.length === 0 && (
                    <div className="px-3 py-4 text-[13px] text-subtle">{t('setupStep.pickTargetFirst')}</div>
                  )}
                </div>
                <p className="mt-1.5 text-[12px] text-subtle">
                  {t('setupStep.featuresCount', { count: features.length })}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Button
                  icon={Play}
                  loading={preparing}
                  disabled={!target || features.length === 0 || (isOrdinal && classOrder.length === 0)}
                  onClick={prepare}
                >
                  {t('setupStep.prepare')}
                </Button>
              </div>
            </>
          )}
        </PanelBody>
      </Panel>

      {/* Garde-fou pédagogique : le test est mis de côté */}
      <Alert tone="info" title={t('setupStep.testAside.title')}>
        {t('setupStep.testAside.body')}
        <span className="inline-flex items-center gap-1 ml-1 text-subtle"><Lock size={12} strokeWidth={2} /></span>
      </Alert>

      {setup && <SetupSummary setup={setup} />}
    </div>
  )
}

/* Petit ref « sans dépendance » (évite un import supplémentaire de useRef ici alors
 * qu'on n'en a besoin que pour comparer l'ancien sous-module). */
function useRefLike(initial) {
  const [ref] = useState(() => ({ current: initial }))
  return ref
}

/* ---------- Ordre des modalités (logit ordonné) — liste réordonnable au clavier ---------- */

function ModalityOrderPicker({ order, onChange }) {
  const { t } = useTranslation('modeling')
  const move = (i, dir) => {
    const j = i + dir
    if (j < 0 || j >= order.length) return
    const next = [...order]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }
  return (
    <ol className="space-y-1.5">
      {order.map((label, i) => (
        <li key={label} className="flex items-center gap-2 rounded-token border border-border bg-surface px-3 py-2">
          <span className="font-mono text-[11px] text-subtle w-5 shrink-0">{i + 1}</span>
          <span className="flex-1 text-[13px] text-fg font-mono truncate">{label}</span>
          <button
            type="button"
            onClick={() => move(i, -1)}
            disabled={i === 0}
            aria-label={t('setupStep.moveUp', { label })}
            className="p-1 rounded-token text-muted hover:text-fg disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <ChevronUp size={14} strokeWidth={2} />
          </button>
          <button
            type="button"
            onClick={() => move(i, 1)}
            disabled={i === order.length - 1}
            aria-label={t('setupStep.moveDown', { label })}
            className="p-1 rounded-token text-muted hover:text-fg disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <ChevronDown size={14} strokeWidth={2} />
          </button>
        </li>
      ))}
    </ol>
  )
}

/* ---------- Carte de résumé après préparation ---------- */

function SetupSummary({ setup }) {
  const { t } = useTranslation('modeling')
  const preview = setup.target_preview
  const imbalance = useMemo(() => {
    if (preview?.kind !== 'categorical' || !preview.classes?.length) return null
    const counts = preview.classes.map((c) => c.count)
    const mx = Math.max(...counts)
    const mn = Math.min(...counts)
    return { ratio: mn > 0 ? mx / mn : Infinity }
  }, [preview])

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{setup.reused_existing_split ? t('setupStep.summary.reused') : t('setupStep.summary.created')}</span>}>
        {t('setupStep.summary.title')}
      </PanelHeader>
      <PanelBody className="space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Stat label={t('setupStep.summary.train')} value={setup.n_train} suffix={t('setupStep.summary.obs')} />
          <Stat label={t('setupStep.summary.test')} value={setup.n_test} suffix={t('setupStep.summary.obs')} />
          <Stat label={t('setupStep.summary.target')} value={setup.target} mono />
          <Stat label={t('setupStep.summary.features')} value={setup.features.length} suffix={t('setupStep.summary.variables')} />
        </div>

        {setup.class_order?.length > 0 && (
          <p className="text-[12.5px] text-muted">
            {t('setupStep.summary.orderKept')} <span className="font-mono text-fg">{setup.class_order.join(' < ')}</span>
          </p>
        )}

        {setup.warnings?.length > 0 && (
          <div className="space-y-2">
            {setup.warnings.map((w, i) => (
              <Alert key={i} tone="warning">{w}</Alert>
            ))}
          </div>
        )}

        {preview?.kind === 'numeric' && preview.histogram?.length > 0 && (
          <div>
            <div className="eyebrow mb-2">{t('setupStep.summary.targetDist')}</div>
            <div className="h-[160px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={preview.histogram} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                  <XAxis dataKey="bin" tick={false} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                  <Tooltip
                    cursor={{ fill: 'var(--accent-weak)' }}
                    contentStyle={{
                      background: 'var(--surface)', border: '1px solid var(--border)',
                      borderRadius: 8, fontSize: 12, color: 'var(--fg)',
                    }}
                  />
                  <Bar dataKey="count" name={t('setupStep.summary.count')} fill="var(--accent)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {preview?.kind === 'categorical' && (
          <div>
            <div className="eyebrow mb-2">{t('setupStep.summary.classCounts')}</div>
            <div style={{ height: Math.max(120, preview.classes.length * 34) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={preview.classes} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 4 }}>
                  <XAxis type="number" tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                  <YAxis type="category" dataKey="label" width={110} tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'var(--accent-weak)' }}
                    contentStyle={{
                      background: 'var(--surface)', border: '1px solid var(--border)',
                      borderRadius: 8, fontSize: 12, color: 'var(--fg)',
                    }}
                  />
                  <Bar dataKey="count" name={t('setupStep.summary.count')} fill="var(--accent)" radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {imbalance && imbalance.ratio >= 3 && <ImbalanceWarning ratio={imbalance.ratio} />}
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}

function ImbalanceWarning({ ratio }) {
  const { t } = useTranslation('modeling')
  const [open, setOpen] = useState(false)
  const r = ratio.toFixed(1)
  return (
    <div className="mt-3">
      <Alert tone="warning" title={t('setupStep.imbalance.title', { ratio: r })}>
        {t('setupStep.imbalance.lead', { ratio: r })}{' '}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-token"
        >
          {open ? t('setupStep.imbalance.hide') : t('setupStep.imbalance.show')}
        </button>
      </Alert>
      {open && (
        <p className="mt-2 text-[12.5px] text-muted leading-relaxed border border-border rounded-token-md bg-surface-2 px-3 py-2.5">
          {t('setupStep.imbalance.bodyPrefix')}{' '}
          <span className="text-fg font-medium">{t('setupStep.imbalance.step1')}</span>{t('setupStep.imbalance.step1rest')}{' '}
          <span className="text-fg font-medium">{t('setupStep.imbalance.step2')}</span>{t('setupStep.imbalance.step2rest')}{' '}
          <span className="text-fg font-medium">{t('setupStep.imbalance.step3')}</span>{t('setupStep.imbalance.step3rest')}
        </p>
      )}
    </div>
  )
}

function Stat({ label, value, suffix, mono = false }) {
  return (
    <div className="rounded-token border border-border bg-surface-2 px-3 py-2.5">
      <div className="eyebrow mb-1">{label}</div>
      <div className={cn('text-[16px] font-semibold text-fg truncate', mono ? 'font-mono text-[14px]' : 'font-mono tabular-nums')}>
        {value}{suffix && <span className="text-[11px] font-normal text-subtle ml-1">{suffix}</span>}
      </div>
    </div>
  )
}