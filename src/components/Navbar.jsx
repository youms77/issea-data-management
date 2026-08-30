import { Link } from 'react-router-dom'
import { Sun, Moon, ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../context/ThemeContext.jsx'
import LanguageToggle from './shared/LanguageToggle.jsx'

/**
 * Barre supérieure de la PAGE D'ACCUEIL (site vitrine).
 * Distincte de la coquille applicative (AppTopbar) : ici, verre sur le contenu,
 * liens d'ancrage vers les sections + bouton d'entrée dans l'application.
 */
const ANCHOR_CODES = [
  { code: 'modules', href: '#modules' },
  { code: 'features', href: '#fonctionnalites' },
]

export default function Navbar() {
  const { t } = useTranslation(['common', 'landing'])
  const { theme, toggle } = useTheme()

  return (
    <header className="sticky top-0 z-40 border-b glass">
      <div className="max-w-[1200px] mx-auto px-5 lg:px-8 h-14 flex items-center justify-between gap-6">
        {/* Marque */}
        <Link to="/" className="flex items-center gap-2.5">
          <span className="grid place-items-center w-8 h-8 rounded-token overflow-hidden border border-border shadow-token-sm">
            <img src="/logo.jpeg" alt="ISSEA" className="w-full h-full object-cover" />
          </span>
          <span className="flex items-baseline gap-1.5">
            <span className="font-semibold text-[15px] tracking-tight text-fg">ISSEA</span>
            <span className="eyebrow hidden sm:inline">Data</span>
          </span>
        </Link>

        {/* Ancres de section */}
        <nav className="hidden md:flex items-center gap-1">
          {ANCHOR_CODES.map((a) => (
            <a
              key={a.href}
              href={a.href}
              className="px-3 py-1.5 text-[13px] font-medium text-muted hover:text-fg transition-colors duration-token"
            >
              {t(`landing:navbar.${a.code}`)}
            </a>
          ))}
          <Link
            to="/about"
            className="px-3 py-1.5 text-[13px] font-medium text-muted hover:text-fg transition-colors duration-token"
          >
            {t('landing:footer.about')}
          </Link>
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <LanguageToggle variant="outline" />
          <button
            onClick={toggle}
            aria-label={t('theme.toggleLabel')}
            title={theme === 'dark' ? t('theme.switchToLight') : t('theme.switchToDark')}
            className="grid place-items-center w-9 h-9 rounded-token border border-border text-muted hover:text-fg hover:border-border-strong transition-colors duration-token"
          >
            {theme === 'dark'
              ? <Sun size={16} strokeWidth={1.75} />
              : <Moon size={16} strokeWidth={1.75} />}
          </button>
          <Link
            to="/data-processing"
            className="group inline-flex items-center gap-1.5 h-9 px-4 rounded-token text-[13px] font-medium bg-accent text-accent-fg shadow-token-sm hover:bg-accent-hover transition-colors duration-token active:scale-[0.98]"
          >
            {t('landing:navbar.openApp')}
            <ArrowRight size={15} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </header>
  )
}
