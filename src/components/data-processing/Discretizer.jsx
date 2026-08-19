import { useMemo, useState } from 'react'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select } from '../ui.jsx'
import api from '../../lib/api.js'

const METHODS = [
  {
    id: 'equal_width',
    label: 'Largeur égale',
    description: "Divise l'intervalle [min, max] en k classes de même largeur. Simple, sensible aux valeurs extrêmes.",
    params: ['n_bins'],
  },
  {
    id: 'equal_freq',
    label: 'Fréquence égale',
    description: 'Construit k classes contenant chacune le même nombre d\'observations. Robuste, ignore les unités.',
    params: ['n_bins'],
  },
  {
    id: 'quantile',
    label: 'Quantiles personnalisés',
    description: 'Définissez des quantiles arbitraires (ex. 0.25, 0.5, 0.75), utile pour les seuils métier.',
    params: ['quantiles'],
  },
  {
    id: 'semi_auto',
    label: 'Natural Breaks (Jenks)',
    description: 'Optimise la similarité intra-classe (Fisher-Jenks). Idéal pour les données hétérogènes.',
    params: ['n_bins'],
  },
  {
    id: 'manual',
    label: 'Seuils manuels',
    description: 'Spécifiez vos propres points de coupure (ex. 18, 35, 65). Le min et le max sont ajoutés automatiquement.',
    params: ['breaks'],
  },
]

export default function Discretizer() {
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

  const methodDef = useMemo(() => METHODS.find((m) => m.id === method), [method])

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

  if (!loaded) return <Empty title="Aucun dataset" description="Importez d'abord un fichier." />
  if (numCols.length === 0) {
    return <Empty title="Aucune variable numérique" description="La discrétisation nécessite des variables numériques." />
  }

  return (
    <div className="space-y-6">
      {/* Méthode + variable */}
      <Panel>
        <PanelBody>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Variable numérique</Label>
              <Select value={column} onChange={(e) => { setColumn(e.target.value); setPreview(null); setCommitted(null) }}>
                <option value="">Choisir une variable…</option>
                {numCols.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Méthode</Label>
              <Select
                value={method}
                onChange={(e) => { setMethod(e.target.value); setPreview(null); setCommitted(null) }}
                disabled={!column}
              >
                <option value="">Choisir une méthode…</option>
                {METHODS.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </Select>
            </div>
          </div>

          {methodDef && (
            <div className="mt-4 pt-4 border-t border-app">
              <div className="eyebrow fg-subtle mb-1">Description</div>
              <p className="text-[13px] fg-muted max-w-2xl">{methodDef.description}</p>
            </div>
          )}
        </PanelBody>
      </Panel>

      {/* Paramètres */}
      {methodDef && (
        <Panel>
          <PanelHeader>Paramètres</PanelHeader>
          <PanelBody>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              {methodDef.params.includes('n_bins') && (
                <div>
                  <Label>Nombre de classes</Label>
                  <Input type="number" min="2" max="20" value={nBins} onChange={(e) => setNBins(e.target.value)} />
                </div>
              )}
              {methodDef.params.includes('quantiles') && (
                <div>
                  <Label>Quantiles (séparés par virgule)</Label>
                  <Input
                    value={quantiles}
                    onChange={(e) => setQuantiles(e.target.value)}
                    placeholder="0.25, 0.5, 0.75"
                  />
                </div>
              )}
              {methodDef.params.includes('breaks') && (
                <div className="md:col-span-2">
                  <Label>Seuils de coupure</Label>
                  <Input
                    value={breaks}
                    onChange={(e) => setBreaks(e.target.value)}
                    placeholder="ex. 18, 35, 65"
                  />
                </div>
              )}
              <Button onClick={() => run(false)} loading={busy}>
                Prévisualiser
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
              Créer la colonne {column}_gr
            </Button>
            <span className="text-[12px] fg-muted">
              Une nouvelle colonne sera ajoutée au dataset, la colonne d'origine est conservée.
            </span>
          </div>

          {committed && (
            <Alert tone="success">
              Colonne <span className="font-mono">{committed}</span> créée avec succès.
            </Alert>
          )}
        </>
      )}
    </div>
  )
}

function PreviewResults({ preview, column }) {
  const { bins_info, distribution } = preview
  const max = Math.max(1, ...distribution.map((d) => d.count))

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-3">
        <Panel>
          <PanelHeader aside={<span className="font-mono">{distribution.length} classes</span>}>
            Distribution prévue pour <span className="font-mono fg-default">{column}</span>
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
                    <span className="font-mono text-[11px] fg-muted">{d.count.toLocaleString('fr-FR')}</span>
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
          <PanelHeader>Points de coupure</PanelHeader>
          <PanelBody>
            <dl className="space-y-2 text-[13px]">
              <InfoRow label="Méthode" value={bins_info.method} mono />
              {bins_info.n_bins != null && <InfoRow label="n_bins" value={bins_info.n_bins} mono />}
              {bins_info.n_classes != null && <InfoRow label="n_classes" value={bins_info.n_classes} mono />}
              {bins_info.bins && (
                <div>
                  <dt className="eyebrow fg-subtle mb-1 mt-3">Bornes</dt>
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
