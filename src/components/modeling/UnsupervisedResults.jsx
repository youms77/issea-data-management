/* =============================================================================
   UnsupervisedResults — lecture d'un partitionnement ou d'une détection
   -----------------------------------------------------------------------------
   Deux rendus, un par sous-module. L'ordre des blocs suit celui dans lequel on
   lit réellement un résultat non supervisé :

     1. combien de groupes, de quelle taille ;
     2. sont-ils réellement séparés (silhouette, indices) ;
     3. à quoi ressemblent-ils (PROFILS : la seule partie interprétable) ;
     4. à quoi ça ressemble vu de haut (projection ACP, avec sa part de variance).

   La projection vient volontairement APRÈS les profils : une belle image ne
   prouve rien, et deux groupes superposés à l'écran peuvent être parfaitement
   distincts dans l'espace complet.
   ========================================================================== */

import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ScatterChart as ScatterIcon, Table2 } from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Scatter,
  ScatterChart, Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts'
import { Alert, Badge, Card, CardBody, Panel, PanelBody, PanelHeader, cn } from '../ui.jsx'
import { ChartTooltip, useRechartsTheme } from '../charts/RechartsTheme.jsx'
import { seriesColor } from '../../lib/seriesColors.js'
import i18n from '../../i18n/index.js'

export default function UnsupervisedResults({ result }) {
  if (!result) return null
  return result.kind === 'anomaly'
    ? <AnomalyResults result={result} />
    : <ClusteringResults result={result} />
}

/* ---------------------------------------------------------------------------
   Partitionnement
--------------------------------------------------------------------------- */

