import { useTranslation } from 'react-i18next'
import { Card } from '../ui.jsx'

export default function AnalysisSummary({ summary }) {
  const { t } = useTranslation('univariate')
  if (!summary) return null
  const stats = [
    { label: t('summary.variablesAnalyzed'), value: summary.n_variables },
    { label: t('summary.quantitative'), value: summary.n_quantitative },
    { label: t('summary.categorical'), value: summary.n_qualitative },
    { label: t('summary.text'), value: summary.n_texte ?? 0 },
    { label: t('summary.chartsGenerated'), value: summary.n_variables },
  ]
  return (
    <Card className="mb-6">
      <div className="grid grid-cols-2 md:grid-cols-5">
        {stats.map((s, i) => (
          <div
            key={i}
            className={[
              'px-5 py-4',
              i !== 0 ? 'md:border-l border-border' : '',
              i >= 2 ? 'border-t md:border-t-0 border-border' : '',
            ].join(' ')}
          >
            <div className="eyebrow">{s.label}</div>
            <div className="font-mono text-[28px] leading-none mt-2 tracking-tight text-fg">
              {s.value ?? '—'}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}
