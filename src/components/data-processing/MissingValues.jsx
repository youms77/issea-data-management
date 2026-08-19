import { useEffect, useMemo, useState } from 'react'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Tabs } from '../ui.jsx'
import api from '../../lib/api.js'

const METHODS = [
  { id: 'mean',     label: 'Moyenne',  scope: 'numeric' },
  { id: 'median',   label: 'Médiane',  scope: 'numeric' },
  { id: 'mode',     label: 'Mode',     scope: 'any' },
  { id: 'constant', label: 'Constante',scope: 'any' },
  { id: 'knn',      label: 'KNN (k=5)',scope: 'numeric' },
]

/* Les trois façons de supprimer, et la situation à laquelle chacune répond.
   Imputer n'est pas obligatoire : sur des manques indépendants de ce qu'on
   étudie, l'analyse sur cas complets reste sans biais, là où l'imputation par
   la moyenne contracte la variance et affaiblit les corrélations. */
const DROP_MODES = [
  {
    id: 'rows_any',
    title: 'Analyse sur cas complets',
    description: "Ne garder que les observations entièrement renseignées. C'est le comportement par défaut de la plupart des logiciels de statistique.",
  },
  {
    id: 'rows_subset',
    title: 'Exiger certaines variables',
    description: "Ne supprimer une observation que si les variables qui comptent pour votre analyse lui manquent. Moins coûteux que les cas complets.",
  },
  {
    id: 'columns_threshold',
    title: 'Retirer les variables trop vides',
    description: "Supprimer les colonnes au-delà d'un taux de valeurs manquantes. Aucune observation n'est perdue.",
  },
]

export default function MissingValues() {
  const { loaded, sessionId, summary, columns, refresh } = useData()
  const [heatmap, setHeatmap] = useState(null)
  const [loadingHm, setLoadingHm] = useState(false)
  const [tab, setTab] = useState('global')

  useEffect(() => {
    if (!loaded || !sessionId) return
    let cancelled = false
    ;(async () => {
      setLoadingHm(true)
      try {
        const r = await api.missingHeatmap(sessionId)
        if (!cancelled) setHeatmap(r)
      } finally {
        if (!cancelled) setLoadingHm(false)
      }
    })()
    return () => { cancelled = true }
  }, [loaded, sessionId, summary]) // rafraîchir si le résumé change

  if (!loaded) return <Empty title="Aucun dataset" description="Importez d'abord un fichier." />

  return (
    <div className="space-y-6">
      <HeatmapPanel heatmap={heatmap} loading={loadingHm} />

      <Panel>
        <div className="px-5 pt-4">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'global', label: 'Imputation globale' },
              { value: 'column', label: 'Par colonne' },
              { value: 'drop', label: 'Suppression' },
            ]}
          />
        </div>
        <PanelBody>
          {tab === 'global' && <GlobalImpute onDone={refresh} sessionId={sessionId} />}
          {tab === 'column' && <ColumnImpute onDone={refresh} sessionId={sessionId} columns={columns} />}
          {tab === 'drop' && <DropMissing onDone={refresh} sessionId={sessionId} columns={columns} />}
        </PanelBody>
      </Panel>
    </div>
  )
}

