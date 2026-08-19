import { useEffect, useMemo, useState } from 'react'
import { Sparkles, Upload, Table2, Download, FileSpreadsheet } from 'lucide-react'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Tabs, cn } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

const MODES = [
  { value: 'manual', label: 'Saisie manuelle', icon: Table2 },
  { value: 'file', label: 'Fichier', icon: FileSpreadsheet },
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
        title="Entraînez d'abord un modèle"
        description="La prédiction utilise un modèle entraîné pour estimer la cible sur de nouvelles observations."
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
      setError(e.message || 'La prédiction a échoué')
    } finally {
      setLoading(false)
    }
  }

  const predictFile = async () => {
    if (!file) { setError('Choisissez un fichier .csv ou .xlsx'); return }
    setLoading(true); setError(null); setResult(null)
    try {
      const res = await api.modeling.predictFile(sessionId, run.run_id, file)
      setResult(res)
    } catch (e) {
      setError(e.message || 'La prédiction sur fichier a échoué')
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
      setError(e.message || 'Le téléchargement a échoué')
    }
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <Panel>
        <PanelHeader aside={<span className="font-mono">{run.label}</span>}>
          Prédire sur de nouvelles données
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
                      placeholder={varTypes[f] === 'quantitative' ? '0' : 'valeur'}
                      className={varTypes[f] === 'quantitative' ? 'font-mono tabular-nums' : ''}
                    />
                  </div>
                ))}
              </div>
              <Button icon={Sparkles} loading={loading} onClick={predictManual}>Prédire</Button>
            </>
          ) : (
            <>
              <div>
                <Label hint="Le fichier doit contenir les mêmes colonnes que les variables explicatives.">
                  Fichier de données (.csv ou .xlsx)
                </Label>
                <label className={cn(
                  'flex items-center gap-3 px-4 py-3 rounded-token-md border border-dashed border-border',
                  'bg-surface hover:border-border-strong cursor-pointer transition-colors duration-token'
                )}>
                  <Upload size={16} className="text-muted shrink-0" />
                  <span className="text-[13px] text-muted truncate">
                    {file ? file.name : 'Cliquez pour choisir un fichier…'}
                  </span>
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <Button icon={Sparkles} loading={loading} onClick={predictFile}>Prédire sur le fichier</Button>
            </>
          )}
        </PanelBody>
      </Panel>

      {result?.rows?.length > 0 && (
        <Panel>
          <PanelHeader
            aside={
              <Button size="sm" variant="secondary" icon={Download} onClick={downloadCsv}>
                Télécharger (CSV)
              </Button>
            }
          >
            Prédictions : {result.rows.length} ligne(s)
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
                {c === 'prediction' ? 'Prédiction' : c}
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
          {shown.length} premières lignes affichées sur {rows.length}. Téléchargez le CSV pour tout récupérer.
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
