import { Suspense, useCallback, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar.jsx'
import AppTopbar from './AppTopbar.jsx'
import { Spinner } from './ui.jsx'

const NARROW = '(max-width: 1024px)'
const STORAGE_KEY = 'issea-sidebar-collapsed'

/**
 * Coquille commune aux pages de l'application (hors page d'accueil).
 *  - Barre latérale repliable, avec deux comportements distincts (voir plus bas).
 *  - Barre supérieure avec les sections de la page + bascule de thème.
 *  - Zone de contenu large (les données au centre).
 * Aucune logique métier ici : uniquement l'ossature visuelle.
 *
 * DEUX RÉGIMES, et c'est le point important
 * -----------------------------------------
 * La version précédente mémorisait « barre dépliée » et rejouait ce choix
 * partout. Conséquence : un utilisateur qui avait déplié la barre sur son écran
 * de bureau la retrouvait dépliée sur téléphone, où elle occupait 236 des
 * 390 pixels disponibles. Il ne restait que 154 pixels pour les résultats, et
 * les graphiques se réduisaient à une bande de quelques dizaines de pixels.
 *
 * La préférence mémorisée ne vaut donc plus que SUR GRAND ÉCRAN. En dessous du
 * point de rupture, la barre est repliée par défaut et son ouverture est
 * ponctuelle : elle ne survit ni au changement de page, ni au rechargement.
 */
export default function AppLayout() {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(NARROW).matches
  )

  // Préférence de l'utilisateur, appliquée uniquement au-dessus du point de rupture.
  const [userCollapsed, setUserCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  })

  // Ouverture ponctuelle sur petit écran, volontairement non mémorisée.
  const [narrowOpen, setNarrowOpen] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(NARROW)
    const onChange = (e) => {
      setNarrow(e.matches)
      if (e.matches) setNarrowOpen(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const collapsed = narrow ? !narrowOpen : userCollapsed

  const toggle = useCallback(() => {
    if (narrow) {
      setNarrowOpen((o) => !o)
      return
    }
    setUserCollapsed((c) => {
      const next = !c
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      } catch {
        /* stockage indisponible : sans gravité, le repli reste possible */
      }
      return next
    })
  }, [narrow])

  return (
    <div className="h-screen flex overflow-hidden bg-canvas">
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="flex-1 flex flex-col min-w-0">
        <AppTopbar onToggleSidebar={toggle} />
        <main className="flex-1 overflow-auto">
          {/* Les pages de module sont chargées à la demande (voir App.jsx). */}
          <Suspense fallback={<div className="min-h-[60vh] grid place-items-center"><Spinner size={20} /></div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
