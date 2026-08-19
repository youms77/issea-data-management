import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Card, CardBody, Badge, Select } from '../ui.jsx'
import ChartFrame from '../charts/ChartFrame.jsx'
import {
  ChartDispatcher, GRAPH_TYPES, chartHeight, chartMeta, defaultGraphType, donutWarning, TYPE_META,
} from '../charts/univariate/index.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

export default function VariableCard({ variable, initial }) {
  const { sessionId } = useData()
  const [graphType, setGraphType] = useState(initial.graph_type || defaultGraphType(initial.type))
  const [chartData, setChartData] = useState(initial.chart_data)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const onGraphTypeChange = async (newType) => {
    if (newType === graphType) return
    setGraphType(newType)
    setLoading(true)
    setError(null)
    try {
      const res = await api.univariateChart(sessionId, variable, newType)
      setChartData(res.chart_data)
    } catch (e) {
      setError(e.message || 'Erreur lors du changement de graphique')
    } finally {
      setLoading(false)
    }
  }

  const options = GRAPH_TYPES[initial.type] || []
  const stats = initial.statistics || {}
  const meta = chartMeta(chartData)
  const isQuant = initial.type === 'quantitative'
  const isTexte = initial.type === 'texte'
  const typeMeta = TYPE_META[initial.type] || TYPE_META.qualitative

  return (
    <Card className="mb-5">
      {/* En-tête : nom de variable en monospace (identité « donnée » du design system) */}
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-border">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono text-[15px] text-fg truncate">{variable}</span>
          <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge>
        </div>
        <span className="font-mono text-[11px] text-subtle hidden sm:inline">
          n = {stats.count?.toLocaleString('fr-FR') ?? '—'}
        </span>
      </div>

      <CardBody>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Colonne graphique. `bare` : la figure est déjà dans cette carte,
              une seconde bordure autour n'apporterait qu'un cadre de plus. */}
          <div className="lg:col-span-8">
            <ChartFrame
              bare
              title={meta.title}
              help={meta.help}
              footnote={meta.footnote}
              warning={donutWarning(chartData)}
              state={error ? 'error' : loading ? 'loading' : chartData?.empty ? 'empty' : 'ready'}
              errorMessage={error}
              emptyReason={chartData?.reason}
              height={chartHeight(chartData)}
              fileName={variable}
              actions={
                <div className="flex items-center gap-2">
                  {loading && <Loader2 size={14} className="animate-spin text-subtle" strokeWidth={1.9} />}
                  <div className="w-52">
                    <Select
                      value={graphType}
                      onChange={(e) => onGraphTypeChange(e.target.value)}
                      aria-label="Type de graphique"
                    >
                      {options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              }
            >
              <ChartDispatcher chartData={chartData} stats={stats} />
            </ChartFrame>
          </div>

          {/* Colonne statistiques */}
          <div className="lg:col-span-4 lg:border-l lg:border-border lg:pl-8">
            <div className="eyebrow mb-4">Statistiques</div>
            {isQuant ? (
              <QuantStats stats={stats} />
            ) : isTexte ? (
              <TextStats stats={stats} />
            ) : (
              <QualStats stats={stats} />
            )}
          </div>
        </div>
      </CardBody>
    </Card>
  )
}

/* ---------- groupes de statistiques ---------- */

function QuantStats({ stats }) {
  return (
    <div className="space-y-5 text-[13px]">
      <StatGroup title="Centre">
        <StatRow label="Moyenne" value={fmt(stats.mean)} />
        <StatRow label="Médiane" value={fmt(stats.median)} />
        <StatRow label="Mode" value={fmt(stats.mode)} />
      </StatGroup>
      <StatGroup title="Dispersion">
        <StatRow label="Écart-type" value={fmt(stats.std)} />
        <StatRow label="Variance" value={fmt(stats.variance)} />
        <StatRow label="Étendue" value={fmt(stats.range)} />
        <StatRow label="CV" value={fmt(stats.coefficient_variation)} />
      </StatGroup>
      <StatGroup title="Quantiles">
        <StatRow label="Min" value={fmt(stats.min)} />
        <StatRow label="Q1" value={fmt(stats.q1)} />
        <StatRow label="Q3" value={fmt(stats.q3)} />
        <StatRow label="Max" value={fmt(stats.max)} />
        <StatRow label="IQR" value={fmt(stats.iqr)} />
      </StatGroup>
      <StatGroup title="Forme">
        <StatRow label="Asymétrie" value={fmt(stats.skewness)} hint={skewHint(stats.skewness)} />
        <StatRow label="Aplatissement" value={fmt(stats.kurtosis)} hint={kurtHint(stats.kurtosis)} />
      </StatGroup>
      {stats.shapiro_p_value !== undefined && (
        <StatGroup title="Normalité">
          <StatRow
            label="Shapiro p-value"
            value={fmt(stats.shapiro_p_value, 4)}
            tone={stats.shapiro_p_value > 0.05 ? 'success' : 'warning'}
            hint={
              stats.shapiro_p_value > 0.05
                ? 'compatible avec une loi normale'
                : 'rejet de la normalité'
            }
          />
        </StatGroup>
      )}
      <StatGroup title="Qualité">
        <StatRow label="Manquants" value={`${stats.missing_count ?? 0} (${fmt(stats.missing_percentage, 1)}%)`} />
        <StatRow label="Outliers (IQR)" value={`${stats.outliers_count ?? 0} (${fmt(stats.outliers_percentage, 1)}%)`} />
      </StatGroup>
    </div>
  )
}

