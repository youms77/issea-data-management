import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Input, Label, Panel, PanelBody, PanelHeader, Select, Tabs } from '../ui.jsx'
import api from '../../lib/api.js'

const METHOD_IDS = ['mean', 'median', 'mode', 'constant', 'knn']
const DROP_MODE_IDS = ['rows_any', 'rows_subset', 'columns_threshold']

export default function MissingValues() {
  const { t } = useTranslation('dataProcessing')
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

  if (!loaded) return <Empty title={t('missing.empty')} description={t('missing.emptyBody')} />

  return (
    <div className="space-y-6">
      <HeatmapPanel heatmap={heatmap} loading={loadingHm} />

      <Panel>
        <div className="px-5 pt-4">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'global', label: t('missing.tabGlobal') },
              { value: 'column', label: t('missing.tabColumn') },
              { value: 'drop', label: t('missing.tabDrop') },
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
  const { t } = useTranslation('dataProcessing')
  if (loading && !heatmap) {
    return (
      <Panel><PanelBody><div className="fg-muted text-sm">{t('missing.loadingMap')}</div></PanelBody></Panel>
    )
  }
  if (!heatmap) return null
  const { columns, matrix, n_rows_sampled, per_column_pct } = heatmap

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{n_rows_sampled} × {columns.length}</span>}>
        {t('missing.mapTitle')}
      </PanelHeader>
      <PanelBody>
        <div className="text-[12px] fg-muted mb-4">
          {t('missing.mapLegend', { color: t('missing.mapLegendColor') })}
          {n_rows_sampled > 60 && t('missing.mapScrollHint')}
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
                    title={t('missing.cellTooltip', { column: columns[ci], row: ri + 1, state: v === 1 ? t('missing.cellMissing') : t('missing.cellPresent') })}
                  />
                ))
              )}
            </div>
          </div>
        </div>

        {/* Résumé % par colonne */}
        <div className="mt-5 pt-4 border-t border-app">
          <div className="eyebrow fg-subtle mb-2">{t('missing.pctByColumn')}</div>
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
  const { t } = useTranslation('dataProcessing')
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
      setFeedback({ tone: 'success', msg: t('missing.imputed', { count: r.imputed, remaining: r.after_missing }) })
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] fg-muted">
        {t('missing.globalIntro')}
      </p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <Label>{t('missing.method')}</Label>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHOD_IDS.map((id) => (
              <option key={id} value={id}>{t(`missing.methods.${id}`)}</option>
            ))}
          </Select>
        </div>
        {method === 'constant' && (
          <div>
            <Label>{t('missing.constantValue')}</Label>
            <Input value={constant} onChange={(e) => setConstant(e.target.value)} placeholder={t('missing.constantPlaceholder')} />
          </div>
        )}
        <Button onClick={run} loading={busy} variant="accent">
          {t('missing.applyGlobal')}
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
  const { t } = useTranslation('dataProcessing')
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
        {t('missing.dropIntro')}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {DROP_MODE_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            aria-pressed={mode === id}
            className={
              'text-left rounded-token-md border p-3.5 transition-all duration-token ' +
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ' +
              (mode === id
                ? 'border-[var(--accent)] bg-accent-weak shadow-token-sm'
                : 'border-border bg-surface hover:border-border-strong')
            }
          >
            <span className={'block text-[13.5px] font-semibold mb-1 ' + (mode === id ? 'text-accent' : 'text-fg')}>
              {t(`missing.dropModes.${id}.title`)}
            </span>
            <span className="block text-[12px] fg-muted leading-relaxed">{t(`missing.dropModes.${id}.description`)}</span>
          </button>
        ))}
      </div>

      {mode === 'rows_subset' && (
        <div>
          <Label>{t('missing.requiredColumns')}</Label>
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
          <Label>{t('missing.removeAbove')}</Label>
          <Input
            type="number" min={1} max={100} step={5}
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => run(false)} loading={busy && !preview} disabled={!ready}>
          {t('missing.estimateLoss')}
        </Button>
        {!ready && (
          <span className="text-[12.5px] fg-muted">{t('missing.chooseAtLeastOne')}</span>
        )}
      </div>

      {preview && (
        <div className="rounded-token-md border border-app bg-inset p-4 space-y-3">
          <p className="text-[13px] text-fg leading-relaxed">{preview.message_fr}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label={t('missing.rowsBefore')} value={preview.rows_before} />
            <Stat label={t('missing.rowsAfter')} value={preview.rows_after} />
            <Stat label={t('missing.loss')} value={`${preview.loss_pct} %`} />
            <Stat label={t('missing.colsAfter')} value={preview.columns_after} />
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
              {t('missing.confirmDrop')}
            </Button>
            <span className="text-[12px] fg-subtle">{t('missing.irreversible')}</span>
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
  const { t } = useTranslation('dataProcessing')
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
      setFeedback({ tone: 'success', msg: t('missing.imputedColumn', { count: r.imputed, column }) })
    } catch (e) {
      setFeedback({ tone: 'danger', msg: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] fg-muted">
        {t('missing.columnIntro')}
      </p>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div>
          <Label>{t('missing.column')}</Label>
          <Select value={column} onChange={(e) => setColumn(e.target.value)}>
            <option value="">{t('missing.choose')}</option>
            {columns.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label>{t('missing.method')}</Label>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHOD_IDS.map((id) => (
              <option key={id} value={id}>{t(`missing.methods.${id}`)}</option>
            ))}
          </Select>
        </div>
        {method === 'constant' && (
          <div>
            <Label>{t('missing.constantValue')}</Label>
            <Input value={constant} onChange={(e) => setConstant(e.target.value)} placeholder={t('missing.constantPlaceholderShort')} />
          </div>
        )}
        <Button onClick={run} loading={busy} disabled={!column} variant="accent">
          {t('missing.apply')}
        </Button>
      </div>
      {feedback && <Alert tone={feedback.tone}>{feedback.msg}</Alert>}
    </div>
  )
}
