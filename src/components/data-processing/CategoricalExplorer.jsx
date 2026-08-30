import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select } from '../ui.jsx'
import api from '../../lib/api.js'
import { fmtInt } from '../../lib/format.js'

export default function CategoricalExplorer() {
  const { t } = useTranslation('dataProcessing')
  const { loaded, variableTypes, sessionId, refresh } = useData()

  const catCols = useMemo(() => {
    if (!variableTypes) return []
    return [...(variableTypes.categorical || []), ...(variableTypes.boolean || [])]
  }, [variableTypes])

  const [column, setColumn] = useState('')
  const [analysis, setAnalysis] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  // État du recodage
  const [oldVal, setOldVal] = useState('')
  const [newVal, setNewVal] = useState('')
  const [recodeBusy, setRecodeBusy] = useState(false)
  const [recodeFb, setRecodeFb] = useState(null)

  useEffect(() => {
    if (!column || !sessionId) return
    let cancelled = false
    ;(async () => {
      setBusy(true)
      setError(null)
      setAnalysis(null)
      try {
        const r = await api.categorical(sessionId, column)
        if (!cancelled) setAnalysis(r)
      } catch (e) {
        if (!cancelled) setError(e.message)
      } finally {
        if (!cancelled) setBusy(false)
      }
    })()
    return () => { cancelled = true }
  }, [column, sessionId])

  const doRecode = async () => {
    if (!oldVal || !newVal) return
    setRecodeBusy(true)
    setRecodeFb(null)
    try {
      const r = await api.recode(sessionId, column, oldVal, newVal)
      setAnalysis(r.analysis)
      await refresh()
      setRecodeFb({ tone: 'success', msg: t('categorical.recoded', { oldValue: oldVal, newValue: newVal }) })
      setOldVal('')
      setNewVal('')
    } catch (e) {
      setRecodeFb({ tone: 'danger', msg: e.message })
    } finally {
      setRecodeBusy(false)
    }
  }

  if (!loaded) return <Empty title={t('categorical.empty')} description={t('categorical.emptyBody')} />

  if (catCols.length === 0) {
    return <Empty title={t('categorical.noneTitle')} description={t('categorical.noneBody')} />
  }

  return (
    <div className="space-y-6">
      {/* Sélecteur */}
      <Panel>
        <PanelBody>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="md:col-span-2">
              <Label>{t('categorical.variableLabel')}</Label>
              <Select value={column} onChange={(e) => setColumn(e.target.value)}>
                <option value="">{t('categorical.chooseVariable')}</option>
                {catCols.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
            <div className="font-mono text-[11px] fg-subtle">
              {t('categorical.availableCount', { count: catCols.length })}
            </div>
          </div>
        </PanelBody>
      </Panel>

      {error && <Alert tone="danger">{error}</Alert>}

      {busy && (
        <Panel><PanelBody>
          <div className="fg-muted text-sm">{t('categorical.analyzing')}</div>
        </PanelBody></Panel>
      )}

      {analysis && !busy && (
        <>
          <AnalysisHeader column={column} analysis={analysis} />
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3"><DistributionChart analysis={analysis} /></div>
            <div className="lg:col-span-2"><ValueCountsTable analysis={analysis} /></div>
          </div>

          {/* Recodage */}
          <Panel>
            <PanelHeader>{t('categorical.recodeTitle')}</PanelHeader>
            <PanelBody>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label>{t('categorical.existingValue')}</Label>
                  <Select value={oldVal} onChange={(e) => setOldVal(e.target.value)}>
                    <option value="">{t('columns.choose')}</option>
                    {Object.keys(analysis.value_counts || {}).map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>{t('categorical.newValue')}</Label>
                  <Input value={newVal} onChange={(e) => setNewVal(e.target.value)} placeholder={t('categorical.newValuePlaceholder')} />
                </div>
                <div className="flex items-end">
                  <Button onClick={doRecode} loading={recodeBusy} disabled={!oldVal || !newVal}>
                    {t('categorical.recode')}
                  </Button>
                </div>
              </div>
              {recodeFb && <div className="mt-3"><Alert tone={recodeFb.tone}>{recodeFb.msg}</Alert></div>}
            </PanelBody>
          </Panel>
        </>
      )}
    </div>
  )
}

function AnalysisHeader({ column, analysis }) {
  const { t } = useTranslation('dataProcessing')
  const items = [
    { v: analysis.unique_count, l: t('categorical.uniqueModalities') },
    { v: fmtInt(analysis.total_count), l: t('categorical.observations') },
    { v: fmtInt(analysis.missing_count), l: t('categorical.missingObs') },
  ]
  return (
    <div className="grid grid-cols-3 gap-4">
      {items.map((s, i) => (
        <div key={i} className="bg-surface border border-app rounded-token-md shadow-token-sm p-5">
          <div className="font-mono text-[10px] fg-subtle tracking-wider">{String(i + 1).padStart(2, '0')}</div>
          <div className="font-mono text-3xl mt-1 fg-default">{s.v ?? '—'}</div>
          <div className="text-[11px] fg-muted mt-1">{s.l} · <span className="font-mono">{column}</span></div>
        </div>
      ))}
    </div>
  )
}

function DistributionChart({ analysis }) {
  const { t } = useTranslation('dataProcessing')
  const entries = useMemo(() => {
    const counts = analysis.value_counts || {}
    const total = Object.values(counts).reduce((a, b) => a + b, 0)
    return Object.entries(counts)
      .map(([k, v]) => ({ key: k, count: v, pct: total ? (v / total) * 100 : 0 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 20)
  }, [analysis])

  const max = Math.max(1, ...entries.map((e) => e.count))

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{t('categorical.top20')}</span>}>{t('categorical.distributionTitle')}</PanelHeader>
      <PanelBody>
        <div className="space-y-2.5">
          {entries.map((e, i) => (
            <div key={e.key} className="group">
              <div className="flex items-baseline justify-between gap-4 mb-1">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="font-mono text-[10px] fg-subtle shrink-0">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="text-[13px] truncate">{e.key}</span>
                </div>
                <span className="font-mono text-[11px] fg-muted shrink-0">
                  {fmtInt(e.count)} · {e.pct.toFixed(1)}%
                </span>
              </div>
              <div className="h-1.5 bg-inset overflow-hidden rounded-full">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${(e.count / max) * 100}%`, background: 'var(--accent)' }}
                />
              </div>
            </div>
          ))}
        </div>
      </PanelBody>
    </Panel>
  )
}

function ValueCountsTable({ analysis }) {
  const { t } = useTranslation('dataProcessing')
  const entries = useMemo(() => {
    return Object.entries(analysis.value_counts || {})
      .map(([k, v]) => ({
        key: k,
        count: v,
        pct: analysis.frequencies?.[k] ?? 0,
      }))
      .sort((a, b) => b.count - a.count)
  }, [analysis])

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{entries.length}</span>}>
        {t('categorical.countsTableTitle')}
      </PanelHeader>
      <div className="max-h-[420px] overflow-y-auto">
        <table className="w-full text-[12px]">
          <thead className="sticky top-0 bg-surface border-b border-app">
            <tr>
              <th className="px-4 py-2.5 text-left font-mono text-[10px] tracking-wider fg-subtle">{t('categorical.modality')}</th>
              <th className="px-4 py-2.5 text-right font-mono text-[10px] tracking-wider fg-subtle">n</th>
              <th className="px-4 py-2.5 text-right font-mono text-[10px] tracking-wider fg-subtle">%</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.key} className="border-b border-app hover:bg-inset">
                <td className="px-4 py-2 truncate">{e.key}</td>
                <td className="px-4 py-2 text-right font-mono">{fmtInt(e.count)}</td>
                <td className="px-4 py-2 text-right font-mono fg-muted">{Number(e.pct).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}
