import { Link, useLocation } from 'react-router-dom'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PAGES, findActivePage } from '../lib/nav.js'

/**
 * Barre latérale compacte et repliable.
 *  - Mode clair : fond bleu (--sidebar-bg) ; mode sombre : surface sombre (défini dans index.css).
 *  - Liste les grandes pages ; marque la page active.
 *  - Repliable : en replié, seules les icônes restent (avec title au survol).
 *
 * Remarque : les états survol/actif utilisent un léger voile blanc translucide.
 * C'est la façon habituelle d'éclaircir une barre colorée ; ça fonctionne aussi
 * bien sur le bleu (clair) que sur la surface sombre (sombre).
 */
export default function Sidebar({ collapsed, onToggle }) {
  const { t } = useTranslation('nav')
  const { pathname } = useLocation()
  const activePage = findActivePage(pathname)

  return (
    <aside
      className="shrink-0 flex flex-col border-r border-white/10 transition-[width] duration-token"
      style={{
        width: collapsed ? 64 : 236,
        backgroundColor: 'var(--sidebar-bg)',
        color: 'var(--sidebar-fg)',
      }}
    >
      {/* Marque + lien vers l'accueil */}
      <div className="h-14 flex items-center gap-2.5 px-3 border-b border-white/10">
        <Link
          to="/"
          title={t('home')}
          className="flex items-center gap-2.5 rounded-token px-1 py-1 hover:opacity-90"
          style={{ color: 'var(--sidebar-fg)' }}
        >
          <span className="grid place-items-center w-8 h-8 rounded-token overflow-hidden ring-1 ring-white/20 shrink-0">
            <img src="/logo.jpeg" alt="ISSEA" className="w-full h-full object-cover" />
          </span>
          {!collapsed && <span className="font-semibold tracking-tight text-[15px]">ISSEA</span>}
        </Link>
      </div>

      {/* Pages */}
      <nav className="flex-1 py-3 px-2 space-y-1">
        {PAGES.map((page) => {
          const Icon = page.icon
          const active = activePage?.id === page.id
          const target = page.sections[0].to // ouvre la 1re section de la page
          return (
            <Link
              key={page.id}
              to={target}
              title={page.label}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex items-center gap-3 rounded-token px-2.5 h-9 text-[13px] font-medium transition-colors duration-token
                ${collapsed ? 'justify-center' : ''}
                ${active ? 'bg-white/15' : 'hover:bg-white/10'}`}
              style={{ color: 'var(--sidebar-fg)' }}
            >
              {/* Repère de page active (rail blanc à gauche) */}
              {active && (
                <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-white" />
              )}
              <Icon size={18} strokeWidth={1.75} className="shrink-0" />
              {!collapsed && <span className="truncate">{page.label}</span>}
            </Link>
          )
        })}
      </nav>

      {/* Bouton de repli */}
      <div className="p-2 border-t border-white/10">
        <button
          onClick={onToggle}
          aria-label={collapsed ? t('expandMenu') : t('collapseMenu')}
          title={collapsed ? t('expandMenu') : t('collapseMenu')}
          className={`flex items-center gap-3 rounded-token px-2.5 h-9 w-full text-[13px] transition-colors duration-token hover:bg-white/10
            ${collapsed ? 'justify-center' : ''}`}
          style={{ color: 'var(--sidebar-fg-muted)' }}
        >
          {collapsed
            ? <PanelLeftOpen size={18} strokeWidth={1.75} />
            : <PanelLeftClose size={18} strokeWidth={1.75} />}
          {!collapsed && <span>{t('collapse')}</span>}
        </button>
      </div>
    </aside>
  )
}
