import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { Select, cn } from '../ui.jsx'

/**
 * Barre VERTICALE des 8 étapes du pipeline de modélisation (019 §1).
 * Navigation LIBRE : chaque étape est cliquable, jamais de wizard bloquant.
 * Trois états visuels : à faire / complétée (coche) / indisponible (grisée
 * mais toujours cliquable — l'écran de l'étape explique alors quoi faire).
 * Sur mobile, la barre devient un menu déroulant compact.
 *
 * Props :
 *  - steps   : [{ id, label, done (bool), available (bool) }]
 *  - current : id de l'étape affichée
 *  - onChange(id)
 */
export default function StepNav({ steps = [], current, onChange }) {
  const { t } = useTranslation('modeling')
  return (
    <>
      {/* Mobile : menu déroulant compact */}
      <div className="lg:hidden mb-6">
        <Select value={current} onChange={(e) => onChange?.(e.target.value)} aria-label={t('stepNav.mobileLabel')}>
          {steps.map((s, i) => (
            <option key={s.id} value={s.id}>
              {i + 1}. {s.label}{s.done ? ' ✓' : ''}{!s.available ? ` (${t('stepNav.upcoming')})` : ''}
            </option>
          ))}
        </Select>
      </div>

      {/* Desktop : barre verticale */}
      <nav className="hidden lg:block sticky top-24" aria-label={t('stepNav.label')}>
        <ol className="space-y-0.5">
          {steps.map((s, i) => {
            const active = s.id === current
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onChange?.(s.id)}
                  aria-current={active ? 'step' : undefined}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 py-2 rounded-token text-left text-[13px]',
                    'transition-colors duration-token',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
                    active
                      ? 'bg-accent-weak text-accent font-medium'
                      : s.available
                        ? 'text-muted hover:text-fg hover:bg-surface-2'
                        : 'text-subtle hover:text-muted hover:bg-surface-2'
                  )}
                >
                  <span
                    className={cn(
                      'grid place-items-center w-5 h-5 rounded-full border text-[10px] font-mono shrink-0',
                      s.done
                        ? 'border-transparent bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]'
                        : active
                          ? 'border-[var(--accent)] text-accent'
                          : 'border-border text-subtle'
                    )}
                    aria-hidden="true"
                  >
                    {s.done ? <Check size={11} strokeWidth={2.5} /> : i + 1}
                  </span>
                  <span className="truncate">{s.label}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>
    </>
  )
}
