import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tabs } from '../ui.jsx'
import { ModalityCloud as ModalityCloudPlot } from '../charts/multivariate/FactorialCloud.jsx'

/**
 * Nuage des MODALITÉS (AFC : biplot lignes/colonnes · ACM : nuage de modalités).
 * Composant PARTAGÉ par les deux analyses.
 *
 * Ce fichier ne dessine plus rien : il porte les CONTRÔLES (choix de la
 * coloration) et les ADAPTATEURS de forme, et délègue le tracé à
 * charts/multivariate/FactorialCloud.jsx. La version précédente dessinait un
 * SVG carré à une seule échelle, où une modalité rare suffisait à tasser toutes
 * les autres au centre et où les étiquettes se recouvraient sans recours.
 *
 * Les deux analyses ne renvoient pas la même forme brute (AFC : {category,
 * kind} ; ACM : {variable, modality}) : utilisez l'un des deux adaptateurs
 * exportés en bas de ce fichier AVANT d'appeler ce composant.
 *
 * Props :
 *   points       : [{ label, F1, F2, ..., group, cluster? }] — déjà normalisés
 *   axes         : ["F1","F2",...]
 *   variancePct  : [..] (optionnel, étiquettes des axes)
 *   axeX / axeY  : nom d'axe à afficher (défaut : les deux premiers)
 */
export default function ModalityCloud({
  points = [],
  axes = [],
  variancePct = [],
  axeX = null,
  axeY = null,
}) {
  const { t } = useTranslation('multivariate')
  const hasClusters = useMemo(() => points.some((p) => p.cluster != null), [points])
  const [colorMode, setColorMode] = useState('group') // 'group' | 'cluster'
  const activeMode = hasClusters ? colorMode : 'group'

  return (
    <div className="w-full space-y-4">
      {hasClusters && (
        <div className="flex items-center justify-between gap-4 px-1">
          <span className="eyebrow">{t('modalityCloud.colorByLabel')}</span>
          <Tabs
            items={[
              { value: 'group', label: t('modalityCloud.tabGroup') },
              { value: 'cluster', label: t('modalityCloud.tabCluster') },
            ]}
            value={colorMode}
            onChange={setColorMode}
          />
        </div>
      )}

      <ModalityCloudPlot
        points={points}
        axes={axes}
        variancePct={variancePct}
        axeX={axeX}
        axeY={axeY}
        colorBy={activeMode}
        height={540}
        t={t}
      />

      <p className="text-[11.5px] text-subtle leading-relaxed">
        {activeMode === 'cluster' ? t('modalityCloud.noteCluster') : t('modalityCloud.noteGroup')}
        {t('modalityCloud.legendHint')}{t('charts.axisScaleNote')}
      </p>
    </div>
  )
}

/* =============================================================================
   ADAPTATEURS — à appeler côté page, AVANT de passer les données à ce composant.
   Isolent ModalityCloud des noms de champs propres à chaque analyse.
   ========================================================================== */

/** AFC : result.modality_clusters → [{category, F1, F2, ..., kind, cluster?}] */
export function fromCaModalityClusters(records = [], t = null) {
  const colLabel = t ? t('charts.cloudGroupRoleCols') : 'Modalités colonnes'
  const rowLabel = t ? t('charts.cloudGroupRoleRows') : 'Modalités lignes'
  return records.map((r) => ({
    ...r,
    label: r.category,
    group: r.kind === 'colonne' ? colLabel : rowLabel,
  }))
}

/** ACM : result.modalities → [{variable, modality, F1, F2, ..., cluster?}] */
export function fromMcaModalities(records = []) {
  return records.map((r) => ({
    ...r,
    label: r.modality,
    group: r.variable,
  }))
}
