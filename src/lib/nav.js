import { Database, BarChart3, Brain, BookOpen } from 'lucide-react'
import i18n from '../i18n/index.js'

/**
 * Navigation à deux niveaux (validée en Phase 0) :
 *  - PAGES  → grandes pages listées dans la SIDEBAR
 *  - sections → sous-parties de la page, listées dans la NAVBAR horizontale
 *
 * On mappe ici les routes existantes SANS les renommer ni changer leur comportement.
 *
 * PAGES est construit UNE SEULE FOIS au chargement du module : des champs
 * `label` littéraux figeraient donc la langue au premier rendu. Les libellés
 * sont des accesseurs `get label()` qui relisent i18n.t() à chaque accès
 * (import direct de src/i18n/index.js, pas le hook useTranslation, car cet
 * objet vit hors composant React).
 */
export const PAGES = [
  {
    id: 'pretraitement',
    icon: Database,
    get label() { return i18n.t('nav:pages.pretraitement') },
    sections: [
      { to: '/data-processing', get label() { return i18n.t('nav:sections.dataProcessing') } },
    ],
  },
  {
    id: 'analyse',
    icon: BarChart3,
    get label() { return i18n.t('nav:pages.analyse') },
    sections: [
      { to: '/univariate', get label() { return i18n.t('nav:sections.univariate') } },
      { to: '/bivariate', get label() { return i18n.t('nav:sections.bivariate') } },
      { to: '/multivariate', get label() { return i18n.t('nav:sections.multivariate') } },
    ],
  },
  {
    id: 'modelisation',
    icon: Brain,
    get label() { return i18n.t('nav:pages.modelisation') },
    sections: [
      { to: '/modeling', get label() { return i18n.t('nav:sections.modeling') } },
    ],
  },
  {
    id: 'guide',
    icon: BookOpen,
    get label() { return i18n.t('nav:pages.guide') },
    sections: [
      { to: '/guide', get label() { return i18n.t('nav:sections.guide') } },
    ],
  },
]

/** Retrouve la page (et sa liste de sections) qui contient le chemin courant. */
export function findActivePage(pathname) {
  return PAGES.find((page) =>
    page.sections.some((s) => pathname === s.to || pathname.startsWith(s.to + '/')),
  )
}
