/* =============================================================================
   ISSEA Data Management — Thème des figures
   -----------------------------------------------------------------------------
   Source de vérité UNIQUE du style de tous les graphiques, quelle que soit la
   librairie qui les dessine : plotly.js (exploration) comme Recharts
   (modélisation) lisent leurs couleurs, polices, marges et échelles ici.

   Pourquoi ce fichier existe
   --------------------------
   L'application avait trois piles graphiques et trois styles d'info-bulle,
   deux conventions de police d'axe et quatre états vides. C'était la cause
   première de l'impression « pas fini ». Un seul thème, partagé, la supprime.

   Comment les couleurs sont lues
   ------------------------------
   Les tokens vivent dans index.css sous forme de variables CSS. Recharts sait
   les consommer directement (`fill="var(--accent)"`), pas plotly.js : il écrit
   les couleurs dans les attributs SVG et a besoin de valeurs concrètes.

   On les lit donc avec une SONDE : un `<div>` masqué auquel on donne la classe
   du thème voulu. Les propriétés personnalisées cascadent sur cet élément, donc
   on obtient les bonnes valeurs SANS dépendre de la classe réellement posée sur
   <html>. Ce détail compte : le ThemeProvider applique `.dark` dans un effet,
   qui s'exécute APRÈS le rendu des composants enfants. Une lecture directe sur
   <html> renverrait les couleurs de l'ancien thème à chaque bascule.

   Le résultat est mis en cache par thème : la sonde ne tourne que deux fois.
   ========================================================================== */

import { useTheme } from '../context/ThemeContext.jsx'

export const FONT_SANS = 'Geist, Inter, ui-sans-serif, system-ui, sans-serif'
export const FONT_MONO = 'JetBrains Mono, ui-monospace, SFMono-Regular, monospace'

const TOKENS = {
  bg: '--bg',
  surface: '--surface',
  surface2: '--surface-2',
  border: '--border',
  borderStrong: '--border-strong',
  fg: '--fg',
  muted: '--fg-muted',
  subtle: '--fg-subtle',
  accent: '--accent',
  success: '--success',
  warning: '--warning',
  danger: '--danger',
  info: '--info',
}

const SERIES_TOKENS = [
  '--series-1', '--series-2', '--series-3', '--series-4', '--series-5',
  '--series-6', '--series-7', '--series-8', '--series-9', '--series-10',
]

/* Repli utilisé si la sonde ne peut pas tourner (rendu hors navigateur, ou
   feuille de style pas encore appliquée). Ce sont les valeurs du mode clair
   d'index.css : le graphique reste lisible au lieu de sortir en noir sur noir. */
const FALLBACK = {
  bg: '#faf9f7', surface: '#ffffff', surface2: '#f4f2ee',
  border: '#e7e4de', borderStrong: '#d8d4cc',
  fg: '#1c1b19', muted: '#625e57', subtle: '#928c82',
  accent: '#2563eb', success: '#2f9e6b', warning: '#c8912e',
  danger: '#c5514b', info: '#3a8db8',
  series: [
    '#3b76c4', '#e07a35', '#3f9e6f', '#c9457f', '#7d5cc6',
    '#d9a520', '#cf4f4a', '#2e9aad', '#8a6a52', '#6b7280',
  ],
}

const cache = {}

/* ---------------------------------------------------------------------------
   Lecture des tokens par sonde
   ------------------------------------------------------------------------ */
function readTokens(theme) {
  if (typeof document === 'undefined' || !document.body) {
    return { ...FALLBACK }
  }
  const probe = document.createElement('div')
  probe.className = theme === 'dark' ? 'dark' : 'theme-light'
  probe.setAttribute('aria-hidden', 'true')
  probe.style.cssText = 'position:absolute;left:-9999px;top:0;width:0;height:0;pointer-events:none'
  document.body.appendChild(probe)
  try {
    const cs = getComputedStyle(probe)
    const read = (v, fb) => cs.getPropertyValue(v).trim() || fb
    const out = {}
    for (const [key, token] of Object.entries(TOKENS)) out[key] = read(token, FALLBACK[key])
    out.series = SERIES_TOKENS.map((t, i) => read(t, FALLBACK.series[i]))
    // Si la feuille n'est pas encore chargée, tout revient vide : on préfère le repli.
    return out.accent ? out : { ...FALLBACK }
  } catch {
    return { ...FALLBACK }
  } finally {
    probe.remove()
  }
}

