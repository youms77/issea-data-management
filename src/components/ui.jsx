/* =============================================================================
   ISSEA Data Management — Primitives partagées (design system)
   -----------------------------------------------------------------------------
   Une SEULE bibliothèque de composants pour toute l'app. Chaque écran s'en sert :
   pas de variante ponctuelle. Tout est piloté par les tokens (index.css), donc
   clair/sombre fonctionnent sans effort et rien n'est écrit "en dur".

   Compatibilité : les composants déjà utilisés par les pages (Section, Panel,
   Button, Input, Select, Pill, Empty, Alert, ArrowLink…) gardent leurs noms et
   leurs props. On a seulement modernisé leur apparence + ajouté de nouvelles
   primitives (Card, Badge, Skeleton, Tooltip, Tabs, Modal, Toast).
   ========================================================================== */

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react'
import { ArrowRight, Loader2, Info, Check, X, AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/* Petit utilitaire pour assembler des classes conditionnelles proprement. */
export function cn(...parts) {
  return parts.filter(Boolean).join(' ')
}

/* Classe de focus clavier réutilisable (anneau d'accent). */
const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]'

/* =============================================================================
   SECTION — en-tête de section (titre clair, une tâche par écran)
   Le numéro d'étape est FACULTATIF : ne l'affichez que si le contenu est
   réellement une séquence ordonnée.
   ========================================================================== */
export function Section({ id, num, total, eyebrow, title, subtitle, children, disabled = false, className = '' }) {
  return (
    <section
      id={id}
      className={cn(
        'relative scroll-mt-20 mb-14 lg:mb-20',
        disabled && 'opacity-40 pointer-events-none',
        className
      )}
    >
      <header className="mb-6">
        {(eyebrow || num != null) && (
          <div className="flex items-center gap-2 mb-2">
            {num != null && (
              <span className="font-mono text-[11px] text-accent">
                {String(num).padStart(2, '0')}
                {total != null && <span className="text-subtle"> / {String(total).padStart(2, '0')}</span>}
              </span>
            )}
            {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          </div>
        )}
        <h2 className="text-fg text-2xl lg:text-[28px] font-semibold tracking-tight">{title}</h2>
        {subtitle && <p className="text-muted text-[14px] mt-2 max-w-2xl leading-relaxed">{subtitle}</p>}
      </header>
      {children}
    </section>
  )
}

/* =============================================================================
   CARD — surface avec un peu de profondeur (bordure fine + ombre légère).
   Panel/PanelHeader/PanelBody restent disponibles comme alias.
   ========================================================================== */
export function Card({ children, className = '', elevated = false, ...rest }) {
  return (
    <div
      className={cn(
        'bg-surface border border-border rounded-token-md',
        elevated ? 'shadow-token-md' : 'shadow-token-sm',
        className
      )}
      {...rest}
    >
      {children}
    </div>
  )
}

export function CardHeader({ children, aside = null, className = '' }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 px-5 py-3.5 border-b border-border', className)}>
      <div className="eyebrow">{children}</div>
      {aside && <div className="text-xs text-muted">{aside}</div>}
    </div>
  )
}

export function CardBody({ children, className = '' }) {
  return <div className={cn('p-5', className)}>{children}</div>
}

/* Alias de compatibilité (anciens noms utilisés par les pages) */
export const Panel = ({ children, className = '', ...rest }) => (
  <Card className={className} {...rest}>{children}</Card>
)
export const PanelHeader = CardHeader
export const PanelBody = CardBody

/* =============================================================================
   BUTTON — verbe d'action explicite. Micro-interaction discrète au survol/clic.
   variants : primary | secondary | ghost | danger  (accent = alias de primary)
   ========================================================================== */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  iconRight = false,
  className = '',
  ...rest
}) {
  const base = cn(
    'inline-flex items-center justify-center gap-2 font-medium rounded-token',
    'transition-all duration-token active:scale-[0.98]',
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100',
    focusRing
  )

  const sizes = {
    sm: 'text-[12px] px-2.5 py-1.5 min-h-[32px]',
    md: 'text-[13px] px-3.5 py-2 min-h-[36px]',
    lg: 'text-[14px] px-4 py-2.5 min-h-[40px]',
  }

  const variants = {
    primary: 'bg-accent text-[var(--accent-fg)] shadow-token-sm hover:bg-accent-hover',
    accent: 'bg-accent text-[var(--accent-fg)] shadow-token-sm hover:bg-accent-hover',
    secondary: 'bg-surface text-fg border border-border hover:bg-surface-2 hover:border-border-strong',
    ghost: 'text-muted hover:text-fg hover:bg-surface-2',
    danger: 'bg-surface text-[var(--danger)] border border-border hover:border-[var(--danger)]',
  }

  const iconEl = loading ? (
    <Loader2 size={15} className="animate-spin" strokeWidth={2} />
  ) : Icon ? (
    <Icon size={15} strokeWidth={1.9} />
  ) : null

  return (
    <button
      className={cn(base, sizes[size], variants[variant] || variants.primary, className)}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {!iconRight && iconEl}
      {children}
      {iconRight && iconEl}
    </button>
  )
}

