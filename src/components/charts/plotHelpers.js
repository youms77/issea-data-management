/* =============================================================================
   Aides communes aux figures plotly
   -----------------------------------------------------------------------------
   Rien ici ne calcule de statistique : ces fonctions ne s'occupent que de la
   PRÉSENTATION (mise en forme des nombres, lisibilité des étiquettes, hauteur
   utile d'une figure). Les chiffres viennent tous du backend et sont affichés
   tels quels.
   ========================================================================== */

/** Nombre lisible : séparateurs français, décimales adaptées à l'ordre de grandeur. */
export function fmtNum(v, digits) {
  if (v === null || v === undefined || Number.isNaN(v)) return '—'
  const n = Number(v)
  if (!Number.isFinite(n)) return '∞'
  // Un résidu moyen vaut −1,2e-15 en pratique : c'est zéro, et l'afficher
  // « -0 » donne l'impression d'un biais qui n'existe pas.
  if (Math.abs(n) < 1e-10) return '0'
  if (digits !== undefined) return n.toLocaleString('fr-FR', { maximumFractionDigits: digits })
  const a = Math.abs(n)
  if (a >= 10000) return n.toLocaleString('fr-FR', { maximumFractionDigits: 0 })
  if (a >= 100) return n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
  if (a >= 1) return n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
  return n.toLocaleString('fr-FR', { maximumFractionDigits: 4 })
}

/** Entier avec séparateur de milliers. */
export function fmtInt(v) {
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n).toLocaleString('fr-FR') : '—'
}

/**
 * Inclinaison des étiquettes d'un axe catégoriel.
 *
 * L'ancienne version coupait les libellés au onzième caractère, sans recours :
 * on ne savait plus de quelle modalité on parlait. Plotly sait incliner les
 * étiquettes et réserver la marge nécessaire (`automargin`) ; il suffit de lui
 * dire à partir de quand. Rien n'est jamais tronqué.
 */
export function tickAngle(labels = []) {
  if (!labels.length) return 0
  const longest = labels.reduce((m, l) => Math.max(m, String(l).length), 0)
  const budget = 90 / Math.max(labels.length, 1) // largeur approximative par catégorie
  if (longest <= 6 && labels.length <= 8) return 0
  if (longest * 7 <= budget * 10) return 0
  return longest > 16 ? -45 : -30
}

/**
 * Au-delà d'une douzaine de groupes, un graphique vertical écrase les colonnes
 * et empile les étiquettes. On bascule alors en horizontal : la place manquante
 * est en largeur, pas en hauteur.
 */
export function preferHorizontal(labels = []) {
  const longest = labels.reduce((m, l) => Math.max(m, String(l).length), 0)
  return labels.length > 12 || longest > 24
}

/** Hauteur utile d'une figure catégorielle horizontale : elle grandit avec les groupes. */
export function horizontalHeight(count, { row = 34, min = 260, max = 720 } = {}) {
  return Math.max(min, Math.min(max, 80 + count * row))
}

/**
 * Opacité des points d'un nuage. Avec 30 points, l'opaque est net ; avec 2 000,
 * il devient une tache noire où l'on ne lit plus aucune densité.
 */
export function scatterOpacity(n) {
  if (n <= 100) return 0.75
  if (n <= 500) return 0.55
  if (n <= 1500) return 0.4
  return 0.28
}

/** Rayon des points d'un nuage, selon le même raisonnement. */
export function scatterSize(n) {
  if (n <= 100) return 7
  if (n <= 500) return 6
  if (n <= 2000) return 5
  return 4
}

/**
 * Type de trace d'un nuage.
 *
 * Toujours `scatter`, donc SVG. La variante WebGL de plotly pèse à elle seule
 * plus lourd que tout le reste du bundle, et les charges utiles de nuages sont
 * plafonnées à 2 000 points par le backend : le SVG tient sans peine.
 * Cette fonction reste le point unique où changer d'avis si cette limite bouge.
 */
export function scatterType() {
  return 'scatter'
}

/**
 * Couleur de texte lisible sur un fond donné, par luminance relative (WCAG).
 * Utilisée pour les valeurs écrites dans les cellules d'une matrice : sans
 * cela, le chiffre disparaît dès que la cellule fonce.
 */
export function readableOn(bg, light = '#ffffff', dark = '#111111') {
  const m = String(bg).match(/\d+(\.\d+)?/g)
  if (!m || m.length < 3) return dark
  const [r, g, b] = m.slice(0, 3).map(Number)
  const lin = (c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  return L > 0.45 ? dark : light
}

/** Fusion peu profonde de mises en page plotly, en préservant les axes. */
export function mergeLayout(base, extra = {}) {
  const out = { ...base, ...extra }
  for (const key of ['xaxis', 'yaxis', 'xaxis2', 'yaxis2', 'legend', 'hoverlabel', 'margin']) {
    if (base[key] || extra[key]) out[key] = { ...(base[key] || {}), ...(extra[key] || {}) }
  }
  return out
}

/** Titre d'axe au style commun. */
export function axisTitle(text, theme) {
  return { text, font: theme.axisTitleFont, standoff: 12 }
}
