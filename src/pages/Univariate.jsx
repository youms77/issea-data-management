import { useCallback, useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Section, Alert, Empty } from '../components/ui.jsx'
import { DataProvider, useData } from '../context/DataContext.jsx'
import Sidebar from '../components/univariate/Sidebar.jsx'
import VariablePicker from '../components/univariate/VariablePicker.jsx'
import VariableCard from '../components/univariate/VariableCard.jsx'
import AnalysisSummary from '../components/univariate/AnalysisSummary.jsx'
import Comparator from '../components/univariate/Comparator.jsx'
import ExportSection from '../components/univariate/ExportSection.jsx'
import Interpretation from '../components/univariate/Interpretation.jsx'
import api from '../lib/api.js'

export default function UnivariatePage() {
  return (
    <DataProvider>
      <Inner />
    </DataProvider>
  )
}

function Inner() {
  const { t } = useTranslation('univariate')
  const { loaded, sessionId } = useData()
  const [analysis, setAnalysis] = useState(null) // { results, summary }
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState(null)

  const hasAnalysis = !!analysis

  const runAnalysis = useCallback(
    async (variables) => {
      if (!sessionId || !variables.length) return
      setAnalyzing(true)
      setError(null)
      try {
        const res = await api.univariateAnalyze(sessionId, variables)
        setAnalysis(res)
        // Défilement vers la section d'analyse une fois rendue.
        setTimeout(() => {
          document.getElementById('analysis')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 100)
      } catch (e) {
        setError(e.message || t('page.analysisError'))
      } finally {
        setAnalyzing(false)
      }
    },
    [sessionId, t]
  )

  return (
    <main className="relative">
      <PageHeader />

      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 pb-32">
        <div className="flex gap-12">
          <Sidebar hasAnalysis={hasAnalysis} />

          <div className="flex-1 min-w-0 pt-8">
            <Section
              id="select"
              num="01" total={4}
              eyebrow={t('page.steps.select.eyebrow')}
              title={t('page.steps.select.title')}
              subtitle={t('page.steps.select.subtitle')}
            >
              {error && (
                <div className="mb-4">
                  <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>
                </div>
              )}
              <VariablePicker onAnalyze={runAnalysis} analyzing={analyzing} />
            </Section>

            <Section
              id="analysis"
              num="02" total={4}
              eyebrow={t('page.steps.analysis.eyebrow')}
              title={t('page.steps.analysis.title')}
              subtitle={t('page.steps.analysis.subtitle')}
              disabled={!hasAnalysis}
            >
              {hasAnalysis ? (
                <>
                  <AnalysisSummary summary={analysis.summary} />
                  <div>
                    {Object.entries(analysis.results).map(([name, res]) => (
                      <VariableCard key={name} variable={name} initial={res} />
                    ))}
                  </div>
                  <div className="mt-6">
                    <Interpretation analysis={analysis} />
                  </div>
                </>
              ) : (
                <EmptyAnalysisState loaded={loaded} />
              )}
            </Section>

            <Section
              id="compare"
              num="03" total={4}
              eyebrow={t('page.steps.compare.eyebrow')}
              title={t('page.steps.compare.title')}
              subtitle={t('page.steps.compare.subtitle')}
              disabled={!hasAnalysis}
            >
              {hasAnalysis ? (
                <Comparator results={analysis.results} />
              ) : (
                <EmptyComparisonState />
              )}
            </Section>

            <Section
              id="export"
              num="04" total={4}
              eyebrow={t('page.steps.export.eyebrow')}
              title={t('page.steps.export.title')}
              subtitle={t('page.steps.export.subtitle')}
              disabled={!hasAnalysis}
            >
              {hasAnalysis ? (
                <ExportSection variables={Object.keys(analysis.results)} />
              ) : null}
            </Section>
          </div>
        </div>
      </div>
    </main>
  )
}

/* -----------------------------------------------------------------------------
   En-tête de module — version SaaS sobre (~6/10), alignée sur la page Traitement.
   Titre medium/semibold clair, sous-titre discret, fine ligne d'accent. Fond
   avec une grille très légère. Mouvement sobre (prefers-reduced-motion géré
   globalement).
--------------------------------------------------------------------------- */
function PageHeader() {
  const { t } = useTranslation('univariate')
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
          <span className="eyebrow text-accent">{t('page.moduleEyebrow')}</span>
          <span className="eyebrow">{t('page.moduleTagline')}</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="text-fg text-3xl lg:text-4xl font-semibold tracking-tight max-w-3xl"
        >
          {t('page.heroTitlePrefix')} <span className="text-accent">{t('page.heroTitleAccent')}</span>{t('page.heroTitleSuffix')}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-3 text-muted max-w-2xl text-[14px] leading-relaxed"
        >
          {t('page.heroSubtitle')}
        </motion.p>
      </div>
    </div>
  )
}

/* ---------- états vides ---------- */

function EmptyAnalysisState({ loaded }) {
  const { t } = useTranslation('univariate')
  return (
    <Empty
      title={loaded ? t('page.emptyAnalysisLoadedTitle') : t('page.emptyAnalysisNotLoadedTitle')}
      description={loaded ? t('page.emptyAnalysisLoadedBody') : t('page.emptyAnalysisNotLoadedBody')}
    />
  )
}

function EmptyComparisonState() {
  const { t } = useTranslation('univariate')
  return (
    <Empty
      title={t('page.emptyComparisonTitle')}
      description={t('page.emptyComparisonBody')}
    />
  )
}
