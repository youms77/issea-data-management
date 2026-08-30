import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Sparkles, Upload, Table2, Download, FileSpreadsheet } from 'lucide-react'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Tabs, cn } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

const MODE_CODES = [
  { value: 'manual', icon: Table2 },
  { value: 'file', icon: FileSpreadsheet },
]

/**
 * Étape 8 — Prédiction sur de nouvelles données.
 * Deux modes : formulaire (une ligne) ou import de fichier CSV/Excel.
 *
 * Props :
 *  - run       : run actif (doit exister)
 *  - features  : noms des variables explicatives (setup.features)
 *  - varTypes  : { nomVariable: 'quantitative' | 'qualitative' }
 */
export default function PredictPanel({ run, features = [], varTypes = {} }) {
  const { t } = useTranslation('modeling')
  const MODES = MODE_CODES.map((m) => ({ ...m, label: t(m.value === 'manual' ? 'predict.modeManual' : 'predict.modeFile') }))
  const { sessionId } = useData()
  const [mode, setMode] = useState('manual')
  const [form, setForm] = useState({})
  const [file, setFile] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  if (!run) {
    return (
      <Empty
        icon={Sparkles}
        title={t('predict.emptyTitle')}
        description={t('predict.emptyDesc')}
      />
    )
  }

  const setField = (name, value) => setForm((prev) => ({ ...prev, [name]: value }))

  const predictManual = async () => {
    setLoading(true); setError(null); setResult(null)
    try {
      const row = {}
      for (const f of features) {
        const raw = form[f]
        if (raw === undefined || raw === '') continue
        row[f] = varTypes[f] === 'quantitative' ? Number(raw) : raw
      }
      const res = await api.modeling.predict(sessionId, run.run_id, [row])
      setResult(res)
    } catch (e) {
      setError(e.message || t('predict.failed'))
    } finally {
      setLoading(false)
    }
  }

  const predictFile = async () => {
    if (!file) { setError(t('predict.pickFile')); return }
    setLoading(true); setError(null); setResult(null)
    try {
      const res = await api.modeling.predictFile(sessionId, run.run_id, file)
      setResult(res)
    } catch (e) {
      setError(e.message || t('predict.fileFailed'))
    } finally {
      setLoading(false)
    }
  }

  const downloadCsv = async () => {
    try {
      if (mode === 'manual') {
        const row = {}
        for (const f of features) {
          const raw = form[f]
          if (raw === undefined || raw === '') continue
          row[f] = varTypes[f] === 'quantitative' ? Number(raw) : raw
        }
        await api.modeling.downloadPredictionsCsv(sessionId, run.run_id, [row], 'predictions')
      } else if (result?.rows) {
        await api.modeling.downloadPredictionsCsv(sessionId, run.run_id, result.rows.map(dropPrediction), 'predictions')
      }
    } catch (e) {
      setError(e.message || t('predict.downloadFailed'))
    }
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <Panel>
        <PanelHeader aside={<span className="font-mono">{run.label}</span>}>
          {t('predict.panelTitle')}
        </PanelHeader>
        <PanelBody className="space-y-5">
          <Tabs items={MODES} value={mode} onChange={(v) => { setMode(v); setResult(null); setError(null) }} />

          {mode === 'manual' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {features.map((f) => (
                  <div key={f}>
                    <Label htmlFor={`pred-${f}`}>{f}</Label>
                    <Input
                      id={`pred-${f}`}
                      type={varTypes[f] === 'quantitative' ? 'number' : 'text'}
                      value={form[f] ?? ''}
                      onChange={(e) => setField(f, e.target.value)}
                      placeholder={varTypes[f] === 'quantitative' ? '0' : t('predict.placeholderValue')}
                      className={varTypes[f] === 'quantitative' ? 'font-mono tabular-nums' : ''}
                    />
                  </div>
                ))}
              </div>
              <Button icon={Sparkles} loading={loading} onClick={predictManual}>{t('predict.predict')}</Button>
            </>
          ) : (
            <>
              <div>
                <Label hint={t('predict.fileHint')}>
                  {t('predict.fileLabel')}
                </Label>
                <label className={cn(
                  'flex items-center gap-3 px-4 py-3 rounded-token-md border border-dashed border-border',
                  'bg-surface hover:border-border-strong cursor-pointer transition-colors duration-token'
                )}>
                  <Upload size={16} className="text-muted shrink-0" />
                  <span className="text-[13px] text-muted truncate">
                    {file ? file.name : t('predict.chooseFile')}
                  </span>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <Button icon={Sparkles} loading={loading} onClick={predictFile}>{t('predict.predictFile')}</Button>
            </>
          )}
        </PanelBody>
      </Panel>

      {result?.rows?.length > 0 && (
        <Panel>
          <PanelHeader
            aside={
              <Button size="sm" variant="secondary" icon={Download} onClick={downloadCsv}>
                {t('predict.downloadCsv')}
              </Button>
            }
          >
            {t('predict.resultsTitle', { count: result.rows.length })}
          </PanelHeader>
          <PanelBody className="p-0">
            <PredictionTable columns={result.columns} rows={result.rows} />
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}

function PredictionTable({ columns = [], rows = [] }) {
  const { t } = useTranslation('modeling')
  const cols = useMemo(() => {
    const ordered = columns.filter((c) => c !== 'prediction')
    return [...ordered, 'prediction']
  }, [columns])
  const shown = rows.slice(0, 200)

  return (
    <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
      <table className="w-full text-[12.5px]">
        <thead className="sticky top-0 bg-surface-2">
          <tr className="text-left text-subtle border-b border-border">
            {cols.map((c) => (
              <th key={c} className={cn('py-2 px-3 font-medium whitespace-nowrap',
                c === 'prediction' && 'text-accent')}>
                {c === 'prediction' ? t('predict.colPrediction') : c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr key={i} className="border-b border-border last:border-0 hover:bg-surface-2">
              {cols.map((c) => (
                <td key={c} className={cn('py-1.5 px-3 whitespace-nowrap',
                  typeof row[c] === 'number' ? 'font-mono tabular-nums' : '',
                  c === 'prediction' ? 'text-accent font-medium font-mono tabular-nums' : 'text-fg')}>
                  {formatCell(row[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > shown.length && (
        <p className="text-[12px] text-subtle px-3 py-2">
          {t('predict.truncated', { shown: shown.length, total: rows.length })}
        </p>
      )}
    </div>
  )
}

function formatCell(v) {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'number') return Number.isInteger(v) ? v : v.toFixed(4).replace(/\.?0+$/, '')
  return String(v)
}

function dropPrediction(row) {
  const { prediction, ...rest } = row
  return rest
}
