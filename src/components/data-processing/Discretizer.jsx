import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select } from '../ui.jsx'
import api from '../../lib/api.js'
import { fmtInt } from '../../lib/format.js'

const METHOD_IDS = ['equal_width', 'equal_freq', 'quantile', 'semi_auto', 'manual']
const METHOD_PARAMS = {
  equal_width: ['n_bins'],
  equal_freq: ['n_bins'],
  quantile: ['quantiles'],
  semi_auto: ['n_bins'],
  manual: ['breaks'],
}

export default function Discretizer() {
  const { t } = useTranslation('dataProcessing')
  const { loaded, variableTypes, sessionId, refresh } = useData()
  const numCols = variableTypes?.numeric || []

  const [column, setColumn] = useState('')
  const [method, setMethod] = useState('')
  const [nBins, setNBins] = useState(5)
  const [quantiles, setQuantiles] = useState('0.25, 0.5, 0.75')
  const [breaks, setBreaks] = useState('')

  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [committed, setCommitted] = useState(null)

  const methodParams = useMemo(() => METHOD_PARAMS[method] || [], [method])

  const run = async (commit = false) => {
    if (!column || !method) return
    setBusy(true)
    setError(null)
    try {
      const r = await api.discretize(sessionId, {
        column,
        method,
        n_bins: Number(nBins),
        quantiles,
        breaks,
        commit,
      })
      setPreview(r)
      if (commit) {
        setCommitted(r.committed_as)
        await refresh()
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) return <Empty title={t('discretize.empty')} description={t('discretize.emptyBody')} />
  if (numCols.length === 0) {
    return <Empty title={t('discretize.noneTitle')} description={t('discretize.noneBody')} />
  }

  return (
    <div className="space-y-6">
      {/* Méthode + variable */}
      <Panel>
        <PanelBody>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>{t('discretize.numericVariable')}</Label>
              <Select value={column} onChange={(e) => { setColumn(e.target.value); setPreview(null); setCommitted(null) }}>
                <option value="">{t('discretize.chooseVariable')}</option>
                {numCols.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{t('discretize.method')}</Label>
              <Select
                value={method}
                onChange={(e) => { setMethod(e.target.value); setPreview(null); setCommitted(null) }}
                disabled={!column}
              >
                <option value="">{t('discretize.chooseMethod')}</option>
                {METHOD_IDS.map((id) => (
                  <option key={id} value={id}>{t(`discretize.methods.${id}.label`)}</option>
                ))}
              </Select>
            </div>
          </div>

          {method && (
            <div className="mt-4 pt-4 border-t border-app">
              <div className="eyebrow fg-subtle mb-1">{t('discretize.description')}</div>
              <p className="text-[13px] fg-muted max-w-2xl">{t(`discretize.methods.${method}.description`)}</p>
            </div>
          )}
        </PanelBody>
      </Panel>

      {/* Paramètres */}
      {method && (
        <Panel>
          <PanelHeader>{t('discretize.paramsTitle')}</PanelHeader>
          <PanelBody>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              {methodParams.includes('n_bins') && (
                <div>
                  <Label>{t('discretize.nBins')}</Label>
                  <Input type="number" min="2" max="20" value={nBins} onChange={(e) => setNBins(e.target.value)} />
                </div>
              )}
              {methodParams.includes('quantiles') && (
                <div>
                  <Label>{t('discretize.quantiles')}</Label>
                  <Input
                    value={quantiles}
                    onChange={(e) => setQuantiles(e.target.value)}
                    placeholder="0.25, 0.5, 0.75"
                  />
                </div>
              )}
              {methodParams.includes('breaks') && (
                <div className="md:col-span-2">
                  <Label>{t('discretize.breaks')}</Label>
                  <Input
                    value={breaks}
                    onChange={(e) => setBreaks(e.target.value)}
                    placeholder={t('discretize.breaksPlaceholder')}
                  />
                </div>
              )}
              <Button onClick={() => run(false)} loading={busy}>
                {t('discretize.preview')}
              </Button>
            </div>
          </PanelBody>
        </Panel>
      )}

      {error && <Alert tone="danger">{error}</Alert>}

      {preview && (
        <>
          <PreviewResults preview={preview} column={column} />
          <div className="flex items-center gap-3 flex-wrap">
            <Button
              variant="accent"
              onClick={() => run(true)}
              loading={busy}
            >
              {t('discretize.createColumn', { column })}
            </Button>
            <span className="text-[12px] fg-muted">
              {t('discretize.newColumnNote')}
            </span>
          </div>

          {committed && (
            <Alert tone="success">
              {t('discretize.columnCreated', { name: committed })}
            </Alert>
          )}
        </>
      )}
    </div>
  )
}

function PreviewResults({ preview, column }) {
  const { t } = useTranslation('dataProcessing')
  const { bins_info, distribution } = preview
  const max = Math.max(1, ...distribution.map((d) => d.count))

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-3">
        <Panel>
          <PanelHeader aside={<span className="font-mono">{t('discretize.classesCount', { count: distribution.length })}</span>}>
            {t('discretize.distributionFor', { column: '' })}<span className="font-mono fg-default">{column}</span>
          </PanelHeader>
          <PanelBody>
            <div className="space-y-2.5">
              {distribution.map((d, i) => (
                <div key={d.label} className="group">
                  <div className="flex items-baseline justify-between gap-4 mb-1">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="font-mono text-[10px] fg-subtle">{String(i + 1).padStart(2, '0')}</span>
                      <span className="font-mono text-[12px] truncate">{d.label}</span>
                    </div>
                    <span className="font-mono text-[11px] fg-muted">{fmtInt(d.count)}</span>
                  </div>
                  <div className="h-2 bg-inset rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${(d.count / max) * 100}%`, background: 'var(--accent)' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </PanelBody>
        </Panel>
      </div>

      <div className="lg:col-span-2">
        <Panel>
          <PanelHeader>{t('discretize.breakpointsTitle')}</PanelHeader>
          <PanelBody>
            <dl className="space-y-2 text-[13px]">
              <InfoRow label={t('discretize.method')} value={bins_info.method} mono />
              {bins_info.n_bins != null && <InfoRow label="n_bins" value={bins_info.n_bins} mono />}
              {bins_info.n_classes != null && <InfoRow label="n_classes" value={bins_info.n_classes} mono />}
              {bins_info.bins && (
                <div>
                  <dt className="eyebrow fg-subtle mb-1 mt-3">{t('discretize.boundsLabel')}</dt>
                  <dd className="font-mono text-[12px] fg-default leading-relaxed break-all">
                    [{bins_info.bins.map((b) => Number(b).toFixed(2)).join(', ')}]
                  </dd>
                </div>
              )}
            </dl>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}

function InfoRow({ label, value, mono }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-app pb-1">
      <dt className="eyebrow fg-subtle">{label}</dt>
      <dd className={`${mono ? 'font-mono' : ''} text-[13px]`}>{String(value)}</dd>
    </div>
  )
}
