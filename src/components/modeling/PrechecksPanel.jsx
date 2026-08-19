import { useState } from 'react'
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
  const { sessionId } = useData()
  const [loading, setLoading] = useState(false)
  const [checks, setChecks] = useState(null)
  const [error, setError] = useState(null)

  if (!modelId) {
    return (
      <Empty
        icon={ListChecks}
        title="Choisissez d'abord un modèle"
        description="Les contrôles préalables dépendent du modèle : sélectionnez-en un à l'étape « Choix du modèle »."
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
      setError(e.message || 'Les vérifications ont échoué')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      {error && <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>}

      <div className="flex items-center gap-3">
        <Button icon={ListChecks} loading={loading} onClick={run}>
          Lancer les vérifications
        </Button>
        <span className="text-[12.5px] text-subtle">Modèle : {modelLabel}</span>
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
            Ces contrôles sont informatifs : un avertissement ne vous empêche pas d'entraîner,
            il signale un point à garder en tête au moment d'interpréter les résultats.
          </p>
        </div>
      )}

      {!loading && !checks && (
        <p className="text-[13px] text-muted">
          Les contrôles portent uniquement sur le jeu d'entraînement : taille de l'échantillon,
          valeurs manquantes, distribution de la cible, multicolinéarité, variables quasi constantes.
        </p>
      )}
    </div>
  )
}

/* ---------- Une ligne de contrôle, avec détail repliable ---------- */

const STATUS = {
  ok: { Icon: CheckCircle2, color: 'var(--success)', label: 'OK' },
  warning: { Icon: AlertTriangle, color: 'var(--warning)', label: 'Attention' },
  error: { Icon: XCircle, color: 'var(--danger)', label: 'Problème' },
}

function CheckRow({ check }) {
  const [open, setOpen] = useState(false)
  const conf = STATUS[check.status] || STATUS.ok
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
            <span className="text-[11px] font-mono" style={{ color: conf.color }}>{conf.label}</span>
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
                  <Bar dataKey="count" name="Effectif" fill="var(--accent)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {check.id === 'overdispersion' && check.details && (
            <div className="mt-3 grid grid-cols-3 gap-3">
              <MiniStat label="Moyenne" value={check.details.mean} />
              <MiniStat label="Variance" value={check.details.variance} />
              <MiniStat label="Ratio variance / moyenne" value={check.details.ratio} highlight />
            </div>
          )}

          {check.id === 'zero_share' && check.details && (
            <div className="h-[150px] mt-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={[
                    { label: 'Observé', pct: check.details.observed_pct },
                    { label: 'Attendu (Poisson)', pct: check.details.expected_pct },
                  ]}
                  margin={{ top: 4, right: 8, bottom: 4, left: 0 }}
                >
                  <XAxis dataKey="label" tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--fg-muted)', fontSize: 11 }} axisLine={false} tickLine={false} width={40} unit="%" />
                  <Tooltip
                    cursor={{ fill: 'var(--accent-weak)' }}
                    contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--fg)' }}
                  />
                  <Bar dataKey="pct" name="Part de zéros (%)" fill="var(--accent)" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {check.details?.per_variable?.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-left text-subtle border-b border-border">
                    <th className="py-1.5 pr-4 font-medium">Variable</th>
                    {check.id === 'vif' && <th className="py-1.5 pr-4 font-medium text-right">VIF</th>}
                    {check.id === 'missing_values' && <th className="py-1.5 pr-4 font-medium text-right">% manquant</th>}
                    {check.id === 'near_zero_variance' && <th className="py-1.5 pr-4 font-medium text-right">% modalité dominante</th>}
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
