// Ellipse de confiance sur la MOYENNE d'un groupe de points en 2D.
// Convention : celle par défaut de FactoMineR / Johnson & Wichern (Hotelling's T²)
// — répond à « ce groupe se distingue-t-il vraiment des autres sur ce plan ? »,
// pas « à quoi ressemble le nuage de ce groupe ? ».
//
// Région de confiance à (1-alpha) pour la moyenne μ (Johnson & Wichern, §5.4) :
//   n (x̄-μ)ᵀ S⁻¹ (x̄-μ)  ≤  [2(n-1)/(n-2)] · F(2, n-2, 1-alpha)
// avec S = covariance (n-1 au dénominateur) des points du groupe sur les 2 axes.
//
// Comme on travaille toujours dans un plan (2 axes factoriels), p=2 est fixe :
// le quantile de Fisher F(2, d2) admet alors une forme FERMÉE (exacte, pas une
// approximation) — inutile de réimplémenter la fonction bêta incomplète.

const MIN_GROUP_SIZE = 5 // en dessous, l'ellipse serait trop instable pour être utile
export const CONFIDENCE_ELLIPSE_MIN_GROUP_SIZE = MIN_GROUP_SIZE

/** Quantile de Fisher F(2, d2) à la probabilité cumulée `conf` — forme fermée exacte (d1 = 2). */
function fQuantileD1Eq2(d2, conf) {
  const alpha = 1 - conf
  const y = 1 - Math.pow(alpha, 2 / d2)
  return (d2 * y) / (2 * (1 - y))
}

/**
 * Ellipse de confiance (95% par défaut) pour la moyenne d'un groupe.
 * @param {Array<[number, number]>} points - coordonnées [x, y] des individus du groupe, sur les 2 axes affichés
 * @param {number} confidence - niveau de confiance (0.95 par défaut)
 * @returns {null | { n: number, meanX: number, meanY: number, semiMajor: number, semiMinor: number, angle: number }}
 *   `angle` en radians, convention mathématique standard (axe X, sens trigonométrique).
 *   `null` si le groupe est trop petit (< 5) ou dégénéré (tous les points confondus).
 */
export function computeConfidenceEllipse(points, confidence = 0.95) {
  const n = points.length
  if (n < MIN_GROUP_SIZE) return null

  let meanX = 0, meanY = 0
  for (const [x, y] of points) { meanX += x; meanY += y }
  meanX /= n
  meanY /= n

  let sxx = 0, syy = 0, sxy = 0
  for (const [x, y] of points) {
    const dx = x - meanX, dy = y - meanY
    sxx += dx * dx
    syy += dy * dy
    sxy += dx * dy
  }
  sxx /= n - 1
  syy /= n - 1
  sxy /= n - 1

  // Valeurs propres de la covariance 2x2 [[sxx, sxy], [sxy, syy]]
  const trace = sxx + syy
  const det = sxx * syy - sxy * sxy
  const disc = Math.sqrt(Math.max(0, (trace / 2) ** 2 - det))
  const lambda1 = trace / 2 + disc
  const lambda2 = trace / 2 - disc
  if (lambda1 <= 0) return null // groupe dégénéré (points confondus)

  const angle = sxy !== 0 ? Math.atan2(lambda1 - sxx, sxy) : (sxx >= syy ? 0 : Math.PI / 2)

  const d2 = n - 2
  const fCrit = fQuantileD1Eq2(d2, confidence)
  const t2Crit = ((2 * (n - 1)) / (n - 2)) * fCrit
  const scale = t2Crit / n

  return {
    n,
    meanX,
    meanY,
    semiMajor: Math.sqrt(Math.max(0, lambda1) * scale),
    semiMinor: Math.sqrt(Math.max(0, lambda2) * scale),
    angle,
  }
}

/**
 * Ellipse de CONCENTRATION : celle qui entoure les points eux-mêmes.
 *
 * À ne pas confondre avec celle du dessus. L'ellipse de confiance porte sur la
 * MOYENNE du groupe et répond à « ces groupes se distinguent-ils ? » ; elle
 * rétrécit quand l'effectif grandit, au point de devenir un simple point sur un
 * gros échantillon. Celle-ci porte sur les OBSERVATIONS et répond à « où se
 * trouve ce groupe, et quelle place occupe-t-il ? ». C'est la seule des deux qui
 * dessine un contour utile autour d'un nuage de clusters.
 *
 * Sous hypothèse binormale, la proportion `p` des points vérifie
 *   (x-μ)ᵀ S⁻¹ (x-μ) ≤ χ²₂(p),  avec  χ²₂(p) = -2 ln(1-p)
 * la loi du khi-deux à 2 degrés de liberté ayant une forme fermée élémentaire.
 *
 * @param {Array<[number, number]>} points
 * @param {number} proportion - part des points à englober (0,86 par défaut : un
 *   contour qui serre le groupe sans être tiré par un point isolé).
 */
export function computeConcentrationEllipse(points, proportion = 0.86) {
  const n = points.length
  if (n < 3) return null // en dessous, une ellipse ne veut plus rien dire

  let meanX = 0, meanY = 0
  for (const [x, y] of points) { meanX += x; meanY += y }
  meanX /= n
  meanY /= n

  let sxx = 0, syy = 0, sxy = 0
  for (const [x, y] of points) {
    const dx = x - meanX, dy = y - meanY
    sxx += dx * dx
    syy += dy * dy
    sxy += dx * dy
  }
  const denom = Math.max(1, n - 1)
  sxx /= denom
  syy /= denom
  sxy /= denom

  const trace = sxx + syy
  const det = sxx * syy - sxy * sxy
  const disc = Math.sqrt(Math.max(0, (trace / 2) ** 2 - det))
  const lambda1 = trace / 2 + disc
  const lambda2 = trace / 2 - disc
  if (lambda1 <= 0) return null

  const angle = sxy !== 0 ? Math.atan2(lambda1 - sxx, sxy) : (sxx >= syy ? 0 : Math.PI / 2)
  const chi2 = -2 * Math.log(1 - proportion)

  /* Un groupe parfaitement aligné a une seconde valeur propre nulle : l'ellipse
     serait un segment, invisible. On lui donne un minimum de 12 % du grand axe
     pour qu'elle reste dessinable, sans prétendre à autre chose. */
  const semiMajor = Math.sqrt(Math.max(0, lambda1) * chi2)
  const semiMinor = Math.max(Math.sqrt(Math.max(0, lambda2) * chi2), semiMajor * 0.12)

  return { n, meanX, meanY, semiMajor, semiMinor, angle }
}

/** Échantillonne le contour de l'ellipse, dans l'espace des DONNÉES (pas encore projeté en pixels). */
export function ellipseBoundaryPoints(ellipse, nPoints = 56) {
  const { meanX, meanY, semiMajor, semiMinor, angle } = ellipse
  const cosA = Math.cos(angle), sinA = Math.sin(angle)
  const pts = []
  for (let i = 0; i <= nPoints; i++) {
    const t = (i / nPoints) * 2 * Math.PI
    const ex = semiMajor * Math.cos(t)
    const ey = semiMinor * Math.sin(t)
    pts.push([
      meanX + ex * cosA - ey * sinA,
      meanY + ex * sinA + ey * cosA,
    ])
  }
  return pts
}
