import { Database, BarChart3, Brain, BookOpen } from 'lucide-react'

/**
 * Navigation à deux niveaux (validée en Phase 0) :
 *  - PAGES  → grandes pages listées dans la SIDEBAR
 *  - sections → sous-parties de la page, listées dans la NAVBAR horizontale
 *
 * On mappe ici les routes existantes SANS les renommer ni changer leur comportement.
 */
export const PAGES = [
  {
    id: 'pretraitement',
    label: 'Prétraitement',
    icon: Database,
    sections: [
      { label: 'Traitement des données', to: '/data-processing' },
    ],
  },
  {
    id: 'analyse',
    label: 'Visualisation & Analyse',
    icon: BarChart3,
    sections: [
      { label: 'Univariée', to: '/univariate' },
      { label: 'Bivariée', to: '/bivariate' },
      { label: 'Multivariée', to: '/multivariate' },
    ],
  },
  {
    id: 'modelisation',
    label: 'Modélisation',
    icon: Brain,
    sections: [
      { label: 'Modélisation & ML', to: '/modeling' },
    ],
  },
  {
    id: 'guide',
    label: 'Guide de démarrage',
    icon: BookOpen,
    sections: [
      { label: 'Guide de démarrage', to: '/guide' },
    ],
  },
]

/** Retrouve la page (et sa liste de sections) qui contient le chemin courant. */
export function findActivePage(pathname) {
  return PAGES.find((page) =>
    page.sections.some((s) => pathname === s.to || pathname.startsWith(s.to + '/')),
  )
}
