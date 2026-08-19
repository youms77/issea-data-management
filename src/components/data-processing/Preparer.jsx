import { useMemo, useState } from 'react'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Pill, Tabs } from '../ui.jsx'
import { Sparkles, ArrowUp, ArrowDown, Check } from 'lucide-react'
import api from '../../lib/api.js'

const SCALING_METHODS = [
  { id: 'zscore', label: 'Z-score (standardisation)', desc: 'Centre (moyenne = 0) et réduit (écart-type = 1). Standard pour ACP, régression linéaire, réseaux de neurones.' },
  { id: 'minmax', label: 'Min-Max (0 → 1)',           desc: 'Rescale dans [0, 1]. Préserve la forme de la distribution. Sensible aux outliers.' },
  { id: 'robust', label: 'Robust (médiane + IQR)',    desc: 'Utilise médiane et IQR au lieu de moyenne et écart-type. Recommandé en présence d\'outliers.' },
]

const ENCODING_METHODS = [
  { id: 'label',   label: 'Label Encoding',    desc: 'Un entier par modalité. Adapté aux arbres de décision. À éviter en régression linéaire sur variables nominales.' },
  { id: 'onehot',  label: 'One-Hot Encoding',  desc: 'Une colonne binaire par modalité. Adapté aux nominales de faible cardinalité.' },
  { id: 'ordinal', label: 'Ordinal Encoding',  desc: 'Comme Label mais avec un ordre défini par vous. Utilisez-le pour les variables ordinales (ex. Bas < Moyen < Haut).' },
]

export default function Preparer() {
  const { loaded } = useData()
  const [tab, setTab] = useState('scaling')

  if (!loaded) return <Empty title="Aucun dataset" description="Importez d'abord un fichier." />

  return (
    <div className="space-y-6">
      <AutoPreparedBanner />

      <Panel>
        <div className="px-5 pt-4">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'scaling',  label: 'Normalisation' },
              { value: 'encoding', label: 'Encodage' },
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
  return (
    <div
      className="border border-app rounded-token-md px-5 py-4 flex items-start gap-3"
      style={{ background: 'var(--accent-weak)' }}
    >
      <Sparkles size={18} strokeWidth={1.5} className="text-accent shrink-0 mt-0.5" />
      <div className="text-[13px] fg-muted leading-relaxed">
        <span className="fg-default font-medium">Étape facultative.</span>{' '}
        Si vous ne faites rien ici, une version « prête pour l'analyse » sera générée
        automatiquement au moment d'utiliser l'ACP ou la modélisation
        (standardisation Z-score et encodage Label par défaut). Les modules concernés
        le signaleront clairement.
      </div>
    </div>
  )
}

/* ==================================================================
 * Normalisation
 * ================================================================== */
