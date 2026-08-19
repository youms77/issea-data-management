import { useMemo, useState } from 'react'
import { Alert } from '../ui.jsx'
import {
  IndividualsCloud as IndividualsCloudPlot,
  AXIS_SCALE_NOTE,
} from '../charts/multivariate/FactorialCloud.jsx'

/**
 * Nuage des individus (ACP ou ACM) : coordonnées sur 2 axes, filtre par qualité
 * de représentation (cos²), coloration optionnelle par une variable existante
 * et ellipse de concentration par groupe.
 *
 * Ce fichier porte les CONTRÔLES et délègue le tracé à
 * charts/multivariate/FactorialCloud.jsx, qui donne à chaque axe sa propre
 * échelle. C'est ce qui évite qu'une poignée d'individus atypiques comprime
 * tous les autres en une tache au centre du plan.
 *
 * L'ellipse a également changé de nature. Elle portait sur la MOYENNE du
 * groupe : statistiquement juste pour répondre à « ces groupes diffèrent-ils ? »,
 * mais elle rétrécit quand l'effectif grandit, jusqu'à devenir un point sur un
 * gros échantillon. On trace maintenant une ellipse de CONCENTRATION, qui
 * montre l'espace réellement occupé par le groupe : c'est ce qu'on attend d'un
 * contour de cluster, et ce que montrent les sorties de factoextra.
 *
 * Composant PARTAGÉ ACP/ACM : `individuals` et `cos2` ont exactement la même
 * forme dans les deux analyses ([{id, F1, F2, ...}], cf. stats_utils.py). Sans
 * `colorBy`/`groups`, le nuage s'affiche en une seule couleur : rien à activer.
 *
 * Props (issus de /pca/run ou /mca/run) :
 *   individuals  : [{id, F1, F2, ...}]   → result.individuals
 *   cos2         : [{id, F1, F2, ...}]   → result.individuals_cos2
 *   axes         : ["F1","F2",...]
 *   variancePct  : [..]                  → result.variance_pct (étiquettes des axes)
 *   axeX / axeY  : nom d'axe à afficher (défaut : les deux premiers)
 *   colorBy      : nom de la variable de coloration → result.color_by (optionnel)
 *   groups       : modalités de colorBy, dans l'ordre → result.groups (optionnel)
 */
export default function IndividualsCloud({
  individuals = [],
  cos2 = [],
  axes = [],
  variancePct = [],
  axeX = null,
  axeY = null,
  colorBy = null,
  groups = [],
}) {
  const ax = axeX || axes[0] || 'F1'
  const ay = axeY || axes[1] || 'F2'
  const hasGroups = Boolean(colorBy) && groups.length > 0

  const [cos2Threshold, setCos2Threshold] = useState(0)
  const [showEllipses, setShowEllipses] = useState(true)

  // Qualité de représentation (cos²) sur le plan affiché, par individu.
  const cos2ById = useMemo(() => {
    const m = {}
    for (const r of cos2) m[r.id] = ((r[ax] ?? 0) + (r[ay] ?? 0)) * 100
    return m
  }, [cos2, ax, ay])

  const visible = useMemo(
    () => individuals.filter((ind) => {
      const q = cos2ById[ind.id]
      return q == null || q >= cos2Threshold
    }),
    [individuals, cos2ById, cos2Threshold]
  )

  const tooManyGroups = hasGroups && groups.length > 10

  return (
    <div className="w-full space-y-4">
      {/* Contrôles : seuil cos² + interrupteur ellipses */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8 px-1">
        <div className="flex-1 min-w-[220px]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="eyebrow">Qualité minimale (cos²)</span>
            <span className="font-mono text-[12px] text-fg">{cos2Threshold} %</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={cos2Threshold}
            onChange={(e) => setCos2Threshold(Number(e.target.value))}
            className="w-full h-1.5 rounded-full cursor-pointer"
            style={{ accentColor: 'var(--accent)' }}
            aria-label="Seuil minimal de qualité de représentation (cos²)"
          />
        </div>

        {hasGroups && (
          <EllipseToggle
            checked={showEllipses}
            onChange={setShowEllipses}
            label="Ellipses par groupe"
          />
        )}
      </div>

      {tooManyGroups && (
        <Alert tone="neutral">
          {groups.length} groupes : au-delà de dix, les couleurs se répètent et deviennent moins
          lisibles. Envisagez de regrouper les modalités rares de « {colorBy} » avant de colorer.
        </Alert>
      )}

      <IndividualsCloudPlot
        individuals={visible}
        cos2ById={cos2ById}
        axes={axes}
        variancePct={variancePct}
        axeX={axeX}
        axeY={axeY}
        colorBy={colorBy}
        groups={groups}
        showEllipses={showEllipses}
        height={540}
      />

      {visible.length === 0 && (
        <p className="text-[12px] text-muted text-center">
          Aucun individu ne dépasse ce seuil de qualité : abaissez le curseur.
        </p>
      )}

      <p className="text-[11.5px] text-subtle leading-relaxed">
        {cos2Threshold > 0 && `${visible.length} individus affichés sur ${individuals.length}. `}
        {hasGroups && showEllipses &&
          'Chaque ellipse couvre l’essentiel des individus de son groupe : deux ellipses disjointes signalent des groupes réellement séparés sur ce plan, deux ellipses qui se chevauchent ne permettent pas de les distinguer. '}
        {AXIS_SCALE_NOTE}
      </p>
    </div>
  )
}

/* ---------- interrupteur local (usage unique ici, pas ajouté à ui.jsx) ---------- */
function EllipseToggle({ checked, onChange, label }) {
  return (
    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
      <span
        role="switch"
        aria-checked={checked}
        tabIndex={0}
        onClick={() => onChange(!checked)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onChange(!checked)
          }
        }}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-token ${
          checked ? 'bg-accent' : 'bg-border-strong'
        }`}
      >
        <span
          className="inline-block h-3.5 w-3.5 rounded-full bg-surface shadow-token-sm transition-transform duration-token"
          style={{ transform: checked ? 'translateX(18px)' : 'translateX(3px)' }}
        />
      </span>
      <span className="text-[13px] text-fg">{label}</span>
    </label>
  )
}
