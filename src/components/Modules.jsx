import { Link } from 'react-router-dom'
import { Database, BarChart3, GitCompare, Boxes, Brain, Compass, ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

// Réduit aux CODES + éléments statiques (numéro, icône, route). Les libellés
// suivent la langue à chaque rendu, lus par t('landing:modules.<code>...').
const MODULE_CODES = [
  { code: 'processing', num: '01', href: '/data-processing', icon: Database },
  { code: 'univariate', num: '02', href: '/univariate', icon: BarChart3 },
  { code: 'bivariate', num: '03', href: '/bivariate', icon: GitCompare },
  { code: 'multivariate', num: '04', href: '/multivariate', icon: Boxes },
  { code: 'modeling', num: '05', href: '/modeling', icon: Brain },
  { code: 'guide', num: '06', href: '/guide', icon: Compass },
]

export default function Modules() {
  const { t } = useTranslation('landing')

  return (
    <section id="modules" className="relative py-20 lg:py-28 border-b border-border bg-canvas">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8">
        {/* En-tête de section */}
        <div className="max-w-2xl mb-12">
          <div className="eyebrow mb-3">{t('modules.eyebrow')}</div>
          <h2 className="text-[28px] lg:text-[36px] font-semibold leading-tight tracking-[-0.02em] text-fg">
            {t('modules.heading')}
          </h2>
          <p className="mt-3 text-[15px] text-muted leading-relaxed">
            {t('modules.subheading')}
          </p>
        </div>

        {/* Grille de modules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {MODULE_CODES.map((m) => (
            <ModuleCard key={m.code} module={m} />
          ))}
        </div>
      </div>
    </section>
  )
}

function ModuleCard({ module: m }) {
  const { t } = useTranslation('landing')
  const Icon = m.icon
  const features = t(`modules.${m.code}.features`, { returnObjects: true })

  return (
    <Link
      to={m.href}
      className="group relative flex flex-col rounded-token-md border border-border bg-surface p-6 shadow-token-sm transition-all duration-token hover:shadow-token-md hover:-translate-y-0.5 hover:border-border-strong"
    >
      {/* Ligne du haut : icône + numéro */}
      <div className="flex items-start justify-between mb-5">
        <span className="grid place-items-center w-10 h-10 rounded-token bg-accent-weak text-accent">
          <Icon size={20} strokeWidth={1.75} />
        </span>
        <span className="font-mono text-[11px] text-subtle">{m.num} / 06</span>
      </div>

      {/* Titre + sous-titre */}
      <h3 className="text-[18px] font-semibold tracking-tight text-fg">{t(`modules.${m.code}.title`)}</h3>
      <div className="eyebrow mt-1">{t(`modules.${m.code}.subtitle`)}</div>

      {/* Description */}
      <p className="mt-3 text-[13.5px] leading-relaxed text-muted">{t(`modules.${m.code}.description`)}</p>

      {/* Fonctionnalités */}
      <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {features.map((f) => (
          <li key={f} className="flex items-center gap-2 text-[12.5px] text-fg">
            <span className="w-1 h-1 rounded-full shrink-0 bg-accent" />
            <span className="truncate">{f}</span>
          </li>
        ))}
      </ul>

      {/* Pied de carte */}
      <div className="mt-6 pt-4 border-t border-border flex items-center gap-1.5 text-[13px] font-medium text-muted group-hover:text-fg transition-colors duration-token">
        {t('modules.openModule')}
        <ArrowUpRight size={15} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </div>
    </Link>
  )
}
