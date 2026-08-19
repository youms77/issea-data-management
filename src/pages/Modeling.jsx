import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  SlidersHorizontal, Boxes, ListChecks, Play, Activity,
  GitCompare, Sparkles, Layers, Blocks,
} from 'lucide-react'
import { Alert, Empty, Section, Tabs } from '../components/ui.jsx'
import { DataProvider, useData } from '../context/DataContext.jsx'
import api from '../lib/api.js'

import StepNav from '../components/modeling/StepNav.jsx'
import SetupStep from '../components/modeling/SetupStep.jsx'
import ModelPicker from '../components/modeling/ModelPicker.jsx'
import PrechecksPanel from '../components/modeling/PrechecksPanel.jsx'
import TrainPanel from '../components/modeling/TrainPanel.jsx'
import DiagnosticsPanel from '../components/modeling/DiagnosticsPanel.jsx'
import ImprovePanel from '../components/modeling/ImprovePanel.jsx'
import EffectsPanel from '../components/modeling/EffectsPanel.jsx'
import PredictPanel from '../components/modeling/PredictPanel.jsx'
import ExportPanel from '../components/modeling/ExportPanel.jsx'
import AnovaWorkflow from '../components/modeling/AnovaWorkflow.jsx'
import UnsupervisedWorkflow from '../components/modeling/UnsupervisedWorkflow.jsx'
import SpecializedWorkflow from '../components/modeling/SpecializedWorkflow.jsx'

/* Les 4 modules de la page, en barre d'onglets horizontale (comme la bivariée).
 * Régression, Classification et Non supervisé sont opérationnels ; les modèles
 * spécialisés (survie, associations) arriveront ensuite. */
const MODULES = [
  { value: 'regression', label: 'Régression', icon: Layers, task: 'regression' },
  { value: 'classification', label: 'Classification', icon: Blocks, task: 'classification' },
  { value: 'unsupervised', label: 'Non supervisé', icon: Boxes, task: 'unsupervised' },
  { value: 'specialized', label: 'Modèles spécialisés', icon: Sparkles, task: 'specialized' },
]

/* Les 8 étapes verticales du parcours de modélisation. */
const STEP_DEFS = [
  { id: 'setup', label: 'Préparation des données', icon: SlidersHorizontal, available: true },
  { id: 'model', label: 'Choix du modèle', icon: Boxes, available: true },
  { id: 'prechecks', label: 'Vérifications préalables', icon: ListChecks, available: true },
  { id: 'train', label: 'Entraînement', icon: Play, available: true },
  { id: 'diagnostics', label: 'Diagnostics & test', icon: Activity, available: true },
  { id: 'compare', label: 'Comparaison des modèles', icon: GitCompare, available: true },
  { id: 'effects', label: 'Effets & interprétation', icon: Sparkles, available: true },
  { id: 'predict', label: 'Prédiction & export', icon: Sparkles, available: true },
]

export default function ModelingPage() {
  return (
    <DataProvider>
      <Inner />
    </DataProvider>
  )
}