/* =============================================================================
   FORMULAIRES — Label, Input, Textarea, Select
   ========================================================================== */
export function Label({ children, htmlFor, hint }) {
  return (
    <div className="flex items-center gap-1.5 mb-1.5">
      <label htmlFor={htmlFor} className="text-[12px] font-medium text-muted">
        {children}
      </label>
      {hint && <InfoPopover ariaLabel={`Aide : ${typeof children === 'string' ? children : 'ce réglage'}`}>{hint}</InfoPopover>}
    </div>
  )
}

const fieldBase = cn(
  'w-full bg-surface text-fg text-[13px] rounded-token border border-border',
  'px-3 py-2 transition-colors duration-token placeholder:text-subtle',
  'hover:border-border-strong',
  'focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-weak)]',
  'disabled:opacity-50 disabled:cursor-not-allowed'
)

export function Input({ className = '', ...rest }) {
  return <input className={cn(fieldBase, className)} {...rest} />
}

export function Textarea({ className = '', rows = 4, ...rest }) {
  return <textarea rows={rows} className={cn(fieldBase, 'resize-y leading-relaxed', className)} {...rest} />
}

export function Select({ children, className = '', ...rest }) {
  return (
    <select
      className={cn(fieldBase, 'appearance-none pr-9 bg-no-repeat cursor-pointer', className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23928c82' stroke-width='2'%3e%3cpolyline points='6 9 12 15 18 9'/%3e%3c/svg%3e\")",
        backgroundPosition: 'right 10px center',
        backgroundSize: '12px 12px',
      }}
      {...rest}
    >
      {children}
    </select>
  )
}

/* =============================================================================
   BADGE / PILL — petite étiquette de statut. Couleurs sémantiques douces.
   tones : neutral | accent | success | warning | danger | info
   (Pill = alias historique, tons "warn"/"danger" conservés)
   ========================================================================== */
export function Badge({ children, tone = 'neutral', className = '' }) {
  const tones = {
    neutral: 'border-border text-muted',
    accent: 'border-[var(--accent-weak-border)] text-accent bg-accent-weak',
    success: 'border-transparent text-[var(--success)] bg-[color-mix(in_srgb,var(--success)_12%,transparent)]',
    warning: 'border-transparent text-[var(--warning)] bg-[color-mix(in_srgb,var(--warning)_14%,transparent)]',
    danger: 'border-transparent text-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)]',
    info: 'border-transparent text-[var(--info)] bg-[color-mix(in_srgb,var(--info)_12%,transparent)]',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border',
        'text-[11px] font-mono tracking-wide',
        tones[tone] || tones.neutral,
        className
      )}
    >
      {children}
    </span>
  )
}

export function Pill({ children, tone = 'neutral' }) {
  const map = { neutral: 'neutral', success: 'success', warn: 'warning', danger: 'danger' }
  return <Badge tone={map[tone] || 'neutral'}>{children}</Badge>
}

/* =============================================================================
   SKELETON — bloc de chargement (shimmer discret). Utilise .skeleton (index.css)
   ========================================================================== */
export function Skeleton({ className = '', width, height }) {
  return <div className={cn('skeleton', className)} style={{ width, height }} aria-hidden="true" />
}

/* =============================================================================
   TOOLTIP — info-bulle légère (survol + focus), sans dépendance.
   Pour une étiquette COURTE uniquement (un mot, une valeur, un raccourci).
   Dès que le texte dépasse une ligne ou deux, utilisez InfoPopover : une
   info-bulle au survol ne se lit pas, ne se sélectionne pas et ne défile pas.
   Usage : <Tooltip label="Explication">…</Tooltip>
   ========================================================================== */
export function Tooltip({ label, children, side = 'top' }) {
  const pos = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2',
  }
  return (
    <span className="relative inline-flex group">
      {children}
      <span
        role="tooltip"
        className={cn(
          'pointer-events-none absolute z-50 w-max max-w-[240px] text-center',
          'px-2 py-1 rounded-token text-[11px] leading-snug',
          'glass border text-fg shadow-token-md',
          'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
          'transition-opacity duration-token',
          pos[side]
        )}
      >
        {label}
      </span>
    </span>
  )
}

