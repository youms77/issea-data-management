import { useState } from 'react'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Pill } from '../ui.jsx'
import api from '../../lib/api.js'

const METHODS = [
  {
    id: 'iqr',
    label: 'IQR (Inter-Quartile)',
    desc: "Outlier si hors de [Q1 - k·IQR, Q3 + k·IQR]. Non paramétrique, robuste. Par défaut k = 1.5.",
    params: ['iqr_k'],
  },
  {
    id: 'zscore',
    label: 'Z-score',
    desc: 'Outlier si |z| > seuil, où z = (x - moyenne) / écart-type. Suppose une distribution ~ normale.',
    params: ['z_threshold'],
  },
  {
    id: 'iforest',
    label: 'Isolation Forest',
    desc: 'Méthode non supervisée par partitionnement aléatoire. Robuste aux distributions complexes.',
    params: ['contamination'],
  },
]

const STRATEGIES = [
  { id: 'clip', label: 'Winsoriser (borner)', desc: 'Remplace les valeurs extrêmes par les bornes. Préserve la taille du dataset.' },
  { id: 'nan',  label: 'Remplacer par NaN',   desc: 'Transforme en valeurs manquantes, à traiter ensuite via imputation.' },
  { id: 'drop', label: 'Supprimer les lignes', desc: 'Attention : diminue la taille du dataset de façon permanente.' },
  {
    id: 'log',
    label: 'Transformation logarithmique',
    desc: "Applique log(x + 1) à TOUTE la colonne (pas seulement aux valeurs détectées). Réduit l'asymétrie et l'effet des valeurs extrêmes sans les supprimer. Nécessite des valeurs ≥ 0.",
    wholeColumn: true,
  },
  {
    id: 'boxcox',
    label: 'Transformation de Box-Cox',
    desc: "Trouve automatiquement la puissance qui rapproche la distribution d'une gaussienne, sur TOUTE la colonne. Nécessite des valeurs strictement positives (> 0).",
    wholeColumn: true,
  },
]

export default function OutliersPanel() {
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

  const methodDef = METHODS.find((m) => m.id === method)
  const strategyDef = STRATEGIES.find((s) => s.id === strategy)
  const canClip = method !== 'iforest'  // iforest n'a pas de bornes explicites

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

  if (!loaded) return <Empty title="Aucun dataset" description="Importez d'abord un fichier." />
  if (numCols.length === 0) {
    return <Empty title="Aucune variable numérique" description="La détection d'outliers nécessite des variables numériques." />
  }

  return (
    <div className="space-y-6">
      <Panel>
        <PanelHeader>Détection</PanelHeader>
        <PanelBody>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Label>Variable numérique</Label>
              <Select
                value={column}
                onChange={(e) => { setColumn(e.target.value); setDetection(null); setTreated(null); setWarnings([]) }}
              >
                <option value="">Choisir…</option>
                {numCols.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </div>
            <div>
              <Label>Méthode</Label>
              <Select value={method} onChange={(e) => { setMethod(e.target.value); setDetection(null) }}>
                {METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </Select>
            </div>
            <div>
              {method === 'iqr' && (
                <>
                  <Label>Coefficient k</Label>
                  <Input type="number" step="0.1" min="0.5" max="5" value={iqrK} onChange={(e) => setIqrK(e.target.value)} />
                </>
              )}
              {method === 'zscore' && (
                <>
                  <Label>Seuil |z|</Label>
                  <Input type="number" step="0.1" min="1" max="6" value={zThr} onChange={(e) => setZThr(e.target.value)} />
                </>
              )}
              {method === 'iforest' && (
                <>
                  <Label>Contamination (proportion)</Label>
                  <Input type="number" step="0.01" min="0.01" max="0.5" value={contamination} onChange={(e) => setContamination(e.target.value)} />
                </>
              )}
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-app">
            <div className="eyebrow fg-subtle mb-1">Description</div>
            <p className="text-[13px] fg-muted max-w-2xl mb-4">{methodDef.desc}</p>
            <Button onClick={detect} loading={busy} disabled={!column}>Détecter</Button>
          </div>
        </PanelBody>
      </Panel>

      {error && <Alert tone="danger">{error}</Alert>}

      {detection && (
        <>
          <DetectionResult detection={detection} />

          <Panel>
            <PanelHeader aside={<Pill tone={detection.n_outliers > 0 ? 'warn' : 'success'}>
              {detection.n_outliers} à traiter
            </Pill>}>
              Traitement
            </PanelHeader>
            <PanelBody>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div className="md:col-span-2">
                  <Label>Stratégie</Label>
                  <Select value={strategy} onChange={(e) => setStrategy(e.target.value)}>
                    {STRATEGIES.map((s) => (
                      <option
                        key={s.id}
                        value={s.id}
                        disabled={s.id === 'clip' && !canClip}
                      >
                        {s.label}{s.id === 'clip' && !canClip ? ' (indisponible avec Isolation Forest)' : ''}
                      </option>
                    ))}
                  </Select>
                  <p className="text-[12px] fg-muted mt-2">{strategyDef.desc}</p>
                </div>
                <Button
                  variant="accent"
                  onClick={treat}
                  loading={busy}
                  disabled={!strategyDef.wholeColumn && detection.n_outliers === 0}
                >
                  {strategyDef.wholeColumn
                    ? `Transformer la colonne`
                    : `Traiter les ${detection.n_outliers} outlier(s)`}
                </Button>
              </div>
              {strategyDef.wholeColumn && (
                <p className="text-[12px] fg-subtle mt-2">
                  Cette transformation s'applique à toute la colonne « {column} », pas seulement aux
                  {' '}{detection.n_outliers} valeur(s) détectée(s) comme aberrante(s) ci-dessus.
                </p>
              )}
              {treated != null && (
                <div className="mt-4 space-y-3">
                  <Alert tone="success">
                    {treated} observation(s) traitée(s) avec la stratégie « {strategyDef.label} ».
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
  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-2">
        <Panel>
          <PanelHeader>Résultat</PanelHeader>
          <PanelBody>
            <div className="space-y-3">
              <StatLine label="Méthode" value={detection.method} mono />
              <StatLine label="Total observations" value={detection.n_total?.toLocaleString('fr-FR')} />
              <StatLine
                label="Outliers détectés"
                value={`${detection.n_outliers} · ${detection.pct}%`}
                accent={detection.n_outliers > 0}
              />
              {detection.bounds && (
                <>
                  <StatLine label="Borne inférieure" value={detection.bounds.lower?.toFixed(2)} mono />
                  <StatLine label="Borne supérieure" value={detection.bounds.upper?.toFixed(2)} mono />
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
          <PanelHeader>Histogramme</PanelHeader>
          <PanelBody>
            <Histogram detection={detection} />
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}

function Histogram({ detection }) {
  const { histogram, bounds } = detection
  if (!histogram?.counts?.length) return <div className="fg-subtle text-sm">Pas de données</div>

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
