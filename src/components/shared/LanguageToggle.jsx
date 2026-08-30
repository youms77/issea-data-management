import { useTranslation } from 'react-i18next'
import { useLanguage } from '../../context/LanguageContext.jsx'

/**
 * Bouton FR | EN. Deux variantes visuelles, reprises telles quelles des
 * classes du bouton de thème existant :
 *  - "navbar" : fond translucide clair sur fond coloré (AppTopbar, Navbar landing).
 *  - "outline" : bordure, pour les écrans hors coquille colorée (Login, Register).
 */
export default function LanguageToggle({ variant = 'navbar', className = '' }) {
  const { t } = useTranslation()
  const { lang, isEnglish, toggle } = useLanguage()

  const base =
    'inline-flex items-center justify-center h-9 px-3 rounded-token text-[13px] font-semibold tracking-wide transition-colors duration-token'
  const variantClass =
    variant === 'outline'
      ? 'border border-border text-muted hover:text-fg hover:border-border-strong'
      : 'bg-white/10 hover:bg-white/20'

  return (
    <button
      onClick={toggle}
      aria-label={t('lang.toggleLabel')}
      title={isEnglish ? t('lang.switchToFr') : t('lang.switchToEn')}
      className={`${base} ${variantClass} ${className}`}
      style={variant === 'navbar' ? { color: 'var(--navbar-fg)' } : undefined}
    >
      <span className={lang === 'fr' ? 'opacity-100' : 'opacity-50'}>FR</span>
      <span className="mx-1 opacity-40">|</span>
      <span className={lang === 'en' ? 'opacity-100' : 'opacity-50'}>EN</span>
    </button>
  )
}
