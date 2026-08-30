import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Pill, Tabs } from '../ui.jsx'
import { Sparkles, ArrowUp, ArrowDown, Check } from 'lucide-react'
import api from '../../lib/api.js'

const SCALING_METHOD_IDS = ['zscore', 'minmax', 'robust']
const ENCODING_METHOD_IDS = ['label', 'onehot', 'ordinal']

export default function Preparer() {
  const { t } = useTranslation('dataProcessing')
  const { loaded } = useData()
  const [tab, setTab] = useState('scaling')

  if (!loaded) return <Empty title={t('prepare.empty')} description={t('prepare.emptyBody')} />

  return (
    <div className="space-y-6">
      <AutoPreparedBanner />

      <Panel>
        <div className="px-5 pt-4">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'scaling', label: t('prepare.tabScaling') },
              { value: 'encoding', label: t('prepare.tabEncoding') },
            ]}
          />
        </div>
        <PanelBody>
          {tab === 'scaling' ? <ScalingPanel /> : <EncodingPanel />}
        </PanelBody>
      </Panel>

      <TransformLogPanel />
    </div>
  )
}

/* ---------- Bandeau automatique ---------- */
function AutoPreparedBanner() {
  const { t } = useTranslation('dataProcessing')
  return (
    <div
      className="border border-app rounded-token-md px-5 py-4 flex items-start gap-3"
      style={{ background: 'var(--accent-weak)' }}
    >
      <Sparkles size={18} strokeWidth={1.5} className="text-accent shrink-0 mt-0.5" />
      <div className="text-[13px] fg-muted leading-relaxed">
        <span className="fg-default font-medium">{t('prepare.optionalStep')}</span>{' '}
        {t('prepare.autoBanner')}
      </div>
    </div>
  )
}

/* ==================================================================
 * Normalisation
 * ================================================================== */
