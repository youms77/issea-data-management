// Palette catégorielle — pour distinguer des GROUPES sur un graphique
// (coloration en ACP, clusters de modalités en AFC et ACM, classes d'un modèle).
//
// Les dix teintes sont définies comme tokens CSS dans index.css
// (--series-1 … --series-10) et couvrent tout le cercle chromatique. Elles ont
// remplacé une série de cinq violets et trois olives, où deux catégories
// voisines devenaient indistinguables dès qu'il y en avait plus de trois.
//
// Ce module sert aux composants qui écrivent leurs couleurs directement en CSS
// (`var(--series-3)`), ce que le navigateur résout tout seul. Les figures
// plotly, elles, ont besoin de valeurs concrètes et passent par
// `chartTheme().categorical(n)`, qui lit les mêmes tokens et sait en dériver
// davantage de nuances quand les groupes dépassent la dizaine.

const SERIES_COLORS = [
  'var(--series-1)',
  'var(--series-2)',
  'var(--series-3)',
  'var(--series-4)',
  'var(--series-5)',
  'var(--series-6)',
  'var(--series-7)',
  'var(--series-8)',
  'var(--series-9)',
  'var(--series-10)',
]

/** Couleur de la i-ème série. Boucle au-delà de 10 (la distinction s'y perd). */
export function seriesColor(index) {
  return SERIES_COLORS[((index % SERIES_COLORS.length) + SERIES_COLORS.length) % SERIES_COLORS.length]
}

export const SERIES_PALETTE_SIZE = SERIES_COLORS.length

export default SERIES_COLORS
