import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import i18n from '../i18n/index.js'
import { setApiLang } from '../lib/api.js'

/*
  Gestion de la langue FR / EN.
  - Français par défaut.
  - Choix mémorisé dans le navigateur (localStorage) : il persiste d'une visite à l'autre.
  - Calqué exactement sur ThemeContext.jsx (même forme).
  - Applique la langue à i18next, à <html lang>, et au canal Accept-Language des
    appels API (voir src/lib/api.js).

  Utilisation dans un composant :
    const { lang, toggle } = useLanguage()   // lang = 'fr' | 'en'
*/

const STORAGE_KEY = 'issea-lang'
const LanguageContext = createContext(null)

function getInitialLang() {
  if (typeof window === 'undefined') return 'fr'
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'fr' || saved === 'en') return saved
  } catch (e) {
    /* localStorage indisponible : on retombe sur le français */
  }
  return 'fr' // français par défaut
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(getInitialLang)

  // Applique la langue au document + à i18next + à l'API + mémorise le choix.
  useEffect(() => {
    i18n.changeLanguage(lang)
    document.documentElement.lang = lang
    setApiLang(lang)
    try {
      localStorage.setItem(STORAGE_KEY, lang)
    } catch (e) {
      /* écriture impossible : sans gravité */
    }
  }, [lang])

  const setLang = useCallback((next) => {
    setLangState(next === 'en' ? 'en' : 'fr')
  }, [])

  const toggle = useCallback(() => {
    setLangState((l) => (l === 'en' ? 'fr' : 'en'))
  }, [])

  const value = { lang, isEnglish: lang === 'en', toggle, setLang }

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) {
    throw new Error('useLanguage doit être utilisé à l’intérieur de <LanguageProvider>.')
  }
  return ctx
}