function HeatmapPanel({ heatmap, loading }) {
  if (loading && !heatmap) {
    return (
      <Panel><PanelBody><div className="fg-muted text-sm">Chargement de la carte…</div></PanelBody></Panel>
    )
  }
  if (!heatmap) return null
  const { columns, matrix, n_rows_sampled, per_column_pct } = heatmap

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{n_rows_sampled} × {columns.length}</span>}>
        Carte des valeurs manquantes
      </PanelHeader>
      <PanelBody>
        <div className="text-[12px] fg-muted mb-4">
          Chaque cellule représente une observation. En <span className="text-accent">couleur</span> : valeur manquante.
          {n_rows_sampled > 60 && ' Faites défiler verticalement pour voir les autres lignes.'}
        </div>

        <div className="border border-app rounded-token bg-canvas">
          {/* Zone défilante : hauteur bornée, quel que soit le nombre de lignes du dataset */}
          <div className="max-h-[300px] overflow-y-auto overflow-x-auto">
            <div
              className="inline-grid"
              style={{
                gridTemplateColumns: `repeat(${columns.length}, minmax(6px, 1fr))`,
                gap: '1px',
                minWidth: `${columns.length * 8}px`,
                width: '100%',
              }}
            >
              {matrix.flatMap((row, ri) =>
                row.map((v, ci) => (
                  <div
                    key={`${ri}-${ci}`}
                    className={v === 1 ? '' : 'bg-inset'}
                    style={{ height: '3px', background: v === 1 ? 'var(--accent)' : undefined }}
                    title={`${columns[ci]}, ligne ${ri + 1} : ${v === 1 ? 'manquant' : 'présent'}`}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Résumé % par colonne */}
        <div className="mt-5 pt-4 border-t border-app">
          <div className="eyebrow fg-subtle mb-2">% de valeurs manquantes par colonne</div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-1.5">
            {columns.map((c) => (
              <div key={c} className="flex items-baseline justify-between gap-2">
                <span className="text-[12px] truncate">{c}</span>
                <span
                  className={`font-mono text-[11px] ${per_column_pct[c] > 0 ? 'text-accent' : 'fg-subtle'}`}
                >
                  {Number(per_column_pct[c] || 0).toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </PanelBody>
    </Panel>
  )
}

function GlobalImpute({ onDone, sessionId }) {
  const [method, setMethod] = useState('mean')
  const [constant, setConstant] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const run = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      const r = await api.impute(sessionId, {
        scope: 'global',
        method,
        constant_value: method === 'constant' ? constant : null,
      })
      await onDone?.()
      setFeedback({ tone: 'success', msg: `${r.imputed} cellule(s) imputée(s). Il reste ${r.after_missing} manquant(s).` })
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] fg-muted">
        L'imputation globale applique la méthode à toutes les colonnes éligibles.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <Label>Méthode</Label>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </Select>
        </div>
        {method === 'constant' && (
          <div>
            <Label>Valeur constante</Label>
            <Input value={constant} onChange={(e) => setConstant(e.target.value)} placeholder="ex. 0 ou 'Inconnu'" />
          </div>
        )}
        <Button onClick={run} loading={busy} variant="accent">
          Appliquer globalement
        </Button>
      </div>
      {feedback && <Alert tone={feedback.tone}>{feedback.msg}</Alert>}
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Suppression
   -----------------------------------------------------------------------------
   Le coût est TOUJOURS annoncé avant d'être payé : on interroge le serveur sans
   `commit`, on affiche combien de lignes ou de colonnes partiraient, et le
   bouton de validation n'apparaît qu'ensuite. Une suppression ne se défait pas.
--------------------------------------------------------------------------- */

function DropMissing({ onDone, sessionId, columns }) {
  const [mode, setMode] = useState('rows_any')
  const [subset, setSubset] = useState([])
  const [threshold, setThreshold] = useState(50)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const payload = useMemo(
    () => ({ mode, columns: subset, threshold: Number(threshold) || 0 }),
    [mode, subset, threshold],
  )

  /* Changer un réglage périme l'aperçu : on ne valide jamais un chiffre
     qui ne correspond plus à ce qui est à l'écran. */
  useEffect(() => { setPreview(null); setFeedback(null) }, [mode, subset, threshold])

  const ready = mode !== 'rows_subset' || subset.length > 0

  const run = async (commit) => {
    setBusy(true)
    try {
      const r = await api.dropMissing(sessionId, { ...payload, commit })
      if (commit) {
        await onDone?.()
        setPreview(null)
        setSubset([])
        setFeedback({ tone: 'success', msg: r.message_fr })
      } else {
        setPreview(r)
      }
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  const toggle = (c) => setSubset((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))

  return (
    <div className="space-y-5">
      <p className="text-[13px] fg-muted">
        Imputer n'est pas obligatoire. Quand les valeurs manquent indépendamment de ce que vous
        étudiez, écarter les observations concernées reste sans biais, alors que les remplacer par
        la moyenne resserre artificiellement la distribution et affaiblit les liens entre variables.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {DROP_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            aria-pressed={mode === m.id}
            className={
              'text-left rounded-token-md border p-3.5 transition-all duration-token ' +
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ' +
              (mode === m.id
                ? 'border-[var(--accent)] bg-accent-weak shadow-token-sm'
                : 'border-border bg-surface hover:border-border-strong')
            }
          >
            <span className={'block text-[13.5px] font-semibold mb-1 ' + (mode === m.id ? 'text-accent' : 'text-fg')}>
              {m.title}
            </span>
            <span className="block text-[12px] fg-muted leading-relaxed">{m.description}</span>
          </button>
        ))}
      </div>

      {mode === 'rows_subset' && (
        <div>
          <Label>Variables qui doivent être renseignées</Label>
          <div className="flex flex-wrap gap-2 mt-1.5">
            {columns.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => toggle(c)}
                aria-pressed={subset.includes(c)}
                className={
                  'px-2.5 py-1.5 rounded-token text-[12.5px] border transition-all duration-token ' +
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ' +
                  (subset.includes(c)
                    ? 'border-[var(--accent)] bg-accent-weak text-accent'
                    : 'border-border bg-surface fg-muted hover:text-fg hover:border-border-strong')
                }
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === 'columns_threshold' && (
        <div className="max-w-xs">
          <Label>Retirer les colonnes au-delà de (%)</Label>
          <Input
            type="number" min={1} max={100} step={5}
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => run(false)} loading={busy && !preview} disabled={!ready}>
          Estimer la perte
        </Button>
        {!ready && (
          <span className="text-[12.5px] fg-muted">Choisissez au moins une variable.</span>
        )}
      </div>

      {preview && (
        <div className="rounded-token-md border border-app bg-inset p-4 space-y-3">
          <p className="text-[13px] text-fg leading-relaxed">{preview.message_fr}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Observations avant" value={preview.rows_before} />
            <Stat label="Observations après" value={preview.rows_after} />
            <Stat label="Perte" value={`${preview.loss_pct} %`} />
            <Stat label="Variables après" value={preview.columns_after} />
          </div>

          {preview.warnings.map((w, i) => (
            <Alert key={i} tone="warning">{w}</Alert>
          ))}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              onClick={() => run(true)}
              loading={busy}
              variant="danger"
              disabled={preview.rows_after === 0
                || (preview.mode === 'columns_threshold' && preview.columns_removed.length === 0)}
            >
              Confirmer la suppression
            </Button>
            <span className="text-[12px] fg-subtle">Cette action ne peut pas être annulée.</span>
          </div>
        </div>
      )}

      {feedback && <Alert tone={feedback.tone}>{feedback.msg}</Alert>}
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div>
      <div className="text-[11.5px] fg-muted">{label}</div>
      <div className="text-[17px] font-semibold text-fg font-mono tabular-nums">{value}</div>
    </div>
  )
}

function ColumnImpute({ onDone, sessionId, columns }) {
  const [column, setColumn] = useState('')
  const [method, setMethod] = useState('mean')
  const [constant, setConstant] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const run = async () => {
    if (!column) return
    setBusy(true)
    setFeedback(null)
    try {
      const r = await api.impute(sessionId, {
        scope: 'column',
        column,
        method,
        constant_value: method === 'constant' ? constant : null,
      })
      await onDone?.()
      setFeedback({ tone: 'success', msg: `${r.imputed} cellule(s) imputée(s) dans ${column}.` })
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] fg-muted">
        L'imputation par colonne cible une seule variable. Utile pour les stratégies mixtes.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div>
          <Label>Colonne</Label>
          <Select value={column} onChange={(e) => setColumn(e.target.value)}>
            <option value="">Choisir…</option>
            {columns.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Méthode</Label>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </Select>
        </div>
        {method === 'constant' && (
          <div>
            <Label>Valeur constante</Label>
            <Input value={constant} onChange={(e) => setConstant(e.target.value)} placeholder="ex. 0" />
          </div>
        )}
        <Button onClick={run} loading={busy} disabled={!column} variant="accent">
          Appliquer
        </Button>
      </div>
      {feedback && <Alert tone={feedback.tone}>{feedback.msg}</Alert>}
    </div>
  )
}
