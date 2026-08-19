import { Card } from '../ui.jsx'

export default function AnalysisSummary({ summary }) {
  if (!summary) return null
  const stats = [
    { label: 'Variables analysées', value: summary.n_variables },
    { label: 'Quantitatives',       value: summary.n_quantitative },
    { label: 'Catégorielles',       value: summary.n_qualitative },
    { label: 'Texte',               value: summary.n_texte ?? 0 },
    { label: 'Graphiques générés',  value: summary.n_variables },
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
