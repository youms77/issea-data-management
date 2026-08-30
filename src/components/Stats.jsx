import { useTranslation } from 'react-i18next'

const STAT_KEYS = [
  { code: 'modules', value: '05' },
  { code: 'methods', value: '40+' },
  { code: 'datasets', value: '∞' },
  { code: 'themes', value: '2' },
]

export default function Stats() {
  const { t } = useTranslation('landing')

  return (
    <section className="relative border-b border-border bg-surface-2">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8 py-14 lg:py-16">
        <div className="max-w-2xl mb-8">
          <div className="eyebrow mb-3">{t('stats.eyebrow')}</div>
          <h2 className="text-[24px] lg:text-[30px] font-semibold leading-tight tracking-[-0.02em] text-fg">
            {t('stats.heading')}
          </h2>
          <p className="mt-2 text-[14px] text-muted leading-relaxed">
            {t('stats.subheading')}
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {STAT_KEYS.map((s, i) => (
            <div key={s.code} className="rounded-token-md border border-border bg-surface p-5 shadow-token-sm">
              <div className="font-mono text-[10px] text-subtle tracking-[0.16em]">
                {String(i + 1).padStart(2, '0')} / 04
              </div>
              <div className="mt-4 font-mono text-[36px] lg:text-[42px] leading-none tracking-tight text-fg">
                {s.value}
              </div>
              <div className="mt-3 text-[13px] font-medium text-fg">{t(`stats.${s.code}.label`)}</div>
              <div className="text-[12px] text-muted mt-0.5">{t(`stats.${s.code}.sub`)}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
