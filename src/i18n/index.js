// Socle i18next — resources statiques, un fichier JSON par espace de noms
// (src/i18n/{fr,en}/<namespace>.json). Import direct (pas de hook) pour que
// les objets construits hors composant (tableaux mémoïsés, verdicts, contenu
// des popovers) puissent aussi lire la langue courante via i18n.t(...).

import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import commonFr from './fr/common.json'
import commonEn from './en/common.json'
import navFr from './fr/nav.json'
import navEn from './en/nav.json'
import landingFr from './fr/landing.json'
import landingEn from './en/landing.json'
import aboutFr from './fr/about.json'
import aboutEn from './en/about.json'
import guideFr from './fr/guide.json'
import guideEn from './en/guide.json'
import dataProcessingFr from './fr/dataProcessing.json'
import dataProcessingEn from './en/dataProcessing.json'
import univariateFr from './fr/univariate.json'
import univariateEn from './en/univariate.json'
import bivariateFr from './fr/bivariate.json'
import bivariateEn from './en/bivariate.json'
import multivariateFr from './fr/multivariate.json'
import multivariateEn from './en/multivariate.json'
import modelingFr from './fr/modeling.json'
import modelingEn from './en/modeling.json'

const STORAGE_KEY = 'issea-lang'

function getInitialLang() {
  if (typeof window === 'undefined') return 'fr'
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'fr' || saved === 'en') return saved
  } catch (e) {
    /* localStorage indisponible : on retombe sur le français */
  }
  return 'fr'
}

i18n
  .use(initReactI18next)
  .init({
    resources: {
      fr: { common: commonFr, nav: navFr, landing: landingFr, about: aboutFr, guide: guideFr, dataProcessing: dataProcessingFr, univariate: univariateFr, bivariate: bivariateFr, multivariate: multivariateFr, modeling: modelingFr },
      en: { common: commonEn, nav: navEn, landing: landingEn, about: aboutEn, guide: guideEn, dataProcessing: dataProcessingEn, univariate: univariateEn, bivariate: bivariateEn, multivariate: multivariateEn, modeling: modelingEn },
    },
    lng: getInitialLang(),
    fallbackLng: 'fr',
    ns: ['common', 'nav', 'landing', 'about', 'guide', 'dataProcessing', 'univariate', 'bivariate', 'multivariate', 'modeling'],
    defaultNS: 'common',
    interpolation: { escapeValue: false }, // React échappe déjà
    returnNull: false,
  })

export default i18n
