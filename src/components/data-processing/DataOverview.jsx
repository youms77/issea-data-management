import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../context/DataContext.jsx'
import { Alert, Button, Empty, Panel, PanelBody, PanelHeader, Pill, Select } from '../ui.jsx'
import api from '../../lib/api.js'
import { fmtInt } from '../../lib/format.js'
import { Copy } from 'lucide-react'

export default function DataOverview() {
  const { t } = useTranslation('dataProcessing')
  const { loaded, summary, variableTypes, preview, columns } = useData()

  if (!loaded) {
    return (
      <Empty
        title={t('overview.empty')}
        description={t('overview.emptyBody')}
      />
    )
  }

  return (
    <div className="space-y-10">
      <MetricsRow summary={summary} />
      <DuplicatesPanel />
      <PreviewTable preview={preview} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <VariableTypesPanel types={variableTypes} totalCols={columns.length} />
        <MissingByColumnPanel summary={summary} />
      </div>
    </div>
  )
}

/* ---------- Stat cards signature (chiffres en mono tabulaire) ---------- */
function MetricsRow({ summary }) {
  const { t } = useTranslation('dataProcessing')
  if (!summary) return null
  const items = [
    { n: fmtInt(summary.n_rows), label: t('overview.metrics.rows.label'), sub: t('overview.metrics.rows.sub') },
    { n: summary.n_cols, label: t('overview.metrics.cols.label'), sub: t('overview.metrics.cols.sub') },
    { n: fmtInt(summary.n_duplicates), label: t('overview.metrics.duplicates.label'), sub: t('overview.metrics.duplicates.sub'), danger: summary.n_duplicates > 0 },
    { n: fmtInt(summary.missing_total), label: t('overview.metrics.missing.label'), sub: t('overview.metrics.missing.sub'), danger: summary.missing_total > 0 },
  ]
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {items.map((it, i) => (
        <div
          key={it.label}
          className="bg-surface border border-app rounded-token-md shadow-token-sm p-5 min-h-[132px] flex flex-col justify-between"
        >
          <div className="font-mono text-[10px] fg-subtle tracking-wider">
            {String(i + 1).padStart(2, '0')} / 04
          </div>
          <div>
            <div
              className={`font-mono text-4xl lg:text-5xl leading-none tracking-tight ${it.danger ? 'text-accent' : 'fg-default'}`}
            >
              {it.n ?? '—'}
            </div>
            <div className="mt-3 text-[13px] fg-default font-medium">{it.label}</div>
            <div className="text-[11px] fg-subtle">{it.sub}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

/* ---------- Aperçu des premières lignes ---------- */
function PreviewTable({ preview }) {
  const { t } = useTranslation('dataProcessing')
  if (!preview) return null
  const { columns, rows } = preview
  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{t('overview.previewAside')}</span>}>
        {t('overview.previewTitle')}
      </PanelHeader>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-app">
              <th className="px-4 py-3 text-left font-mono text-[10px] tracking-[0.16em] fg-subtle">
                #
              </th>
              {columns.map((c) => (
                <th
                  key={c}
                  className="px-4 py-3 text-left font-mono text-[10px] tracking-[0.16em] fg-subtle whitespace-nowrap"
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className="border-b border-app hover:bg-inset transition-colors">
                <td className="px-4 py-3 font-mono text-[11px] fg-subtle">
                  {String(ri + 1).padStart(2, '0')}
                </td>
                {columns.map((c) => (
                  <td key={c} className="px-4 py-3 whitespace-nowrap">
                    {row[c] === null || row[c] === undefined ? (
                      <span className="font-mono text-[11px] fg-subtle italic">null</span>
                    ) : (
                      String(row[c])
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

/* ---------- Types de variables (barre de composition) ---------- */
function VariableTypesPanel({ types, totalCols }) {
  const { t } = useTranslation('dataProcessing')
  const rows = useMemo(() => {
    if (!types) return []
    return [
      { key: 'numeric', cols: types.numeric || [] },
      { key: 'categorical', cols: types.categorical || [] },
      { key: 'datetime', cols: types.datetime || [] },
      { key: 'boolean', cols: types.boolean || [] },
    ].filter((r) => r.cols.length)
  }, [types])

  // Couleurs pilotées par tokens : l'accent pour le type dominant (numérique),
  // dégradé de gris de texte pour les autres. Aucune couleur en dur.
  const tones = {
    numeric: 'var(--accent)',
    categorical: 'var(--fg)',
    datetime: 'var(--fg-muted)',
    boolean: 'var(--fg-subtle)',
  }

  return (
    <Panel>
      <PanelHeader aside={<span className="font-mono">{totalCols} {t('overview.typesColSuffix')}</span>}>
        {t('overview.typesTitle')}
      </PanelHeader>
      <PanelBody>
        {/* Barre de composition empilée */}
        <div className="flex h-2 w-full overflow-hidden mb-6 rounded-full bg-inset">
          {rows.map((r) => (
            <div
              key={r.key}
              style={{ width: `${(r.cols.length / totalCols) * 100}%`, background: tones[r.key] }}
              title={`${t(`overview.typeLabels.${r.key}`)} (${r.cols.length})`}
            />
          ))}
        </div>

        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.key} className="flex items-start gap-3">
              <span
                className="w-2 h-2 mt-1.5 shrink-0 rounded-sm"
                style={{ background: tones[r.key] }}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] font-medium">{t(`overview.typeLabels.${r.key}`)}</span>
                  <span className="font-mono text-[11px] fg-subtle">
                    {r.cols.length} · {Math.round((r.cols.length / totalCols) * 100)}%
                  </span>
                </div>
                <div className="text-[11px] fg-muted mt-1 line-clamp-1">
                  {r.cols.join(' · ')}
                </div>
              </div>
            </li>
          ))}
          {rows.length === 0 && (
            <li className="fg-subtle text-sm">{t('overview.noTypeDetected')}</li>
          )}
        </ul>
      </PanelBody>
    </Panel>
  )
}

/* ---------- Doublons ---------- */
function DuplicatesPanel() {
  const { t } = useTranslation('dataProcessing')
  const { sessionId, summary, refresh, columns } = useData()
  const nDup = summary?.n_duplicates || 0

  const [inspection, setInspection] = useState(null)
  const [inspecting, setInspecting] = useState(false)
  const [keep, setKeep] = useState('first')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)

  const inspect = async () => {
    setInspecting(true)
    setError(null)
    try {
      const r = await api.duplicatesInspect(sessionId)
      setInspection(r)
    } catch (e) {
      setError(e.message)
    } finally {
      setInspecting(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await api.duplicatesRemove(sessionId, keep)
      await refresh()
      setDone(r.removed)
      setInspection(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (nDup === 0) {
    return (
      <div className="border border-app bg-inset rounded-token-md px-5 py-3 flex items-center gap-3">
        <Copy size={16} strokeWidth={1.5} className="fg-subtle shrink-0" />
        <div className="flex-1 text-[13px] fg-muted">
          {t('overview.duplicatesNone')}
        </div>
        <Pill tone="success">{t('overview.duplicatesNoneBadge')}</Pill>
      </div>
    )
  }

  return (
    <Panel>
      <PanelHeader aside={<Pill tone="warn">{t('overview.duplicatesBadge', { count: fmtInt(nDup) })}</Pill>}>
        {t('overview.duplicatesFound')}
      </PanelHeader>
      <PanelBody>
        <p className="text-[13px] fg-muted mb-4">
          {t('overview.duplicatesIntro')}
        </p>

        {!inspection && (
          <Button variant="secondary" onClick={inspect} loading={inspecting}>
            {t('overview.inspect')}
          </Button>
        )}

        {inspection && inspection.preview?.length > 0 && (
          <>
            <div className="mb-4">
              <div className="eyebrow fg-subtle mb-2">
                {t('overview.sampleLabel', { count: inspection.preview.length })}
              </div>
              <div className="overflow-x-auto border border-app rounded-token-md">
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="border-b border-app bg-inset">
                      <th className="px-3 py-2 text-left font-mono text-[10px] tracking-wider fg-subtle">#</th>
                      {columns.slice(0, 8).map((c) => (
                        <th key={c} className="px-3 py-2 text-left font-mono text-[10px] tracking-wider fg-subtle">
                          {c}
                        </th>
                      ))}
                      {columns.length > 8 && <th className="px-3 py-2 fg-subtle">…</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {inspection.preview.map((row) => (
                      <tr key={row._row} className="border-b border-app">
                        <td className="px-3 py-1.5 font-mono fg-subtle">{row._row}</td>
                        {columns.slice(0, 8).map((c) => (
                          <td key={c} className="px-3 py-1.5 whitespace-nowrap">
                            {row[c] === null ? <span className="fg-subtle italic">null</span> : String(row[c])}
                          </td>
                        ))}
                        {columns.length > 8 && <td className="px-3 py-1.5 fg-subtle">…</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <div className="eyebrow fg-subtle mb-2">{t('overview.strategy')}</div>
                <Select value={keep} onChange={(e) => setKeep(e.target.value)}>
                  <option value="first">{t('overview.keepFirst')}</option>
                  <option value="last">{t('overview.keepLast')}</option>
                </Select>
              </div>
              <Button variant="accent" onClick={remove} loading={busy}>
                {t('overview.removeDuplicates')}
              </Button>
            </div>
          </>
        )}

        {done != null && (
          <div className="mt-3">
            <Alert tone="success">{t('overview.duplicatesRemoved', { count: done })}</Alert>
          </div>
        )}
        {error && <div className="mt-3"><Alert tone="danger">{error}</Alert></div>}
      </PanelBody>
    </Panel>
  )
}

/* ---------- Valeurs manquantes par colonne (aperçu — top 5 seulement) ----------
   Le détail complet (toutes les colonnes, imputation) vit dans la section 7
   « Manquants ». Ce bloc n'est qu'un résumé rapide : pas la peine de répéter
   toute la liste ici, ça prendrait de la place pour rien. */
function MissingByColumnPanel({ summary }) {
  const { t } = useTranslation('dataProcessing')
  const TOP_N = 5

  const allEntries = useMemo(() => {
    if (!summary || !summary.missing_percentage) return []
    return Object.entries(summary.missing_percentage)
      .map(([col, pct]) => ({ col, pct: Number(pct) || 0, count: summary.missing_by_column?.[col] || 0 }))
      .filter((e) => e.pct > 0)
      .sort((a, b) => b.pct - a.pct)
  }, [summary])

  const entries = allEntries.slice(0, TOP_N)
  const remaining = allEntries.length - entries.length

  return (
    <Panel>
      <PanelHeader aside={<Pill tone={summary?.missing_total > 0 ? 'warn' : 'success'}>
        {fmtInt(summary?.missing_total) || 0} {t('overview.missingCells')}
      </Pill>}>
        {t('overview.missingTopTitle', { n: TOP_N })}
      </PanelHeader>
      <PanelBody>
        {entries.length === 0 ? (
          <div className="py-8 text-center">
            <div className="fg-default text-lg font-semibold mb-1">{t('overview.allClean')}</div>
            <p className="fg-subtle text-xs">{t('overview.noMissingDetected')}</p>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {entries.map((e) => (
                <div key={e.col}>
                  <div className="flex items-baseline justify-between mb-1 gap-4">
                    <span className="text-[12px] truncate">{e.col}</span>
                    <span className="font-mono text-[11px] fg-subtle shrink-0">
                      {e.pct.toFixed(1)}% · {e.count}
                    </span>
                  </div>
                  <div className="h-1.5 bg-inset overflow-hidden rounded-full">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, e.pct)}%`, background: 'var(--accent)' }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-app flex items-baseline justify-between gap-3">
              <span className="text-[12px] fg-subtle">
                {remaining > 0
                  ? t('overview.moreColumns', { count: remaining })
                  : t('overview.allColumnsShown')}
              </span>
              <a href="#missing" className="text-[12px] font-medium text-accent hover:underline shrink-0">
                {t('overview.seeDetail')}
              </a>
            </div>
          </>
        )}
      </PanelBody>
    </Panel>
  )
}
