import { createContext, useContext, useEffect, useState, useCallback } from 'react'

/*
  Gestion du thème clair / sombre.
  - Clair par défaut (le sombre reste soigné, mais n'est pas imposé au démarrage).
  - Choix mémorisé dans le navigateur (localStorage) : il persiste d'une visite à l'autre.
  - Applique/retire la classe "dark" sur <html> : tous les tokens CSS suivent.
  - Fonctionne avec le petit script anti-flash de index.html (même clé "issea-theme").

  Utilisation dans un composant :
    const { theme, toggle } = useTheme()   // theme = 'light' | 'dark'
*/

const STORAGE_KEY = 'issea-theme'
const ThemeContext = createContext(null)

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light'
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch (e) {
    /* localStorage indisponible : on retombe sur le clair */
  }
  return 'light' // clair par défaut
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme)

  // Applique le thème au document + mémorise le choix.
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
    try {
      localStorage.setItem(STORAGE_KEY, theme)
    } catch (e) {
      /* écriture impossible : sans gravité */
    }
  }, [theme])

  const setTheme = useCallback((next) => {
    setThemeState(next === 'dark' ? 'dark' : 'light')
  }, [])

  const toggle = useCallback(() => {
    setThemeState((t) => (t === 'dark' ? 'light' : 'dark'))
  }, [])

  const value = { theme, isDark: theme === 'dark', toggle, setTheme }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme doit être utilisé à l’intérieur de <ThemeProvider>.')
  }
  return ctx
}