/* ---------------------------------------------------------------------------
   Petites manipulations de couleur (hex, rgb(), rgba() acceptés)
   ------------------------------------------------------------------------ */
function parseColor(input) {
  const s = String(input || '').trim()
  if (s.startsWith('#')) {
    const h = s.slice(1)
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
      a: full.length === 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1,
    }
  }
  const m = s.match(/rgba?\(([^)]+)\)/i)
  if (m) {
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number)
    return { r: p[0] || 0, g: p[1] || 0, b: p[2] || 0, a: p[3] === undefined ? 1 : p[3] }
  }
  return { r: 0, g: 0, b: 0, a: 1 }
}

const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)))

/** Couleur `color` posée avec l'opacité `a`. */
export function withAlpha(color, a) {
  const c = parseColor(color)
  return `rgba(${clamp255(c.r)}, ${clamp255(c.g)}, ${clamp255(c.b)}, ${a})`
}

/** Mélange linéaire : t = 0 renvoie `a`, t = 1 renvoie `b`. */
export function mix(a, b, t) {
  const x = parseColor(a)
  const y = parseColor(b)
  return `rgb(${clamp255(x.r + (y.r - x.r) * t)}, ${clamp255(x.g + (y.g - x.g) * t)}, ${clamp255(x.b + (y.b - x.b) * t)})`
}

/* ---------------------------------------------------------------------------
   Construction du thème
   ------------------------------------------------------------------------ */
