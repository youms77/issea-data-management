import { useCallback, useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { BarChart3, Grid3x3, Cloud, Download } from 'lucide-react'
import { Section, Alert, Empty, Tabs } from '../components/ui.jsx'
import { DataProvider, useData } from '../context/DataContext.jsx'
import PairPicker from '../components/bivariate/PairPicker.jsx'
import AnalysisCard from '../components/bivariate/AnalysisCard.jsx'
import Interpretation from '../components/bivariate/Interpretation.jsx'
import CorrelationMatrixSection from '../components/bivariate/CorrelationMatrixSection.jsx'
import WordCloud from '../components/bivariate/WordCloud.jsx'
import ExportSection from '../components/bivariate/ExportSection.jsx'
import api from '../lib/api.js'

/* Les 4 groupes de la page, présentés comme une barre d'onglets sous le titre.
 * Ce ne sont PAS des étapes imposées (principe UX n°2) : chacun est autonome.
 * Les libellés viennent de t('bivariate:page.groups.<value>'), lus par Inner(). */
const GROUP_CODES = [
  { value: 'analysis',  icon: BarChart3 },
  { value: 'matrix',    icon: Grid3x3 },
  { value: 'wordcloud', icon: Cloud },
  { value: 'export',    icon: Download },
]

export default function BivariatePage() {
  return (
    <DataProvider>
      <Inner />
    </DataProvider>
  )
}

function Inner() {
  const { t } = useTranslation('bivariate')
  const { loaded, sessionId } = useData()
  const [group, setGroup] = useState('analysis')
  const [analysis, setAnalysis] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState(null)

  const hasAnalysis = !!analysis
  const groups = GROUP_CODES.map((g) => ({ ...g, label: t(`page.groups.${g.value}`) }))

  const runAnalysis = useCallback(
    async ({ x, y }) => {
      if (!sessionId || !x || !y) return
      setAnalyzing(true)
      setError(null)
      try {
        const res = await api.bivariateAnalyze(sessionId, x, y)
        setAnalysis(res)
        setTimeout(() => {
          document.getElementById('resultats')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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

      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 pb-32 pt-8">
        {/* Barre d'onglets : les grands groupes de la page (navigation horizontale) */}
        <div className="mb-10 overflow-x-auto">
          <Tabs items={groups} value={group} onChange={setGroup} />
        </div>

        {/* ============ GROUPE 1 — Analyse & visualisation ============ */}
        {group === 'analysis' && (
          <div className="space-y-10">
            <Section
              eyebrow={t('page.analysisSection.eyebrow')}
              title={t('page.analysisSection.title')}
              subtitle={t('page.analysisSection.subtitle')}
            >
              {error && (
                <div className="mb-4">
                  <Alert tone="danger" onClose={() => setError(null)}>{error}</Alert>
                </div>
              )}
              <PairPicker
                onAnalyze={runAnalysis}
                analyzing={analyzing}
                currentPair={analysis ? { x: analysis.x, y: analysis.y } : null}
              />
            </Section>

            <div id="resultats" className="scroll-mt-24">
              {hasAnalysis ? (
                <div className="space-y-6">
                  {/* Le graphique (bloc 1) puis les tests (bloc 2), empilés et pleine largeur */}
                  <AnalysisCard key={`${analysis.x}__${analysis.y}`} analysis={analysis} />
                  {/* Bloc 3 : interprétation par l'assistant IA */}
                  <Interpretation analysis={analysis} />
                </div>
              ) : (
                <EmptyAnalysisState loaded={loaded} />
              )}
            </div>
          </div>
        )}

        {/* ============ GROUPE 2 — Matrice de corrélation ============ */}
        {group === 'matrix' && (
          <Section
            eyebrow={t('page.matrixSection.eyebrow')}
            title={t('page.matrixSection.title')}
            subtitle={t('page.matrixSection.subtitle')}
          >
            <CorrelationMatrixSection />
          </Section>
        )}

        {/* ============ GROUPE 3 — Nuage de mots ============ */}
        {group === 'wordcloud' && (
          <Section
            eyebrow={t('page.wordcloudSection.eyebrow')}
            title={t('page.wordcloudSection.title')}
            subtitle={t('page.wordcloudSection.subtitle')}
          >
            <WordCloud />
          </Section>
        )}

        {/* ============ GROUPE 4 — Export ============ */}
        {group === 'export' && (
          <Section
            eyebrow={t('page.exportSection.eyebrow')}
            title={t('page.exportSection.title')}
            subtitle={t('page.exportSection.subtitle')}
          >
            {hasAnalysis ? (
              <ExportSection analysis={analysis} />
            ) : (
              <Empty
                title={t('page.exportEmpty.title')}
                description={t('page.exportEmpty.description')}
              />
            )}
          </Section>
        )}
      </div>
    </main>
  )
}

/* -----------------------------------------------------------------------------
   En-tête de module — style SaaS sobre, aligné sur la page univariée.
--------------------------------------------------------------------------- */
function PageHeader() {
  const { t } = useTranslation('bivariate')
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
          <span className="eyebrow">{t('page.taglineEyebrow')}</span>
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

/* ---------- état vide ---------- */

function EmptyAnalysisState({ loaded }) {
  const { t } = useTranslation('bivariate')
  return (
    <Empty
      title={loaded ? t('page.emptyAnalysis.titleLoaded') : t('page.emptyAnalysis.titleNotLoaded')}
      description={
        loaded
          ? t('page.emptyAnalysis.descriptionLoaded')
          : t('page.emptyAnalysis.descriptionNotLoaded')
      }
    />
  )
}