/* =============================================================================
   INFO POPOVER — le bouton « i » des explications LONGUES.
   -----------------------------------------------------------------------------
   Remplace l'attribut `title` natif du navigateur, qui était le vrai problème :
   il s'efface au bout de quelques secondes, ne se sélectionne pas et surtout
   ne DÉFILE pas. Or certaines aides du registre des modèles dépassent 250
   caractères : on en lisait le début, jamais la fin.

   Choix retenus :
     - ouverture au CLIC (et pas au survol) : le texte reste affiché tant qu'on
       le lit, on peut le sélectionner et le faire défiler ;
     - hauteur plafonnée avec barre de défilement (`overflow-y-auto`) ;
     - fermeture par Échap, par un clic à l'extérieur ou par un second clic ;
     - le panneau se replace tout seul s'il déborde à droite ou en bas de la
       fenêtre (calculé au moment de l'ouverture, donc sans clignotement) ;
     - `font-sans normal-case tracking-normal` : le composant est souvent posé
       dans un contexte `.eyebrow` (mono, majuscules, interlettrage) dont il ne
       doit surtout pas hériter.
   ========================================================================== */
export function InfoPopover({ children, ariaLabel = 'Afficher l’aide', className = '' }) {
  const [pos, setPos] = useState(null) // null = fermé ; sinon { align, side }
  const wrapRef = useRef(null)
  const open = pos !== null

  const toggle = () => {
    if (open) {
      setPos(null)
      return
    }
    const r = wrapRef.current?.getBoundingClientRect()
    if (!r) return
    const panelW = Math.min(340, window.innerWidth - 32)
    setPos({
      // Aligné à gauche du bouton par défaut ; à droite s'il n'y a plus la place.
      align: r.left + panelW > window.innerWidth - 12 ? 'right' : 'left',
      // Ouvre vers le haut si le bas de la fenêtre est trop proche.
      side: r.bottom + 260 > window.innerHeight && r.top > 280 ? 'top' : 'bottom',
    })
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') setPos(null)
    }
    const onPointerDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setPos(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open])

  return (
    <span ref={wrapRef} className={cn('relative inline-flex', className)}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        className={cn(
          'inline-grid place-items-center w-[18px] h-[18px] shrink-0 rounded-full',
          'transition-colors duration-token',
          open ? 'text-accent' : 'text-subtle hover:text-muted',
          focusRing
        )}
      >
        <Info size={13} strokeWidth={1.9} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={ariaLabel}
          className={cn(
            'absolute z-50 w-[min(340px,calc(100vw-2rem))]',
            'max-h-[min(60vh,340px)] overflow-y-auto overscroll-contain',
            'bg-surface border border-border rounded-token-md shadow-token-lg',
            'px-3.5 py-3 text-left',
            'font-sans normal-case tracking-normal font-normal',
            'text-[12.5px] leading-relaxed text-muted',
            'reveal',
            pos.align === 'right' ? 'right-0' : 'left-0',
            pos.side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
          )}
        >
          {children}
        </div>
      )}
    </span>
  )
}

/* =============================================================================
   TABS — onglets simples (contrôlés).
   items = [{ value, label, icon? }] ; value + onChange gérés par le parent.
   ========================================================================== */
export function Tabs({ items = [], value, onChange, className = '' }) {
  return (
    <div className={cn('inline-flex items-center gap-1 p-1 rounded-token bg-surface-2 border border-border', className)} role="tablist">
      {items.map((it) => {
        const active = it.value === value
        const Icon = it.icon
        return (
          <button
            key={it.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(it.value)}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[13px] font-medium',
              'transition-all duration-token',
              focusRing,
              active ? 'bg-surface text-fg shadow-token-sm' : 'text-muted hover:text-fg'
            )}
          >
            {Icon && <Icon size={14} strokeWidth={1.9} />}
            {it.label}
          </button>
        )
      })}
    </div>
  )
}

/* =============================================================================
   MODAL — boîte de dialogue centrée, overlay en verre, Échap pour fermer.
   ========================================================================== */
export function Modal({ open, onClose, title, children, footer, className = '' }) {
  const { t } = useTranslation()
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Fond flouté cliquable pour fermer */}
      <div className="absolute inset-0 glass border-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'relative w-full max-w-lg bg-surface border border-border rounded-token-lg shadow-token-lg',
          'reveal',
          className
        )}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h3 className="text-fg text-[15px] font-semibold">{title}</h3>
          <button onClick={onClose} aria-label={t('close')} className={cn('text-subtle hover:text-fg rounded-token p-1', focusRing)}>
            <X size={16} strokeWidth={2} />
          </button>
        </div>
        <div className="p-5 text-[14px] text-fg">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">{footer}</div>}
      </div>
    </div>
  )
}