function ScalingPanel() {
  const { t } = useTranslation('dataProcessing')
  const { sessionId, variableTypes, transformLog, refresh } = useData()
  const numCols = variableTypes?.numeric || []

  const [selected, setSelected] = useState(new Set())
  const [method, setMethod] = useState('zscore')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const scaledLog = transformLog?.scaling || {}

  const toggle = (c) => {
    const next = new Set(selected)
    next.has(c) ? next.delete(c) : next.add(c)
    setSelected(next)
  }

  const selectAll = () => setSelected(new Set(numCols))
  const clearAll = () => setSelected(new Set())

  const run = async () => {
    if (selected.size === 0) return
    setBusy(true)
    setFeedback(null)
    try {
      await api.scale(sessionId, Array.from(selected), method, true)
      await refresh()
      setFeedback({ tone: 'success', msg: t('prepare.scaled', { count: selected.size, method: t(`prepare.scalingMethods.${method}.label`) }) })
      setSelected(new Set())
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  if (numCols.length === 0) {
    return <div className="fg-muted text-sm">{t('prepare.noNumeric')}</div>
  }

  return (
    <div className="space-y-5">
      <p className="text-[13px] fg-muted">
        {t('prepare.scalingIntro')}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Sélecteur de colonnes */}
        <div className="md:col-span-2">
          <div className="flex items-baseline justify-between mb-2">
            <Label>{t('prepare.columnsToScale')}</Label>
            <div className="flex items-center gap-3 text-[11px]">
              <button className="fg-subtle hover:fg-default" onClick={selectAll}>{t('prepare.all')}</button>
              <span className="fg-subtle">·</span>
              <button className="fg-subtle hover:fg-default" onClick={clearAll}>{t('prepare.none')}</button>
            </div>
          </div>
          <div className="border border-app rounded-token max-h-64 overflow-y-auto bg-surface">
            {numCols.map((c) => {
              const isOn = selected.has(c)
              const already = scaledLog[c]
              return (
                <button
                  key={c}
                  onClick={() => toggle(c)}
                  aria-pressed={isOn}
                  className={`w-full text-left px-3 py-2 text-[13px] border-b border-app last:border-b-0 transition-colors flex items-center justify-between gap-2 ${
                    isOn ? 'bg-inset fg-default' : 'fg-muted hover:fg-default hover:bg-inset'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className="inline-flex items-center justify-center w-3.5 h-3.5 border shrink-0 rounded-[3px]"
                      style={
                        isOn
                          ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-fg)' }
                          : { borderColor: 'var(--border-strong)' }
                      }
                    >
                      {isOn && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span className="truncate">{c}</span>
                  </span>
                  {already && <Pill tone="success">{t('prepare.already', { method: already })}</Pill>}
                </button>
              )
            })}
          </div>
        </div>

        {/* Méthode */}
        <div>
          <Label>{t('prepare.method')}</Label>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {SCALING_METHOD_IDS.map((id) => <option key={id} value={id}>{t(`prepare.scalingMethods.${id}.label`)}</option>)}
          </Select>
          <p className="text-[12px] fg-muted mt-3">{t(`prepare.scalingMethods.${method}.desc`)}</p>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="accent" onClick={run} loading={busy} disabled={selected.size === 0}>
          {t('prepare.normalize', { count: selected.size })}
        </Button>
        <span className="text-[12px] fg-muted">
          {t('prepare.replaceNote')}
        </span>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.msg}</Alert>}
    </div>
  )
}

/* ==================================================================
 * Encodage
 * ================================================================== */
function EncodingPanel() {
  const { t } = useTranslation('dataProcessing')
  const { sessionId, variableTypes, transformLog, refresh } = useData()
  const catCols = useMemo(() => {
    if (!variableTypes) return []
    return [...(variableTypes.categorical || []), ...(variableTypes.boolean || [])]
  }, [variableTypes])

  const [selected, setSelected] = useState(new Set())
  const [method, setMethod] = useState('label')
  const [ordinalMappings, setOrdinalMappings] = useState({}) // {col: [v1, v2, ...]}
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const encodedLog = transformLog?.encoding || {}

  const toggle = (c) => {
    const next = new Set(selected)
    next.has(c) ? next.delete(c) : next.add(c)
    setSelected(next)
  }

  // Pour l'ordinal : charger les modalités d'une colonne
  const loadColumnValues = async (col) => {
    try {
      const r = await api.categorical(sessionId, col)
      const vals = Object.keys(r.value_counts || {})
      setOrdinalMappings((prev) => ({ ...prev, [col]: vals }))
    } catch (e) {
      setFeedback({ tone: 'danger', msg: t('prepare.loadColumnError', { column: col, error: e.message }) })
    }
  }

  const ensureOrdinalMappings = async () => {
    for (const col of selected) {
      if (!ordinalMappings[col]) {
        await loadColumnValues(col)
      }
    }
  }

  const moveValue = (col, index, direction) => {
    setOrdinalMappings((prev) => {
      const arr = [...(prev[col] || [])]
      const newIdx = index + direction
      if (newIdx < 0 || newIdx >= arr.length) return prev
      const [v] = arr.splice(index, 1)
      arr.splice(newIdx, 0, v)
      return { ...prev, [col]: arr }
    })
  }

  const run = async () => {
    if (selected.size === 0) return
    setBusy(true)
    setFeedback(null)
    try {
      const cols = Array.from(selected)
      const extra = {}
      if (method === 'ordinal') {
        const mapping = {}
        for (const c of cols) {
          if (!ordinalMappings[c]) {
            throw new Error(t('prepare.orderNotDefined', { column: c }))
          }
          mapping[c] = ordinalMappings[c]
        }
        extra.ordinal_mapping = mapping
      }
      const r = await api.encode(sessionId, cols, method, extra)
      await refresh()
      setFeedback({
        tone: 'success',
        msg: t('prepare.encoded', { count: cols.length, method: t(`prepare.encodingMethods.${method}.label`) })
          + (method === 'onehot' ? t('prepare.onehotNote') : ''),
      })
      setSelected(new Set())
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  if (catCols.length === 0) {
    return <div className="fg-muted text-sm">{t('prepare.noCategorical')}</div>
  }

  return (
    <div className="space-y-5">
      <p className="text-[13px] fg-muted">
        {t('prepare.encodingIntro')}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Sélecteur de colonnes */}
        <div className="md:col-span-2">
          <Label>{t('prepare.columnsToEncode')}</Label>
          <div className="border border-app rounded-token max-h-64 overflow-y-auto bg-surface">
            {catCols.map((c) => {
              const isOn = selected.has(c)
              const already = encodedLog[c]
              return (
                <button
                  key={c}
                  onClick={() => toggle(c)}
                  aria-pressed={isOn}
                  className={`w-full text-left px-3 py-2 text-[13px] border-b border-app last:border-b-0 transition-colors flex items-center justify-between gap-2 ${
                    isOn ? 'bg-inset fg-default' : 'fg-muted hover:fg-default hover:bg-inset'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className="inline-flex items-center justify-center w-3.5 h-3.5 border shrink-0 rounded-[3px]"
                      style={
                        isOn
                          ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: 'var(--accent-fg)' }
                          : { borderColor: 'var(--border-strong)' }
                      }
                    >
                      {isOn && <Check size={11} strokeWidth={3} />}
                    </span>
                    <span className="truncate">{c}</span>
                  </span>
                  {already && <Pill tone="success">{t('prepare.already', { method: already })}</Pill>}
                </button>
              )
            })}
          </div>
        </div>

        {/* Méthode */}
        <div>
          <Label>{t('prepare.method')}</Label>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {ENCODING_METHOD_IDS.map((id) => <option key={id} value={id}>{t(`prepare.encodingMethods.${id}.label`)}</option>)}
          </Select>
          <p className="text-[12px] fg-muted mt-3">{t(`prepare.encodingMethods.${method}.desc`)}</p>
        </div>
      </div>

      {/* Éditeur d'ordre (ordinal) */}
      {method === 'ordinal' && selected.size > 0 && (
        <div className="border border-app rounded-token-md bg-inset p-5">
          <div className="flex items-center justify-between mb-3 gap-3">
            <div>
              <div className="eyebrow fg-subtle mb-1">{t('prepare.defineOrderTitle')}</div>
              <p className="text-[12px] fg-muted">
                {t('prepare.defineOrderBody')}
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={ensureOrdinalMappings}>
              {t('prepare.loadModalities')}
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from(selected).map((col) => (
              <div key={col} className="border border-app rounded-token bg-surface p-3">
                <div className="font-mono text-[11px] fg-subtle mb-2">{col}</div>
                {!ordinalMappings[col] ? (
                  <div className="text-[12px] fg-subtle italic">
                    {t('prepare.clickToEditOrder')}
                  </div>
                ) : (
                  <ul className="space-y-1">
                    {ordinalMappings[col].map((v, i) => (
                      <li key={`${col}-${v}-${i}`} className="flex items-center gap-2 text-[12px]">
                        <span className="font-mono fg-subtle w-5 text-right">{i}</span>
                        <span className="flex-1 truncate">{v}</span>
                        <button
                          className="fg-subtle hover:fg-default disabled:opacity-20"
                          disabled={i === 0}
                          onClick={() => moveValue(col, i, -1)}
                          title={t('prepare.moveUp')}
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          className="fg-subtle hover:fg-default disabled:opacity-20"
                          disabled={i === ordinalMappings[col].length - 1}
                          onClick={() => moveValue(col, i, +1)}
                          title={t('prepare.moveDown')}
                        >
                          <ArrowDown size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="accent" onClick={run} loading={busy} disabled={selected.size === 0}>
          {t('prepare.encode', { count: selected.size })}
        </Button>
        {method === 'onehot' && (
          <span className="text-[12px] fg-muted">
            {t('prepare.onehotHint')}
          </span>
        )}
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.msg}</Alert>}
    </div>
  )
}

/* ==================================================================
 * Journal des transformations
 * ================================================================== */
function TransformLogPanel() {
  const { t } = useTranslation('dataProcessing')
  const { transformLog } = useData()
  const scaling = transformLog?.scaling || {}
  const encoding = transformLog?.encoding || {}
  const hasAny = Object.keys(scaling).length + Object.keys(encoding).length > 0

  if (!hasAny) return null

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{t('prepare.logOperations', { count: Object.keys(scaling).length + Object.keys(encoding).length })}</span>}>
        {t('prepare.logTitle')}
      </PanelHeader>
      <PanelBody>
        <p className="text-[12px] fg-muted mb-4">
          {t('prepare.logIntro')}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {Object.keys(scaling).length > 0 && (
            <div>
              <div className="eyebrow fg-subtle mb-2">{t('prepare.logScaling')}</div>
              <ul className="space-y-1">
                {Object.entries(scaling).map(([col, m]) => (
                  <li key={col} className="flex items-baseline justify-between text-[13px]">
                    <span className="truncate">{col}</span>
                    <Pill tone="success">{m}</Pill>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {Object.keys(encoding).length > 0 && (
            <div>
              <div className="eyebrow fg-subtle mb-2">{t('prepare.logEncoding')}</div>
              <ul className="space-y-1">
                {Object.entries(encoding).map(([col, m]) => (
                  <li key={col} className="flex items-baseline justify-between text-[13px]">
                    <span className="truncate">{col}</span>
                    <Pill tone="success">{m}</Pill>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </PanelBody>
    </Panel>
  )
}