function build(theme) {
  const c = readTokens(theme)
  const isDark = theme === 'dark'

  /* Palette catégorielle : dix teintes réparties sur tout le cercle
     chromatique (voir index.css). Au-delà de dix groupes, on décline les mêmes
     en plus clair puis en plus sombre, comme le fait d3 avec category20.
     Passé une vingtaine de modalités, aucune palette n'est lisible et c'est le
     graphique qu'il faut changer, pas les couleurs : les vues concernées
     regroupent alors les modalités rares sous « Autres ». */
  const categorical = (n = 8) => {
    if (n <= c.series.length) return c.series.slice(0, Math.max(1, n))
    const out = [...c.series]
    const target = isDark ? '#000000' : '#ffffff'
    const other = isDark ? '#ffffff' : '#000000'
    let round = 1
    while (out.length < n) {
      const t = 0.16 * Math.ceil(round / 2)
      const towards = round % 2 ? target : other
      for (const base of c.series) {
        if (out.length >= n) break
        out.push(mix(base, towards, t))
      }
      round += 1
      if (round > 8) break
    }
    while (out.length < n) out.push(c.subtle)
    return out.slice(0, n)
  }

  /* Échelle DIVERGENTE, pour toute grandeur qui a un zéro porteur de sens :
     corrélation, résidu standardisé, écart à une référence. Le signe doit se
     lire d'un coup d'œil, ce qui exige deux teintes opposées et un neutre au
     centre. C'est la correction du défaut le plus grave de la version
     précédente, où le négatif était rendu par la couleur du texte. */
  const neutral = isDark ? mix(c.surface2, c.fg, 0.06) : c.surface2
  const diverging = [
    [0, c.danger],
    [0.25, mix(c.danger, neutral, 0.55)],
    [0.5, neutral],
    [0.75, mix(c.accent, neutral, 0.55)],
    [1, c.accent],
  ]

  /* Échelle SÉQUENTIELLE, pour une grandeur qui ne va que dans un sens :
     effectif, densité, pourcentage. Rampe unique sur l'accent. */
  const sequential = [
    [0, neutral],
    [0.5, mix(neutral, c.accent, 0.45)],
    [1, c.accent],
  ]

  const axis = {
    gridcolor: c.border,
    griddash: 'solid',
    zeroline: false,
    linecolor: c.border,
    tickcolor: c.border,
    ticklen: 4,
    ticks: 'outside',
    tickfont: { family: FONT_MONO, size: 11, color: c.subtle },
    automargin: true,
    showline: false,
  }

  const axisTitleFont = { family: FONT_SANS, size: 12, color: c.muted }

  const hoverlabel = {
    bgcolor: c.surface,
    bordercolor: c.border,
    font: { family: FONT_SANS, size: 12, color: c.fg },
    align: 'left',
  }

  const layout = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    font: { family: FONT_SANS, size: 12, color: c.muted },
    margin: { l: 60, r: 24, t: 12, b: 48 },
    hovermode: 'closest',
    hoverlabel,
    showlegend: false,
    legend: {
      orientation: 'h',
      yanchor: 'top',
      y: -0.16,
      xanchor: 'left',
      x: 0,
      font: { family: FONT_SANS, size: 11, color: c.muted },
      bgcolor: 'rgba(0,0,0,0)',
      itemsizing: 'constant',
    },
    colorway: c.series,
    xaxis: { ...axis },
    yaxis: { ...axis },
    modebar: {
      bgcolor: 'rgba(0,0,0,0)',
      color: c.subtle,
      activecolor: c.accent,
      orientation: 'h',
    },
  }

  /* Barre d'outils réduite au strict utile. Le téléchargement d'image n'y est
     pas : ChartFrame propose le sien, cohérent avec l'export des données. */
  const config = {
    displaylogo: false,
    responsive: true,
    locale: 'fr',
    displayModeBar: 'hover',
    scrollZoom: false,
    modeBarButtonsToRemove: [
      'toImage', 'select2d', 'lasso2d', 'toggleSpikelines',
      'hoverClosestCartesian', 'hoverCompareCartesian', 'sendDataToCloud',
    ],
  }

  /* Variante SANS barre d'outils, pour les figures où zoomer n'apprend rien :
     éboulis à cinq barres, qualité de représentation, anneau, treemap. Sur ces
     figures, la barre se posait par-dessus le tracé au survol et masquait les
     graduations du bord supérieur. Le téléchargement et le plein écran restent
     accessibles dans l'en-tête de ChartFrame. */
  const configStatic = { ...config, displayModeBar: false }

  /* Mêmes valeurs, exposées au format attendu par Recharts (module
     Modélisation) : un seul thème, deux librairies. */
  const recharts = {
    tick: { fill: c.subtle, fontFamily: FONT_MONO, fontSize: 11 },
    axisLine: { stroke: c.border },
    grid: { stroke: c.border },
    cursor: { fill: withAlpha(c.accent, 0.08) },
    tooltip: {
      background: c.surface,
      border: `1px solid ${c.border}`,
      borderRadius: 12,
      boxShadow: isDark
        ? '0 4px 12px rgba(0, 0, 0, 0.45)'
        : '0 4px 10px rgba(23, 22, 20, 0.08)',
      fontFamily: FONT_SANS,
      fontSize: 12,
      color: c.fg,
      padding: '8px 12px',
    },
  }

  return {
    theme,
    isDark,
    color: c,
    series: c.series,
    font: { sans: FONT_SANS, mono: FONT_MONO },
    categorical,
    diverging,
    sequential,
    axis,
    axisTitleFont,
    hoverlabel,
    layout,
    config,
    configStatic,
    recharts,
  }
}

/** Thème des figures pour `'light'` ou `'dark'`. Calculé une fois par thème. */
export function chartTheme(theme = 'light') {
  const key = theme === 'dark' ? 'dark' : 'light'
  if (!cache[key]) cache[key] = build(key)
  return cache[key]
}

/** Vide le cache. Utile seulement si les tokens changent à chaud (hot reload). */
export function resetChartTheme() {
  delete cache.light
  delete cache.dark
}

/* ---------------------------------------------------------------------------
   Accès depuis un composant
   ------------------------------------------------------------------------ */

/**
 * Thème des figures correspondant au thème courant de l'application.
 * Se recalcule tout seul à la bascule clair/sombre, sans effet ni état local :
 * `useTheme()` provoque le rendu, `chartTheme()` sert la version en cache.
 */
export function useChartTheme() {
  const { theme } = useTheme()
  return chartTheme(theme)
}
