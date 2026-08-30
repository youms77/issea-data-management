import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Pill } from '../ui.jsx'
import api from '../../lib/api.js'
import { fmtInt } from '../../lib/format.js'

const METHOD_IDS = ['iqr', 'zscore', 'iforest']
const STRATEGY_IDS = ['clip', 'nan', 'drop', 'log', 'boxcox']
const WHOLE_COLUMN_STRATEGIES = new Set(['log', 'boxcox'])

export default function OutliersPanel() {
  const { t } = useTranslation('dataProcessing')
  const { loaded, variableTypes, sessionId, refresh } = useData()
  const numCols = variableTypes?.numeric || []

  const [column, setColumn] = useState('')
  const [method, setMethod] = useState('iqr')
  const [iqrK, setIqrK] = useState(1.5)
  const [zThr, setZThr] = useState(3.0)
  const [contamination, setContamination] = useState(0.05)
  const [strategy, setStrategy] = useState('clip')

  const [detection, setDetection] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [treated, setTreated] = useState(null)
  const [warnings, setWarnings] = useState([])

  const canClip = method !== 'iforest'  // iforest n'a pas de bornes explicites
  const strategyWholeColumn = WHOLE_COLUMN_STRATEGIES.has(strategy)

  const payload = () => ({
    column,
    method,
    iqr_k: method === 'iqr' ? Number(iqrK) : null,
    z_threshold: method === 'zscore' ? Number(zThr) : null,
    contamination: method === 'iforest' ? Number(contamination) : null,
  })

  const detect = async () => {
    if (!column) return
    setBusy(true)
    setError(null)
    setTreated(null)
    setWarnings([])
    try {
      const r = await api.outliersDetect(sessionId, payload())
      setDetection(r)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const treat = async () => {
    if (!detection) return
    setBusy(true)
    setError(null)
    setWarnings([])
    try {
      const r = await api.outliersTreat(sessionId, { ...payload(), strategy })
      await refresh()
      setTreated(r.n_affected)
      setWarnings(r.warnings || [])
      // Re-détecter pour mettre à jour
      const d = await api.outliersDetect(sessionId, payload())
      setDetection(d)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) return <Empty title={t('outliers.empty')} description={t('outliers.emptyBody')} />
  if (numCols.length === 0) {
    return <Empty title={t('outliers.noneTitle')} description={t('outliers.noneBody')} />
  }

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader>{t('outliers.detectionTitle')}</PanelHeader>
        <PanelBody>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>{t('outliers.numericVariable')}</Label>
              <Select
                value={column}
                onChange={(e) => { setColumn(e.target.value); setDetection(null); setTreated(null); setWarnings([]) }}
              >
                <option value="">{t('outliers.choose')}</option>
                {numCols.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
            <div>
              <Label>{t('outliers.method')}</Label>
              <Select value={method} onChange={(e) => { setMethod(e.target.value); setDetection(null) }}>
                {METHOD_IDS.map((id) => <option key={id} value={id}>{t(`outliers.methods.${id}.label`)}</option>)}
              </Select>
            </div>
            <div>
              {method === 'iqr' && (
                <>
                  <Label>{t('outliers.coefficientK')}</Label>
                  <Input type="number" step="0.1" min="0.5" max="5" value={iqrK} onChange={(e) => setIqrK(e.target.value)} />
                </>
              )}
              {method === 'zscore' && (
                <>
                  <Label>{t('outliers.thresholdZ')}</Label>
                  <Input type="number" step="0.1" min="1" max="6" value={zThr} onChange={(e) => setZThr(e.target.value)} />
                </>
              )}
              {method === 'iforest' && (
                <>
                  <Label>{t('outliers.contamination')}</Label>
                  <Input type="number" step="0.01" min="0.01" max="0.5" value={contamination} onChange={(e) => setContamination(e.target.value)} />
                </>
              )}
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-app">
            <div className="eyebrow fg-subtle mb-1">{t('outliers.description')}</div>
            <p className="text-[13px] fg-muted max-w-2xl mb-4">{t(`outliers.methods.${method}.desc`)}</p>
            <Button onClick={detect} loading={busy} disabled={!column}>{t('outliers.detect')}</Button>
          </div>
        </PanelBody>
      </Panel>

      {error && <Alert tone="danger">{error}</Alert>}

      {detection && (
        <>
          <DetectionResult detection={detection} />

          <Panel>
            <PanelHeader aside={<Pill tone={detection.n_outliers > 0 ? 'warn' : 'success'}>
              {t('outliers.toTreat', { count: detection.n_outliers })}
            </Pill>}>
              {t('outliers.treatmentTitle')}
            </PanelHeader>
            <PanelBody>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div className="md:col-span-2">
                  <Label>{t('outliers.strategy')}</Label>
                  <Select value={strategy} onChange={(e) => setStrategy(e.target.value)}>
                    {STRATEGY_IDS.map((id) => (
                      <option
                        key={id}
                        value={id}
                        disabled={id === 'clip' && !canClip}
                      >
                        {t(`outliers.strategies.${id}.label`)}{id === 'clip' && !canClip ? t('outliers.unavailableWithIforest') : ''}
                      </option>
                    ))}
                  </Select>
                  <p className="text-[12px] fg-muted mt-2">{t(`outliers.strategies.${strategy}.desc`)}</p>
                </div>
                <Button
                  variant="accent"
                  onClick={treat}
                  loading={busy}
                  disabled={!strategyWholeColumn && detection.n_outliers === 0}
                >
                  {strategyWholeColumn
                    ? t('outliers.transformColumn')
                    : t('outliers.treatOutliers', { count: detection.n_outliers })}
                </Button>
              </div>
              {strategyWholeColumn && (
                <p className="text-[12px] fg-subtle mt-2">
                  {t('outliers.wholeColumnNote', { column, count: detection.n_outliers })}
                </p>
              )}
              {treated != null && (
                <div className="mt-4 space-y-3">
                  <Alert tone="success">
                    {t('outliers.treated', { count: treated, strategy: t(`outliers.strategies.${strategy}.label`) })}
                  </Alert>
                  {warnings.map((w, i) => <Alert key={i} tone="warning">{w}</Alert>)}
                </div>
              )}
            </PanelBody>
          </Panel>
        </>
      )}
    </div>
  )
}

function DetectionResult({ detection }) {
  const { t } = useTranslation('dataProcessing')
  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-2">
        <Panel>
          <PanelHeader>{t('outliers.resultTitle')}</PanelHeader>
          <PanelBody>
            <div className="space-y-3">
              <StatLine label={t('outliers.method')} value={detection.method} mono />
              <StatLine label={t('outliers.totalObs')} value={fmtInt(detection.n_total)} />
              <StatLine
                label={t('outliers.outliersDetected')}
                value={`${detection.n_outliers} · ${detection.pct}%`}
                accent={detection.n_outliers > 0}
              />
              {detection.bounds && (
                <>
                  <StatLine label={t('outliers.lowerBound')} value={detection.bounds.lower?.toFixed(2)} mono />
                  <StatLine label={t('outliers.upperBound')} value={detection.bounds.upper?.toFixed(2)} mono />
                </>
              )}
              {detection.stats?.q1 != null && (
                <>
                  <StatLine label="Q1" value={detection.stats.q1?.toFixed(2)} mono />
                  <StatLine label="Q3" value={detection.stats.q3?.toFixed(2)} mono />
                  <StatLine label="IQR" value={detection.stats.iqr?.toFixed(2)} mono />
                </>
              )}
            </div>
          </PanelBody>
        </Panel>
      </div>

      <div className="lg:col-span-3">
        <Panel>
          <PanelHeader>{t('outliers.histogramTitle')}</PanelHeader>
          <PanelBody>
            <Histogram detection={detection} />
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}

function Histogram({ detection }) {
  const { t } = useTranslation('dataProcessing')
  const { histogram, bounds } = detection
  if (!histogram?.counts?.length) return <div className="fg-subtle text-sm">{t('outliers.noData')}</div>

  const maxC = Math.max(...histogram.counts)
  const minE = histogram.edges[0]
  const maxE = histogram.edges[histogram.edges.length - 1]
  const range = maxE - minE

  const pct = (val) => ((val - minE) / range) * 100

  return (
    <div className="relative">
      <div className="relative h-32 flex items-end gap-px">
        {histogram.counts.map((c, i) => {
          const x0 = histogram.edges[i]
          const x1 = histogram.edges[i + 1]
          const isOut =
            bounds && (x0 < bounds.lower || x1 > bounds.upper)
          return (
            <div
              key={i}
              title={`[${x0.toFixed(1)}, ${x1.toFixed(1)}) : ${c}`}
              className="flex-1 transition-colors"
              style={{
                height: `${(c / maxC) * 100}%`,
                minHeight: c > 0 ? '2px' : '0',
                background: isOut ? 'var(--accent)' : 'var(--fg)',
              }}
            />
          )
        })}
      </div>

      {/* Marqueurs de bornes */}
      {bounds && (
        <div className="relative h-5 mt-1">
          <span
            className="absolute top-0 w-px h-3"
            style={{ left: `${pct(bounds.lower)}%`, background: 'var(--accent)' }}
          />
          <span
            className="absolute top-0 w-px h-3"
            style={{ left: `${pct(bounds.upper)}%`, background: 'var(--accent)' }}
          />
        </div>
      )}

      <div className="flex justify-between text-[10px] font-mono fg-subtle mt-1">
        <span>{minE.toFixed(1)}</span>
        {bounds && <span className="text-accent">{bounds.lower.toFixed(1)} · {bounds.upper.toFixed(1)}</span>}
        <span>{maxE.toFixed(1)}</span>
      </div>
    </div>
  )
}

function StatLine({ label, value, mono, accent }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-app pb-1">
      <dt className="eyebrow fg-subtle">{label}</dt>
      <dd className={`${mono ? 'font-mono' : ''} text-[13px] ${accent ? 'text-accent' : 'fg-default'}`}>
        {value}
      </dd>
    </div>
  )
}
