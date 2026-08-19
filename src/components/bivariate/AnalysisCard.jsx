import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Panel, PanelBody, PanelHeader, Select, cn } from '../ui.jsx'
import ChartFrame from '../charts/ChartFrame.jsx'
import { ChartDispatcher, chartHeight, chartMeta } from '../charts/bivariate/index.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

const TYPE_LABEL = {
  quant_quant: 'Quantitative × Quantitative',
  quant_qual:  'Quantitative × Qualitative',
  qual_qual:   'Qualitative × Qualitative',
}

/* Sous-titre de la figure : le type d'analyse, le nom du graphique affiché, et
   surtout le nombre de paires réellement utilisées. Les paires écartées faute
   de valeur sont annoncées, pas passées sous silence. */
function buildSubtitle(analysis, chartTitle) {
  const kept = analysis.complete_cases
  const total = analysis.n_obs
  const parts = [TYPE_LABEL[analysis.analysis_type], chartTitle]
  if (kept != null) {
    const dropped = total != null && total > kept ? total - kept : 0
    parts.push(
      dropped
        ? `n = ${kept.toLocaleString('fr-FR')} sur ${total.toLocaleString('fr-FR')} (${dropped.toLocaleString('fr-FR')} paires écartées faute de valeur)`
        : `n = ${kept.toLocaleString('fr-FR')}`
    )
  }
  return parts.filter(Boolean).join(' · ')
}

