import { useTranslation } from 'react-i18next'
import { Card, CardHeader, CardBody, Pill } from '../ui.jsx'
import { TYPE_META } from '../charts/univariate/index.jsx'
import { fmtInt } from '../../lib/format.js'

export default function Comparator({ results }) {
  const { t } = useTranslation('univariate')
  if (!results || !Object.keys(results).length) return null
  const rows = Object.entries(results).map(([name, r]) => ({ name, ...r }))

  return (
    <Card>
      <CardHeader aside={<span className="font-mono">{t('comparator.variableCount', { count: rows.length })}</span>}>
        {t('comparator.title')}
      </CardHeader>
      <CardBody className="!p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-border">
                <Th sticky>{t('comparator.columns.variable')}</Th>
                <Th>{t('comparator.columns.type')}</Th>
                <Th align="right">{t('comparator.columns.n')}</Th>
                <Th align="right">{t('comparator.columns.missingPct')}</Th>
                <Th align="right">{t('comparator.columns.center')}</Th>
                <Th align="right">{t('comparator.columns.dispersion')}</Th>
                <Th align="right">{t('comparator.columns.other')}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const s = r.statistics || {}
                const isQuant = r.type === 'quantitative'
                const isTexte = r.type === 'texte'
                const meta = TYPE_META[r.type] || TYPE_META.qualitative
                return (
                  <tr key={r.name} className="border-b border-border hover:bg-surface-2 transition-colors duration-token">
                    <Td sticky>
                      <span className="font-mono text-[13px] text-fg">{r.name}</span>
                    </Td>
                    <Td>
                      <Pill tone={meta.tone}>{t(`charts.typeMeta.${r.type in TYPE_META ? r.type : 'qualitative'}.short`)}</Pill>
                    </Td>
                    <Td align="right" mono>
                      {s.count != null ? fmtInt(s.count) : '—'}
                    </Td>
                    <Td align="right" mono>
                      {fmt(s.missing_percentage, 1)}%
                    </Td>
                    <Td align="right" mono>
                      {isQuant ? (
                        fmt(s.mean, 2)
                      ) : isTexte ? (
                        <span
                          className="inline-block max-w-[140px] truncate align-bottom"
                          title={s.top_values?.[0]?.value}
                        >
                          {s.top_values?.[0]?.value ?? '—'}
                        </span>
                      ) : (
                        String(s.mode ?? '—')
                      )}
                      <span className="text-subtle ml-1 text-[10px]">
                        {isQuant ? t('comparator.centerLabels.mean') : isTexte ? t('comparator.centerLabels.top') : t('comparator.centerLabels.mode')}
                      </span>
                    </Td>
                    <Td align="right" mono>
                      {isQuant ? fmt(s.std, 2) : isTexte ? fmt(s.avg_length, 1) : `${fmt(s.concentration, 1)}%`}
                      <span className="text-subtle ml-1 text-[10px]">
                        {isQuant ? t('comparator.dispersionLabels.std') : isTexte ? t('comparator.dispersionLabels.avgLength') : t('comparator.dispersionLabels.concentration')}
                      </span>
                    </Td>
                    <Td align="right" mono>
                      {isQuant
                        ? <>{fmt(s.skewness, 2)}<span className="text-subtle ml-1 text-[10px]">{t('comparator.skew')}</span></>
                        : <>{s.unique_count ?? '—'}<span className="text-subtle ml-1 text-[10px]">{t('comparator.modalities')}</span></>}
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </CardBody>
    </Card>
  )
}

function Th({ children, align = 'left', sticky = false }) {
  return (
    <th
      className={[
        'eyebrow py-3 px-5',
        align === 'right' ? 'text-right' : 'text-left',
        sticky ? 'sticky left-0 bg-surface z-10' : '',
      ].join(' ')}
    >
      {children}
    </th>
  )
}

function Td({ children, align = 'left', mono = false, sticky = false }) {
  return (
    <td
      className={[
        'py-3 px-5',
        align === 'right' ? 'text-right' : 'text-left',
        mono ? 'font-mono' : '',
        sticky ? 'sticky left-0 bg-surface z-10' : '',
      ].join(' ')}
    >
      {children}
    </td>
  )
}

function fmt(v, digits = 2) {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return '∞'
    return v.toFixed(digits)
  }
  return String(v)
}
