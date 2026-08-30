/* =============================================================================
   SpecializedWorkflow — aiguillage du module Modèles spécialisés
   -----------------------------------------------------------------------------
   Les deux familles de ce module n'ont rien en commun : l'une décrit le temps
   avant un événement en tenant compte des observations censurées, l'autre
   cherche des cooccurrences dans des transactions. Elles ne partagent ni
   vocabulaire, ni étapes, ni forme de résultat. Ce fichier se contente donc
   d'aiguiller vers le parcours adapté, plutôt que d'inventer une abstraction
   commune qui n'existe pas.
   ========================================================================== */

import { useTranslation } from 'react-i18next'
import { Empty } from '../ui.jsx'
import { Sparkles } from 'lucide-react'
import { useData } from '../../context/DataContext.jsx'

import SurvivalWorkflow from './SurvivalWorkflow.jsx'
import AssociationWorkflow from './AssociationWorkflow.jsx'

export default function SpecializedWorkflow({ models = [], submoduleId, variables = [] }) {
  const { loaded } = useData()
  const { t } = useTranslation('modeling')

  if (!loaded) {
    return (
      <Empty
        icon={Sparkles}
        title={t('spe.noDataset.title')}
        description={t('spe.noDataset.description')}
      />
    )
  }

  if (submoduleId === 'association') {
    return <AssociationWorkflow models={models} variables={variables} />
  }
  return <SurvivalWorkflow models={models} variables={variables} />
}