function Inner() {
  const { loaded, sessionId } = useData()

  const [registry, setRegistry] = useState(null)
  const [activeModule, setActiveModule] = useState('regression')
  const [activeSubmodule, setActiveSubmodule] = useState(null)
  const [step, setStep] = useState('setup')

  const [setup, setSetup] = useState(null)
  const [modelId, setModelId] = useState(null)
  const [referenceCategory, setReferenceCategory] = useState(null)
  const [runs, setRuns] = useState([])
  const [baseline, setBaseline] = useState(null)
  const [baselineNote, setBaselineNote] = useState(null)
  const [runsFull, setRunsFull] = useState({})
  const [activeRunId, setActiveRunId] = useState(null)
  const [varTypes, setVarTypes] = useState({})
  const [variables, setVariables] = useState([])
  const [error, setError] = useState(null)

  const moduleDef = MODULES.find((m) => m.value === activeModule)
  const task = moduleDef?.task || null

  /* Registre des modèles (une fois). */
  useEffect(() => {
    api.modeling.registry()
      .then((res) => setRegistry(res.modules || {}))
      .catch((e) => setError(e.message || 'Chargement du registre impossible'))
  }, [])

  /* Variables de la session : leur type alimente le formulaire de prédiction,
   * la liste complète alimente les modules spécialisés (durée, événement,
   * colonnes de transaction). */
  useEffect(() => {
    if (!sessionId) return
    api.multivariateVariables(sessionId)
      .then((res) => {
        const list = res.variables || []
        const map = {}
        for (const v of list) map[v.name] = v.type
        setVarTypes(map)
        setVariables(list)
      })
      .catch(() => {})
  }, [sessionId])

  /* Sous-modules disponibles pour le module actif. */
  const submodules = useMemo(() => {
    const mod = registry?.[activeModule]
    return mod?.submodules || []
  }, [registry, activeModule])

  /* Sous-module actif : le premier par défaut. */
  useEffect(() => {
    if (submodules.length > 0 && !submodules.some((s) => s.id === activeSubmodule)) {
      setActiveSubmodule(submodules[0].id)
    }
  }, [submodules, activeSubmodule])

  const models = useMemo(() => {
    return submodules.find((s) => s.id === activeSubmodule)?.models || []
  }, [submodules, activeSubmodule])

  const selectedModel = models.find((m) => m.id === modelId) || null

  /* Deux sous-modules ont leur propre écran : le plan ANOVA (trop riche pour le
   * flux générique) et le module Non supervisé (ni cible, ni séparation
   * train/test, donc pas de parcours en huit étapes). */
  const isAnovaSubmodule = models.some((m) => m.custom_ui === 'anova')
  const isUnsupervised = models.some((m) => m.custom_ui === 'unsupervised')
  const isSpecialized = models.some((m) => m.custom_ui === 'specialized')

  const activeRun = useMemo(() => {
    if (!activeRunId) return null
    return runsFull[activeRunId] || runs.find((r) => r.run_id === activeRunId) || null
  }, [runsFull, runs, activeRunId])

  /* Catégorie de référence : remise à zéro au changement de modèle. */
  useEffect(() => { setReferenceCategory(null) }, [modelId])

  const extraParams = useMemo(() => {
    if (selectedModel?.id === 'clf_mnlogit' && referenceCategory) {
      return { reference_category: referenceCategory }
    }
    return null
  }, [selectedModel, referenceCategory])

  const refreshRuns = useCallback(async () => {
    if (!sessionId) return
    try {
      const res = await api.modeling.runs(sessionId)
      setRuns(res.runs || [])
      // La baseline n'est pas un run : elle n'a pas d'identifiant, ne se
      // sélectionne pas et ne s'évalue pas sur le test. Elle sert de repère
      // permanent dans le tableau comparatif (étape 6).
      setBaseline(res.baseline || null)
      setBaselineNote(res.baseline_note_fr || null)
    } catch { /* silencieux */ }
  }, [sessionId])

  useEffect(() => { refreshRuns() }, [refreshRuns])

  const handleSetup = useCallback((res) => {
    setSetup(res)
    setActiveRunId(null)
    refreshRuns()
  }, [refreshRuns])

  const handleTrained = useCallback(async (run) => {
    setActiveRunId(run.run_id)
    setRunsFull((prev) => ({ ...prev, [run.run_id]: run }))
    await refreshRuns()
    setStep('diagnostics')
  }, [refreshRuns])

  const handleRunUpdated = useCallback(async (run) => {
    setActiveRunId(run.run_id)
    setRunsFull((prev) => ({ ...prev, [run.run_id]: { ...(prev[run.run_id] || {}), ...run } }))
    await refreshRuns()
  }, [refreshRuns])

  const steps = useMemo(() => STEP_DEFS.map((s) => {
    let done = false
    if (s.id === 'setup') done = !!setup
    else if (s.id === 'model') done = !!modelId
    else if (s.id === 'train') done = !!activeRun
    else if (s.id === 'diagnostics') done = !!activeRun?.is_frozen
    return { ...s, done }
  }), [setup, modelId, activeRun])

  const moduleReady = ['regression', 'classification', 'unsupervised', 'specialized']
    .includes(activeModule) && !!task

  const targetClasses = setup?.target_preview?.kind === 'categorical'
    ? setup.target_preview.classes.map((c) => c.label)
    : []

  return (
    <main className="relative">
      <PageHeader />

      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 pb-32 pt-8">
        {error && <div className="mb-6"><Alert tone="danger" onClose={() => setError(null)}>{error}</Alert></div>}

        {/* Onglets des modules */}
        <div className="mb-6 overflow-x-auto">
          <Tabs items={MODULES} value={activeModule} onChange={setActiveModule} />
        </div>

        {!moduleReady ? (
          <Empty
            icon={Boxes}
            title="Module indisponible"
            description="Ce module n'est pas reconnu. Régression, Classification, Non supervisé et Modèles spécialisés sont opérationnels."
          />
        ) : !loaded ? (
          <Empty
            icon={SlidersHorizontal}
            title="Aucun jeu de données en session"
            description="Passez par le module Prétraitement pour charger un fichier, puis revenez ici pour modéliser."
          />
        ) : (
          <div key={`${task}__${setup?.target || 'none'}`}>
            {/* Sélecteur de sous-module (familles de modèles) */}
            {submodules.length > 1 && (
              <div className="mb-8 flex flex-wrap items-center gap-2">
                <span className="eyebrow mr-1">Famille</span>
                {submodules.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { setActiveSubmodule(s.id); setModelId(null) }}
                    className={
                      'px-3 py-1.5 rounded-token text-[12.5px] font-medium border transition-all duration-token ' +
                      (s.id === activeSubmodule
                        ? 'border-[var(--accent)] bg-accent-weak text-accent'
                        : 'border-border bg-surface text-muted hover:text-fg hover:border-border-strong')
                    }
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            {isAnovaSubmodule && <AnovaWorkflow />}

            {isUnsupervised && (
              <UnsupervisedWorkflow models={models} submoduleId={activeSubmodule} />
            )}

            {isSpecialized && (
              <SpecializedWorkflow models={models} submoduleId={activeSubmodule} variables={variables} />
            )}

            {/* Deux colonnes : barre d'étapes à gauche, contenu à droite */}
            {!isAnovaSubmodule && !isUnsupervised && !isSpecialized && (
              <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8">
                
                {/* 👇 RESTAURATION DE LA BARRE DE NAVIGATION ICI 👇 */}
                <StepNav steps={steps} current={step} onChange={setStep} />

                <div className="min-w-0">
                  {step === 'setup' && (
                    <Section eyebrow="Étape 1" title="Préparer les données."
                      subtitle="Choisissez la variable à prédire et les variables explicatives. Un jeu de test est mis de côté et ne servira qu'à la toute fin.">
                      <SetupStep task={task} submodule={activeSubmodule} setup={setup} onSetup={handleSetup} />
                    </Section>
                  )}

                  {step === 'model' && (
                    <Section eyebrow="Étape 2" title="Choisir un modèle."
                      subtitle="Chaque modèle a ses conditions d'application et ses limites, rappelées dès la sélection.">
                      <ModelPicker
                        models={models}
                        selectedModelId={modelId}
                        onSelect={setModelId}
                        targetClasses={targetClasses}
                        referenceCategory={referenceCategory}
                        onReferenceCategoryChange={setReferenceCategory}
                      />
                    </Section>
                  )}

                  {step === 'prechecks' && (
                    <Section eyebrow="Étape 3" title="Vérifications préalables."
                      subtitle="Quelques contrôles sur le jeu d'entraînement, à garder en tête avant d'interpréter les résultats.">
                      <PrechecksPanel modelId={modelId} modelLabel={selectedModel?.label} />
                    </Section>
                  )}

                  {step === 'train' && (
                    <Section eyebrow="Étape 4" title="Régler et entraîner."
                      subtitle="Un préréglage suffit pour commencer ; la performance est mesurée par validation croisée et comparée à une baseline.">
                      <TrainPanel
                        model={selectedModel}
                        runs={runs}
                        activeRun={activeRun}
                        onTrained={handleTrained}
                        onSelectRun={setActiveRunId}
                        extraParams={extraParams}
                      />
                    </Section>
                  )}

                  {step === 'diagnostics' && (
                    <Section eyebrow="Étape 5" title="Diagnostics et évaluation finale."
                      subtitle="Inspectez la qualité du modèle, puis, une seule fois, mesurez-le sur le jeu de test.">
                      <DiagnosticsPanel run={activeRun} onRunUpdated={handleRunUpdated} />
                    </Section>
                  )}

                  {step === 'compare' && (
                    <Section eyebrow="Étape 6" title="Comparer et améliorer."
                      subtitle="Mettez vos modèles côte à côte sur les mêmes métriques de validation, puis réglez les hyperparamètres du plus prometteur. Le jeu de test n'intervient toujours pas.">
                      <ImprovePanel
                        runs={runs}
                        baseline={baseline}
                        baselineNote={baselineNote}
                        models={models}
                        activeRunId={activeRunId}
                        onSelectRun={setActiveRunId}
                        onRunsChanged={async (run) => {
                          if (run?.run_id) {
                            setActiveRunId(run.run_id)
                            setRunsFull((prev) => ({ ...prev, [run.run_id]: run }))
                          }
                          await refreshRuns()
                        }}
                        onGoToDiagnostics={(runId) => { setActiveRunId(runId); setStep('diagnostics') }}
                      />
                    </Section>
                  )}

                  {step === 'effects' && (
                    <Section eyebrow="Étape 7" title="Effets & interprétation."
                      subtitle="Pour le logit multinomial et le logit ordonné, les effets marginaux (modèles économétriques), importance par permutation, dépendance partielle (PDP) et valeurs de Shapley (SHAP). Ces mesures disent quelles variables aident le modèle à prédire.">
                      <EffectsPanel run={activeRun} features={setup?.features || []} />
                    </Section>
                  )}

                  {step === 'predict' && (
                    <Section eyebrow="Étape 8" title="Prédire et exporter."
                      subtitle="Appliquez le modèle à de nouvelles données, puis emportez un rapport de résultats.">
                      <div className="space-y-8">
                        <PredictPanel run={activeRun} features={setup?.features || []} varTypes={varTypes} />
                        <ExportPanel run={activeRun} />
                      </div>
                    </Section>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  )
}

/* -----------------------------------------------------------------------------
   En-tête de module — aligné sur les pages univariée / bivariée.
--------------------------------------------------------------------------- */
function PageHeader() {
  return (
    <div className="relative border-b border-border overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-30 pointer-events-none" aria-hidden="true" />
      <div className="relative max-w-[1400px] mx-auto px-6 lg:px-10 py-10 lg:py-14">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-4"
        >
          <span className="h-px w-8" style={{ background: 'var(--accent)' }} />
          <span className="eyebrow text-accent">Module 05 · Modélisation</span>
          <span className="eyebrow">Prédire, mesurer, comparer</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="text-fg text-3xl lg:text-4xl font-semibold tracking-tight max-w-3xl"
        >
          Passer de la description à la <span className="text-accent">prédiction</span>.
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-3 text-muted max-w-2xl text-[14px] leading-relaxed"
        >
          Un parcours guidé et honnête : le jeu de test reste à l'écart jusqu'au bout, chaque modèle
          est comparé à une baseline, et ses conditions d'application sont rappelées. Régression,
          classification, analyses non supervisées et modèles spécialisés (survie, règles
          d'association) sont opérationnels.
        </motion.p>
      </div>
    </div>
  )
}