export default function AnalysisCard({ analysis }) {
  const { sessionId } = useData()
  const [graphType, setGraphType] = useState(analysis.graph_type)
  const [chartData, setChartData] = useState(analysis.chart_data)
  const [chartLoading, setChartLoading] = useState(false)
  const [chartError, setChartError] = useState(null)

  // When a fresh analysis arrives (new pair, or same pair re-run), reset the
  // chart back to the default graph for that analysis so we never render stale
  // data from a previous pair.
  useEffect(() => {
    setGraphType(analysis.graph_type)
    setChartData(analysis.chart_data)
    setChartLoading(false)
    setChartError(null)
  }, [analysis])

  const onGraphTypeChange = async (newType) => {
    if (newType === graphType) return
    setGraphType(newType)
    setChartLoading(true)
    setChartError(null)
    try {
      const res = await api.bivariateChart(sessionId, analysis.x, analysis.y, newType)
      setChartData(res.chart_data)
    } catch (e) {
      setChartError(e.message || 'Erreur lors du changement de graphique')
    } finally {
      setChartLoading(false)
    }
  }

  const meta = chartMeta(chartData)
  const state = chartError ? 'error' : chartLoading ? 'loading' : chartData?.empty ? 'empty' : 'ready'

  return (
    <div className="space-y-6">
    {/* ============ BLOC 1 — le graphique, élément central, pleine largeur ============ */}
    <ChartFrame
      title={`${analysis.x} × ${analysis.y}`}
      subtitle={buildSubtitle(analysis, meta.title)}
      help={meta.help}
      footnote={meta.footnote}
      state={state}
      errorMessage={chartError}
      emptyReason={chartData?.reason}
      height={chartHeight(chartData)}
      fileName={`${analysis.x}_x_${analysis.y}`}
      actions={
        <div className="flex items-center gap-2">
          {chartLoading && <Loader2 size={14} className="animate-spin text-subtle" strokeWidth={1.75} />}
          <div className="w-52">
            <Select
              value={graphType}
              onChange={(e) => onGraphTypeChange(e.target.value)}
              aria-label="Type de graphique"
            >
              {(analysis.available_graph_types || []).map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          </div>
        </div>
      }
    >
      <ChartDispatcher chartData={chartData} />
    </ChartFrame>

    {/* ============ BLOC 2 — les tests statistiques ============ */}
    <StatisticsPanel analysis={analysis} />

    {/* ============ BLOC 3 — la lecture, APRÈS les chiffres ============
        Elle était auparavant posée en gros au-dessus du graphique, qu'elle
        écrasait. Elle vient maintenant conclure : on voit la figure, on lit
        les tests, puis on lit la phrase qui les résume. */}
    <ReadingPanel interpretation={analysis.interpretation} />
    </div>
  )
}

/* =============================================================================
   BLOC 2 — Tests statistiques
   -----------------------------------------------------------------------------
   La version précédente posait trois enfants dans une grille de trois colonnes,
   dont deux pouvaient retourner `null` (pas de taille d'effet, pas de
   recommandation) : tout le texte s'entassait alors dans le tiers gauche et les
   deux autres colonnes restaient vides.

   On construit désormais la liste des blocs RÉELLEMENT présents, puis on choisit
   le nombre de colonnes d'après leur nombre. Aucune colonne vide n'est possible,
   quel que soit le type d'analyse.
   ========================================================================== */

function StatisticsPanel({ analysis }) {
  const blocks = buildStatBlocks(analysis)
  if (!blocks.length) return null

  const cols =
    blocks.length >= 3 ? 'sm:grid-cols-2 xl:grid-cols-3'
    : blocks.length === 2 ? 'sm:grid-cols-2'
    : ''

  return (
    <Panel>
      <PanelHeader>Tests statistiques</PanelHeader>
      <PanelBody>
        <div className={cn('grid grid-cols-1 gap-x-10 gap-y-8', cols)}>
          {blocks.map((b) => (
            <StatBlock key={b.title} title={b.title} rows={b.rows} accent={b.accent} />
          ))}
        </div>
      </PanelBody>
    </Panel>
  )
}

function StatBlock({ title, rows, accent = false }) {
  return (
    <div>
      <div className="text-[11px] font-mono text-muted mb-2.5 uppercase tracking-wider">{title}</div>
      <dl className="space-y-1.5 text-[13px]">
        {rows.map(([label, value, p], k) => (
          <div key={k} className="flex items-baseline gap-3">
            <dt className="text-muted flex-1 leading-snug">{label}</dt>
            <dd
              className={cn(
                'text-[12px] text-right shrink-0',
                looksNumeric(value) ? 'font-mono' : 'max-w-[55%] leading-snug',
                accent ? 'text-accent' : 'text-fg'
              )}
            >
              {value == null
                ? '—'
                : typeof value === 'object'
                  ? (value.label ?? '—')
                  : String(value)}
            </dd>
            {p && (
              <dd className={cn('font-mono text-[10px] text-right w-20 shrink-0', p.tone || '')}>
                {p.label}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  )
}

/* Les valeurs chiffrées passent en monospace (colonnes alignées) ; les valeurs
   textuelles, comme « association forte », restent en police d'interface. */
function looksNumeric(v) {
  if (v == null) return true
  if (typeof v === 'number') return true
  return /^[-+]?[\d\s.,%×°]+$/.test(String(v))
}

/* ---------- Construction des blocs, selon le type d'analyse ---------- */

function buildStatBlocks(analysis) {
  const s = analysis.statistics || {}
  const t = analysis.analysis_type
  let groups = []

  if (t === 'quant_quant') {
    groups = [
      {
        title: 'Corrélations',
        rows: [
          ['Pearson r', fmt(s.pearson_r, 4), pVal(s.pearson_p)],
          ['Spearman ρ', fmt(s.spearman_r, 4), pVal(s.spearman_p)],
          ['Kendall τ', fmt(s.kendall_tau, 4), pVal(s.kendall_p)],
        ],
      },
      {
        title: 'Régression',
        rows: [
          ['Pente', fmt(s.slope, 4), null],
          ['Intercept', fmt(s.intercept, 3), null],
          ['R²', fmt(s.r_squared, 4), null],
          ['p-value (pente)', null, pVal(s.slope_p)],
        ],
      },
    ]
    if (s.shapiro_x_p !== undefined || s.jarque_bera_x_p !== undefined) {
      groups.push({
        title: 'Normalité',
        rows: [
          s.shapiro_x_p !== undefined ? [`Shapiro ${analysis.x}`, fmt(s.shapiro_x_stat, 3), pVal(s.shapiro_x_p)] : null,
          s.shapiro_y_p !== undefined ? [`Shapiro ${analysis.y}`, fmt(s.shapiro_y_stat, 3), pVal(s.shapiro_y_p)] : null,
          s.jarque_bera_x_p !== undefined ? [`Jarque-Bera ${analysis.x}`, fmt(s.jarque_bera_x_stat, 3), pVal(s.jarque_bera_x_p)] : null,
          s.jarque_bera_y_p !== undefined ? [`Jarque-Bera ${analysis.y}`, fmt(s.jarque_bera_y_stat, 3), pVal(s.jarque_bera_y_p)] : null,
        ].filter(Boolean),
      })
    }
  }

  if (t === 'quant_qual') {
    groups = [
      {
        title: 'Comparaison de moyennes',
        rows: [
          ['ANOVA F', fmt(s.f_statistic, 3), pVal(s.f_p_value)],
          s.welch_t !== undefined ? ['Welch t (2 grp.)', fmt(s.welch_t, 3), pVal(s.welch_p)] : null,
          s.kruskal_h !== undefined ? ['Kruskal-Wallis H', fmt(s.kruskal_h, 3), pVal(s.kruskal_p)] : null,
        ].filter(Boolean),
      },
      {
        title: 'Égalité des variances',
        rows: [
          s.levene_p !== undefined ? ['Levene', fmt(s.levene_stat, 3), pVal(s.levene_p)] : null,
          s.bartlett_p !== undefined ? ['Bartlett', fmt(s.bartlett_stat, 3), pVal(s.bartlett_p)] : null,
        ].filter(Boolean),
      },
      {
        title: 'Description',
        rows: [
          ['Variable quantitative', s.quant_variable, null],
          ['Variable qualitative', s.qual_variable, null],
          ['Nombre de groupes', s.n_groups, null],
        ],
      },
    ].filter((g) => g.rows.length > 0)
  }

  if (t === 'qual_qual') {
    groups = [
      {
        title: 'Indépendance',
        rows: [
          ['χ²', fmt(s.chi2_stat, 3), pVal(s.chi2_p)],
          ['Degrés de liberté', s.chi2_df, null],
          ['χ² critique (α=5%)', fmt(s.chi2_critical, 3), null],
          s.fisher_exact_p !== undefined ? ['Fisher exact (2×2)', null, pVal(s.fisher_exact_p)] : null,
          s.odds_ratio !== undefined ? ['Odds ratio', fmt(s.odds_ratio, 3), null] : null,
        ].filter(Boolean),
      },
      {
        title: 'Association',
        rows: [
          ['Cramér\'s V', fmt(s.cramers_v, 4), null],
          ['Coef. de contingence', fmt(s.contingency_coeff, 4), null],
          s.lambda_y_given_x !== undefined ? ['λ Goodman-Kruskal (Y|X)', fmt(s.lambda_y_given_x, 4), null] : null,
        ].filter(Boolean),
      },
      {
        title: 'Table',
        rows: [
          [`Lignes (${analysis.x})`, s.n_rows, null],
          [`Colonnes (${analysis.y})`, s.n_cols, null],
          ['Total observations', s.total_observations, null],
          ['Cellules <5 effectifs', s.low_freq_cells, null],
        ],
      },
    ]
  }

  // Les tailles d'effet deviennent un bloc de plus, traité comme les autres :
  // c'est ce qui permet à la grille de se remplir au lieu de laisser un trou.
  const effectRows = Object.entries(analysis.effect_sizes || {})
    .filter(([k]) => k !== 'error')
    .map(([k, v]) => [HUMAN_KEYS[k] || k, String(v), null])

  const blocks = groups.filter((g) => g.rows.length > 0)
  if (effectRows.length) {
    blocks.push({ title: 'Tailles d’effet', rows: effectRows, accent: true })
  }
  return blocks
}

const HUMAN_KEYS = {
  correlation_interpretation: 'Force de la corrélation',
  variance_explained: 'Variance expliquée',
  r_squared_interpretation: 'Taille d\'effet R²',
  eta_squared_interpretation: 'Taille d\'effet η²',
  cramers_v_interpretation: 'Force de l\'association',
}

/* =============================================================================
   BLOC 3 — Lecture
   -----------------------------------------------------------------------------
   Le verdict produit par les règles fixes du backend (stats_utils.py), plus les
   pistes qui en découlent. Fond neutre, volontairement : la carte suivante,
   teintée d'accent, est celle de l'assistant IA. Les deux ne doivent jamais se
   confondre, l'une est calculée, l'autre est générée.
   ========================================================================== */

function ReadingPanel({ interpretation }) {
  const summary = interpretation?.summary
  const recos = interpretation?.recommendations || []
  if (!summary && !recos.length) return null

  return (
    <Panel>
      <PanelHeader>Lecture</PanelHeader>
      <PanelBody>
        <div className={cn('grid grid-cols-1 gap-x-10 gap-y-6', recos.length && 'md:grid-cols-[1.5fr_1fr]')}>
          {summary && (
            <p className="text-fg text-[15px] leading-relaxed">{summary}</p>
          )}
          {recos.length > 0 && (
            <div className={cn(summary && 'md:border-l md:border-border md:pl-10')}>
              <div className="eyebrow mb-2.5">Pistes</div>
              <ul className="space-y-2 text-[13px]">
                {recos.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-muted leading-relaxed">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-accent shrink-0" />
                    <span>{r}</span>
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

/* ---------- formatting helpers ---------- */

function fmt(v, digits = 3) {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return '∞'
    if (Math.abs(v) >= 10000) return v.toLocaleString('fr-FR', { maximumFractionDigits: 0 })
    return v.toFixed(digits)
  }
  return String(v)
}

function pVal(p) {
  if (p === null || p === undefined) return null
  if (typeof p !== 'number' || !Number.isFinite(p)) return null
  const sig = p < 0.05
  let label
  if (p < 0.001) label = 'p < 0.001'
  else if (p < 0.01) label = `p = ${p.toFixed(3)}`
  else label = `p = ${p.toFixed(3)}`
  return { label, tone: sig ? 'text-accent' : 'text-subtle' }
}
