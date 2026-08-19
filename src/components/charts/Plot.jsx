/* =============================================================================
   Plot — enveloppe React minimale autour de plotly.js
   -----------------------------------------------------------------------------
   On n'utilise pas `react-plotly.js` : ce paquet importe la distribution
   complète de plotly.js, ce qui annulerait l'assemblage sur mesure de
   src/lib/plotly.js. Le besoin réel tient en une soixantaine de lignes.

   Trois responsabilités, pas une de plus :
     1. `Plotly.react` à chaque changement de données ou de mise en page. C'est
        la fonction de mise à jour DIFFÉRENTIELLE de plotly : elle réutilise le
        tracé existant au lieu de le reconstruire, ce qui préserve le zoom de
        l'utilisateur.
     2. Un `ResizeObserver` sur le conteneur. L'option `responsive` de plotly ne
        suit que la fenêtre : elle ne voit ni le repli de la barre latérale, ni
        l'ouverture du plein écran, qui changent pourtant la largeur disponible.
     3. `Plotly.purge` au démontage, pour libérer écouteurs et mémoire.

   Toutes les opérations passent par une FILE. C'est indispensable : plotly rend
   de façon asynchrone, et deux appels qui se chevauchent laissent le graphique
   dans un état incohérent. Le cas se produit précisément à la bascule
   clair/sombre, où le changement de tokens déclenche en même temps un nouveau
   rendu (couleurs) et un redimensionnement (la mise en page bouge d'un pixel).
   Sans file, une trace de type contour plantait sur un `z` indéfini.
   ========================================================================== */

import { useEffect, useRef } from 'react'
import Plotly from '../../lib/plotly.js'

export default function Plot({
  data,
  layout,
  config,
  className = '',
  style,
  ariaLabel,
}) {
  const ref = useRef(null)
  const queueRef = useRef(Promise.resolve())
  const aliveRef = useRef(true)

  // Enchaîne une opération plotly après toutes les précédentes.
  const enqueue = (fn) => {
    queueRef.current = queueRef.current.then(fn).catch(() => {})
    return queueRef.current
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    enqueue(() => {
      if (!aliveRef.current || !ref.current) return
      return Plotly.react(el, data, layout, config)
    })
  }, [data, layout, config])

  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let frame = null
    const ro = new ResizeObserver(() => {
      // Un redimensionnement en rafale (repli de barre latérale, plein écran)
      // ne doit déclencher qu'un seul recalcul, à la fin.
      if (frame) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        enqueue(() => {
          if (!aliveRef.current || !el._fullLayout) return
          return Plotly.Plots.resize(el)
        })
      })
    })
    ro.observe(el)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      ro.disconnect()
    }
  }, [])

  // Démontage : nettoyage complet, en dernier dans la file.
  useEffect(() => {
    const el = ref.current
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      enqueue(() => {
        if (el) Plotly.purge(el)
      })
    }
  }, [])

  return (
    <div
      ref={ref}
      className={className}
      style={{ width: '100%', ...style }}
      role="img"
      aria-label={ariaLabel}
    />
  )
}
