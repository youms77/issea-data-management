import { Link, useLocation } from 'react-router-dom'
import { Sun, Moon, PanelLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../context/ThemeContext.jsx'
import { findActivePage } from '../lib/nav.js'
import LanguageToggle from './shared/LanguageToggle.jsx'

/**
 * Barre supérieure horizontale.
 *  - Affiche les SECTIONS de la page courante (change selon la page).
 *  - Mode clair : bleu foncé (--navbar-bg) ; mode sombre : surface sombre.
 *  - Contient la bascule de thème (persistante).
 * Les états actif/survol des onglets utilisent un léger voile blanc (barre colorée).
 */
export default function AppTopbar({ onToggleSidebar }) {
  const { t } = useTranslation()
  const { theme, toggle } = useTheme()
  const { pathname } = useLocation()
  const page = findActivePage(pathname)
  const sections = page?.sections ?? []
  const showTabs = sections.length > 1

  return (
    <header
      className="sticky top-0 z-30 h-14 flex items-center gap-3 px-3 lg:px-5 border-b border-white/10"
      style={{ backgroundColor: 'var(--navbar-bg)', color: 'var(--navbar-fg)' }}
    >
      {/* Repli de la sidebar (utile sur petit écran) */}
      <button
        onClick={onToggleSidebar}
        aria-label={t('sidebar.toggleLabel')}
        className="grid place-items-center w-9 h-9 rounded-token hover:bg-white/10 transition-colors duration-token lg:hidden"
        style={{ color: 'var(--navbar-fg)' }}
      >
        <PanelLeft size={18} strokeWidth={1.75} />
      </button>

      {/* Titre de la page courante */}
      <div className="font-semibold text-[14px] tracking-tight shrink-0">
        {page?.label ?? 'ISSEA'}
      </div>

      {/* Sections (onglets) — seulement si la page en a plusieurs */}
      {showTabs && (
        <>
          <span className="h-5 w-px mx-1 hidden sm:block bg-white/15" />
          <nav className="flex items-center gap-1 overflow-x-auto">
            {sections.map((s) => {
              const active = pathname === s.to || pathname.startsWith(s.to + '/')
              return (
                <Link
                  key={s.to}
                  to={s.to}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3 h-9 inline-flex items-center rounded-token text-[13px] font-medium whitespace-nowrap transition-colors duration-token
                    ${active ? 'bg-white/15' : 'hover:bg-white/10'}`}
                  style={{ color: active ? 'var(--navbar-fg)' : 'var(--navbar-fg-muted)' }}
                >
                  {s.label}
                </Link>
              )
            })}
          </nav>
        </>
      )}

      {/* Bascules de langue et de thème (à droite) */}
      <div className="ml-auto flex items-center gap-2">
        <LanguageToggle variant="navbar" />
        <button
          onClick={toggle}
          aria-label={t('theme.toggleLabel')}
          title={theme === 'dark' ? t('theme.switchToLight') : t('theme.switchToDark')}
          className="grid place-items-center w-9 h-9 rounded-token bg-white/10 hover:bg-white/20 transition-colors duration-token"
          style={{ color: 'var(--navbar-fg)' }}
        >
          {theme === 'dark'
            ? <Sun size={16} strokeWidth={1.75} />
            : <Moon size={16} strokeWidth={1.75} />}
        </button>
      </div>
    </header>
  )
}
