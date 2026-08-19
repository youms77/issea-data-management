import { useState } from 'react'
import { Sparkles, Copy, Check, Wand2 } from 'lucide-react'
import { Button, Skeleton } from '../ui.jsx'
import api from '../../lib/api.js'
import AssistantText from '../AssistantText.jsx'

/**
 * Carte d'interprétation par l'assistant IA — analyse BIVARIÉE.
 *
 * Conforme à §5.12 des règles :
 *  - visuellement DISTINCTE des résultats calculés (fond légèrement teinté d'accent,
 *    icône, mention « généré automatiquement ») ;
 *  - action EXPLICITE et FACULTATIVE (bouton « Générer l'interprétation ») ;
 *  - états : inactif / chargement / streaming / résultat copiable / indisponible / erreur ;
 *  - appelle api.interpretStream(...) (avec repli sur api.interpret). Le
 *    backend (015) s'appuie UNIQUEMENT sur les statistiques déjà calculées
 *    ci-dessous — jamais de texte inventé côté frontend.
 */

// Contexte léger envoyé au backend : le couple de variables, le type d'analyse,
// les tests/statistiques déjà calculés, les tailles d'effet, et la lecture
// automatique déjà produite par generate_bivariate_interpretation (règles
// fixes côté stats_utils.py) — le LLM peut s'appuyer dessus et l'approfondir,
// sans la contredire ni inventer d'autres chiffres. On exclut `chart_data`
// (nuage de points, etc.) et les tableaux volumineux — voir 015 §A.
function buildContext(analysis) {
  if (!analysis) return {}
  const isQualQual = analysis.analysis_type === 'qual_qual'
  return {
    x: analysis.x,
    y: analysis.y,
    analysis_type: analysis.analysis_type,
    n_obs: analysis.n_obs,
    complete_cases: analysis.complete_cases,
    missing_x: analysis.missing_x,
    missing_y: analysis.missing_y,
    statistics: analysis.statistics,
    effect_sizes: analysis.effect_sizes,
    lecture_automatique_existante: analysis.interpretation,
    ...(isQualQual ? { contingency_table: analysis.contingency_table } : {}),
  }
}

export default function Interpretation({ analysis }) {
  const [status, setStatus] = useState('idle') // idle | loading | streaming | done | unavailable | error
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)

  const generate = async () => {
    if (typeof api.interpretStream !== 'function' && typeof api.interpret !== 'function') {
      setStatus('unavailable')
      return
    }
    setStatus('loading')
    setText('')
    const context = buildContext(analysis)

    try {
      if (typeof api.interpretStream === 'function') {
        let full = ''
        await api.interpretStream('bivariate', context, (delta) => {
          full += delta
          setStatus('streaming')
          setText(full)
        })
        setStatus(full ? 'done' : 'unavailable')
      } else {
        const res = await api.interpret('bivariate', context)
        const out = res?.interpretation ?? ''
        if (out) {
          setText(out)
          setStatus('done')
        } else {
          setStatus('unavailable')
        }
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

  const showText = status === 'streaming' || status === 'done'

  return (
    <div
      className="rounded-token-md border bg-accent-weak p-5 shadow-token-sm"
      style={{ borderColor: 'var(--accent-weak-border)' }}
    >
      {/* En-tête : bien identifié comme une aide IA, pas un résultat calculé */}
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

        {showText && (
          <Button variant="ghost" size="sm" icon={copied ? Check : Copy} onClick={copy}>
            {copied ? 'Copié' : 'Copier'}
          </Button>
        )}
      </div>

      {/* Corps : dépend de l'état */}
      <div className="mt-4">
        {status === 'idle' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="text-[13px] text-muted flex-1 leading-relaxed">
              Obtenez une lecture en français de la relation entre ces deux variables :
              significativité, taille d'effet et pistes. Les chiffres restent votre référence :
              l'assistant les accompagne, il ne les remplace pas.
            </p>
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

        {showText && (
          <div aria-live="polite">
            <AssistantText text={text}>
              {status === 'streaming' && (
                <span
                  className="inline-block w-[2px] h-[13px] bg-accent align-middle ml-0.5 animate-pulse"
                  aria-hidden="true"
                />
              )}
            </AssistantText>
          </div>
        )}

        {status === 'unavailable' && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <p className="text-[13px] text-muted flex-1 leading-relaxed">
              Interprétation indisponible pour le moment. Le service d'IA n'est pas configuré
              ou n'a renvoyé aucun texte.
            </p>
            <Button variant="secondary" size="md" icon={Wand2} onClick={generate}>
              Réessayer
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
