import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, AlertTriangle, XCircle, ChevronDown, ListChecks } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts'
import { Alert, Button, Empty, Panel, PanelBody, PanelHeader, Skeleton, cn } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

/**
 * Étape 3 — Vérifications préalables (avant entraînement, sur le train uniquement).
 * Un avertissement n'empêche JAMAIS d'entraîner : garde-fous ≠ blocage.
 *
 * Props :
 *  - modelId : id du modèle sélectionné (ou null)
 *  - modelLabel
 */
export default function PrechecksPanel({ modelId, modelLabel }) {
  const { t } = useTranslation('modeling')
  const { sessionId } = useData()
  const [loading, setLoading] = useState(false)
  const [checks, setChecks] = useState(null)
  const [error, setError] = useState(null)

  if (!modelId) {
    return (
      <Empty
        icon={ListChecks}
        title={t('prechecksPanel.pickModelTitle')}
        description={t('prechecksPanel.pickModelDesc')}
      />
    )
  }

  const run = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.modeling.prechecks(sessionId, modelId)
      setChecks(res.checks || [])
    } catch (e) {
      setError(e.message || t('prechecksPanel.failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <div className="flex items-center gap-3">
        <Button icon={ListChecks} loading={loading} onClick={run}>
          {t('prechecksPanel.run')}
        </Button>
        <span className="text-[12.5px] text-subtle">{t('prechecksPanel.model', { label: modelLabel })}</span>
      </div>

      {loading && (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-token-md" />)}
        </div>
      )}

      {!loading && checks && (
        <div className="space-y-2">
          {checks.map((c) => <CheckRow key={c.id} check={c} />)}
          <p className="text-[12.5px] text-subtle pt-1">
            {t('prechecksPanel.informative')}
          </p>
        </div>
      )}

      {!loading && !checks && (
        <p className="text-[13px] text-muted">
          {t('prechecksPanel.intro')}
        </p>
      )}
    </div>
  )
}

/* ---------- Une ligne de contrôle, avec détail repliable ---------- */

const STATUS = {
  ok: { Icon: CheckCircle2, color: 'var(--success)' },
  warning: { Icon: AlertTriangle, color: 'var(--warning)' },
  error: { Icon: XCircle, color: 'var(--danger)' },
}

function CheckRow({ check }) {
  const { t } = useTranslation('modeling')
  const [open, setOpen] = useState(false)
  const conf = STATUS[check.status] || STATUS.ok
  const statusLabel = t(`prechecksPanel.status.${STATUS[check.status] ? check.status : 'ok'}`)
  const { Icon } = conf
  const hasDetails =
    (check.details?.per_variable?.length > 0) || (check.details?.histogram?.length > 0) ||
    check.id === 'overdispersion' || check.id === 'zero_share'

  return (
    <Panel>
      <button
        type="button"
        onClick={() => hasDetails && setOpen((v) => !v)}
        className={cn(
          'w-full flex items-start gap-3 px-4 py-3 text-left',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded-token-md',
          hasDetails ? 'cursor-pointer' : 'cursor-default'
        )}
        aria-expanded={open}
      >
        <Icon size={17} strokeWidth={1.9} style={{ color: conf.color, marginTop: 1, flexShrink: 0 }} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-fg">{check.label_fr}</span>
            <span className="text-[11px] font-mono" style={{ color: conf.color }}>{statusLabel}</span>
          </div>
          <p className="text-[12.5px] text-muted leading-relaxed mt-0.5">{check.message_fr}</p>
        </div>
        {hasDetails && (
          <ChevronDown
            size={15}
            className={cn('text-subtle shrink-0 mt-1 transition-transform duration-token', open && 'rotate-180')}
          />
        )}
      </button>

      {open && hasDetails && (
        <PanelBody className="pt-0 border-t border-border">
          {check.id === 'target_distribution' && check.details.histogram && (
            <div className="h-[150px] mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={check.details.histogram} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                  <XAxis dataKey="bin" tick={false} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                  <Tooltip
                    cursor={{ fill: 'var(--accent-weak)' }}
                    contentStyle={{
                      background: 'var(--surface)', border: '1px solid var(--border)',
                      borderRadius: 8, fontSize: 12, color: 'var(--fg)',
                    }}
                  />
                  <Bar dataKey="count" name={t('prechecksPanel.detail.count')} fill="var(--accent)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {check.id === 'overdispersion' && check.details && (
            <div className="mt-3 grid grid-cols-3 gap-3">
              <MiniStat label={t('prechecksPanel.detail.mean')} value={check.details.mean} />
              <MiniStat label={t('prechecksPanel.detail.variance')} value={check.details.variance} />
              <MiniStat label={t('prechecksPanel.detail.ratio')} value={check.details.ratio} highlight />
            </div>
          )}

          {check.id === 'zero_share' && check.details && (
            <div className="h-[150px] mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[
                    { label: t('prechecksPanel.detail.observed'), pct: check.details.observed_pct },
                    { label: t('prechecksPanel.detail.expectedPoisson'), pct: check.details.expected_pct },
                  ]}
                  margin={{ top: 4, right: 8, bottom: 4, left: 0 }}
                >
                  <XAxis dataKey="label" tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} unit="%" />
                  <Tooltip
                    cursor={{ fill: 'var(--accent-weak)' }}
                    contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--fg)' }}
                  />
                  <Bar dataKey="pct" name={t('prechecksPanel.detail.zeroShare')} fill="var(--accent)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {check.details?.per_variable?.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-left text-subtle border-b border-border">
                    <th className="py-1.5 pr-4 font-medium">{t('prechecksPanel.detail.variable')}</th>
                    {check.id === 'vif' && <th className="py-1.5 pr-4 font-medium text-right">{t('prechecksPanel.detail.vif')}</th>}
                    {check.id === 'missing_values' && <th className="py-1.5 pr-4 font-medium text-right">{t('prechecksPanel.detail.missingPct')}</th>}
                    {check.id === 'near_zero_variance' && <th className="py-1.5 pr-4 font-medium text-right">{t('prechecksPanel.detail.dominantPct')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {check.details.per_variable.map((row) => (
                    <tr key={row.variable} className="border-b border-border last:border-0">
                      <td className="py-1.5 pr-4 font-mono text-fg">{row.variable}</td>
                      {check.id === 'vif' && (
                        <td className="py-1.5 pr-4 text-right font-mono tabular-nums"
                            style={{ color: row.vif > 10 ? 'var(--danger)' : row.vif > 5 ? 'var(--warning)' : 'var(--fg)' }}>
                          {row.vif}
                        </td>
                      )}
                      {check.id === 'missing_values' && (
                        <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-fg">{row.missing_pct} %</td>
                      )}
                      {check.id === 'near_zero_variance' && (
                        <td className="py-1.5 pr-4 text-right font-mono tabular-nums text-fg">{row.dominant_share_pct} %</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PanelBody>
      )}
    </Panel>
  )
}

/* ---------- Petite statistique mise en avant (aide au choix comptage) ---------- */

function MiniStat({ label, value, highlight = false }) {
  const txt = value === null || value === undefined || Number.isNaN(Number(value))
    ? '—'
    : Number(value).toPrecision(3).replace(/\.?0+$/, (m) => (m.includes('.') ? '' : m))
  return (
    <div className={cn('rounded-token border px-3 py-2', highlight ? 'border-[var(--accent)] bg-accent-weak' : 'border-border bg-surface-2')}>
      <div className="eyebrow mb-1">{label}</div>
      <div className={cn('text-[16px] font-semibold font-mono tabular-nums', highlight ? 'text-accent' : 'text-fg')}>{txt}</div>
    </div>
  )
}