/* =============================================================================
   EMPTY — écran vide = invitation à agir (pas de mood, une direction claire).
   ========================================================================== */
export function Empty({ title, description, action, icon: Icon }) {
  return (
    <div className="border border-dashed border-border rounded-token-md bg-surface py-14 px-8 text-center">
      {Icon && (
        <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-2 text-subtle mb-3">
          <Icon size={20} strokeWidth={1.7} />
        </div>
      )}
      <div className="text-fg text-[16px] font-semibold mb-1">{title}</div>
      {description && <p className="text-muted text-[13px] max-w-md mx-auto mb-4 leading-relaxed">{description}</p>}
      {action}
    </div>
  )
}

/* =============================================================================
   ALERT — message contextuel. Visible sans être alarmant (couleurs douces).
   tones : neutral | info | success | warning | danger
   ========================================================================== */
export function Alert({ children, tone = 'neutral', title, onClose }) {
  const { t } = useTranslation()
  const conf = {
    neutral: { color: 'var(--fg-subtle)', Icon: Info },
    info: { color: 'var(--info)', Icon: Info },
    success: { color: 'var(--success)', Icon: Check },
    warning: { color: 'var(--warning)', Icon: AlertTriangle },
    danger: { color: 'var(--danger)', Icon: AlertTriangle },
  }
  const { color, Icon } = conf[tone] || conf.neutral
  return (
    <div
      className="relative flex items-start gap-3 rounded-token-md border border-border bg-surface px-4 py-3 text-[13px]"
      style={{ borderLeft: `3px solid ${color}` }}
    >
      <Icon size={16} strokeWidth={1.9} style={{ color, marginTop: 1, flexShrink: 0 }} />
      <div className="flex-1 text-fg leading-relaxed">
        {title && <div className="font-medium mb-0.5">{title}</div>}
        <div className="text-muted">{children}</div>
      </div>
      {onClose && (
        <button onClick={onClose} aria-label={t('close')} className="text-subtle hover:text-fg">
          <X size={14} strokeWidth={2} />
        </button>
      )}
    </div>
  )
}

/* =============================================================================
   TOAST — notification brève. Provider léger + hook useToast().
   1) Enrober l'app : <ToastProvider> … </ToastProvider>
   2) Dans un composant : const toast = useToast(); toast.show('Graphique généré')
   ========================================================================== */
const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const { t } = useTranslation()
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)

  const remove = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const show = useCallback(
    (message, { tone = 'neutral', duration = 3000 } = {}) => {
      const id = ++idRef.current
      setToasts((t) => [...t, { id, message, tone }])
      if (duration) setTimeout(() => remove(id), duration)
      return id
    },
    [remove]
  )

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[320px] max-w-[calc(100vw-2rem)]">
        {toasts.map((toast) => {
          const color =
            toast.tone === 'success' ? 'var(--success)' :
            toast.tone === 'danger' ? 'var(--danger)' :
            toast.tone === 'warning' ? 'var(--warning)' : 'var(--accent)'
          return (
            <div
              key={toast.id}
              className="reveal glass border rounded-token-md shadow-token-lg px-4 py-3 text-[13px] text-fg flex items-start gap-2"
              style={{ borderLeft: `3px solid ${color}` }}
            >
              <span className="flex-1">{toast.message}</span>
              <button onClick={() => remove(toast.id)} aria-label={t('close')} className="text-subtle hover:text-fg">
                <X size={14} strokeWidth={2} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  // Repli silencieux si le provider n'est pas encore branché (évite un crash).
  return ctx || { show: () => {} }
}

/* =============================================================================
   ARROW LINK — lien inline avec flèche (micro-interaction au survol).
   ========================================================================== */
export function ArrowLink({ href, children, onClick }) {
  return (
    <a
      href={href}
      onClick={onClick}
      className={cn(
        'group inline-flex items-center gap-1.5 text-[13px] font-medium text-accent',
        'hover:gap-2.5 transition-all duration-token rounded-token', focusRing
      )}
    >
      {children}
      <ArrowRight size={14} strokeWidth={2} />
    </a>
  )
}

/* =============================================================================
   SPINNER — indicateur de chargement discret.
   ========================================================================== */
export function Spinner({ size = 16 }) {
  return <Loader2 size={size} strokeWidth={2} className="animate-spin text-muted" />
}