function ClusteringResults({ result }) {
  const { t } = useTranslation('modeling')
  const { sizes = [], quality = {}, profiles = {}, projection = {}, dendrogram = null } = result

  return (
    <div className="space-y-8">
      <Alert tone="neutral">{result.message_fr}</Alert>

      {/* 1. Taille des groupes */}
      <Panel>
        <PanelHeader aside={<span className="font-mono text-[11px] text-subtle">{t('unsup.clustering.observations', { n: result.n_obs })}</span>}>
          {t('unsup.clustering.groupsObtained')}
        </PanelHeader>
        <PanelBody className="space-y-4">
          <div className="flex flex-wrap gap-3">
            {sizes.map((s) => (
              <div
                key={s.cluster}
                className="rounded-token-md border border-border bg-surface px-4 py-3 min-w-[140px]"
                style={s.cluster >= 0 ? { borderLeft: `3px solid ${seriesColor(s.cluster)}` } : undefined}
              >
                <div className="text-[12px] text-muted">{s.label_fr}</div>
                <div className="text-[20px] font-semibold text-fg tabular-nums">{s.count}</div>
                <div className="text-[11.5px] text-subtle tabular-nums">{t('unsup.clustering.shareOfTotal', { share: s.share })}</div>
              </div>
            ))}
          </div>
          <SizeBalanceNote sizes={sizes} />
        </PanelBody>
      </Panel>

      {/* 2. Qualité */}
      <Panel>
        <PanelHeader>{t('unsup.clustering.qualityTitle')}</PanelHeader>
        <PanelBody className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <IndexTile label="Silhouette" value={quality.silhouette} digits={3}
                       hint={t('unsup.clustering.silhouetteHint')} />
            <IndexTile label={t('unsup.clustering.daviesBouldin')} value={quality.davies_bouldin} digits={3}
                       hint={t('unsup.clustering.daviesBouldinHint')} />
            <IndexTile label={t('unsup.clustering.calinski')} value={quality.calinski_harabasz} digits={0}
                       hint={t('unsup.clustering.calinskiHint')} />
          </div>

          <p className="text-[13px] text-fg leading-relaxed">{quality.verdict_fr}</p>

          {quality.per_cluster?.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="text-left text-subtle border-b border-border">
                    <th className="py-2 px-3 font-medium">{t('unsup.clustering.perClusterGroup')}</th>
                    <th className="py-2 px-3 font-medium text-right">{t('unsup.clustering.perClusterCount')}</th>
                    <th className="py-2 px-3 font-medium text-right">{t('unsup.clustering.perClusterSilhouette')}</th>
                    <th className="py-2 px-3 font-medium">{t('unsup.clustering.perClusterReading')}</th>
                  </tr>
                </thead>
                <tbody>
                  {quality.per_cluster.map((c) => (
                    <tr key={c.cluster} className="border-b border-border last:border-0">
                      <td className="py-2 px-3">
                        <span className="inline-flex items-center gap-2 text-fg">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ background: seriesColor(c.cluster) }} />
                          {c.label_fr}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-muted">{c.count}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-fg">{num(c.silhouette, 3)}</td>
                      <td className="py-2 px-3 text-muted text-[12.5px]">{silhouetteWord(c.silhouette)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PanelBody>
      </Panel>

      {/* 3. Profils — le cœur de l'interprétation */}
      <ProfilesPanel profiles={profiles} sizes={sizes} />

      {/* Dendrogramme (CAH) */}
      {dendrogram && <DendrogramPanel dendrogram={dendrogram} />}

      {/* 4. Projection */}
      <ProjectionPanel projection={projection} sizes={sizes} />
    </div>
  )
}

function SizeBalanceNote({ sizes }) {
  const { t } = useTranslation('modeling')
  const real = sizes.filter((s) => s.cluster >= 0)
  if (real.length < 2) return null
  const shares = real.map((s) => s.share)
  const smallest = Math.min(...shares)
  if (smallest >= 5) return null
  return (
    <p className="text-[12.5px] text-muted leading-relaxed">
      {t('unsup.clustering.sizeBalanceNote', { smallest })}
    </p>
  )
}

/* ---------------------------------------------------------------------------
   Profils des groupes
--------------------------------------------------------------------------- */

function ProfilesPanel({ profiles, sizes }) {
  const { t } = useTranslation('modeling')
  const { numeric = [], categorical = [], clusters = [], highlights = [] } = profiles || {}
  const [tab, setTab] = useState('numeric')

  if (numeric.length === 0 && categorical.length === 0) return null

  return (
    <Panel>
      <PanelHeader aside={
        (numeric.length > 0 && categorical.length > 0) && (
          <div className="flex gap-1">
            {[['numeric', t('unsup.clustering.tabNumeric')], ['categorical', t('unsup.clustering.tabCategorical')]].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  'px-2.5 py-1 rounded-token text-[12px] border transition-all duration-token',
                  tab === id
                    ? 'border-[var(--accent)] bg-accent-weak text-accent'
                    : 'border-border bg-surface text-muted hover:text-fg',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )
      }>
        {t('unsup.clustering.profilesTitle')}
      </PanelHeader>

      <PanelBody className="space-y-5">
        {highlights.length > 0 && (
          <ul className="space-y-1.5">
            {highlights.map((h) => (
              <li key={h.cluster} className="flex gap-2 text-[13px] text-fg leading-relaxed">
                <span className="w-2.5 h-2.5 rounded-full shrink-0 mt-[5px]"
                      style={{ background: seriesColor(h.cluster) }} />
                {h.message_fr}
              </li>
            ))}
          </ul>
        )}

        {(tab === 'numeric' || categorical.length === 0) && numeric.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="text-left text-subtle border-b border-border">
                  <th className="py-2 px-3 font-medium">{t('unsup.clustering.profileVariable')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('unsup.clustering.profileOverall')}</th>
                  {clusters.map((c) => (
                    <th key={c} className="py-2 px-3 font-medium text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full" style={{ background: seriesColor(c) }} />
                        {t('unsup.clustering.group', { n: c + 1 })}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {numeric.map((row) => (
                  <tr key={row.variable} className="border-b border-border last:border-0">
                    <td className="py-2 px-3 text-fg font-medium">{row.variable}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-subtle">
                      {num(row.overall_mean, 4)}
                    </td>
                    {clusters.map((c) => {
                      const cell = row.by_cluster.find((b) => b.cluster === c)
                      return <ProfileCell key={c} cell={cell} />
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'categorical' && categorical.length > 0 && (
          <div className="space-y-5">
            {categorical.map((row) => (
              <div key={row.variable}>
                <h4 className="text-[13px] font-semibold text-fg mb-2">{row.variable}</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-[12.5px] border-collapse">
                    <thead>
                      <tr className="text-left text-subtle border-b border-border">
                        <th className="py-1.5 px-3 font-medium">{t('unsup.clustering.profileModality')}</th>
                        <th className="py-1.5 px-3 font-medium text-right">{t('unsup.clustering.profileOverall')}</th>
                        {clusters.map((c) => (
                          <th key={c} className="py-1.5 px-3 font-medium text-right whitespace-nowrap">
                            {t('unsup.clustering.group', { n: c + 1 })}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {row.modalities.map((m, i) => (
                        <tr key={m} className="border-b border-border last:border-0">
                          <td className="py-1.5 px-3 text-fg">{m}</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-subtle">
                            {row.overall_share[i]} %
                          </td>
                          {clusters.map((c) => {
                            const cell = row.by_cluster.find((b) => b.cluster === c)
                            const share = cell?.shares?.[i]
                            const gap = share !== undefined ? share - row.overall_share[i] : null
                            return (
                              <td key={c} className="py-1.5 px-3 text-right font-mono tabular-nums">
                                <span className={cn(gap !== null && Math.abs(gap) >= 10 ? 'text-fg font-semibold' : 'text-muted')}>
                                  {share === undefined ? i18n.t('modeling:na') : `${share} %`}
                                </span>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="text-[12px] text-muted leading-relaxed border-t border-border pt-4">
          {profiles.note_fr}
        </p>
      </PanelBody>
    </Panel>
  )
}

function ProfileCell({ cell }) {
  const { t } = useTranslation('modeling')
  if (!cell || cell.mean === null || cell.mean === undefined) {
    return <td className="py-2 px-3 text-right font-mono text-subtle">{i18n.t('modeling:na')}</td>
  }
  const z = cell.z
  const strong = z !== null && z !== undefined && Math.abs(z) >= 0.5
  return (
    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
      <span className={strong ? 'text-fg font-semibold' : 'text-muted'}>{num(cell.mean, 4)}</span>
      {z !== null && z !== undefined && (
        <span className={cn('block text-[10.5px]', strong ? 'text-accent' : 'text-subtle')}>
          {t('unsup.clustering.stdDev', { z: `${z > 0 ? '+' : ''}${num(z, 2)}` })}
        </span>
      )}
    </td>
  )
}

/* ---------------------------------------------------------------------------
   Dendrogramme — tracé en SVG à partir des coordonnées de scipy
--------------------------------------------------------------------------- */

function DendrogramPanel({ dendrogram }) {
  const { t } = useTranslation('modeling')
  const { icoord = [], dcoord = [], labels = [] } = dendrogram
  const geometry = useMemo(() => {
    const xs = icoord.flat()
    const ys = dcoord.flat()
    if (xs.length === 0) return null
    return {
      xMin: Math.min(...xs), xMax: Math.max(...xs),
      yMax: Math.max(...ys),
    }
  }, [icoord, dcoord])

  if (!geometry) return null

  const W = 760
  const H = 260
  const padX = 12
  const padTop = 12
  const padBottom = 34
  const sx = (x) => padX + ((x - geometry.xMin) / Math.max(geometry.xMax - geometry.xMin, 1)) * (W - 2 * padX)
  const sy = (y) => H - padBottom - (y / Math.max(geometry.yMax, 1e-9)) * (H - padTop - padBottom)

  return (
    <Panel>
      <PanelHeader aside={
        dendrogram.suggested_clusters
          ? <Badge tone="accent">{t('unsup.clustering.dendrogramBadge', { n: dendrogram.suggested_clusters })}</Badge>
          : null
      }>
        {t('unsup.clustering.dendrogramTitle')}
      </PanelHeader>
      <PanelBody className="space-y-3">
        <div className="overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img"
               aria-label={t('unsup.clustering.dendrogramAria')}>
            {/* Axe des hauteurs de fusion */}
            <line x1={padX} y1={H - padBottom} x2={W - padX} y2={H - padBottom}
                  stroke="var(--border)" strokeWidth="1" />
            {icoord.map((xs, i) => {
              const ys = dcoord[i] || []
              const points = xs.map((x, j) => `${sx(x)},${sy(ys[j] ?? 0)}`).join(' ')
              return (
                <polyline key={i} points={points} fill="none"
                          stroke="var(--fg-muted)" strokeWidth="1.4" strokeLinejoin="round" />
              )
            })}
            {labels.map((lab, i) => {
              const step = (W - 2 * padX) / Math.max(labels.length, 1)
              const x = padX + step * (i + 0.5)
              return (
                <text key={i} x={x} y={H - padBottom + 14} textAnchor="middle"
                      fontSize="9" fill="var(--fg-subtle)">
                  {lab}
                </text>
              )
            })}
          </svg>
        </div>
        <p className="text-[12.5px] text-muted leading-relaxed">{dendrogram.message_fr}</p>
        <p className="text-[11.5px] text-subtle">
          {t('unsup.clustering.dendrogramCaption')}
        </p>
      </PanelBody>
    </Panel>
  )
}

/* ---------------------------------------------------------------------------
   Projection ACP
--------------------------------------------------------------------------- */

function ProjectionPanel({ projection, sizes = [], anomalyMode = false }) {
  const { t } = useTranslation('modeling')
  const theme = useRechartsTheme()

  /* Un Scatter par groupe : c'est ce qui donne une couleur et une entrée de
     légende par groupe. Le regroupement précède le retour anticipé pour ne pas
     appeler les hooks de façon conditionnelle. */
  const groups = useMemo(() => {
    const byCluster = new Map()
    for (const p of projection?.points || []) {
      if (!byCluster.has(p.cluster)) byCluster.set(p.cluster, [])
      byCluster.get(p.cluster).push(p)
    }
    return [...byCluster.entries()].sort((a, b) => a[0] - b[0])
  }, [projection])

  if (!projection?.available) return null

  const nameOf = (cluster) => {
    if (projection.label_names?.[String(cluster)]) return projection.label_names[String(cluster)]
    if (cluster < 0) return t('unsup.clustering.noise')
    return sizes.find((s) => s.cluster === cluster)?.label_fr || t('unsup.clustering.group', { n: cluster + 1 })
  }

  return (
    <Panel>
      <PanelHeader aside={
        <span className="font-mono text-[11px] text-subtle">
          {t('unsup.clustering.projectionPoints', { shown: projection.n_shown, total: projection.n_total })}
        </span>
      }>
        <span className="inline-flex items-center gap-2">
          <ScatterIcon size={15} className="text-subtle" aria-hidden="true" />
          {t('unsup.clustering.projectionTitle')}
        </span>
      </PanelHeader>
      <PanelBody className="space-y-3">
        <div style={{ height: 380 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 4 }}>
              <CartesianGrid stroke={theme.grid.stroke} />
              <XAxis type="number" dataKey="x" name={t('unsup.clustering.axisPct', { n: 1, pct: projection.explained_variance?.[0] })} domain={['auto', 'auto']}
                     tick={theme.xAxis.tick} axisLine={theme.xAxis.axisLine} tickLine={false}
                     label={{ value: t('unsup.clustering.axisPct', { n: 1, pct: projection.explained_variance?.[0] }),
                              position: 'insideBottom', offset: -4,
                              fill: 'var(--fg-subtle)', fontSize: 11 }} />
              <YAxis type="number" dataKey="y" name={t('unsup.clustering.axisPct', { n: 2, pct: projection.explained_variance?.[1] })} domain={['auto', 'auto']}
                     tick={theme.yAxis.tick} axisLine={false} tickLine={false} width={56}
                     label={{ value: t('unsup.clustering.axisPct', { n: 2, pct: projection.explained_variance?.[1] }),
                              angle: -90, position: 'insideLeft',
                              fill: 'var(--fg-subtle)', fontSize: 11 }} />
              <ZAxis range={[24, 24]} />
              <Tooltip cursor={theme.cursorLine}
                       content={<ChartTooltip rows={(p) => [
                         { key: 'g', label: t('unsup.clustering.tooltipGroup'), value: nameOf(p.cluster) },
                         { key: 'i', label: t('unsup.clustering.tooltipObservation'), value: p.index },
                       ]} />} />
              {groups.map(([cluster, points]) => (
                <Scatter
                  key={cluster}
                  name={nameOf(cluster)}
                  data={points}
                  fill={cluster < 0 ? 'var(--fg-subtle)'
                    : anomalyMode && cluster === 1 ? 'var(--danger)'
                      : anomalyMode ? 'var(--fg-subtle)' : seriesColor(cluster)}
                  fillOpacity={cluster < 0 ? 0.35 : 0.6}
                />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap gap-3">
          {groups.map(([cluster]) => (
            <span key={cluster} className="inline-flex items-center gap-1.5 text-[12px] text-muted">
              <span className="w-2.5 h-2.5 rounded-full"
                    style={{
                      background: cluster < 0 ? 'var(--fg-subtle)'
                        : anomalyMode && cluster === 1 ? 'var(--danger)'
                          : anomalyMode ? 'var(--fg-subtle)' : seriesColor(cluster),
                    }} />
              {nameOf(cluster)}
            </span>
          ))}
        </div>

        <p className="text-[12.5px] text-muted leading-relaxed">{projection.message_fr}</p>
      </PanelBody>
    </Panel>
  )
}

/* ---------------------------------------------------------------------------
   Détection d'anomalies
--------------------------------------------------------------------------- */

function AnomalyResults({ result }) {
  const { t } = useTranslation('modeling')
  const theme = useRechartsTheme()
  const { histogram = [], top_anomalies: top = [], projection = {} } = result
  const columns = top.length > 0 ? Object.keys(top[0].values) : []

  return (
    <div className="space-y-8">
      <Alert tone="neutral">{result.message_fr}</Alert>

      <Panel>
        <PanelHeader aside={<span className="font-mono text-[11px] text-subtle">{t('unsup.clustering.observations', { n: result.n_obs })}</span>}>
          {t('unsup.anomaly.flaggedObs')}
        </PanelHeader>
        <PanelBody className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <IndexTile label={t('unsup.anomaly.flagged')} value={result.n_anomalies} digits={0} hint={t('unsup.anomaly.flaggedHint')} />
            <IndexTile label={t('unsup.anomaly.share')} value={result.share} digits={2} hint="%" />
            <IndexTile label={t('unsup.anomaly.threshold')} value={result.threshold} digits={3}
                       hint={t('unsup.anomaly.thresholdHint')} />
          </div>

          <div>
            <h4 className="text-[13px] font-semibold text-fg mb-2">{t('unsup.anomaly.scoreDistribution')}</h4>
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histogram} margin={{ top: 8, right: 16, bottom: 8, left: 4 }}>
                  <CartesianGrid stroke={theme.grid.stroke} vertical={false} />
                  <XAxis dataKey="center" tickFormatter={(v) => num(v, 2)}
                         tick={theme.xAxis.tick} axisLine={theme.xAxis.axisLine} tickLine={false} />
                  <YAxis tick={theme.yAxis.tick} axisLine={false} tickLine={false} width={44} />
                  <Tooltip cursor={{ fill: theme.cursorFill }}
                           content={<ChartTooltip rows={(p) => [
                             { key: 'c', label: t('unsup.anomaly.tooltipScore'), value: num(p.center, 3) },
                             { key: 'n', label: t('unsup.anomaly.tooltipObservations'), value: p.count },
                           ]} />} />
                  {result.threshold !== null && result.threshold !== undefined && (
                    <ReferenceLine x={result.threshold} stroke="var(--danger)" strokeDasharray="4 4"
                                   label={{ value: t('unsup.anomaly.thresholdShort'), position: 'top',
                                            fill: 'var(--danger)', fontSize: 10 }} />
                  )}
                  <Bar dataKey="count" name={t('unsup.anomaly.tooltipObservations')} radius={[3, 3, 0, 0]}>
                    {histogram.map((h, i) => (
                      <Cell key={i}
                            fill={result.threshold !== null && h.center >= result.threshold
                              ? 'var(--danger)' : 'var(--accent)'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-[12px] text-muted leading-relaxed mt-2">
              {t('unsup.anomaly.scoreDistNote')}
            </p>
          </div>
        </PanelBody>
      </Panel>

      <Panel>
        <PanelHeader aside={<span className="font-mono text-[11px] text-subtle">{t('unsup.anomaly.rows', { n: top.length })}</span>}>
          <span className="inline-flex items-center gap-2">
            <Table2 size={15} className="text-subtle" aria-hidden="true" />
            {t('unsup.anomaly.mostAtypical')}
          </span>
        </PanelHeader>
        <PanelBody className="p-0">
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full text-[12.5px] border-collapse">
              <thead className="sticky top-0 bg-surface-2">
                <tr className="text-left text-subtle border-b border-border">
                  <th className="py-2 px-3 font-medium">{t('unsup.anomaly.colRow')}</th>
                  <th className="py-2 px-3 font-medium text-right">{t('unsup.anomaly.colScore')}</th>
                  <th className="py-2 px-3 font-medium">{t('unsup.anomaly.colStatus')}</th>
                  {columns.map((c) => (
                    <th key={c} className="py-2 px-3 font-medium text-right whitespace-nowrap">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {top.map((row, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className="py-2 px-3 font-mono text-subtle">{String(row.index)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-fg">{num(row.score, 3)}</td>
                    <td className="py-2 px-3">
                      {row.is_anomaly
                        ? <Badge tone="danger"><AlertTriangle size={11} className="inline -mt-px mr-0.5" />{t('unsup.anomaly.statusFlagged')}</Badge>
                        : <Badge tone="neutral">{t('unsup.anomaly.statusBelow')}</Badge>}
                    </td>
                    {columns.map((c) => (
                      <td key={c} className="py-2 px-3 text-right font-mono tabular-nums text-muted whitespace-nowrap">
                        {row.values[c] === null || row.values[c] === undefined
                          ? i18n.t('modeling:na')
                          : typeof row.values[c] === 'number' ? num(row.values[c], 4) : String(row.values[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-border text-[12px] text-muted leading-relaxed">
            {result.note_fr}
          </div>
        </PanelBody>
      </Panel>

      <ProjectionPanel projection={projection} anomalyMode />
    </div>
  )
}

/* ---------------------------------------------------------------------------
   Éléments partagés
--------------------------------------------------------------------------- */

function IndexTile({ label, value, digits = 3, hint }) {
  return (
    <Card>
      <CardBody className="py-3">
        <div className="text-[12px] text-muted">{label}</div>
        <div className="text-[20px] font-semibold text-fg tabular-nums font-mono">{num(value, digits)}</div>
        {hint && <div className="text-[11px] text-subtle">{hint}</div>}
      </CardBody>
    </Card>
  )
}

function silhouetteWord(value) {
  if (value === null || value === undefined) return i18n.t('modeling:unsup.silhouetteWord.notComputed')
  if (value >= 0.5) return i18n.t('modeling:unsup.silhouetteWord.clearlySeparated')
  if (value >= 0.25) return i18n.t('modeling:unsup.silhouetteWord.plausibleOverlap')
  if (value >= 0) return i18n.t('modeling:unsup.silhouetteWord.veryMixed')
  return i18n.t('modeling:unsup.silhouetteWord.closerToOther')
}

export function num(v, digits = 3) {
  if (v === null || v === undefined) return i18n.t('modeling:na')
  const n = Number(v)
  if (!Number.isFinite(n)) return i18n.t('modeling:na')
  if (digits === 0) return n.toFixed(0)
  if (Math.abs(n) >= 10000) return n.toFixed(0)
  const text = n.toPrecision(digits)
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text
}
