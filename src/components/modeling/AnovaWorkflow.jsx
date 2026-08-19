import { useEffect, useMemo, useState } from 'react'
import { SlidersHorizontal, Table2, Activity, ListChecks, FileDown } from 'lucide-react'
import { Empty, Section } from '../ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import api from '../../lib/api.js'

import StepNav from './StepNav.jsx'
import AnovaDesignBuilder from './AnovaDesignBuilder.jsx'

/* Les 5 étapes du sous-module ANOVA/ANCOVA (M1bis) — plus courtes que le flux
 * générique (pas de "choix du modèle" : le sous-module EST le modèle ; pas de
 * split train/test : c'est une analyse inférentielle, pas un modèle évalué
 * sur un jeu de test).
 *
 * `available` marque ce qui est déjà câblé — les étapes 2 à 5 arrivent aux
 * lots suivants (même convention que le "Comparaison des modèles" du flux
 * générique : grisées mais cliquables, l'écran explique quoi faire). */
const ANOVA_STEPS = [
  { id: 'design', label: 'Configuration du plan', icon: SlidersHorizontal, available: true },
  { id: 'results', label: 'Tableau ANOVA & interaction', icon: Table2, available: false },
  { id: 'diagnostics', label: 'Diagnostics', icon: Activity, available: false },
  { id: 'posthoc', label: 'Comparaisons post-hoc', icon: ListChecks, available: false },
  { id: 'export', label: 'Export', icon: FileDown, available: false },
]

export default function AnovaWorkflow() {
  const { sessionId, loaded } = useData()
  const [step, setStep] = useState('design')

  const [variables, setVariables] = useState([])
  const [loadingVariables, setLoadingVariables] = useState(false)

  const [design, setDesign] = useState(null)          // dernière réponse de /anova/design
  const [designInput, setDesignInput] = useState(null) // payload envoyé (utile aux lots suivants)
  const [validating, setValidating] = useState(false)
  const [validationError, setValidationError] = useState(null)

  useEffect(() => {
    if (!loaded || !sessionId) return
    let cancelled = false
    setLoadingVariables(true)
    api.multivariateVariables(sessionId)
      .then((res) => { if (!cancelled) setVariables(res.variables || []) })
      .catch(() => { if (!cancelled) setVariables([]) })
      .finally(() => { if (!cancelled) setLoadingVariables(false) })
    return () => { cancelled = true }
  }, [sessionId, loaded])

  const handleValidate = async ({ target, factors, covariates, subjectId }) => {
    if (!sessionId) return
    setValidating(true)
    setValidationError(null)
    try {
      const res = await api.modeling.anova.design(sessionId, {
        target,
        factors,
        covariates,
        subject_id: subjectId || null,
      })
      setDesign(res)
      setDesignInput({ target, factors, covariates, subjectId })
    } catch (e) {
      setValidationError(e.message || 'La validation du plan a échoué.')
      setDesign(null)
    } finally {
      setValidating(false)
    }
  }

  /* Marques de progression : l'étape 1 est "faite" dès qu'un plan DISPONIBLE
   * a été validé (une composition non prise en charge n'est pas un plan
   * exploitable, donc pas "fait" au sens de la progression). */
  const steps = useMemo(
    () => ANOVA_STEPS.map((s) => ({ ...s, done: s.id === 'design' ? !!design?.available : false })),
    [design],
  )

  if (!loaded) {
    return (
      <Empty
        icon={SlidersHorizontal}
        title="Aucun jeu de données en session"
        description="Passez par le module Prétraitement pour charger un fichier, puis revenez ici."
      />
    )
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8">
      <StepNav steps={steps} current={step} onChange={setStep} />

      <div className="min-w-0">
        {step === 'design' && (
          <Section eyebrow="Étape 1" title="Configurer le plan."
            subtitle="Choisissez la cible, composez vos facteurs (indépendants ou à mesure répétée) et, si besoin, une ou plusieurs covariables.">
            <AnovaDesignBuilder
              variables={variables}
              loadingVariables={loadingVariables}
              onValidate={handleValidate}
              validating={validating}
              designResult={design}
              validationError={validationError}
            />
          </Section>
        )}

        {step === 'results' && (
          <StepPlaceholder
            title="Tableau ANOVA & graphique d'interaction (bientôt)"
            design={design}
          />
        )}

        {step === 'diagnostics' && (
          <StepPlaceholder
            title="Diagnostics (Levene, Shapiro, sphéricité) : bientôt"
            design={design}
          />
        )}

        {step === 'posthoc' && (
          <StepPlaceholder
            title="Comparaisons post-hoc (bientôt)"
            design={design}
          />
        )}

        {step === 'export' && (
          <StepPlaceholder
            title="Export du rapport (bientôt)"
            design={design}
          />
        )}
      </div>
    </div>
  )
}

/* Écran d'attente honnête pour les étapes 2 à 5 (pas encore livrées). Le
 * message change selon qu'un plan disponible a déjà été validé ou non, pour
 * guider l'utilisateur vers la bonne étape. */
function StepPlaceholder({ title, design }) {
  if (!design?.available) {
    return (
      <Empty
        icon={SlidersHorizontal}
        title="Configurez d'abord le plan"
        description="Retournez à l'étape « Configuration du plan » et validez une composition disponible."
      />
    )
  }
  return (
    <Empty
      icon={Table2}
      title={title}
      description="Cette étape arrive dans un prochain lot. Le plan est déjà validé côté serveur : rien à refaire quand elle sera disponible."
    />
  )
}
