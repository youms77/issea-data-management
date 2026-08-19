import { useState } from 'react'
import { Sparkles, Copy, Check, Wand2 } from 'lucide-react'
import { Button, Skeleton } from '../ui.jsx'
import api from '../../lib/api.js'
import AssistantText from '../AssistantText.jsx'

/**
 * Carte d'interprétation par l'assistant IA — RÉUTILISABLE (univariée, bivariée,
 * multivariée). Généralise l'ancien `bivariate/Interpretation.jsx`, qui figeait
 * `scope:'univariate'` et appelait l'API avec une mauvaise signature (018 §1).
 *
 * Deux corrections par rapport à l'ancienne version :
 *  1. `analysisType` est une prop ('univariate' | 'bivariate' | 'multivariate'),
 *     plus une valeur codée en dur.
 *  2. L'appel respecte la vraie signature de api.js : interpret(analysisType, context).
 *     `context` est un objet LÉGER (stats déjà calculées), jamais le payload brut
 *     d'analyse (pas de coordonnées individu par individu : inutile et trop lourd).
 *
 * Conforme à §5.12 des règles : visuellement distincte des résultats calculés,
 * action explicite et facultative, jamais de texte inventé (repli « à venir »
 * si le backend ne renvoie rien).
 *
 * Props :
 *   analysisType : 'univariate' | 'bivariate' | 'multivariate'
 *   context      : objet léger décrivant les résultats à interpréter
 *   description  : (optionnel) phrase d'accroche adaptée à la page
 */
export default function InterpretationCard({
  analysisType,
  context,
  description = "Obtenez une lecture en français des résultats ci-dessus : tendances, points d'attention et pistes. Les chiffres restent votre référence : l'assistant les accompagne, il ne les remplace pas.",
}) {
  const [status, setStatus] = useState('idle') // idle | loading | done | unavailable | error
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)

  const generate = async () => {
    if (typeof api.interpret !== 'function') {
      setStatus('unavailable')
      return
    }
    setStatus('loading')
    setText('')
    try {
      // On privilégie le streaming (affichage progressif) ; repli automatique
      // sur l'appel simple si le flux n'est pas disponible (géré dans api.js).
      if (typeof api.interpretStream === 'function') {
        let received = ''
        await api.interpretStream(analysisType, context, (delta) => {
          received += delta
          setText(received)
          setStatus('done') // dès le premier morceau, on passe en affichage
        })
        if (!received) setStatus('unavailable')
        return
      }

      const res = await api.interpret(analysisType, context)
      const out = res?.interpretation ?? res?.text ?? ''
      if (out) {
        setText(out)
        setStatus('done')
      } else {
        setStatus('unavailable')
      }
    } catch {
      setStatus('error')
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* silencieux : le copier-coller manuel reste possible */
    }
  }

  return (
    <div
      className="rounded-token-md border bg-accent-weak p-5 shadow-token-sm"
      style={{ borderColor: 'var(--accent-weak-border)' }}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="grid place-items-center w-8 h-8 rounded-token bg-surface text-accent shadow-token-sm">
            <Sparkles size={16} strokeWidth={1.9} />
          </span>
          <div>
            <div className="text-[14px] font-semibold text-fg leading-tight">
              Interprétation de l'assistant
            </div>
            <div className="eyebrow mt-0.5">Générée automatiquement</div>
          </div>
        </div>

        {status === 'done' && text && (
          <Button variant="ghost" size="sm" icon={copied ? Check : Copy} onClick={copy}>
            {copied ? 'Copié' : 'Copier'}
          </Button>
        )}
      </div>

      <div className="mt-4">
        {status === 'idle' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="text-[13px] text-muted flex-1 leading-relaxed">{description}</p>
            <Button variant="secondary" size="md" icon={Wand2} onClick={generate}>
              Générer l'interprétation
            </Button>
          </div>
        )}

        {status === 'loading' && (
          <div className="space-y-2" aria-live="polite">
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-[92%]" />
            <Skeleton className="h-3.5 w-[78%]" />
          </div>
        )}

        {status === 'done' && (
          <div aria-live="polite">
            <AssistantText text={text} />
          </div>
        )}

        {status === 'unavailable' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="text-[13px] text-muted flex-1 leading-relaxed">
              Assistant IA bientôt disponible. La lecture automatique des résultats sera activée
              une fois le service connecté.
            </p>
            <Button variant="secondary" size="md" icon={Wand2} disabled>
              Générer l'interprétation
            </Button>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="text-[13px] text-muted flex-1 leading-relaxed">
              L'interprétation n'a pas pu être générée. Vérifiez votre connexion, puis réessayez.
            </p>
            <Button variant="secondary" size="md" icon={Wand2} onClick={generate}>
              Réessayer
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