function ScalingPanel() {
  const { sessionId, variableTypes, transformLog, refresh } = useData()
  const numCols = variableTypes?.numeric || []

  const [selected, setSelected] = useState(new Set())
  const [method, setMethod] = useState('zscore')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const methodDef = SCALING_METHODS.find((m) => m.id === method)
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
      setFeedback({ tone: 'success', msg: `${selected.size} colonne(s) normalisée(s) avec la méthode « ${methodDef.label} ».` })
      setSelected(new Set())
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  if (numCols.length === 0) {
    return <div className="fg-muted text-sm">Aucune variable numérique disponible pour la normalisation.</div>
  }

  return (
    <div className="space-y-5">
      <p className="text-[13px] fg-muted">
        Rescale une ou plusieurs variables numériques. Indispensable avant toute ACP,
        clustering ou régression pénalisée.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Sélecteur de colonnes */}
        <div className="md:col-span-2">
          <div className="flex items-baseline justify-between mb-2">
            <Label>Colonnes à normaliser</Label>
            <div className="flex items-center gap-3 text-[11px]">
              <button className="fg-subtle hover:fg-default" onClick={selectAll}>Tout</button>
              <span className="fg-subtle">·</span>
              <button className="fg-subtle hover:fg-default" onClick={clearAll}>Rien</button>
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
                  {already && <Pill tone="success">déjà {already}</Pill>}
                </button>
              )
            })}
          </div>
        </div>

        {/* Méthode */}
        <div>
          <Label>Méthode</Label>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {SCALING_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </Select>
          <p className="text-[12px] fg-muted mt-3">{methodDef.desc}</p>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="accent" onClick={run} loading={busy} disabled={selected.size === 0}>
          Normaliser ({selected.size})
        </Button>
        <span className="text-[12px] fg-muted">
          La transformation remplace les colonnes sélectionnées.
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

  const methodDef = ENCODING_METHODS.find((m) => m.id === method)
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
      setFeedback({ tone: 'danger', msg: `Impossible de lire « ${col} » : ${e.message}` })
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
            throw new Error(`Ordre non défini pour « ${c} ». Cliquez sur « Définir l'ordre ».`)
          }
          mapping[c] = ordinalMappings[c]
        }
        extra.ordinal_mapping = mapping
      }
      const r = await api.encode(sessionId, cols, method, extra)
      await refresh()
      setFeedback({
        tone: 'success',
        msg: `${cols.length} colonne(s) encodée(s) avec la méthode « ${methodDef.label} ».${
          method === 'onehot' ? ' De nouvelles colonnes binaires ont été créées.' : ''
        }`,
      })
      setSelected(new Set())
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  if (catCols.length === 0) {
    return <div className="fg-muted text-sm">Aucune variable catégorielle disponible pour l'encodage.</div>
  }

  return (
    <div className="space-y-5">
      <p className="text-[13px] fg-muted">
        Transforme les variables catégorielles en représentations numériques exploitables
        par les algorithmes de modélisation.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Sélecteur de colonnes */}
        <div className="md:col-span-2">
          <Label>Colonnes à encoder</Label>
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
                  {already && <Pill tone="success">déjà {already}</Pill>}
                </button>
              )
            })}
          </div>
        </div>

        {/* Méthode */}
        <div>
          <Label>Méthode</Label>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {ENCODING_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </Select>
          <p className="text-[12px] fg-muted mt-3">{methodDef.desc}</p>
        </div>
      </div>

      {/* Éditeur d'ordre (ordinal) */}
      {method === 'ordinal' && selected.size > 0 && (
        <div className="border border-app rounded-token-md bg-inset p-5">
          <div className="flex items-center justify-between mb-3 gap-3">
            <div>
              <div className="eyebrow fg-subtle mb-1">Définir l'ordre</div>
              <p className="text-[12px] fg-muted">
                Réorganisez les modalités dans l'ordre croissant (la première = 0, la dernière = n-1).
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={ensureOrdinalMappings}>
              Charger les modalités
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from(selected).map((col) => (
              <div key={col} className="border border-app rounded-token bg-surface p-3">
                <div className="font-mono text-[11px] fg-subtle mb-2">{col}</div>
                {!ordinalMappings[col] ? (
                  <div className="text-[12px] fg-subtle italic">
                    Cliquez sur « Charger les modalités » pour éditer l'ordre.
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
                          title="Monter"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          className="fg-subtle hover:fg-default disabled:opacity-20"
                          disabled={i === ordinalMappings[col].length - 1}
                          onClick={() => moveValue(col, i, +1)}
                          title="Descendre"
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
          Encoder ({selected.size})
        </Button>
        {method === 'onehot' && (
          <span className="text-[12px] fg-muted">
            Crée une colonne par modalité, limité à 50 modalités par variable.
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
  const { transformLog } = useData()
  const scaling = transformLog?.scaling || {}
  const encoding = transformLog?.encoding || {}
  const hasAny = Object.keys(scaling).length + Object.keys(encoding).length > 0

  if (!hasAny) return null

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{Object.keys(scaling).length + Object.keys(encoding).length} opérations</span>}>
        Transformations enregistrées
      </PanelHeader>
      <PanelBody>
        <p className="text-[12px] fg-muted mb-4">
          Ces transformations seront conservées lors de la génération automatique
          de la version « prête pour l'analyse ».
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {Object.keys(scaling).length > 0 && (
            <div>
              <div className="eyebrow fg-subtle mb-2">Normalisation</div>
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
              <div className="eyebrow fg-subtle mb-2">Encodage</div>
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