function QualStats({ stats }) {
  return (
    <div className="space-y-5 text-[13px]">
      <StatGroup title="Vue d'ensemble">
        <StatRow label="Modalités uniques" value={stats.unique_count ?? '—'} />
        <StatRow label="Mode" value={fmt(stats.mode)} />
        <StatRow label="Fréquence mode" value={`${fmt(stats.mode_frequency)} (${fmt(stats.mode_percentage, 1)}%)`} />
      </StatGroup>
      <StatGroup title="Diversité">
        <StatRow
          label="Entropie (Shannon)"
          value={fmt(stats.entropy)}
          hint={stats.unique_count ? `max théorique ${Math.log2(stats.unique_count).toFixed(2)}` : ''}
        />
        <StatRow label="Indice de Gini" value={fmt(stats.gini_index)} />
        <StatRow label="Indice de Simpson" value={fmt(stats.simpson_index)} />
        <StatRow label="Concentration" value={`${fmt(stats.concentration, 1)}%`} />
      </StatGroup>
      {stats.pareto_categories !== undefined && (
        <StatGroup title="Pareto (80%)">
          <StatRow
            label="Modalités"
            value={stats.pareto_categories}
            hint={`soit ${fmt(stats.pareto_percentage, 1)}% des modalités`}
          />
        </StatGroup>
      )}
      <StatGroup title="Qualité">
        <StatRow
          label="Manquants"
          value={`${stats.missing_count ?? 0} (${fmt(stats.missing_percentage, 1)}%)`}
        />
      </StatGroup>
    </div>
  )
}

function TextStats({ stats }) {
  const topValues = Array.isArray(stats.top_values) ? stats.top_values : []
  return (
    <div className="space-y-5 text-[13px]">
      <StatGroup title="Vue d'ensemble">
        <StatRow label="Valeurs renseignées" value={stats.valid_count ?? '—'} />
        <StatRow
          label="Manquants"
          value={`${stats.missing_count ?? 0} (${fmt(stats.missing_percentage, 1)}%)`}
        />
        <StatRow label="Modalités distinctes" value={stats.unique_count ?? '—'} />
        <StatRow label="Valeurs uniques" value={`${fmt(stats.unique_percentage, 1)}%`} />
      </StatGroup>
      <StatGroup title="Forme du texte">
        <StatRow label="Longueur moyenne" value={`${fmt(stats.avg_length, 1)} car.`} />
        <StatRow label="Mots par valeur (moy.)" value={fmt(stats.avg_word_count, 1)} />
      </StatGroup>
      {topValues.length > 0 && (
        <div>
          <div className="eyebrow mb-2">Valeurs les plus fréquentes</div>
          <ul className="space-y-1.5">
            {topValues.slice(0, 8).map((v, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="truncate flex-1 text-fg" title={v.value}>
                  {v.value}
                </span>
                <span className="font-mono text-[11px] text-subtle shrink-0">
                  {v.count} · {fmt(v.percentage, 1)}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/* ---------- petits blocs ---------- */

function StatGroup({ title, children }) {
  return (
    <div>
      <div className="eyebrow mb-2">{title}</div>
      <dl className="space-y-1">{children}</dl>
    </div>
  )
}

/* Une ligne de statistique, avec son annotation éventuelle.
 *
 * Deux versions ont échoué avant celle-ci. La première mettait l'annotation en
 * `hidden xl:block w-32 truncate` : invisible sous 1280 px, coupée au-dessus.
 * La seconde la posait sur une ligne de texte nue juste en dessous, et cette
 * ligne se confondait avec la statistique suivante : la colonne devenait un
 * bloc touffu où l'œil ne trouvait plus le rythme.
 *
 * L'annotation est maintenant une PASTILLE. Sa forme la détache nettement des
 * lignes de chiffres, elle ne peut donc plus être lue comme une statistique de
 * plus, et rien n'est tronqué. Les pastilles sont déjà le vocabulaire de
 * l'application pour une appréciation courte.
 */
function StatRow({ label, value, hint, tone = 'neutral' }) {
  return (
    <div className="py-0.5">
      <div className="flex items-baseline gap-3">
        <dt className="text-muted flex-1">{label}</dt>
        <dd className="font-mono text-[12px] text-fg text-right">{value ?? '—'}</dd>
      </div>
      {hint && (
        <dd className="mt-1 flex justify-end">
          <Badge tone={tone}>{hint}</Badge>
        </dd>
      )}
    </div>
  )
}

/* ---------- formatage ---------- */

function fmt(v, digits = 3) {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return '∞'
    if (Math.abs(v) >= 10000) return v.toLocaleString('fr-FR', { maximumFractionDigits: 0 })
    return v.toFixed(digits)
  }
  return String(v)
}

function skewHint(v) {
  if (v === null || v === undefined) return ''
  if (Math.abs(v) < 0.5) return 'quasi-symétrique'
  if (v > 0) return 'asymétrie à droite'
  return 'asymétrie à gauche'
}

function kurtHint(v) {
  if (v === null || v === undefined) return ''
  if (Math.abs(v) < 0.5) return 'proche de la normale'
  if (v > 0) return 'queues lourdes'
  return 'queues légères'
}
