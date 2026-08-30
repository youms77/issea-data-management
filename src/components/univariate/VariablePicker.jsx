import { useEffect, useState } from 'react'
import { Check, Play, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardHeader, CardBody, Badge, Input, Tabs, Skeleton } from '../ui.jsx'
import { TYPE_META } from '../charts/univariate/index.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

export default function VariablePicker({ onAnalyze, analyzing }) {
  const { t } = useTranslation('univariate')
  const { sessionId, loaded } = useData()
  const [variables, setVariables] = useState([])
  const [selected, setSelected] = useState([])
  const [filter, setFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!loaded || !sessionId) return
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .univariateVariables(sessionId)
      .then((res) => {
        if (!cancelled) setVariables(res.variables || [])
      })
      .catch((e) => {
        if (!cancelled) setError(e.message || t('picker.loadError'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sessionId, loaded, t])

  if (!loaded) {
    return (
      <Alert tone="neutral">
        {t('picker.noDataset')}
      </Alert>
    )
  }

  const filtered = variables.filter((v) => {
    if (typeFilter !== 'all' && v.type !== typeFilter) return false
    if (filter && !v.name.toLowerCase().includes(filter.toLowerCase())) return false
    return true
  })

  const toggle = (name) => {
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    )
  }

  const selectAllVisible = () => {
    const names = filtered.map((v) => v.name)
    setSelected((prev) => Array.from(new Set([...prev, ...names])))
  }

  const clearAll = () => setSelected([])

  const counts = {
    quant: variables.filter((v) => v.type === 'quantitative').length,
    qual: variables.filter((v) => v.type === 'qualitative').length,
    texte: variables.filter((v) => v.type === 'texte').length,
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <Card>
        <CardHeader
          aside={
            <span className="font-mono">
              {t('picker.counts', { total: variables.length, quant: counts.quant, qual: counts.qual, texte: counts.texte })}
            </span>
          }
        >
          {t('picker.available')}
        </CardHeader>
        <CardBody className="space-y-5">
          {/* Barre de filtre */}
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
            <Input
              type="text"
              placeholder={t('picker.filterPlaceholder')}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="flex-1"
              aria-label={t('picker.filterAriaLabel')}
            />
            <Tabs
              value={typeFilter}
              onChange={setTypeFilter}
              items={[
                { value: 'all', label: t('picker.all') },
                { value: 'quantitative', label: t('charts.typeMeta.quantitative.short') },
                { value: 'qualitative', label: t('charts.typeMeta.qualitative.short') },
                { value: 'texte', label: t('charts.typeMeta.texte.short') },
              ]}
            />
          </div>

          {/* Liste */}
          {loading ? (
            <div className="space-y-2 py-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full rounded-token" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-8 text-center text-muted text-sm">
              {t('picker.noMatch')}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)] max-h-[420px] overflow-y-auto -mx-5">
              {filtered.map((v) => {
                const isOn = selected.includes(v.name)
                const meta = TYPE_META[v.type] || TYPE_META.qualitative
                return (
                  <li key={v.name}>
                    <button
                      type="button"
                      onClick={() => toggle(v.name)}
                      className={`w-full flex items-center gap-4 px-5 py-3 text-left transition-colors duration-token hover:bg-surface-2 ${
                        isOn ? 'bg-surface-2' : ''
                      }`}
                    >
                      <span
                        className={`w-4 h-4 shrink-0 rounded-[4px] border flex items-center justify-center transition-colors duration-token ${
                          isOn
                            ? 'border-[var(--accent)] bg-[var(--accent)]'
                            : 'border-border'
                        }`}
                      >
                        {isOn && <Check size={11} strokeWidth={3} color="var(--accent-fg)" />}
                      </span>
                      <span className="flex-1 min-w-0 truncate text-[14px] font-mono text-fg">
                        {v.name}
                      </span>
                      <Badge tone={meta.tone}>
                        {t(`charts.typeMeta.${v.type in TYPE_META ? v.type : 'qualitative'}.short`)}
                      </Badge>
                      <span className="font-mono text-[10px] text-subtle w-20 text-right">
                        {t('picker.uniqueCount', { count: v.unique_count })}
                      </span>
                      <span className="font-mono text-[10px] text-subtle w-16 text-right">
                        {v.missing_pct}% ∅
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          {/* Actions rapides */}
          <div className="flex items-center justify-between pt-4 border-t border-border -mx-5 px-5">
            <div className="flex items-center gap-4 text-[12px] text-muted">
              <button
                onClick={selectAllVisible}
                disabled={!filtered.length}
                className="hover:text-fg disabled:opacity-40 transition-colors duration-token"
              >
                {t('picker.selectAll', { count: filtered.length })}
              </button>
              {selected.length > 0 && (
                <button onClick={clearAll} className="hover:text-fg transition-colors duration-token">
                  {t('picker.clear')}
                </button>
              )}
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Récapitulatif de sélection + bouton d'analyse */}
      <div className="flex flex-col md:flex-row md:items-center gap-4 p-5 rounded-token-md border border-border bg-surface-2">
        <div className="flex-1 min-w-0">
          <div className="eyebrow mb-2">{t('picker.selectionTitle')}</div>
          {selected.length === 0 ? (
            <p className="text-muted text-[13px]">
              {t('picker.selectionEmpty')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {selected.map((name) => (
                <button
                  key={name}
                  onClick={() => toggle(name)}
                  className="group inline-flex items-center gap-1.5 rounded-token border border-border bg-surface pl-2.5 pr-1.5 py-1 text-[12px] font-mono hover:border-border-strong transition-colors duration-token"
                >
                  <span className="text-fg">{name}</span>
                  <X size={11} strokeWidth={2} className="text-subtle group-hover:text-fg" />
                </button>
              ))}
            </div>
          )}
        </div>
        <Button
          variant="primary"
          size="lg"
          icon={Play}
          loading={analyzing}
          disabled={!selected.length}
          onClick={() => onAnalyze(selected)}
        >
          {selected.length ? t('picker.analyzeCount', { count: selected.length }) : t('picker.analyze')}
        </Button>
      </div>
    </div>
  )
}
